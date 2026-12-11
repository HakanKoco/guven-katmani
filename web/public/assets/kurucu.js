// Sayfa Kurucu istemcisi: içerik → /api/compose (Jev bileşen seçer) → HyperUI bileşenleri doldurulur → önizleme ve indirme.
import { PRESETS } from "/shared/kurucu/presets.js";
import { validateContent, SECTION_LABEL, ContentError } from "/shared/kurucu/content.js";
import { byId } from "/shared/kurucu/catalog.js";
import { buildPage } from "/shared/kurucu/render.js";

const $ = (id) => document.getElementById(id);
const KEY = "gk-kurucu-v1";

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

const state = { preset: "guven", content: null, picks: null, provider: null, model: null, uyari: null, html: "", css: null, busy: false };

// ---------- içerik düzenleyici ----------
function loadPreset(key) {
  state.preset = key;
  $("json").value = JSON.stringify(PRESETS[key].icerik, null, 2);
  $("json-err").replaceChildren();
  save();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ preset: state.preset, json: $("json").value })); } catch { /* özel mod */ }
}
function restore() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    if (s?.json) { state.preset = s.preset || ""; $("json").value = s.json; return true; }
  } catch { /* yok */ }
  return false;
}
function renderPresets() {
  $("presets").replaceChildren(...Object.entries(PRESETS).map(([k, p]) =>
    h("label", {}, h("input", { type: "radio", name: "preset", value: k, checked: state.preset === k ? true : null, onchange: () => { loadPreset(k); build(); } }), h("span", {}, p.ad))));
}

function readContent() {
  $("json-err").replaceChildren();
  let raw;
  try {
    raw = JSON.parse($("json").value);
  } catch (e) {
    $("json-err").replaceChildren(h("div", { class: "notice err" }, `JSON okunamadı: ${e.message}`));
    return null;
  }
  try {
    return validateContent(raw);
  } catch (e) {
    if (e instanceof ContentError) {
      $("json-err").replaceChildren(h("div", { class: "notice err" }, e.message));
      return null;
    }
    throw e;
  }
}

// ---------- sunucu ----------
async function compose(content) {
  const res = await fetch("/api/compose", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content }) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Sunucu hatası (HTTP ${res.status}).`);
  return json;
}
async function hyperCss() {
  if (!state.css) state.css = await fetch("/bilesen/hyperui/hyperui.css").then((r) => r.text());
  return state.css;
}

// ---------- seçimler ----------
const pct = (v) => `%${Math.round(v * 100)}`;
function pickRow(sec, p) {
  const comp = byId[p.id];
  const who = state.provider === "gemini" ? "Gemini (yedek model)" : "Jev";
  const how = p.kaynak === "jev"
    ? `${who} seçti${p.guven != null ? `, güven ${pct(p.guven)}` : ""}`
    : p.kaynak === "elle" ? "Sen seçtin"
    : p.kaynak === "tek" ? "Tek uygun aday"
    : "Kurala göre (Jev cevabı yok ya da güveni düşük)";
  const probs = p.olasiliklar && Object.keys(p.olasiliklar).length > 1
    ? h("ul", { class: "k-probs" }, Object.entries(p.olasiliklar).sort((a, b) => b[1] - a[1]).map(([id, v]) =>
      h("li", { class: id === p.id ? "on" : "" },
        h("span", {}, byId[id]?.ad || id),
        h("span", { class: "k-pbar", role: "img", "aria-label": `${byId[id]?.ad || id}: ${pct(v)}` }, h("i", { style: `width:${Math.round(v * 100)}%` })),
        h("b", {}, pct(v)))))
    : null;
  const select = p.adaylar.length > 1
    ? h("select", { "aria-label": `${SECTION_LABEL[sec]} bileşenini değiştir`, onchange: (e) => { state.picks[sec] = { ...p, id: e.target.value, kaynak: "elle" }; renderPicks(); preview(); } },
      p.adaylar.map((id) => h("option", { value: id, selected: id === p.id ? true : null }, byId[id].ad)))
    : null;
  return h("li", {},
    h("div", { class: "k-row" },
      h("div", {}, h("b", {}, SECTION_LABEL[sec]), h("div", { class: "small muted" }, `${comp.ad} · HyperUI ${comp.kaynak}`)),
      h("span", { class: `pill ${p.kaynak === "jev" ? "ok" : p.kaynak === "kural" ? "warn" : ""}` }, how)),
    probs,
    select && h("div", { class: "k-change" }, select),
    p.elenen?.length > 0 && h("div", { class: "small muted" }, "Elenen: ", p.elenen.map((x) => `${byId[x.id].ad} (${x.neden})`).join(", ")),
  );
}

function renderPicks() {
  if (!state.picks) return;
  const prov = state.provider === "jev" ? `Jev (${state.model || "System One"})` : state.provider === "gemini" ? `Gemini (${state.model})` : "kurallar";
  $("picks").replaceChildren(...[
    state.uyari && h("div", { class: "notice warn" }, state.uyari),
    h("p", { class: "small muted" }, `Seçimleri yapan: ${prov}. Jev her bölüm için yalnızca uygun adaylar arasından seçer; metin yazmaz.`),
    h("ol", { class: "k-picks" }, Object.entries(state.picks).map(([sec, p]) => pickRow(sec, p))),
  ].filter(Boolean));
}

// ---------- önizleme ----------
async function preview() {
  const css = await hyperCss();
  state.html = await buildPage("", state.content, state.picks, css);
  const frame = $("frame");
  frame.srcdoc = state.html;
  $("frameEmpty").hidden = true;
  $("download").disabled = false;
  $("open").disabled = false;
}

function absolutized(html) {
  // İndirilen dosyada site içi görsel ve bağlantılar çalışsın diye mutlak adrese çevir
  const origin = location.origin;
  return html.replace(/(src|href)="\/(?!\/)/g, `$1="${origin}/`);
}

function download() {
  const blob = new Blob([absolutized(state.html)], { type: "text/html;charset=utf-8" });
  const a = h("a", { href: URL.createObjectURL(blob), download: `${(state.content.marka || "sayfa").toLocaleLowerCase("tr").replace(/[^a-z0-9ğüşöçı]+/gi, "-")}-ana-sayfa.html` });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function openTab() {
  const blob = new Blob([absolutized(state.html)], { type: "text/html;charset=utf-8" });
  window.open(URL.createObjectURL(blob), "_blank", "noopener");
}

// ---------- akış ----------
async function build() {
  if (state.busy) return;
  const content = readContent();
  if (!content) return;
  save();
  state.busy = true;
  $("build").disabled = true;
  $("picks").replaceChildren(h("p", {}, h("span", { class: "spinner" }), " Jev içeriği okuyup her bölüm için bileşen seçiyor…"));
  try {
    const r = await compose(content);
    Object.assign(state, { content: r.content, picks: r.picks, provider: r.provider, model: r.model, uyari: r.uyari });
    renderPicks();
    await preview();
  } catch (e) {
    $("picks").replaceChildren(h("div", { class: "notice err" }, e.message));
  } finally {
    state.busy = false;
    $("build").disabled = false;
  }
}

function setDevice(v) {
  $("frameWrap").classList.toggle("mobil", v === "mobil");
}

$("build").addEventListener("click", build);
$("download").addEventListener("click", download);
$("open").addEventListener("click", openTab);
$("json").addEventListener("input", () => { state.preset = ""; renderPresets(); save(); });
document.querySelectorAll('#device input').forEach((i) => i.addEventListener("change", () => setDevice(i.value)));
// Önizleme sabit yükseklikte kalır ve kendi içinde kayar: HyperUI'nin tam ekran giriş bölümleri
// (h-screen) çerçeve yüksekliğine göre boyutlandığı için çerçeveyi içeriğe göre büyütmek döngüye girer.

fetch("/api/health").then((r) => r.json()).then((hl) => {
  if (!hl.text) $("health").replaceChildren(h("div", { class: "notice warn" }, "Sunucuda model anahtarı ayarlı değil; bileşenler kurallara göre seçilecek."));
}).catch(() => {});

if (!restore()) loadPreset("guven");
renderPresets();
build();
