// Taslak ilan simülasyonu: Sahibinden'in ilan verme formundaki alanlarla, yayınlanmayan bir ilan kurulur ve
// son okunan aramadaki ilanların arasında nereye düşeceği hesaplanır. Analiz Satıcı sekmesiyle aynıdır
// (İlan Koçu sunucusu, Jev). Sahibinden'e hiçbir şey gönderilmez; emsaller zaten açılmış arama sayfasından gelir.
import { h } from "../sidepanel/dom.js";
import { getSettings } from "../shared/config.js";
import { runSellerAnalysis, analyzePhoto, getHealth } from "../shared/web/seller/analyze.js";
import { searchUrlFor, vehicleOf, vehicleLabel } from "../shared/web/seller/emsal.js";
import { loadCompetitors } from "../shared/emsal-store.js";
import { reportView } from "../sidepanel/seller.js";
import { fmtTL, parseNumber } from "../shared/web/text.js";
import { SECENEKLER } from "./secenekler.js";
import { FORM_PARCALARI, DURUMLAR, defaultDraft, analysisDraft, simTable, packageOptions } from "./taslak.js";

const $ = (id) => document.getElementById(id);
const MAX_FOTO = 20;
const MAX_KENAR = 1280;
const S = {
  sim: null, // taslak (alanlar Sahibinden formundaki gibi)
  search: null, // son okunan arama (lastSearch)
  photos: [], // { id, name, dataUrl, status, analysis }
  report: null,
  reportKey: null,
  running: false,
  progress: "",
  error: null,
};
const tramerFromText = (t) => globalThis.IlanFormu?.tramerFromText(t) || { durum: "bilinmiyor", tutar: "" };
const keyOf = () => JSON.stringify([S.sim, S.photos.map((p) => p.id)]);
const draftNow = () => analysisDraft(S.sim, tramerFromText);

let saveTimer = null;
function changed() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => chrome.storage.local.set({ simDraft: S.sim }), 300);
  renderResult();
}

// ---------- Form ----------
function field(id, label, control, { req = true, extra } = {}) {
  return h("div", { class: "field" },
    h("label", { for: id }, label, req && h("span", { class: "req", "aria-hidden": "true" }, "*")),
    control, extra);
}

function textInput(id, key, attrs = {}) {
  return h("input", { id, type: "text", value: S.sim[key] ?? "", ...attrs, oninput: (e) => { S.sim[key] = e.target.value; changed(); } });
}

function select(id, key, options) {
  const el = h("select", { id, onchange: (e) => { S.sim[key] = e.target.value; changed(); } },
    h("option", { value: "" }, "Seçiniz"),
    options.map((o) => h("option", { value: o, selected: S.sim[key] === o ? true : null }, o)));
  return el;
}

function catInput(id, key, label, attrs = {}) {
  return h("input", {
    id, type: "text", "aria-label": label, placeholder: label, value: S.sim.kategori[key] || "", ...attrs,
    oninput: (e) => { S.sim.kategori[key] = e.target.value; changed(); },
  });
}

function damageTable() {
  const allOrig = h("input", {
    type: "checkbox", id: "allOriginalDamage", checked: Object.keys(S.sim.parts).length ? null : true,
    onchange: (e) => {
      if (!e.target.checked) return;
      S.sim.parts = {};
      document.querySelectorAll("table.damage input[value=orijinal]").forEach((r) => (r.checked = true));
      changed();
    },
  });
  const rows = FORM_PARCALARI.map((part, i) => h("tr", {},
    h("td", {}, part),
    DURUMLAR.map(([key, label]) => h("td", {},
      h("input", {
        type: "radio", name: `damagepart-s${i + 1}`, value: key, "aria-label": `${part}: ${label}`,
        checked: (S.sim.parts[part] || "orijinal") === key ? true : null,
        onchange: () => {
          if (key === "orijinal") delete S.sim.parts[part];
          else S.sim.parts[part] = key;
          allOrig.checked = !Object.keys(S.sim.parts).length;
          changed();
        },
      }))),
  ));
  return [
    h("label", { class: "row" }, allOrig, " Aracımın boyanan ya da değişen parçası yok."),
    h("table", { class: "damage" },
      h("thead", {}, h("tr", {}, h("th", {}, "Parça"), DURUMLAR.map(([, label]) => h("th", { scope: "col" }, label)))),
      h("tbody", {}, rows)),
    h("p", { class: "hint" }, "Sahibinden'in formunda tramer alanı yok. Tramer kaydı varsa tutarıyla birlikte açıklamaya yaz; eklenti oradan okur."),
  ];
}

async function kucult(file) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, MAX_KENAR / Math.max(bmp.width, bmp.height));
  const c = new OffscreenCanvas(Math.max(1, Math.round(bmp.width * s)), Math.max(1, Math.round(bmp.height * s)));
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.82 });
  return new Promise((ok, fail) => {
    const fr = new FileReader();
    fr.onload = () => ok(fr.result);
    fr.onerror = fail;
    fr.readAsDataURL(blob);
  });
}

async function addPhotos(files) {
  for (const f of [...(files || [])]) {
    if (S.photos.length >= MAX_FOTO || !f.type.startsWith("image/")) continue;
    try {
      S.photos.push({ id: `${f.name}:${f.size}:${f.lastModified}`, name: f.name, dataUrl: await kucult(f), status: "bekliyor" });
    } catch { /* okunamayan dosya atlanır */ }
  }
  renderThumbs();
  renderResult();
}

function renderThumbs() {
  const box = $("thumbs");
  if (!box) return;
  box.replaceChildren(...S.photos.map((p) => h("figure", {},
    h("img", { src: p.dataUrl, alt: p.name }),
    h("figcaption", {}, p.status === "tamam" ? `${p.score ?? "—"}/100` : p.status === "hata" ? "incelenemedi" : p.name))));
}

function photoSection() {
  const input = h("input", { type: "file", id: "photoInput", accept: "image/*", multiple: true, class: "sr-only", onchange: (e) => addPhotos(e.target.files) });
  const drop = h("div", { class: "drop" },
    h("p", { style: "margin:0 0 8px" }, "Fotoğrafları buraya sürükle ya da"),
    h("button", { type: "button", onclick: () => input.click() }, "Bilgisayardan fotoğraf ekle"), input);
  ["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", (e) => addPhotos(e.dataTransfer.files));
  return [drop, h("div", { id: "thumbs", class: "thumbs" }), h("p", { class: "hint" }, "En fazla 20 fotoğraf. 1024 piksele küçültülüp görsel modele gönderilir; kaydedilmez.")];
}

function renderForm() {
  const k = S.sim.kategori;
  const paketler = packageOptions(S.search?.rows, k.model);
  const counter = h("span", { class: "counter", id: "titleCount" }, `${(S.sim.baslik || "").length}/64`);
  const title = textInput("title", "baslik", { maxlength: 64 });
  title.addEventListener("input", () => (counter.textContent = `${title.value.length}/64`));
  const desc = h("textarea", { id: "description", oninput: (e) => { S.sim.aciklama = e.target.value; changed(); } }, S.sim.aciklama || "");

  $("form").replaceChildren(
    h("div", { class: "intro" },
      h("h1", {}, "Bu aramaya bir ilan koysan nerede durur?"),
      h("p", { class: "muted" }, "Alanlar Sahibinden'in ilan verme formuyla aynı. Değerler bu aramadaki tipik ilandan geldi; kendi aracına göre değiştir ve simüle et. İlan hiçbir yere gönderilmez."),
    ),
    h("section", { class: "fsec" },
      h("h2", {}, "Seçtiğiniz Araca Ait Bilgiler"),
      h("div", { class: "body" },
        h("div", { class: "field" },
          h("label", {}, "Kategori"),
          h("div", { class: "crumbs" },
            h("span", { class: "fixed" }, "Vasıta"), h("span", { class: "sep" }, "›"),
            h("span", { class: "fixed" }, "Otomobil"), h("span", { class: "sep" }, "›"),
            catInput("catMarka", "marka", "Marka"), h("span", { class: "sep" }, "›"),
            catInput("catSeri", "seri", "Seri"), h("span", { class: "sep" }, "›"),
            catInput("catModel", "model", "Model"), h("span", { class: "sep" }, "›"),
            catInput("catPaket", "paket", "Paket", { list: "paketler" }),
            h("datalist", { id: "paketler" }, paketler.map((p) => h("option", { value: p.name }, `${p.name} (${p.count} ilan)`))),
          )),
        h("div", { class: "grid2" },
          field("year", "Yıl", textInput("year", "yil", { inputmode: "numeric", maxlength: 4 })),
        ),
      )),
    h("section", { class: "fsec" },
      h("h2", {}, "İlan Detayları"),
      h("div", { class: "body" },
        field("title", "İlan Başlığı", title, { extra: counter }),
        field("description", "Açıklama", desc),
        h("div", { class: "grid2" },
          field("price", "Fiyat (TL)", textInput("price", "fiyat", { inputmode: "numeric" })),
          field("a4", "KM", textInput("a4", "km", { inputmode: "numeric" })),
          field("a3", "Renk", select("a3", "renk", SECENEKLER.renk)),
          field("a4054", "Servis Garantisi", select("a4054", "servisGarantisi", SECENEKLER.servisGarantisi)),
          field("a116445", "Ağır Hasar Kayıtlı", select("a116445", "agirHasar", SECENEKLER.agirHasar)),
          field("exchange", "Takaslı", select("exchange", "takas", SECENEKLER.takas)),
          field("a9620", "Plaka / Uyruk", select("a9620", "plaka", SECENEKLER.plaka)),
          field("a113987", "Araç Durumu", select("a113987", "aracDurumu", SECENEKLER.aracDurumu), { req: false }),
          field("city", "İl", select("city", "il", SECENEKLER.il)),
          field("town", "İlçe", textInput("town", "ilce")),
        ),
      )),
    h("section", { class: "fsec" },
      h("h2", {}, "Boya, Değişen ve Ekspertiz Bilgisi"),
      h("div", { class: "body" }, damageTable())),
    h("section", { class: "fsec" },
      h("h2", {}, "Fotoğraf"),
      h("div", { class: "body" }, photoSection())),
    h("div", { class: "actions" },
      h("button", { type: "button", class: "primary", id: "simulate", onclick: simulate }, "Simüle et"),
      h("button", { type: "button", class: "ghost", onclick: reset }, "Aramadaki tipik ilana dön"),
    ),
  );
  renderThumbs();
}

function reset() {
  S.sim = defaultDraft(S.search);
  S.report = null;
  chrome.storage.local.set({ simDraft: S.sim });
  renderForm();
  renderResult();
}

// ---------- Simülasyon ----------
async function simulate() {
  if (S.running) return;
  S.running = true;
  S.error = null;
  S.progress = "Taslağın bir alıcının gözüyle okunuyor…";
  renderResult();
  try {
    const base = (await getSettings()).webAppUrl;
    const health = await getHealth(base);
    if (health.offline) throw new Error("İlan Koçu sunucusuna ulaşılamadı. İnternet bağlantını ya da Ayarlar'daki İlan Koçu adresini kontrol et.");
    if (!health.text) throw new Error("İlan Koçu sunucusunda model anahtarı ayarlı değil.");
    if (health.photo) {
      const todo = S.photos.filter((p) => p.status !== "tamam");
      for (const [i, p] of todo.entries()) {
        S.progress = `Fotoğraflar inceleniyor… ${i + 1}/${todo.length}`;
        renderResult();
        try {
          Object.assign(p, { status: "tamam", ...(await analyzePhoto(base, p.dataUrl)) });
        } catch {
          p.status = "hata";
        }
      }
      renderThumbs();
    }
    S.progress = "Taslağın bir alıcının gözüyle okunuyor…";
    renderResult();
    const draft = draftNow();
    const comp = await loadCompetitors(draft);
    const photos = S.photos.map((p) => ({ id: p.id, name: p.name, analysis: p.analysis }));
    const report = await runSellerAnalysis({ base, draft, photos, photoEnabled: health.photo, competitors: comp.rows });
    const failed = S.photos.filter((p) => p.status === "hata").length;
    if (failed) report.errors.push(`${failed} fotoğraf analiz edilemedi.`);
    S.report = report;
    S.reportKey = keyOf();
    S.reportDraft = draft;
  } catch (e) {
    S.error = e.message || String(e);
  } finally {
    S.running = false;
    S.progress = "";
    renderResult();
  }
}

// ---------- Sonuç ----------
const T_LABEL = { temiz: "temiz beyan", boya: "boya beyanı", degisen: "değişen beyanı", agir_hasar: "ağır hasar", belirtilmemis: "bilgi yok" };
const searchName = (s) => (s?.title || "").replace(/\s*(fiyatları|sahibinden|[|-]).*$/i, "").trim() || "son arama";

function emsalCard(comp, draft) {
  const veh = vehicleOf(draft);
  const url = searchUrlFor(veh, draft.year);
  const find = url && h("button", { type: "button", class: "small-btn", onclick: () => chrome.tabs.create({ url, active: false }) }, "Benzer ilanları bul");
  if (comp.search && comp.fit) {
    const total = comp.rows.length;
    return h("div", { class: "notice info small" },
      `Emsal: ${searchName(comp.search)} araması, ${total} ilan. `,
      comp.read < total ? `Jev ${comp.read}/${total} başlığı okudu; sıra başlıklar okundukça netleşir.` : "Bütün başlıklar Jev ile okundu.");
  }
  return h("section", { class: "card small" },
    h("p", { style: "margin:0 0 8px" }, comp.search
      ? `Son okunan arama (${searchName(comp.search)}) bu taslaktaki araçla aynı değil; emsal olarak kullanılmıyor.`
      : "Emsal yok. Sıra ve fiyat konumu için aynı aracın Sahibinden aramasını açman gerekiyor."),
    h("div", { class: "row" },
      find,
      comp.search && h("button", { type: "button", class: "ghost small-btn", onclick: reset }, "Taslağı son aramaya göre kur"),
      find && h("span", { class: "muted" }, vehicleLabel(veh))),
  );
}

function rankCard(r) {
  if (!r.rank?.available) {
    return h("section", { class: "card small" }, "Sıra için aynı araçtan en az 4 emsal ilan ve fiyat gerekir.");
  }
  const rows = simTable(r.rank);
  const tl = (c) => (c.price ? fmtTL(parseNumber(c.price)) : "—");
  return h("section", { class: "card", id: "simRank" },
    h("div", { class: "rankhead" },
      h("span", {}, "Bu aramadaki", h("b", {}, ` ${r.rank.total} `), "ilan arasında tahmini sıran"),
      h("span", { class: "big" }, `${r.rank.before}.`),
      r.rank.after < r.rank.before && h("span", { class: "ok" }, "Önerilerle ", h("b", {}, `${r.rank.after}.`))),
    h("ol", { class: "simrank" }, rows.map((c) => {
      if (c.kind === "taslak") {
        return h("li", { class: "taslak" }, h("span", { class: "pos" }, `${c.pos}.`),
          h("span", { class: "ttl" }, "Senin taslağın", h("small", {}, S.reportDraft?.title || "")),
          h("span", { class: "pr" }, S.reportDraft?.price ? fmtTL(parseNumber(S.reportDraft.price)) : "—"));
      }
      if (c.kind === "oneri") {
        return h("li", { class: "oneri" }, h("span", { class: "pos" }, `${c.pos}.`),
          h("span", { class: "ttl" }, "Önerileri uygularsan", h("small", {}, "dürüst başlık ve emsallere uygun fiyatla")), h("span", { class: "pr" }, ""));
      }
      return h("li", {}, h("span", { class: "pos" }, `${c.pos}.`),
        h("span", { class: "ttl" }, c.title, h("small", {}, [c.year, c.km && `${c.km} km`, c.t ? T_LABEL[c.t.hasar] : "başlık okunmadı"].filter(Boolean).join(" · "))),
        h("span", { class: "pr" }, tl(c)));
    })),
    h("p", { class: "small muted", style: "margin:8px 0 0" },
      "Bu sıra Güven Katmanı'nın alıcıya gösterdiği sıradır: başlığın netliği ve dürüstlüğü ile fiyatın emsallere göre yeri. Sahibinden'in kendi \"Gelişmiş sıralama\"sı (doping, mağaza, ilan tarihi) dışarıdan bilinemez ve hesaba katılmaz."),
  );
}

let renderToken = 0;
async function renderResult() {
  const token = ++renderToken;
  const draft = draftNow();
  const comp = await loadCompetitors(draft);
  if (token !== renderToken) return;
  const out = [emsalCard(comp, draft)];
  if (S.running) out.push(h("section", { class: "card row" }, h("div", { class: "spinner", "aria-hidden": "true" }), S.progress));
  if (S.error) out.push(h("div", { class: "notice err" }, S.error));
  if (S.report) {
    const stale = S.reportKey !== keyOf();
    if (stale && !S.running) out.push(h("div", { class: "stale-note" }, "Taslak değişti; sonucu güncellemek için yeniden simüle et."));
    const box = h("div", { class: stale ? "result-stale" : "", style: "display:flex;flex-direction:column;gap:12px" },
      rankCard(S.report), ...reportView(S.report, { stale, draft: S.reportDraft, hideRank: true }));
    out.push(box);
  } else if (!S.running) {
    out.push(h("section", { class: "card small" },
      h("b", {}, "Simüle et'e bas."),
      " Jev taslağını bir alıcının gözüyle okur; taslak bu aramadaki ilanlarla aynı ölçekte puanlanır ve sıran, puanın, neyi düzeltmen gerektiği çıkar."));
  }
  $("result").replaceChildren(...out.filter(Boolean));
  const btn = $("simulate");
  if (btn) {
    btn.disabled = S.running ? true : false;
    btn.textContent = S.report ? "Yeniden simüle et" : "Simüle et";
  }
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.lastSearch) S.search = changes.lastSearch.newValue || null;
  if (changes.lastSearch || changes.titleCache) renderResult();
});

const { lastSearch, simDraft } = await chrome.storage.local.get(["lastSearch", "simDraft"]);
S.search = lastSearch || null;
S.sim = simDraft && simDraft.kategori && (!lastSearch || simDraft.searchUrl === lastSearch.url) ? simDraft : defaultDraft(lastSearch);
renderForm();
renderResult();
