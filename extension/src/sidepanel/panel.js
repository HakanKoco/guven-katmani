import { getSettings, PROVIDERS } from "../shared/config.js";
import {
  getTabState, tabKey, getMyList, setMyList, updateMyListItem, getTitleCache, getDetailResults, getCriteria, saveCriteria, titleKey,
} from "../shared/storage.js";
import { QUESTION_LABELS, CLAIMS, DAMAGE } from "../background/questions.js";
import { classifyRow, rankItems, DEFAULT_CRITERIA } from "../background/classify.js";
import { coachUrl, competitorsPayload, listingPayload } from "../shared/bridge.js";

const app = document.getElementById("app");
const tabsEl = document.getElementById("tabs");
const params = new URLSearchParams(location.search);
const fixedTab = params.has("tab") ? Number(params.get("tab")) : null; // test ve hata ayıklama için

let tabId = null;
let settings = null;
let userView = params.get("view") || null; // kullanıcı bir sekmeye tıkladıysa ona sadık kal
let quickMode = params.get("quick") === "1";
const history = []; // hızlı kararda geri alma

// ---------- Güvenli DOM üretici: sayfadan gelen metin asla innerHTML'e girmez ----------
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const SEV = { yuksek: "Yüksek", orta: "Orta", dusuk: "Düşük" };
const DOT = { yesil: "Temiz", kirmizi: "Riskli", gri: "Bilgi yok", bekliyor: "İnceleniyor" };

async function activeTabId() {
  if (fixedTab != null) return fixedTab;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab ? tab.id : null;
}

function openUrl(url, newTab = false) {
  if (newTab || fixedTab != null) chrome.tabs.create({ url });
  else chrome.tabs.update(tabId, { url });
}

function empty(icon, title, text, ...actions) {
  return h("section", { class: "card empty" },
    h("div", { class: "icon", "aria-hidden": "true" }, icon),
    h("h2", {}, title),
    text && h("p", { class: "muted" }, text),
    actions.length > 0 && h("div", { class: "row", style: "justify-content:center" }, ...actions),
  );
}

const meta = (item) => [item.price, item.year, item.km && `${item.km} km`, item.location].filter(Boolean).join(" · ");

// =====================================================================
// Kriterler (Güven Katmanı'nın "kullanıcının kriterleri")
// =====================================================================
let criteriaOpen = false; // yeniden çizimde açık/kapalı durumu korunsun
function criteriaCard(criteria, { open = false } = {}) {
  const toggle = (key, label, hint) =>
    h("label", { class: "toggle" },
      h("input", {
        type: "checkbox",
        checked: criteria[key] ? true : null,
        onchange: async (e) => { await saveCriteria({ ...criteria, [key]: e.target.checked }); },
      }),
      h("span", {}, h("b", {}, label), hint && h("small", { class: "muted" }, hint)),
    );
  const summary = [
    criteria.boyaKabul ? "boya olabilir" : "boyasız",
    criteria.degisenKabul ? "değişen olabilir" : "değişensiz",
    criteria.tramerKabul ? "tramer olabilir" : "tramersiz",
  ].join(" · ");
  return h("details", { class: "card criteria", open: open || criteriaOpen || null, ontoggle: (e) => { criteriaOpen = e.target.open; } },
    h("summary", {}, "Kriterlerim ", h("span", { class: "small muted" }, summary)),
    h("p", { class: "small muted" }, "İşaretlediğin durumlar kırmızı sayılmaz. Ağır hasar ve tutarsızlık her zaman kırmızıdır."),
    toggle("boyaKabul", "Boya kabul ederim", "lokal boya dahil"),
    toggle("degisenKabul", "Değişen parça kabul ederim"),
    toggle("tramerKabul", "Tramer kaydı kabul ederim"),
    toggle("soluklastir", "Kırmızı satırları sayfada soluklaştır"),
  );
}

// =====================================================================
// 1) BU İLAN
// =====================================================================
// --- İlan Koçu köprüsü (satıcı tarafı) ---
function openCoach(kind, payload) {
  chrome.tabs.create({ url: coachUrl(settings?.webAppUrl, kind, payload) });
}

function listingCard(listing, inList) {
  const row = { ilanNo: listing.ilanNo, title: listing.title, url: listing.url, price: listing.price, year: listing.fields?.yil, km: listing.fields?.km };
  return h("section", { class: "card listing" },
    h("h2", {}, listing.title || "Başlık okunamadı"),
    h("div", { class: "meta small muted" },
      listing.price && h("span", {}, listing.price),
      listing.fields?.yil && h("span", {}, listing.fields.yil),
      listing.fields?.km && h("span", {}, `${listing.fields.km} km`),
      listing.ilanNo && h("span", {}, `İlan no ${listing.ilanNo}`),
    ),
    listing.ilanNo && h("div", { class: "row", style: "margin-top:8px" },
      h("button", {
        class: inList ? "" : "primary small-btn",
        onclick: () => chrome.runtime.sendMessage({ type: "TOGGLE_LIST", row, tabId }),
      }, inList ? "✓ Listemde · çıkar" : "+ Listeme ekle"),
      h("button", {
        class: "link small",
        title: "Bu ilan senin ilanınsa: bilgilerini İlan Koçu'na aktar, yayınlamadan önce düzelt",
        onclick: () => openCoach("ilan", listingPayload(listing)),
      }, "Benim ilanım: İlan Koçu'nda düzelt"),
    ),
  );
}

function analyzeButton(label = "Analiz et", force = false) {
  return h("button", {
    class: "primary",
    onclick: async (e) => {
      e.target.disabled = true;
      await chrome.runtime.sendMessage({ type: "ANALYZE", tabId, force });
    },
  }, label);
}

const settingsButton = () => h("button", { class: "primary", onclick: () => chrome.runtime.openOptionsPage() }, "Ayarlar'ı aç");

function alertInline(msg) {
  const n = h("div", { class: "notice err small", role: "status" }, msg);
  app.prepend(n);
  setTimeout(() => n.remove(), 4000);
}

function evidenceItem(ev) {
  const where = ev.index ? `${ev.index}. cümle` : null;
  const canHighlight = settings.highlightInPage && ev.text && ev.index;
  return h("li", {},
    h("div", { class: "lbl" },
      h("span", {}, ev.label, where ? ` · ${where}` : ""),
      canHighlight && h("button", {
        class: "link small",
        onclick: async () => {
          try {
            const r = await chrome.tabs.sendMessage(tabId, { type: "HIGHLIGHT", text: ev.text });
            if (r && !r.ok) alertInline(r.error);
          } catch { alertInline("İlan sekmesine ulaşılamadı. Sayfayı yenile."); }
        },
      }, "Sayfada göster"),
    ),
    ev.text ? h("q", {}, ev.text) : h("span", { class: "small muted" }, "Cümle belirlenemedi"),
  );
}

function findingCard(f) {
  const copyBtn = h("button", {
    onclick: async (e) => {
      try {
        await navigator.clipboard.writeText(f.ask);
        e.target.textContent = "Kopyalandı";
        setTimeout(() => (e.target.textContent = "Kopyala"), 1500);
      } catch { e.target.textContent = "Kopyalanamadı"; }
    },
  }, "Kopyala");
  return h("article", { class: `card finding sev-${f.severity}` },
    h("span", { class: `pill ${f.severity}` }, SEV[f.severity]),
    h("h4", {}, f.title),
    f.detail && h("p", { class: "small muted" }, f.detail),
    f.evidence.length > 0 && h("ul", { class: "evidence" }, f.evidence.map(evidenceItem)),
    h("div", { class: "ask" }, h("div", {}, h("b", {}, "Satıcıya sor"), f.ask), copyBtn),
  );
}

function fmtAnswer(key, a) {
  if (!a) return "—";
  if (a.type === "noul") return `%${Math.round(a.p * 100)} evet`;
  let v = a.value;
  if (key.endsWith("_iddia") && CLAIMS[v]) v = CLAIMS[v].label;
  else if (key === "aciklama_hasar" && DAMAGE[v]) v = DAMAGE[v].label;
  else if (key.endsWith("_cumlesi")) v = /^c(\d+)$/.test(v) ? `${v.slice(1)}. cümle` : "hiçbiri";
  const conf = a.confidence != null ? ` · %${Math.round(a.confidence * 100)}` : "";
  return `${v}${conf}`;
}

function resultView(state, inList) {
  const { listing, result, answers, meta: m } = state;
  const parts = [listingCard(listing, inList)];
  parts.push(h("section", { class: `card score v-${result.verdict.key}` },
    h("div", { class: "num" }, result.score, h("small", {}, "/100")),
    h("div", { class: "verdict" }, result.verdict.label),
    h("div", { class: "meter", role: "img", "aria-label": `Güven puanı ${result.score}/100` }, h("span", { style: `width:${result.score}%` })),
  ));
  if (result.findings.length) {
    parts.push(h("h3", { class: "section" }, `Bulgular (${result.findings.length})`));
    result.findings.forEach((f) => parts.push(findingCard(f)));
  } else {
    parts.push(h("section", { class: "card" },
      h("b", {}, "Başlık, açıklama ve şema birbiriyle uyumlu görünüyor."),
      h("p", { class: "small muted", style: "margin:6px 0 0" }, "Yine de ekspertiz ve tramer sorgusu yaptırmadan karar verme.")));
  }
  if (result.uncertain.length) {
    parts.push(h("details", { class: "card" },
      h("summary", {}, `Jev'in emin olamadıkları (${result.uncertain.length})`),
      h("p", { class: "small muted" }, "Bu cevapların güveni eşiğin altında kaldığı için bulgu sayılmadı."),
      h("ul", { class: "plain small" }, result.uncertain.map((u) =>
        h("li", {}, `${u.label}: ${u.value}${u.confidence != null ? ` (%${Math.round(u.confidence * 100)})` : ""}`))),
    ));
  }
  if (result.notes.length) parts.push(h("div", { class: "notice info small" }, h("ul", { class: "plain" }, result.notes.map((n) => h("li", {}, n)))));
  const rd = result.reading;
  parts.push(h("details", { class: "card" },
    h("summary", {}, "Jev ne okudu?"),
    h("table", { class: "raw" },
      Object.entries(answers || {}).map(([k, a]) => h("tr", {}, h("td", {}, QUESTION_LABELS[k] || k), h("td", {}, fmtAnswer(k, a)))),
      h("tr", {}, h("td", {}, "Şema (eklentinin okuduğu)"), h("td", {}, rd.schema || "okunamadı")),
      h("tr", {}, h("td", {}, "Ağır Hasar Kayıtlı"), h("td", {}, rd.agirHasar || "okunamadı")),
    ),
    m && h("p", { class: "small muted", style: "margin:8px 0 0" },
      `${PROVIDERS[m.provider]?.label || m.provider} · ${m.model || ""}` +
      (m.cached ? " · önbellekten" : ` · ${m.ms} ms`) +
      (m.usage?.input_tokens ? ` · ${m.usage.input_tokens} girdi token` : "")),
  ));
  parts.push(h("div", { class: "row" }, analyzeButton("Yeniden analiz et", true)));
  return parts;
}

function diagnosticsView(listing) {
  const d = listing.diagnostics || { found: {}, missing: [] };
  return h("details", { class: "card", open: true },
    h("summary", {}, "Okuyucu ne buldu?"),
    h("ul", { class: "plain small" },
      Object.entries(d.found).map(([k, sel]) => h("li", {}, `✓ ${k} (${sel})`)),
      d.missing.map((m) => h("li", {}, `✗ ${m}`)),
    ),
  );
}

function ilanView(state, myList) {
  if (!state || state.kind === "list" || state.status === "loading" && !state.listing) {
    if (state?.status === "loading") return [empty("⏳", "Sayfa yükleniyor…", null)];
    return [empty("🚗", "Bir araba ilanı aç", "Bir ilan açtığında eklenti başlığı, açıklamayı ve boya-değişen şemasını karşılaştırıp tutarsızlıkları burada gösterir.")];
  }
  const inList = Boolean(state.listing && myList[state.listing.ilanNo]);
  switch (state.status) {
    case "parse_failed":
      return [empty("⚠️", "Bu sayfadan ilan okunamadı", "Sahibinden sayfa yapısını değiştirmiş olabilir. Aşağıdaki listeyi geliştiriciye ilet."), diagnosticsView(state.listing)];
    case "needs_key":
      return [listingCard(state.listing, inList), empty("🔑", "API anahtarı gerekli", "Analiz için Ayarlar'dan Jev sağlayıcını seçip anahtarını gir.", settingsButton(), analyzeButton("Tekrar dene"))];
    case "parsed":
      return [listingCard(state.listing, inList), empty("🔍", "Analize hazır", "Otomatik analiz kapalı.", analyzeButton())];
    case "analyzing":
      return [listingCard(state.listing, inList), h("section", { class: "card row" }, h("div", { class: "spinner", "aria-hidden": "true" }), "Jev ilanı okuyor…")];
    case "error":
      return [listingCard(state.listing, inList), h("div", { class: "notice err" }, state.error), h("div", { class: "row" }, analyzeButton("Yeniden dene", true), h("button", { onclick: () => chrome.runtime.openOptionsPage() }, "Ayarlar"))];
    case "done":
      return state.result ? resultView(state, inList) : [];
    default:
      return [empty("🚗", "Bir araba ilanı aç", null)];
  }
}

// =====================================================================
// 2) BU SAYFA (arama sonuç listesi)
// =====================================================================
function rowItem(row, st, { showPlus = true } = {}) {
  const reason = (st.reasons || []).find((r) => r.kind === "red") || (st.reasons || []).find((r) => r.kind === "green");
  return h("li", { class: `ritem s-${st.status}` },
    h("span", { class: "dot", title: DOT[st.status] }),
    h("div", { class: "rbody" },
      h("a", { href: row.url, class: "rtitle", onclick: (e) => { e.preventDefault(); openUrl(row.url); } }, row.title),
      h("div", { class: "small muted" }, meta(row)),
      reason && h("div", { class: `small reason ${reason.kind}` }, reason.text),
    ),
    st.score != null && h("span", { class: "score-pill", title: "Güven puanı" }, st.score),
    showPlus && h("button", {
      class: `plus ${st.inList ? "on" : ""}`,
      title: st.inList ? "Listemden çıkar" : "Listeme ekle",
      "aria-label": st.inList ? "Listemden çıkar" : "Listeme ekle",
      onclick: () => chrome.runtime.sendMessage({ type: "TOGGLE_LIST", row, tabId }),
    }, st.inList ? "✓" : "+"),
  );
}

function sayfaView(state, criteria, myList = {}) {
  if (!state || state.kind !== "list") {
    return [criteriaCard(criteria, { open: true }), empty("📋", "Bir arama sonuç listesi aç", "Sahibinden'de araç aradığında eklenti listedeki ilanları kriterlerine göre yeşil, kırmızı ya da gri işaretler.")];
  }
  const statuses = state.statuses || {};
  const count = { yesil: 0, kirmizi: 0, gri: 0, bekliyor: 0 };
  Object.values(statuses).forEach((s) => (count[s.status] = (count[s.status] || 0) + 1));
  const parts = [criteriaCard(criteria)];

  const prog = state.progress || { done: 0, total: 0 };
  parts.push(h("section", { class: "card" },
    h("div", { class: "counts" },
      h("div", { class: "c yesil" }, h("b", {}, count.yesil), h("span", {}, "temiz")),
      h("div", { class: "c kirmizi" }, h("b", {}, count.kirmizi), h("span", {}, "riskli")),
      h("div", { class: "c gri" }, h("b", {}, count.gri + count.bekliyor), h("span", {}, "bilgi yok")),
    ),
    state.status === "classifying" && h("div", { class: "progress" },
      h("div", { class: "meter" }, h("span", { style: `width:${prog.total ? Math.round((prog.done / prog.total) * 100) : 0}%` })),
      h("span", { class: "small muted" }, `Jev başlıkları okuyor… ${prog.done}/${prog.total}`)),
    state.status === "needs_key" && h("div", { class: "notice info small" }, "Başlıkları sınıflandırmak için API anahtarı gerekli. ", h("button", { class: "link", onclick: () => chrome.runtime.openOptionsPage() }, "Ayarlar")),
    state.status === "error" && h("div", { class: "notice err small" }, state.error || "Bir hata oluştu.", " ",
      h("button", { class: "link", onclick: () => chrome.runtime.sendMessage({ type: "RECLASSIFY_LIST", tabId }) }, "Yeniden dene")),
    h("p", { class: "small muted", style: "margin:8px 0 0" }, "Renk yalnızca başlığa göredir. Bir ilanı açtığında açıklama ve şema da incelenir, rengi buna göre güncellenir."),
  ));

  parts.push(h("section", { class: "card seller" },
    h("b", {}, "Aracını satıyor musun?"),
    h("p", { class: "small muted", style: "margin:4px 0 8px" }, `Bu sayfadaki ${state.rows.length} ilanı emsal olarak İlan Koçu'na gönder; fiyatının nerede durduğunu ve liste sıranı gör.`),
    h("button", {
      onclick: async () => {
        const cache = await getTitleCache();
        openCoach("rakipler", competitorsPayload(state, cache, titleKey));
      },
    }, "Emsal olarak İlan Koçu'na gönder"),
  ));

  const rows = state.rows
    .map((r) => ({ row: r, st: { ...(statuses[r.ilanNo] || { status: "bekliyor", reasons: [] }), inList: Boolean(myList[r.ilanNo]) } }))
    .filter((x) => x.st.status !== "bekliyor")
    .sort((a, b) => (b.st.score ?? 0) - (a.st.score ?? 0));
  if (rows.length) {
    parts.push(h("h3", { class: "section" }, "Bu sayfada güvene göre sıralı"));
    parts.push(h("ul", { class: "rlist card" }, rows.map(({ row, st }) => rowItem(row, st))));
  }
  return parts;
}

// =====================================================================
// 3) LİSTEM + HIZLI KARAR
// =====================================================================
async function buildMyItems(criteria) {
  const [myList, cache, details] = await Promise.all([getMyList(), getTitleCache(), getDetailResults()]);
  const items = Object.values(myList).map((it) => {
    const cls = classifyRow({
      row: it,
      titleAnswers: cache[titleKey(it)]?.answers,
      detail: details[it.ilanNo]?.result || null,
      peer: it.peer,
      criteria,
    });
    return { ...it, cls };
  });
  return rankItems(items);
}

function decisionBadge(d) {
  if (d === "ilgileniyorum") return h("span", { class: "dec yes" }, "✓ İlgileniyorum");
  if (d === "gecildi") return h("span", { class: "dec no" }, "Geçildi");
  return null;
}

function myItem(it, i) {
  const top = it.cls.reasons.find((r) => r.kind === "red") || it.cls.reasons.find((r) => r.kind === "green");
  return h("li", { class: `ritem s-${it.cls.status}` },
    h("span", { class: "rank" }, i + 1),
    h("div", { class: "rbody" },
      h("a", { href: it.url, class: "rtitle", onclick: (e) => { e.preventDefault(); openUrl(it.url); } }, it.title),
      h("div", { class: "small muted" }, meta(it)),
      h("div", { class: "small" },
        h("span", { class: `tag ${it.cls.status}` }, it.cls.label),
        " ", it.cls.verified ? h("span", { class: "muted" }, "ayrıntılı incelendi") : h("span", { class: "muted" }, "yalnızca başlık"),
        " ", decisionBadge(it.decision)),
      top && h("div", { class: `small reason ${top.kind}` }, top.text),
    ),
    h("span", { class: "score-pill" }, it.cls.score),
    h("button", { class: "ghost x", title: "Listemden çıkar", "aria-label": "Listemden çıkar", onclick: () => chrome.runtime.sendMessage({ type: "TOGGLE_LIST", row: it }) }, "×"),
  );
}

async function listemView(criteria) {
  const items = await buildMyItems(criteria);
  if (!items.length) {
    return [criteriaCard(criteria), empty("➕", "Listen boş", "Arama sonuçlarında beğendiğin ilanların yanındaki + butonuna bas. Burada güvene göre sıralanır, sonra Hızlı karar ile tek tek elersin.")];
  }
  const unverified = items.filter((i) => !i.cls.verified).length;
  return [
    criteriaCard(criteria),
    h("section", { class: "card row between" },
      h("div", {}, h("b", {}, `${items.length} ilan`), h("div", { class: "small muted" }, "Güven puanına göre sıralı")),
      h("button", { class: "primary", onclick: () => { quickMode = true; render(); } }, "⚡ Hızlı karar"),
    ),
    unverified > 0 && h("div", { class: "notice info small" }, `${unverified} ilan yalnızca başlığa göre puanlandı. Açtığında açıklama ve şema da incelenir, sıra kendiliğinden güncellenir.`),
    h("ul", { class: "rlist card" }, items.map(myItem)),
    h("div", { class: "row" },
      h("button", { class: "link small", onclick: async () => {
        const ml = await getMyList();
        Object.values(ml).forEach((x) => (x.decision = null));
        await setMyList(ml);
      } }, "Kararları sıfırla"),
      h("button", { class: "link small", onclick: async () => { if (confirmInline()) await setMyList({}); } }, "Listeyi temizle"),
    ),
  ];
}

let clearArmed = false;
function confirmInline() {
  // Tarayıcı diyaloğu yerine iki kez tıklama: ilk tıklama uyarır, ikincisi temizler.
  if (clearArmed) { clearArmed = false; return true; }
  clearArmed = true;
  alertInline("Listeyi temizlemek için bir kez daha bas.");
  setTimeout(() => (clearArmed = false), 4000);
  return false;
}

async function decide(ilanNo, decision) {
  history.push(ilanNo);
  await updateMyListItem(ilanNo, { decision });
}

async function undo() {
  const last = history.pop();
  if (last) await updateMyListItem(last, { decision: null });
}

async function quickView(criteria) {
  const items = await buildMyItems(criteria);
  const queue = items.filter((i) => !i.decision);
  const decided = items.length - queue.length;
  const exit = h("button", { class: "link small", onclick: () => { quickMode = false; render(); } }, "Listeye dön");

  if (!items.length) { quickMode = false; return listemView(criteria); }

  if (!queue.length) {
    const short = items.filter((i) => i.decision === "ilgileniyorum");
    return [
      h("section", { class: "card empty" },
        h("div", { class: "icon", "aria-hidden": "true" }, "🏁"),
        h("h2", {}, short.length ? `Kısa listen: ${short.length} ilan` : "Hiçbirini seçmedin"),
        h("p", { class: "muted" }, short.length ? "En güvenilirden başlayarak sıralı. Ekspertiz için ilk sıradakinden başla." : "Kriterlerini gevşetip ya da listeye yeni ilan ekleyip tekrar dene."),
        h("div", { class: "row", style: "justify-content:center" },
          history.length > 0 && h("button", { onclick: undo }, "↶ Geri al"),
          h("button", { onclick: async () => { const ml = await getMyList(); Object.values(ml).forEach((x) => (x.decision = null)); await setMyList(ml); history.length = 0; } }, "Baştan başla"),
          exit),
      ),
      short.length > 0 && h("ul", { class: "rlist card" }, short.map(myItem)),
    ];
  }

  const it = queue[0];
  const reasons = it.cls.reasons.filter((r) => r.kind !== "info").slice(0, 4);
  return [
    h("div", { class: "row between small muted" }, h("span", {}, `${decided + 1} / ${items.length}`), exit),
    h("article", { class: `card quick q-${it.cls.status}`, "aria-live": "polite" },
      h("div", { class: "qband" },
        h("span", { class: "qlabel" }, it.cls.label),
        h("span", { class: "qscore" }, it.cls.score, h("small", {}, "/100"))),
      it.thumb && h("img", { class: "qthumb", src: it.thumb, alt: "" }),
      h("h2", { class: "qtitle" }, it.title),
      h("div", { class: "muted" }, meta(it)),
      h("ul", { class: "qreasons" }, reasons.map((r) => h("li", { class: r.kind }, (r.kind === "red" ? "✗ " : "✓ ") + r.text))),
      h("div", { class: "small muted" }, it.cls.verified ? "Açıklama ve şema da incelendi." : "Yalnızca başlığa göre. Emin olmak için ilanı aç."),
      h("button", { class: "link small", onclick: () => openUrl(it.url, true) }, "İlanı yeni sekmede aç"),
    ),
    h("div", { class: "qactions" },
      h("button", { class: "qbtn no", onclick: () => decide(it.ilanNo, "gecildi") }, "← Geç"),
      h("button", { class: "qbtn yes", onclick: () => decide(it.ilanNo, "ilgileniyorum") }, "İlgilenirim →"),
    ),
    h("div", { class: "row between small muted" },
      h("span", {}, "Klavye: ← geç · → ilgilenirim · Z geri al"),
      history.length > 0 && h("button", { class: "link small", onclick: undo }, "↶ Geri al")),
  ];
}

document.addEventListener("keydown", async (e) => {
  if (!quickMode || e.target.closest?.("input, textarea")) return;
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key.toLowerCase() !== "z") return;
  e.preventDefault();
  if (e.key.toLowerCase() === "z") return undo();
  const items = await buildMyItems(await getCriteria(DEFAULT_CRITERIA));
  const next = items.find((i) => !i.decision);
  if (next) await decide(next.ilanNo, e.key === "ArrowRight" ? "ilgileniyorum" : "gecildi");
});

// =====================================================================
// Sekmeler ve çizim
// =====================================================================
function autoView(state) {
  if (state?.kind === "list") return "sayfa";
  if (state?.listing || state?.kind === "ilan") return "ilan";
  return "listem";
}

function renderTabs(view, myCount) {
  const tab = (key, label) =>
    h("button", {
      class: `tab ${view === key ? "on" : ""}`,
      role: "tab",
      "aria-selected": view === key ? "true" : "false",
      onclick: () => { userView = key; if (key !== "listem") quickMode = false; render(); },
    }, label);
  tabsEl.replaceChildren(tab("ilan", "Bu ilan"), tab("sayfa", "Bu sayfa"), tab("listem", `Listem${myCount ? ` (${myCount})` : ""}`));
}

let rendering = false;
let again = false;
async function render() {
  if (rendering) { again = true; return; }
  rendering = true;
  try {
    tabId = await activeTabId();
    settings = await getSettings();
    const [state, criteria, myList] = await Promise.all([tabId != null ? getTabState(tabId) : null, getCriteria(DEFAULT_CRITERIA), getMyList()]);
    const view = quickMode ? "listem" : userView || autoView(state);
    renderTabs(view, Object.keys(myList).length);
    let parts;
    if (view === "ilan") parts = ilanView(state, myList);
    else if (view === "sayfa") parts = sayfaView(state, criteria, myList);
    else parts = quickMode ? await quickView(criteria) : await listemView(criteria);
    app.replaceChildren(...parts.filter(Boolean));
  } finally {
    rendering = false;
    if (again) { again = false; render(); }
  }
}

document.getElementById("openSettings").addEventListener("click", () => chrome.runtime.openOptionsPage());

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "session" && tabId != null && changes[tabKey(tabId)]) render();
  if (area === "local" && (changes.settings || changes.criteria || changes.myList || changes.results || changes.titleCache)) render();
});
if (fixedTab == null) {
  chrome.tabs.onActivated.addListener(() => { if (!quickMode) userView = null; render(); });
  chrome.tabs.onUpdated.addListener((id, info) => { if (id === tabId && info.status === "complete") { if (!quickMode) userView = null; render(); } });
}

render();
