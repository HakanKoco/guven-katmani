// İlan Koçu: form, fotoğraf yükleme, eklentiden içe aktarma, analiz ve rapor.
import { renderDiagram, legendHTML } from "./diagram.js";
import { PARTS, damageFromDraft, damageLevel } from "../shared/seller/parts.js";
import { honestPhrase } from "../shared/seller/consistency.js";
import { summarizePhotos, ANGLE_GUIDE, ANGLE_LABEL } from "../shared/seller/photocoach.js";
import { pricePosition } from "../shared/seller/price.js";
import { estimateRank } from "../shared/seller/rank.js";
import { overallScore, actionPlan } from "../shared/seller/report.js";
import { parseNumber, fmtTL, fmtKm } from "../shared/text.js";
import { vehicleOf, searchFit } from "../shared/seller/emsal.js";

const $ = (id) => document.getElementById(id);
const DRAFT_KEY = "gk-koc-taslak-v1";
const COMP_KEY = "gk-koc-rakipler-v1";
const MAX_PHOTOS = 20;

// ---------- Güvenli DOM üretici ----------
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style") el.setAttribute("style", v);
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* depolama kapalı */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* yok */ } },
};

function toast(msg) {
  const t = h("div", { class: "toast", role: "status" }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), 3200);
}

async function copy(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
    if (btn) { const o = btn.textContent; btn.textContent = "Kopyalandı"; setTimeout(() => (btn.textContent = o), 1500); }
  } catch { toast("Kopyalanamadı; metni seçip elle kopyala."); }
}

async function post(url, body) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  let json = {};
  try { json = await res.json(); } catch { /* boş */ }
  if (!res.ok) throw new Error(json.error || `Sunucu hatası (HTTP ${res.status})`);
  return json;
}

// ---------- Durum ----------
const EMPTY = { model: "", year: "", km: "", price: "", title: "", description: "", agirHasar: "", tramer: { durum: "bilinmiyor", tutar: "" }, parts: {}, ilanNo: "" };
const state = {
  draft: { ...EMPTY, ...store.get(DRAFT_KEY, {}) },
  competitors: store.get(COMP_KEY, null), // { source, url, title, rows:[...] }
  photos: [], // { id, name, dataUrl, status: 'bekliyor'|'analiz'|'tamam'|'hata', analysis, score, error }
  health: { text: null, photo: false },
  report: null,
};
let saveTimer = null;
const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => store.set(DRAFT_KEY, state.draft), 300); };

// ---------- Eklentiden içe aktarma (#ilan=… / #rakipler=…) ----------
function decodePayload(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
}

function importFromHash() {
  if (!location.hash) return;
  const params = new URLSearchParams(location.hash.slice(1));
  const msgs = [];
  try {
    if (params.get("rakipler")) {
      const p = decodePayload(params.get("rakipler"));
      if (Array.isArray(p.rows)) {
        state.competitors = { source: "eklenti", url: p.url || "", title: p.title || "", rows: p.rows.slice(0, 200), at: Date.now() };
        store.set(COMP_KEY, state.competitors);
        msgs.push(`${p.rows.length} emsal ilan eklentiden alındı.`);
      }
    }
    if (params.get("ilan")) {
      const p = decodePayload(params.get("ilan"));
      const parts = {};
      (p.damage?.lokalBoyali || []).forEach((x) => (parts[matchPart(x)] = "lokalBoyali"));
      (p.damage?.boyali || []).forEach((x) => (parts[matchPart(x)] = "boyali"));
      (p.damage?.degisen || []).forEach((x) => (parts[matchPart(x)] = "degisen"));
      delete parts.undefined;
      const tr = String(p.tramer || "").toLocaleLowerCase("tr");
      const tramerAmount = (tr.match(/\d[\d.]*/) || [""])[0];
      const tramer = /yok|tramersiz|^0\b/.test(tr) ? { durum: "yok", tutar: "" }
        : tramerAmount ? { durum: "var", tutar: tramerAmount }
        : state.draft.tramer;
      state.draft = {
        ...state.draft,
        ilanNo: p.ilanNo || "",
        model: p.model || state.draft.model,
        vehicle: p.vehicle || null,
        tramer,
        title: p.title || state.draft.title,
        description: p.description || state.draft.description,
        price: p.price || state.draft.price,
        year: p.year || state.draft.year,
        km: p.km || state.draft.km,
        agirHasar: /^evet/i.test(p.agirHasar || "") ? "Evet" : /^hay/i.test(p.agirHasar || "") ? "Hayır" : state.draft.agirHasar,
        parts: Object.keys(parts).length ? parts : state.draft.parts,
      };
      store.set(DRAFT_KEY, state.draft);
      msgs.push("İlan bilgilerin eklentiden alındı. Fotoğrafları ayrıca eklemelisin.");
      if (state.competitors?.rows?.length && compFit() === null) {
        msgs.push(`Önceki emsaller (${state.competitors.title || "başka bir arama"}) bu araca ait değildi; kaldırıldı.`);
        state.competitors = null;
        store.del(COMP_KEY);
      }
    }
  } catch {
    msgs.push("Eklentiden gelen veri okunamadı.");
  }
  history.replaceState(null, "", location.pathname);
  if (msgs.length) $("imported").replaceChildren(h("div", { class: "notice info", role: "status" }, msgs.join(" ")));
}

const norm = (s) => (s || "").toLocaleLowerCase("tr").replace(/\s+/g, " ").trim();
function matchPart(name) {
  const n = norm(name).replace("bagaj kapagi", "bagaj kapağı");
  return PARTS.find((p) => norm(p) === n) || PARTS.find((p) => n.includes(norm(p).split(" ").at(-1)) && n.includes(norm(p).split(" ")[0]));
}

// ---------- Form ----------
const FIELDS = ["model", "year", "km", "price", "title", "description"];

function fillForm() {
  const d = state.draft;
  FIELDS.forEach((f) => ($(f).value = d[f] ?? ""));
  document.querySelectorAll('input[name="agirHasar"]').forEach((r) => (r.checked = r.value === d.agirHasar));
  document.querySelectorAll('input[name="tramerDurum"]').forEach((r) => (r.checked = r.value === (d.tramer?.durum || "bilinmiyor")));
  $("tramerTutar").value = d.tramer?.tutar || "";
  $("tramerTutarField").hidden = d.tramer?.durum !== "var";
  renderDiagram($("diagram"), d.parts, {
    editable: true,
    onChange: (part, st) => {
      if (st === "orijinal") delete state.draft.parts[part];
      else state.draft.parts[part] = st;
      renderDamageSummary();
      saveSoon();
    },
  });
  renderDamageSummary();
}

function bindForm() {
  FIELDS.forEach((f) => $(f).addEventListener("input", (e) => {
    state.draft[f] = e.target.value;
    if (f === "model") { delete state.draft.vehicle; renderCompetitors(); } // elle yazılan model esas alınır
    saveSoon();
  }));
  document.querySelectorAll('input[name="agirHasar"]').forEach((r) =>
    r.addEventListener("change", () => { state.draft.agirHasar = r.value; renderDamageSummary(); saveSoon(); }));
  document.querySelectorAll('input[name="tramerDurum"]').forEach((r) =>
    r.addEventListener("change", () => {
      state.draft.tramer = { ...state.draft.tramer, durum: r.value };
      $("tramerTutarField").hidden = r.value !== "var";
      renderDamageSummary();
      saveSoon();
    }));
  $("tramerTutar").addEventListener("input", (e) => { state.draft.tramer = { ...state.draft.tramer, tutar: e.target.value }; renderDamageSummary(); saveSoon(); });
}

function renderDamageSummary() {
  const d = damageFromDraft(state.draft);
  const rows = [
    ["Lokal boyalı", d.lokalBoyali],
    ["Boyalı", d.boyali],
    ["Değişen", d.degisen],
  ].filter(([, list]) => list.length);
  $("damageSummary").replaceChildren(
    rows.length
      ? h("ul", {}, rows.map(([k, list]) => h("li", {}, h("b", {}, `${k}: `), list.join(", "))))
      : h("p", {}, "Bütün parçalar orijinal."),
    h("p", { class: "muted", style: "margin-top:10px" }, "Başlığa yazılabilecek dürüst ifade: ", h("b", {}, honestPhrase(state.draft))),
  );
}

// ---------- Fotoğraflar ----------
let photoSeq = 0;
// Sıra iyileşmiyorsa nedenini dürüstçe söyle
function rankNoGain(rank, draft) {
  if (rank.before <= Math.max(2, Math.ceil(rank.total * 0.15))) return "Bu sinyallerde zaten öndesin.";
  if (draft.agirHasar === "Evet") return "Ağır hasar kaydını dürüstçe yazmak liste sırasını yükseltmez; ama alıcı ilanı açınca güveni korur. Sırayı en çok fiyat etkiler.";
  return "Başlık bu sinyallerde sıranı değiştirmiyor; sırayı en çok fiyat etkiler.";
}

const queue = [];
function retryPhoto(p) {
  if (!state.health.photo || p.status !== "hata") return;
  p.status = "bekliyor";
  p.error = null;
  queue.push(p);
  pump();
  renderThumbs();
}
let running = 0;

async function resize(file) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return c.toDataURL("image/jpeg", 0.82);
}

async function addFiles(files) {
  const list = [...files].filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type));
  const room = MAX_PHOTOS - state.photos.length;
  if (list.length > room) toast(`En fazla ${MAX_PHOTOS} fotoğraf eklenebilir.`);
  for (const f of list.slice(0, Math.max(0, room))) {
    try {
      const dataUrl = await resize(f);
      const p = { id: `f${++photoSeq}`, name: f.name, dataUrl, status: "bekliyor" };
      state.photos.push(p);
      if (state.health.photo) { queue.push(p); pump(); }
    } catch {
      toast(`"${f.name}" açılamadı.`);
    }
  }
  renderThumbs();
}

function pump() {
  while (running < 2 && queue.length) {
    const p = queue.shift();
    if (!state.photos.includes(p)) continue;
    running++;
    p.status = "analiz";
    renderThumbs();
    post("/api/photo", { image: p.dataUrl, name: p.name })
      .then((r) => { p.analysis = r.analysis; p.score = r.score; p.status = "tamam"; })
      .catch((e) => { p.status = "hata"; p.error = e.message; })
      .finally(() => { running--; renderThumbs(); pump(); });
  }
}

const photosDone = () => new Promise((resolve) => {
  const check = () => (state.photos.some((p) => p.status === "bekliyor" || p.status === "analiz") ? setTimeout(check, 250) : resolve());
  check();
});

function renderThumbs() {
  const rep = state.report?.photos;
  const orderIdx = (id) => (rep?.order ? rep.order.indexOf(id) : -1);
  $("thumbs").replaceChildren(
    ...state.photos.map((p) => {
      const isCover = rep?.cover?.id === p.id;
      const statusEl =
        p.status === "analiz" ? h("span", { class: "spinner", "aria-label": "Analiz ediliyor" })
        : p.status === "hata" ? h("button", { class: "pill bad", title: `${p.error || "Analiz edilemedi"} (yeniden denemek için tıkla)`, onclick: () => retryPhoto(p) }, "Yeniden dene")
        : p.status === "tamam" ? h("span", { class: `pill ${p.score >= 70 ? "ok" : p.score >= 40 ? "warn" : "bad"}` }, `${p.score}`)
        : h("span", { class: "pill" }, state.health.photo ? "Sırada" : "—");
      const ang = p.analysis?.aci ? ANGLE_LABEL[p.analysis.aci] || p.analysis.aci : "";
      const oi = orderIdx(p.id);
      return h("figure", { class: `thumb${isCover ? " cover" : ""}`, style: "margin:0" },
        h("img", { src: p.dataUrl, alt: ang ? `${ang} fotoğrafı` : p.name }),
        isCover && h("span", { class: "flag" }, "Kapak"),
        !isCover && oi > 0 && h("span", { class: "flag", style: "background:var(--ink)" }, `${oi + 1}.`),
        h("button", {
          type: "button", class: "rm", "aria-label": `${p.name} fotoğrafını kaldır`,
          onclick: () => { state.photos = state.photos.filter((x) => x !== p); renderThumbs(); },
        }, "×"),
        h("figcaption", { class: "cap" }, h("span", {}, ang || "Fotoğraf"), statusEl),
      );
    }),
  );
}

function bindPhotos() {
  $("photoInput").addEventListener("change", (e) => { addFiles(e.target.files); e.target.value = ""; });
  const drop = $("drop");
  ["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", (e) => addFiles(e.dataTransfer.files));
}

// ---------- Emsal ilanlar ----------
// Emsal araması aracın markası ve serisiyle uyuşmuyorsa kullanılmaz (null). Örnek emsallerin adresi yok, başlığa bakılır.
function compFit() {
  const c = state.competitors;
  if (!c?.rows?.length) return null;
  return searchFit({ url: c.url || "", title: c.title || "" }, vehicleOf(state.draft));
}
const usableComps = () => (compFit() ? state.competitors.rows : []);

function renderCompetitors() {
  const c = state.competitors;
  const box = $("competitors");
  if (!c?.rows?.length) {
    box.replaceChildren(
      h("ol", { style: "padding-left:20px; display:grid; gap:6px; margin:0" },
        h("li", {}, "Chrome'a ", h("a", { href: "https://github.com/HakanKoco/guven-katmani" }, "Güven Katmanı eklentisini"), " kur."),
        h("li", {}, "Sahibinden'de aracının modeline göre arama yap (örneğin BMW 320i, benzer yıllar)."),
        h("li", {}, "Eklentinin yan panelinde \"Bu sayfa\" sekmesinden \"İlan Koçu'na gönder\"e bas."),
      ),
      h("p", { class: "small muted", style: "margin-top:10px" }, "Eklenti yalnızca açık olan sayfayı okur, Sahibinden'e ek istek göndermez."),
    );
    return;
  }
  const rows = c.rows;
  const fit = compFit();
  box.replaceChildren(
    h("p", {}, h("b", {}, `${rows.length} emsal ilan`), c.title ? ` (${c.title})` : "", c.source === "ornek" ? " yüklendi." : " eklentiden alındı."),
    fit === null && h("div", { class: "notice warn small", role: "status" }, "Bu emsaller yazdığın marka ve seriyle uyuşmuyor; fiyat konumu ve liste sırasında kullanılmayacak. Aracının aramasından yeni emsal gönder."),
    h("div", { class: "complist" },
      h("table", {},
        h("thead", {}, h("tr", {}, h("th", {}, "İlan"), h("th", {}, "Yıl"), h("th", {}, "Km"), h("th", {}, "Fiyat"))),
        h("tbody", {}, rows.map((r) => h("tr", {},
          h("td", {}, r.title),
          h("td", { class: "num" }, r.year || "—"),
          h("td", { class: "num" }, r.km || "—"),
          h("td", { class: "num" }, r.price || "—"),
        ))),
      ),
    ),
    h("p", { style: "margin-top:8px" }, h("button", { type: "button", class: "linkbtn", onclick: () => { state.competitors = null; store.del(COMP_KEY); renderCompetitors(); } }, "Emsalleri kaldır")),
  );
}

// ---------- Analiz ----------
async function analyze(e) {
  e?.preventDefault();
  const draft = { ...state.draft };
  if (!draft.title.trim()) {
    $("title").focus();
    setReport(h("div", { class: "notice err" }, "İlan başlığını yaz; kontrol başlıktan başlıyor."));
    return;
  }
  if (!state.health.text) {
    setReport(h("div", { class: "notice err" }, "Sunucuda model anahtarı ayarlı olmadığı için kontrol yapılamıyor. Site yöneticisinin Vercel'de JEV_API_KEY ya da GEMINI_API_KEY eklemesi gerekiyor."));
    return;
  }
  const btn = $("analyzeBtn");
  btn.disabled = true;
  state.photos.filter((p) => p.status === "hata").forEach(retryPhoto);
  setReport(h("p", {}, h("span", { class: "spinner" }), " İlanın bir alıcının gözüyle okunuyor…"));

  const [chk, txt] = await Promise.allSettled([post("/api/check", { draft }), post("/api/text-coach", { draft })]);
  await photosDone();

  const errors = [];
  const consistency = chk.status === "fulfilled" ? chk.value.consistency : (errors.push(`Tutarlılık: ${chk.reason.message}`), null);
  const text = txt.status === "fulfilled" ? txt.value.text : (errors.push(`Başlık ve açıklama: ${txt.reason.message}`), null);
  const titleRead = chk.status === "fulfilled" ? chk.value.titleRead : null;
  const provider = chk.status === "fulfilled" ? chk.value.provider : txt.value?.provider;

  const photos = state.health.photo || !state.photos.length
    ? summarizePhotos(state.photos.map((p) => ({ id: p.id, name: p.name, analysis: p.analysis })), { damageLevel: damageLevel(draft) })
    : null;
  const failedPhotos = state.photos.filter((p) => p.status === "hata").length;
  if (failedPhotos) errors.push(`${failedPhotos} fotoğraf analiz edilemedi.`);

  const rows = usableComps();
  const price = pricePosition(draft, rows);
  const flagged = Boolean(consistency?.items?.some((i) => i.severity !== "dusuk"));
  const rank = estimateRank({ draft, titleBefore: titleRead || { hasar: "belirtilmemis", tramer: "belirtilmemis" }, price, competitors: rows, flagged });
  const parts = { consistency, photos, price, text, rank };
  state.report = { ...parts, overall: overallScore(parts), actions: actionPlan(parts), errors, provider, at: new Date() };
  btn.disabled = false;
  renderReport();
  renderThumbs();
  if (window.matchMedia("(max-width: 900px)").matches) $("report").scrollIntoView({ behavior: "smooth", block: "start" });
}

function setReport(...children) {
  $("report").replaceChildren(h("h2", { id: "reportTitle" }, "Rapor"), ...children);
}

const grade = (s) => (s >= 80 ? ["g-iyi", "Yayına hazır"] : s >= 60 ? ["g-orta", "İyileştirilebilir"] : ["g-zayif", "Önce düzelt"]);

function bar(label, v) {
  return h("div", { class: "bar" },
    h("span", {}, label),
    h("div", { class: "track", role: "img", "aria-label": v == null ? `${label}: değerlendirilmedi` : `${label}: ${v}/100` },
      h("div", { class: "fill", style: `width:${v ?? 0}%` })),
    h("b", {}, v == null ? "—" : v),
  );
}

function renderReport() {
  const r = state.report;
  const out = [];
  if (r.errors.length) out.push(h("div", { class: "notice warn" }, r.errors.join(" ")));
  if (r.overall != null) {
    const [cls, label] = grade(r.overall);
    out.push(h("div", { class: `score ${cls}` },
      h("div", { class: "num" }, r.overall, h("small", {}, "/100")),
      h("div", { class: "grade" }, label),
      h("div", { class: "small muted" }, "İlan puanı: tutarlılık %30, fotoğraf %30, fiyat %20, başlık ve açıklama %20."),
    ));
  }
  out.push(h("div", { class: "bars" },
    bar("Tutarlılık", r.consistency?.score),
    bar("Fotoğraf", r.photos ? r.photos.score : null),
    bar("Fiyat", r.price?.available ? r.price.score : null),
    bar("Başlık ve açıklama", r.text?.score),
  ));

  if (r.rank?.available) {
    out.push(h("div", { class: "rank" },
      h("div", {}, "Bu aramadaki ", h("b", {}, `${r.rank.total} ilan`), " arasında tahmini liste çekiciliği sıran:"),
      h("strong", {}, `${r.rank.before}.`), r.rank.after < r.rank.before ? h("span", {}, "  Önerileri uygularsan: ", h("strong", {}, `${r.rank.after}.`)) : h("span", { class: "muted" }, `  ${rankNoGain(r.rank, state.draft)}`),
      h("p", { class: "small muted", style: "margin-top:6px" }, "Tahmin, alıcının liste satırında gördüğü iki şeye dayanır: başlığın netliği ve fiyatın emsallere göre yeri. Sahibinden'in sıralama algoritması değildir."),
    ));
  } else {
    out.push(h("div", { class: "rank" }, h("span", { class: "muted" }, "Liste sırası tahmini için en az 4 emsal ilan gerekli. Eklentiden \"İlan Koçu'na gönder\" ile emsal ekleyebilirsin.")));
  }

  if (r.consistency) {
    const on = r.consistency.badge;
    const today = new Date().toLocaleDateString("tr-TR");
    const badgeText = `✓ Güven Katmanı tutarlılık kontrolünden geçti (${today})`;
    out.push(h("div", { class: `badge${on ? " on" : ""}` },
      h("span", { class: "seal", "aria-hidden": "true" }, on ? "✓" : "–"),
      h("div", {},
        h("b", {}, on ? "Tutarlı ilan rozetini alabilirsin" : "Tutarlı ilan rozeti için önce tutarsızlıkları düzelt"),
        on && h("div", { class: "small" }, h("button", { type: "button", class: "linkbtn", onclick: (e) => copy(badgeText, e.target) }, "Rozet metnini kopyala"), " ve açıklamanın sonuna ekle."),
      ),
    ));
  }

  if (r.actions.length) {
    out.push(h("h3", { style: "margin-top:22px" }, "Yapılacaklar, etkisine göre"));
    out.push(h("ol", { class: "todo" }, r.actions.slice(0, 12).map((a) => {
      const li = h("li", {},
        h("div", {}, h("div", { class: "area" }, a.area), h("div", { class: "t" }, a.text), a.why && h("div", { class: "why" }, a.why)),
        h("span", { class: "gain", title: "Tahmini puan katkısı" }, `+${a.gain}`),
      );
      return li;
    })));
  } else if (r.overall != null) {
    out.push(h("p", { style: "margin-top:18px" }, "Önemli bir sorun bulunmadı. İlanın yayına hazır."));
  }

  out.push(sectionConsistency(r.consistency), sectionPhotos(r.photos), sectionPrice(r.price), sectionText(r.text));
  out.push(h("p", { class: "small muted", style: "margin-top:12px" },
    `Kararlar sabit seçeneklerden verildi (${r.provider === "jev" ? "Jev, System One" : r.provider === "gemini" ? "Gemini, enum şeması" : "model"}${state.health.photo ? "; fotoğraflar Gemini" : ""}). Puanlar öneridir, garanti değildir.`));
  setReport(...out.filter(Boolean));
}

function sec(title, scoreVal, ...body) {
  return h("details", { class: "sec" },
    h("summary", {}, h("span", {}, title, scoreVal != null ? h("span", { class: "muted" }, `  ${scoreVal}/100`) : "")),
    h("div", { class: "body" }, ...body),
  );
}

function sectionConsistency(c) {
  if (!c) return null;
  return sec("Tutarlılık", c.score,
    c.items.length
      ? c.items.map((i) => h("div", { class: `finding ${i.severity}` },
          h("div", { class: "sees" }, "Alıcı bunu görecek: ", i.buyerSees),
          h("div", {}, "Düzeltme: ", i.fix)))
      : h("p", {}, "Başlık, açıklama ve şema birbiriyle uyumlu."),
    h("p", { class: "muted small" }, "Şemana uygun dürüst ifade: ", h("b", {}, c.honestPhrase)),
  );
}

function sectionPhotos(p) {
  if (!p) return sec("Fotoğraf", null, h("p", { class: "muted" }, "Fotoğraf koçu bu sunucuda kapalı (GEMINI_API_KEY ayarlı değil)."));
  const cover = p.cover;
  return sec("Fotoğraf", p.score,
    h("p", {}, `${p.count} fotoğraf, ${p.analyzed} tanesi analiz edildi. Gerekli açıların %${Math.round(p.coverage * 100)}'i var.`),
    cover ? h("p", {}, h("b", {}, "Önerilen kapak: "), `${cover.name} (${ANGLE_LABEL[cover.angle]}, ${cover.score}/100). Fotoğraflarda "Kapak" ve sıra numaralarıyla işaretlendi.`) : null,
    p.missingRequired.length ? h("div", {}, h("b", {}, "Eksik açılar"), h("ul", {}, p.missingRequired.map((a) => h("li", {}, ANGLE_GUIDE[a])))) : null,
    p.missingRecommended.length ? h("p", { class: "small muted" }, "Eklenirse iyi olur: ", p.missingRecommended.map((a) => ANGLE_LABEL[a]).join(", "), ".") : null,
    p.perPhoto.filter((x) => x.tips.length).length
      ? h("div", {}, h("b", {}, "Fotoğraf bazında"), h("ul", {}, p.perPhoto.filter((x) => x.tips.length).map((x) => h("li", {}, `${x.name} (${ANGLE_LABEL[x.angle] || x.angle}, ${x.score}/100): ${x.tips.join(" ")}`))))
      : null,
  );
}

function sectionPrice(p) {
  if (!p.available) return sec("Fiyat", null, h("p", { class: "muted" }, p.reason));
  const lo = Math.min(p.min, p.price) * 0.98;
  const hi = Math.max(p.max, p.price) * 1.02;
  const pct = (v) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
  const pos = (v) => `${pct(v)}%`;
  const apart = pct(p.p75) - pct(p.p25) > 22;
  const statusText = {
    uygun: p.score === 100 ? "emsallerin ortadaki yarısında" : "emsallerle uyumlu",
    pahali: "emsallerden pahalı",
    ucuz: "emsallerden çok ucuz",
  }[p.status];
  return sec("Fiyat", p.score,
    h("p", {}, `Fiyatın (${fmtTL(p.price)}) ${statusText}. ${p.n} emsal ilanın (${p.scope}) %${p.percentile}'inden yüksek.`),
    h("div", { class: "pricebar", role: "img", "aria-label": `Emsal bandı ${fmtTL(p.p25)} ile ${fmtTL(p.p75)} arası, medyan ${fmtTL(p.median)}, senin fiyatın ${fmtTL(p.price)}` },
      h("div", { class: "rail" }),
      h("div", { class: "band", style: `left:${pos(p.p25)}; width:calc(${pos(p.p75)} - ${pos(p.p25)})` }),
      h("div", { class: "med", style: `left:${pos(p.median)}` }),
      h("div", { class: "you", style: `left:${pos(p.price)}` }, "Sen"),
      apart ? h("div", { class: "lab", style: `left:${pos(p.p25)}` }, fmtTL(p.p25)) : h("div", { class: "lab", style: `left:${(pct(p.p25) + pct(p.p75)) / 2}%` }, `${fmtTL(p.p25)} – ${fmtTL(p.p75)}`),
      apart && h("div", { class: "lab", style: `left:${pos(p.p75)}` }, fmtTL(p.p75)),
    ),
    h("p", { class: "small muted" }, `Çubuk: emsallerin en düşüğü ${fmtTL(p.min)}, en yükseği ${fmtTL(p.max)}. Yeşil alan ortadaki yarı (%25–%75), çizgi medyan (${fmtTL(p.median)}).`),
    h("p", {}, h("b", {}, "Hızlı satış bandı: "), `${fmtTL(p.bands.hizli[0])} – ${fmtTL(p.bands.hizli[1])}`, h("br"), h("b", {}, "Dengeli bant: "), `${fmtTL(p.bands.dengeli[0])} – ${fmtTL(p.bands.dengeli[1])}`),
    p.kmNote && h("p", {}, `Kilometren emsallerin medyanına (${fmtKm(p.medianKm)}) göre ${p.kmNote === "dusuk" ? "düşük; bandın üst ucunu savunabilirsin" : p.kmNote === "yuksek" ? "yüksek; bandın alt ucu daha gerçekçi" : "benzer"}.`),
    h("p", { class: "small muted" }, "Bunlar ilan fiyatlarıdır, gerçekleşen satış fiyatları değil."),
  );
}

function sectionText(t) {
  if (!t) return null;
  const all = t.descriptionTemplate;
  const area = h("textarea", { "aria-label": "Açıklamaya eklenecek cümleler" });
  area.value = all;
  return sec("Başlık ve açıklama", t.score,
    h("div", { class: "copybox" },
      h("b", {}, "Önerilen başlık"),
      h("p", { class: "suggest" }, t.title.suggestion),
      h("div", {}, h("button", { type: "button", class: "btn small ghost", onclick: (e) => copy(t.title.suggestion, e.target) }, "Başlığı kopyala")),
    ),
    t.title.issues.length ? h("ul", {}, t.title.issues.map((i) => h("li", {}, i.text))) : null,
    t.present.length ? h("p", { class: "small" }, h("b", {}, "Açıklamada olanlar: "), t.present.map((p) => p.label).join(", "), ".") : null,
    all
      ? h("div", { class: "copybox" },
          h("b", {}, "Açıklamaya eklenecek cümleler"),
          h("p", { class: "small muted" }, "Boşlukları kendi bilgilerinle doldur. Doğru olmayan cümleyi ekleme."),
          area,
          h("div", {}, h("button", { type: "button", class: "btn small ghost", onclick: (e) => copy(area.value, e.target) }, "Cümleleri kopyala")))
      : h("p", {}, "Alıcının soracağı temel bilgilerin hepsi açıklamada var."),
  );
}

// ---------- Örnek ilan ----------
function sample() {
  state.draft = {
    ...EMPTY,
    model: "BMW 320i M Sport",
    year: "2021",
    km: "48.000",
    price: "3.390.000",
    title: "SAHİBİNDEN HATASIZ 2021 BMW 320İ M SPORT!!",
    description:
      "Araç hatasızdır, kazasızdır.\nSadece sol ön kapıda park sırasında oluşan çizik nedeniyle boya vardır.\nBakımları yetkili serviste yapıldı.\nCiddi alıcılar arasın, detaylar telefonda.",
    agirHasar: "Hayır",
    tramer: { durum: "var", tutar: "8.500" },
    parts: { "Sol Ön Kapı": "boyali" },
  };
  const base = [3250, 3300, 3150, 3420, 3380, 3200, 3290, 3500, 3120, 3350, 3275, 3460, 3180, 3330, 2950, 3600, 3240, 3310, 3400, 3220];
  const titles = [
    "2021 BMW 320i M Sport boyasız tramersiz", "BMW 320i M Sport 2021 2 parça boyalı", "2020 320i Luxury Line servis bakımlı",
    "2021 BMW 320i M SPORT HATASIZ", "BMW 320i M Sport 2022 cam tavan", "2021 320i Sport Line kaput değişen",
    "Galeriden 2021 BMW 320i M Sport", "2022 BMW 320i M Sport boyasız değişensiz", "2020 BMW 320i First Edition",
    "2021 BMW 320i M Sport 12.000 TL tramerli", "BMW 320i 2021 M Sport", "2022 320i M Sport hatasız boyasız",
    "2020 BMW 320i Luxury 1 parça lokal boya", "2021 BMW 320i M Sport kazasız", "ACİL 2021 320i M SPORT",
    "2022 BMW 320i M Sport Pro", "2021 BMW 320i M Sport 3 parça boyalı", "2021 BMW 320i M Sport bakımlı", "2022 BMW 320i M Sport ekspertizli",
    "2021 BMW 320i Edition M",
  ];
  const tRead = (t) => {
    const s = t.toLocaleLowerCase("tr");
    const hasar = /değişen\b(?!siz)/.test(s) ? "degisen" : /boyalı|lokal boya/.test(s) ? "boya" : /hatasız|boyasız|kazasız|değişensiz/.test(s) ? "temiz" : "belirtilmemis";
    const tramer = /tramersiz/.test(s) ? "tramersiz" : /tramer/.test(s) ? "tramerli" : "belirtilmemis";
    return { hasar, tramer };
  };
  state.competitors = {
    source: "ornek",
    title: "örnek BMW 320i araması",
    rows: base.map((p, i) => ({
      ilanNo: String(1500000000 + i),
      title: titles[i],
      year: titles[i].match(/20\d\d/)?.[0] || "2021",
      km: new Intl.NumberFormat("tr-TR").format(30000 + ((i * 7919) % 70000)),
      price: `${new Intl.NumberFormat("tr-TR").format(p * 1000)} TL`,
      priceNum: p * 1000,
      t: tRead(titles[i]),
    })),
  };
  store.set(DRAFT_KEY, state.draft);
  store.set(COMP_KEY, state.competitors);
  fillForm();
  renderCompetitors();
  $("imported").replaceChildren(h("div", { class: "notice info" }, "Örnek ilan ve 20 örnek emsal yüklendi. Kendi fotoğraflarını ekleyip kontrol edebilirsin."));
}

function reset() {
  state.draft = { ...EMPTY };
  state.photos = [];
  state.competitors = null;
  state.report = null;
  store.del(DRAFT_KEY);
  store.del(COMP_KEY);
  fillForm();
  renderThumbs();
  renderCompetitors();
  $("imported").replaceChildren();
  setReport(h("p", { class: "hint" }, "Kontrolden sonra ilan puanın, alıcının göreceği sorunlar ve etkisine göre sıralı yapılacaklar burada çıkar."));
}

// ---------- Başlat ----------
async function health() {
  try {
    const r = await fetch("/api/health");
    state.health = await r.json();
  } catch {
    state.health = { text: null, photo: false };
  }
  const out = [];
  if (!state.health.text) out.push(h("div", { class: "notice err" }, "Sunucuda model anahtarı ayarlı değil; kontrol şu an çalışmaz. (Yönetici: Vercel'de JEV_API_KEY ya da GEMINI_API_KEY ekle.)"));
  else if (!state.health.photo) out.push(h("div", { class: "notice warn" }, "Fotoğraf koçu kapalı (GEMINI_API_KEY ayarlı değil). Diğer kontroller çalışır."));
  $("health").replaceChildren(...out);
}

importFromHash();
$("legend").innerHTML = legendHTML();
fillForm();
bindForm();
bindPhotos();
renderCompetitors();
$("form").addEventListener("submit", analyze);
$("sampleBtn").addEventListener("click", sample);
$("resetBtn").addEventListener("click", reset);
health();
