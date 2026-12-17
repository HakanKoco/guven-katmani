// Uçtan uca test: eklentiyi gerçek Chromium'a yükler, sahibinden.com adresini örnek ilan sayfalarıyla taklit eder,
// sahte Jev sunucusuna bağlanır ve yan paneli açıp sonucu doğrular. Ekran görüntüleri test/out/ klasörüne yazılır.
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import assert from "node:assert/strict";
import { startServer } from "./mock-jev-server.mjs";
import { startDevServer } from "../web/dev-server.mjs";
import { spawn } from "node:child_process";

const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || "playwright");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const extDir = path.join(root, "extension");
const out = path.join(root, "test/out");
fs.mkdirSync(out, { recursive: true });

const FIXTURES = {
  "1234567890": "ilan-corolla.html",
  "2233445566": "ilan-clio.html",
  "3344556677": "ilan-passat.html",
  "1400000003": "ilan-bmw-1400000003.html",
  "1000000002": "ilan-a8-sema.html", // yayındaki gerçek ilan sayfasının yapısı (şema + parça listesi)
};
const urlFor = (no) => `https://www.sahibinden.com/ilan/vasita-otomobil-test-${no}/detay`;

const server = await startServer(8787);
// İlan Koçu sunucusu (satıcı tarafı): sahte Jev ve sahte Gemini ile
Object.assign(process.env, { JEV_URL: "http://127.0.0.1:8787/v1/systemone", JEV_API_KEY: "test-jev", JEV_MODEL: "mock-jev", GEMINI_BASE: "http://127.0.0.1:8793", GEMINI_API_KEY: "test-gemini" });
const gem = spawn("python3", [path.join(root, "test/mock_gemini.py"), "8793"], { stdio: "inherit" });
const web = await startDevServer(3010);
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "ext-"));
const context = await chromium.launchPersistentContext(userDir, {
  channel: "chromium",
  headless: true,
  args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`],
});

const carSvg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180"><rect width="240" height="180" fill="#e9eef2"/><rect x="28" y="84" width="184" height="46" rx="14" fill="${c}"/><rect x="62" y="58" width="112" height="36" rx="12" fill="${c}"/><rect x="74" y="64" width="40" height="22" rx="4" fill="#cfe3f0"/><rect x="120" y="64" width="42" height="22" rx="4" fill="#cfe3f0"/><circle cx="70" cy="132" r="15" fill="#2b2b2b"/><circle cx="172" cy="132" r="15" fill="#2b2b2b"/></svg>`;
const PALETTE = ["#1f2933", "#e4e7eb", "#7b8794", "#2b5797", "#e4e7eb", "#1f2933", "#7b8794", "#e4e7eb", "#1f2933", "#1a2a4a"];
await context.route("https://i0.shbdn.com/**", (route) => {
  const id = Number((route.request().url().match(/(\d{10})/) || [0, 1400000001])[1]);
  route.fulfill({ status: 200, contentType: "image/svg+xml", body: carSvg(PALETTE[(id - 1400000001) % 10] || "#555") });
});
await context.route("https://www.sahibinden.com/**", (route) => {
  if (/sahibinden\.com\/bmw-3-serisi-320i/.test(route.request().url())) {
    return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: fs.readFileSync(path.join(root, "test/fixtures/liste-bmw-320i.html")) });
  }
  // Satıcı sekmesindeki "Benzer ilanları bul" düğmesinin açtığı arama
  if (/sahibinden\.com\/bmw-5-serisi-520i/.test(route.request().url())) {
    return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: fs.readFileSync(path.join(root, "test/fixtures/liste-bmw-520i.html")) });
  }
  const m = route.request().url().match(/-(\d{10})\/detay/);
  const file = m && FIXTURES[m[1]];
  if (!file) return route.fulfill({ status: 404, body: "yok" });
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: fs.readFileSync(path.join(root, "test/fixtures", file)) });
});

await context.route("https://fonts.googleapis.com/**", (route) => route.abort());
await context.route("https://fonts.gstatic.com/**", (route) => route.abort());

let [sw] = context.serviceWorkers();
if (!sw) sw = await context.waitForEvent("serviceworker");
const extId = sw.url().split("/")[2];

// Kurulumda açılan Ayarlar sekmesini ekran görüntüsü için kullan, sonra kapat.
await new Promise((r) => setTimeout(r, 800));
for (const p of context.pages()) {
  if (p.url().includes("options.html")) {
    await p.setViewportSize({ width: 760, height: 900 });
    await p.screenshot({ path: path.join(out, "ayarlar.png"), fullPage: true });
    await p.close();
  }
}

const setSettings = (s) => sw.evaluate((s) => chrome.storage.local.set({ settings: s }), s);
const baseSettings = {
  provider: "custom", apiKey: "", url: "http://127.0.0.1:8787/v1/systemone", model: "mock-jev",
  autoAnalyze: true, highlightInPage: true, choiceMinConfidence: 0.6, noulYes: 0.7, noulNo: 0.3, cacheHours: 24,
  webAppUrl: "http://127.0.0.1:3010",
};
await setSettings(baseSettings);

async function tabIdFor(url) {
  return sw.evaluate(async (url) => (await chrome.tabs.query({})).find((t) => t.url === url)?.id, url);
}
async function waitState(tabId, want, timeout = 10000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const st = await sw.evaluate(async (id) => (await chrome.storage.session.get(`tab:${id}`))[`tab:${id}`], tabId);
    if (st && want.includes(st.status)) return st;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Durum beklenirken zaman aşımı: ${want}`);
}

async function runListing(no, expectVerdict, shot) {
  const page = await context.newPage();
  await page.goto(urlFor(no));
  const tabId = await tabIdFor(urlFor(no));
  const st = await waitState(tabId, ["done", "error", "parse_failed"]);
  assert.equal(st.status, "done", st.error || JSON.stringify(st.listing?.diagnostics));
  assert.equal(st.result.verdict.key, expectVerdict, JSON.stringify(st.result.findings.map((f) => f.id)));

  const panel = await context.newPage();
  await panel.setViewportSize({ width: 380, height: 900 });
  await panel.goto(`chrome-extension://${extId}/src/sidepanel/panel.html?tab=${tabId}`);
  await panel.waitForSelector(".score");
  // Bütün katlanır bölümleri açıp tam ekran görüntüsü al.
  await panel.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
  await panel.screenshot({ path: path.join(out, shot), fullPage: true });
  return { page, panel, tabId, st };
}

// 1) Corolla: "hatasız" ama lokal boya + tramer → dikkat
const corolla = await runListing("1234567890", "dikkat", "panel-corolla.png");
assert.equal(await corolla.panel.locator(".finding").count(), 4);
// "Sayfada göster" vurgulaması: ilan sayfasında CSS Highlight oluşmalı, DOM değişmemeli
const htmlBefore = await corolla.page.evaluate(() => document.body.innerHTML.length);
await corolla.panel.locator(".finding button.link", { hasText: "Sayfada göster" }).first().click();
await corolla.page.waitForFunction(() => CSS.highlights.has("ilan-tutarlilik"), null, { timeout: 3000 });
const htmlAfter = await corolla.page.evaluate(() => document.body.innerHTML.length);
assert.equal(htmlAfter, htmlBefore, "vurgulama DOM'u değiştirmemeli");
const highlighted = await corolla.page.evaluate(() => [...CSS.highlights.get("ilan-tutarlilik")][0].toString());
console.log("vurgulanan:", highlighted);
await corolla.page.screenshot({ path: path.join(out, "ilan-vurgu.png") });

// 2) Clio: dürüst ilan → tutarlı
const clio = await runListing("2233445566", "tutarli", "panel-clio.png");
assert.equal(await clio.panel.locator(".finding").count(), 0);

// 3) Passat: kazasız ama ağır hasar + değişen → riskli
const passat = await runListing("3344556677", "riskli", "panel-passat.png");
assert.equal(await passat.panel.locator(".finding.sev-yuksek").count(), 2);

// 4) Önbellek: aynı ilan yeniden açılınca Jev'e tekrar gidilmez
server.lastRequest = null;
await corolla.page.reload();
const again = await waitState(corolla.tabId, ["done"]);
assert.equal(again.meta.cached, true);
assert.equal(server.lastRequest, null);

// 5) Anahtar eksik: TypeSafe seçili ve anahtar yok → needs_key ekranı
await setSettings({ ...baseSettings, provider: "typesafe", url: "https://api.typesafe.ai/v1/systemone", apiKey: "" });
await clio.page.reload();
await waitState(clio.tabId, ["done", "needs_key"]); // önbellek varsa done kalabilir
await clio.panel.reload();
await sw.evaluate(() => chrome.storage.local.remove("results"));
await setSettings({ ...baseSettings, provider: "typesafe", url: "https://api.typesafe.ai/v1/systemone", apiKey: "" });
await clio.page.reload();
const nk = await waitState(clio.tabId, ["needs_key"]);
assert.equal(nk.status, "needs_key");
await clio.panel.reload();
await clio.panel.waitForSelector("text=API anahtarı gerekli");
await clio.panel.screenshot({ path: path.join(out, "panel-anahtar-yok.png") });

// 6) Sunucu hatası: yanlış adres → hata ekranı
await setSettings({ ...baseSettings, url: "http://127.0.0.1:8787/yanlis" });
await sw.evaluate(() => chrome.storage.local.remove("results"));
await passat.page.reload();
const er = await waitState(passat.tabId, ["error"]);
assert.match(er.error, /bulunamadı/);
await passat.panel.reload();
await passat.panel.waitForSelector(".notice.err");
await passat.panel.screenshot({ path: path.join(out, "panel-hata.png") });

// 7) Ayarlar'daki "Bağlantıyı test et"
await setSettings(baseSettings);
const opt = await context.newPage();
await opt.goto(`chrome-extension://${extId}/src/options/options.html`);
await opt.click("#test");
await opt.waitForSelector("#testResult.ok", { timeout: 5000 });
console.log("bağlantı testi:", await opt.textContent("#testResult"));




// =================== GÜVEN KATMANI: LİSTE ===================
await setSettings(baseSettings);
await sw.evaluate(() => chrome.storage.local.remove(["results", "titleCache", "myList", "criteria"]));
const LIST_URL = "https://www.sahibinden.com/bmw-3-serisi-320i?sorting=price_asc";
const listPage = await context.newPage();
await listPage.setViewportSize({ width: 1280, height: 1000 });
await listPage.goto(LIST_URL);
const listTab = await tabIdFor(LIST_URL);
const ls = await waitState(listTab, ["done", "error", "needs_key"], 15000);
assert.equal(ls.status, "done", ls.error);
assert.equal(ls.rows.length, 10);
const rowClass = (id) => listPage.$eval(`tr[data-id="${id}"]`, (el) => el.className);
const waitRow = (id, cls) => listPage.waitForFunction(([id, cls]) => document.querySelector(`tr[data-id="${id}"]`)?.classList.contains(cls), [id, cls], { timeout: 8000 });
await waitRow("1400000001", "itd-yesil");
assert.match(await rowClass("1400000002"), /itd-kirmizi/);
assert.match(await rowClass("1400000005"), /itd-gri/);
assert.match(await rowClass("1400000006"), /itd-kirmizi/);
assert.equal(await listPage.$eval('tr[data-id="1400000001"] .itd-badge', (el) => el.textContent), "✓ Temiz beyan");
// "+" ile kişisel listeye ekle
for (const id of ["1400000001", "1400000003", "1400000009", "1400000005", "1400000002"]) {
  await listPage.click(`tr[data-id="${id}"] .itd-plus`);
  await listPage.waitForFunction((id) => document.querySelector(`tr[data-id="${id}"] .itd-plus`).classList.contains("on"), id);
}
const myCount = await sw.evaluate(async () => Object.keys((await chrome.storage.local.get("myList")).myList || {}).length);
assert.equal(myCount, 5);
await listPage.screenshot({ path: path.join(out, "liste-sayfa.png") });

// Panel: Bu sayfa
const sp = await context.newPage();
await sp.setViewportSize({ width: 390, height: 1000 });
await sp.goto(`chrome-extension://${extId}/src/sidepanel/panel.html?tab=${listTab}`);
await sp.waitForSelector(".counts");
const counts = await sp.$$eval(".counts .c b", (els) => els.map((e) => e.textContent));
assert.deepEqual(counts, ["3", "5", "2"]);
await sp.screenshot({ path: path.join(out, "panel-bu-sayfa.png"), fullPage: true });

// Satıcı köprüsü 1: bu sayfadaki ilanları emsal olarak İlan Koçu'na gönder
{
  const [coach] = await Promise.all([context.waitForEvent("page"), sp.click("button:has-text(\"Emsal olarak İlan Koçu'na gönder\")")]);
  await coach.waitForSelector("#imported .notice", { timeout: 10000 });
  assert.match(await coach.textContent("#imported"), /10 emsal ilan eklentiden alındı/);
  assert.equal(new URL(coach.url()).hash, "", "veri adresten temizlenmeli");
  const comps = await coach.evaluate(() => JSON.parse(localStorage.getItem("gk-koc-rakipler-v1")));
  assert.equal(comps.rows.length, 10);
  assert.ok(comps.rows.some((r) => r.t && r.t.hasar), "başlık okumaları da taşınmalı");
  await coach.close();
  console.log("köprü: liste → İlan Koçu emsalleri OK");
}

// r3'ü aç: ayrıntılı analiz "hatasız ama lokal boya + tramer" bulur → listede kırmızıya döner
const r3 = await context.newPage();
await r3.goto("https://www.sahibinden.com/ilan/vasita-otomobil-bmw-1400000003/detay");
const r3tab = await tabIdFor("https://www.sahibinden.com/ilan/vasita-otomobil-bmw-1400000003/detay");
const r3st = await waitState(r3tab, ["done", "error"]);
assert.equal(r3st.status, "done", r3st.error);
await waitRow("1400000003", "itd-kirmizi");

// Satıcı köprüsü 2: "Benim ilanım" → ilan bilgileri ve şema İlan Koçu formuna gelir
{
  const p3 = await context.newPage();
  await p3.setViewportSize({ width: 380, height: 900 });
  await p3.goto(`chrome-extension://${extId}/src/sidepanel/panel.html?tab=${r3tab}`);
  await p3.waitForSelector("button:has-text(\"Benim ilanım\")");
  const [coach] = await Promise.all([context.waitForEvent("page"), p3.click("button:has-text(\"Benim ilanım\")")]);
  await coach.waitForSelector("#imported .notice", { timeout: 10000 });
  assert.equal(await coach.inputValue("#title"), r3st.listing.title);
  const draft = await coach.evaluate(() => JSON.parse(localStorage.getItem("gk-koc-taslak-v1")));
  const want = [...(r3st.listing.damage.lokalBoyali || []), ...(r3st.listing.damage.boyali || []), ...(r3st.listing.damage.degisen || [])].length;
  assert.equal(Object.keys(draft.parts).length, want, JSON.stringify({ parts: draft.parts, damage: r3st.listing.damage }));
  await coach.screenshot({ path: path.join(out, "koc-eklentiden.png") });
  await coach.close();
  await p3.close();
  console.log("köprü: ilan → İlan Koçu taslağı OK");
}
// Aynı köprü, yayındaki gerçek ilan sayfasının şemasıyla: parçalar standart adlarıyla taslağa geçer
{
  const a8 = await context.newPage();
  await a8.goto(urlFor("1000000002"));
  const a8tab = await tabIdFor(urlFor("1000000002"));
  const a8st = await waitState(a8tab, ["done", "error"]);
  assert.equal(a8st.listing.damage.source, "şema");
  assert.deepEqual(a8st.listing.damage.degisen, ["Sol Ön Kapı", "Sol Arka Kapı"]);
  const p4 = await context.newPage();
  await p4.setViewportSize({ width: 380, height: 900 });
  await p4.goto(`chrome-extension://${extId}/src/sidepanel/panel.html?tab=${a8tab}`);
  await p4.waitForSelector("button:has-text(\"Benim ilanım\")");
  const [coach] = await Promise.all([context.waitForEvent("page"), p4.click("button:has-text(\"Benim ilanım\")")]);
  await coach.waitForSelector("#imported .notice", { timeout: 10000 });
  const draft = await coach.evaluate(() => JSON.parse(localStorage.getItem("gk-koc-taslak-v1")));
  // önceki adımdan kalan BMW emsalleri Audi'ye ait değil: kaldırılır
  assert.equal(await coach.evaluate(() => localStorage.getItem("gk-koc-rakipler-v1")), null);
  assert.match(await coach.textContent("#imported"), /bu araca ait değildi; kaldırıldı/);
  assert.equal(draft.vehicle.seri, "A8");
  assert.deepEqual(draft.parts, {
    "Sağ Ön Çamurluk": "lokalBoyali", "Sağ Arka Çamurluk": "lokalBoyali", "Sol Ön Çamurluk": "lokalBoyali",
    "Sol Ön Kapı": "degisen", "Sol Arka Kapı": "degisen",
  });
  await coach.screenshot({ path: path.join(out, "koc-gercek-sema.png"), fullPage: true });
  await coach.close();
  await p4.close();
  await a8.close();
  console.log("köprü: yayındaki gerçek şema → İlan Koçu taslağı OK");
}
await r3.close();

// Kriter değişikliği panelden: boya kabul → "2 parça boyalı" yeşile döner
await sp.click(".criteria summary");
await sp.click('.criteria label.toggle:has-text("Boya kabul ederim") input');
await waitRow("1400000002", "itd-yesil");
await sp.click('.criteria label.toggle:has-text("Boya kabul ederim") input'); // geri al
await waitRow("1400000002", "itd-kirmizi");
await listPage.screenshot({ path: path.join(out, "liste-sayfa-guncel.png") });

// Panel: Listem (güvene göre sıralı)
await sp.goto(`chrome-extension://${extId}/src/sidepanel/panel.html?tab=${listTab}&view=listem`);
await sp.waitForSelector(".rlist .ritem");
const order = await sp.$$eval(".rlist .ritem .rtitle", (els) => els.map((e) => e.textContent));
assert.equal(order.length, 5);
assert.match(order[0], /HATASIZ BOYASIZ TRAMERSİZ|Değişensiz Tramersiz/);
assert.match(order[order.length - 1], /FIRST EDITION|2 PARÇA BOYALI/);
await sp.screenshot({ path: path.join(out, "panel-listem.png"), fullPage: true });

// Hızlı karar: → ilgilenirim, ← geç, Z geri al
await sp.click("text=⚡ Hızlı karar");
await sp.waitForSelector(".quick");
await sp.screenshot({ path: path.join(out, "panel-hizli-karar.png"), fullPage: true });
const firstTitle = await sp.textContent(".qtitle");
await sp.keyboard.press("ArrowRight");
await sp.waitForFunction((t) => document.querySelector(".qtitle")?.textContent !== t, firstTitle);
await sp.keyboard.press("z");
await sp.waitForFunction((t) => document.querySelector(".qtitle")?.textContent === t, firstTitle);
for (const key of ["ArrowRight", "ArrowRight", "ArrowLeft", "ArrowLeft", "ArrowLeft"]) {
  const before = await sp.$eval(".quick, .empty", (el) => el.textContent);
  await sp.keyboard.press(key);
  await sp.waitForFunction((b) => document.querySelector(".quick, .empty")?.textContent !== b, before);
}
await sp.waitForSelector("text=Kısa listen: 2 ilan");
await sp.screenshot({ path: path.join(out, "panel-kisa-liste.png"), fullPage: true });
const decisions = await sw.evaluate(async () => Object.values((await chrome.storage.local.get("myList")).myList).map((x) => x.decision).sort());
assert.deepEqual(decisions, ["gecildi", "gecildi", "gecildi", "ilgileniyorum", "ilgileniyorum"]);
console.log("güven katmanı: liste renkleri, + listesi, ayrıntılı analizle güncelleme, kriterler ve hızlı karar OK");

// ---------------------------------------------------------------------
// Satıcı sekmesi: ilan verme formundan gelen taslak + son arama emsal olarak
// ---------------------------------------------------------------------
{
  // Sahibinden'in ilan verme formu (kaydedilmiş gerçek yapı, kişisel bilgiler çıkarılmış); eklenti bunu kendisi okur
  await context.route("https://banaozel.sahibinden.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: fs.readFileSync(path.join(root, "test/fixtures/ilan-ver-adim-2.html")) }));
  const FORM_URL = "https://banaozel.sahibinden.com/ilan-ver/adim-2?classifiedId=1000000001";
  const formPage = await context.newPage();
  await formPage.goto(FORM_URL);
  await formPage.waitForLoadState("load");
  const formTab = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id, FORM_URL);
  assert.ok(formTab, "form sekmesi bulunamadı");
  // satıcı formu doldurur
  await formPage.fill("#title", "SAHİBİNDEN HATASIZ 2021 BMW 320İ M SPORT!!");
  await formPage.fill(".ql-editor", "Araç hatasızdır, kazasızdır.\nSadece sol ön kapıda park sırasında oluşan çizik nedeniyle boya vardır, 8.500 TL tramer kaydı var.\nBakımları yetkili serviste yapıldı.\nCiddi alıcılar arasın, detaylar telefonda.");
  await formPage.evaluate(() => document.querySelector(".ql-editor").classList.remove("ql-blank")); // Quill doluyken bu sınıfı kaldırır
  await formPage.fill("#price", "3.390.000");
  await formPage.fill("#a4", "48.000");
  await formPage.selectOption("#a116445", { label: "Hayır" });
  for (let i = 1; i <= 13; i++) await formPage.check(`#s${i}_-1-input`);
  await formPage.check("#s9_101962-input"); // Sol Ön Kapı: boyalı
  // fotoğraflar bilgisayardan eklenir; eklenti eklendikleri anda yakalar
  await formPage.setInputFiles("#photo-section input[type=file]", ["on-capraz.jpg", "yan.jpg", "karanlik-on.jpg", "belge.jpg"].map((f) => path.join(root, "test/fixtures/photos", f)));
  const draftOf = async () => (await sw.evaluate((id) => chrome.storage.session.get(`tab:${id}`), formTab))[`tab:${formTab}`];
  let st = null;
  for (let i = 0; i < 40; i++) {
    st = await draftOf();
    if (st?.kind === "seller" && st.photos?.length === 4 && st.draft?.parts?.["Sol Ön Kapı"]) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  assert.equal(st?.kind, "seller", "form okunup panele gönderilmeli");
  assert.equal(st.draft.model, "BMW 5 Serisi 520i M Sport");
  assert.equal(st.draft.km, "48.000");
  assert.deepEqual(st.draft.tramer, { durum: "var", tutar: "8.500" });
  assert.deepEqual(st.draft.parts, { "Sol Ön Kapı": "boyali" });
  assert.equal(st.photos.length, 4, "eklenen fotoğraflar yakalanmalı");
  assert.match(st.photos[0].dataUrl, /^data:image\/jpeg;base64,/);
  const ls = await sw.evaluate(async () => (await chrome.storage.local.get("lastSearch")).lastSearch);
  assert.equal(ls.rows.length, 10, "son arama emsal olarak saklanmalı");

  const sp2 = await context.newPage();
  await sp2.setViewportSize({ width: 390, height: 1000 });
  sp2.on("pageerror", (e) => console.log("PANEL HATA", e.message));
  await sp2.goto(`chrome-extension://${extId}/src/sidepanel/panel.html?tab=${formTab}`);
  await sp2.waitForSelector("button:has-text(\"İlanımı kontrol et\")").catch(async (e) => { console.log("PANEL:", (await sp2.textContent("body")).slice(0, 600)); throw e; });
  assert.equal(await sp2.getAttribute(".tab.on", "aria-selected"), "true");
  assert.equal((await sp2.textContent(".tab.on")).trim(), "Satıcı");
  await sp2.screenshot({ path: path.join(out, "panel-satici-form.png"), fullPage: true });
  // Son arama (BMW 3 Serisi 320i) bu araca ait değil: emsal sayılmaz, eklenti doğru aramayı önerir
  await sp2.waitForSelector("text=aracınla aynı model değil");
  assert.equal(st.draft.vehicle.seri, "5 Serisi");
  const SIM_URL = "https://www.sahibinden.com/bmw-5-serisi-520i?a5_min=2020&a5_max=2022";
  const [simTab] = await Promise.all([context.waitForEvent("page"), sp2.click("button:has-text(\"Benzer ilanları bul\")")]);
  const opened = await sw.evaluate(async () => (await chrome.tabs.query({})).map((t) => t.pendingUrl || t.url).filter((u) => /bmw-5-serisi/.test(u)));
  assert.deepEqual(opened, [SIM_URL], "düğme aracın aramasını yeni sekmede açmalı");
  // Eklentinin açtığı sekmenin ilk isteği Playwright yönlendirmesinden kaçabiliyor (gerçek ağa gidip hata sayfası olur);
  // aynı adresi yönlendirme altında yeniden yükle.
  await simTab.waitForLoadState("domcontentloaded").catch(() => {});
  if (simTab.url() !== SIM_URL) await simTab.goto(SIM_URL);
  await sp2.waitForSelector("text=Emsal: BMW 5 Serisi 520i araması, 10 ilan", { timeout: 15000 });
  await sp2.waitForSelector("text=Bütün başlıklar Jev ile okundu", { timeout: 30000 });
  await sp2.screenshot({ path: path.join(out, "panel-satici-emsal.png"), fullPage: true });
  await sp2.click("button:has-text(\"İlanımı kontrol et\")");
  await sp2.waitForSelector(".score .num", { timeout: 20000 });
  const txt = await sp2.textContent("#app");
  assert.match(await sp2.textContent("#app"), /İlan verme formundan okundu/);
  assert.match(txt, /hatasız \/ boyasız/);
  assert.match(txt, /1 parça boyalı, 8\.500 TL tramerli/);
  assert.match(txt, /tahmini liste çekiciliği sıran/);
  assert.match(txt, /Eksik açı: Gösterge/, "fotoğraflar analiz edilip eksik açılar bulunmalı");
  assert.match(txt, /Emsal: BMW 5 Serisi 520i araması/, "emsal aramanın adı sade gösterilmeli");
  assert.match(txt, /Bu aramadaki 11 ilan arasında/, "sıra, bulunan 10 emsal + satıcının ilanı arasında");
  assert.match(txt, /Önerilen başlık/);
  await sp2.screenshot({ path: path.join(out, "panel-satici-rapor.png"), fullPage: true });

  // Satıcı formdaki başlığı düzeltince rapor "eski" olarak işaretlenir
  await formPage.fill("#title", "2021 BMW 320i M Sport, 48.000 km, 1 parça boyalı, 8.500 TL tramerli");
  await sp2.waitForSelector("button:has-text(\"Değişiklikleri kontrol et\")");
  await sp2.click("button:has-text(\"Değişiklikleri kontrol et\")");
  await sp2.waitForSelector("button:has-text(\"Yeniden kontrol et\")", { timeout: 20000 });
  await sp2.close();
  await simTab.close();
  await formPage.close();
  console.log("satıcı sekmesi: gerçek ilan verme formu okunur, fotoğraflar yakalanır, benzer ilanlar bulunur, emsal ve rapor OK");
}

// ---------------------------------------------------------------------
// Taslak ilan simülasyonu: açık aramanın üstünde Satıcı sekmesinden Sahibinden formundaki alanlarla
// bir taslak kurulur, Jev okur, taslağın bu aramadaki sırası hesaplanır
// ---------------------------------------------------------------------
{
  const LIST_URL = "https://www.sahibinden.com/bmw-5-serisi-520i?a5_min=2020&a5_max=2022";
  const lp = await context.newPage();
  await lp.goto(LIST_URL);
  const lpTab = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id, LIST_URL);
  await waitState(lpTab, ["done", "classifying", "needs_key"], 15000);
  const sp3 = await context.newPage();
  await sp3.setViewportSize({ width: 390, height: 1000 });
  await sp3.goto(`chrome-extension://${extId}/src/sidepanel/panel.html?tab=${lpTab}`);
  await sp3.click('.tab:has-text("Satıcı")');
  await sp3.waitForSelector("text=Bu aramaya taslak ilan koy");
  assert.match(await sp3.textContent("#app"), /BMW 5 Serisi 520i araması, 10 ilan/);
  await sp3.screenshot({ path: path.join(out, "panel-satici-liste.png"), fullPage: true });
  const [sim] = await Promise.all([context.waitForEvent("page"), sp3.click("button:has-text(\"Taslak ilan oluştur\")")]);
  sim.on("pageerror", (e) => console.log("SİMÜLATÖR HATA", e.message));
  await sim.setViewportSize({ width: 1280, height: 1000 });
  await sim.waitForSelector("#catMarka");
  assert.match(sim.url(), /src\/simulator\/simulator\.html$/);
  // aramadaki tipik ilanla dolu gelir
  assert.equal(await sim.inputValue("#catMarka"), "BMW");
  assert.equal(await sim.inputValue("#catSeri"), "5 Serisi");
  assert.equal(await sim.inputValue("#catModel"), "520i");
  assert.match(await sim.inputValue("#year"), /^20\d\d$/);
  assert.match(await sim.inputValue("#price"), /^\d{1,3}(\.\d{3})+$/);
  assert.equal(await sim.inputValue("#a116445"), "Hayır");
  assert.equal(await sim.isChecked("#allOriginalDamage"), true);
  assert.equal(await sim.locator("table.damage tbody tr").count(), 13);
  await sim.waitForSelector("text=Bütün başlıklar Jev ile okundu", { timeout: 30000 });
  // satıcı taslağı kendi aracına göre değiştirir: "hatasız" başlık ama şemada boyalı parça
  await sim.fill("#title", "SAHİBİNDEN HATASIZ BOYASIZ 2021 BMW 520i");
  await sim.check('input[name="damagepart-s9"][value="boyali"]'); // Sol Ön Kapı
  assert.equal(await sim.isChecked("#allOriginalDamage"), false);
  await sim.fill("#description", "Aracım 2021 model. Sol ön kapıda boya var, 8.500 TL tramer kaydı var. Bakımları yetkili serviste yapıldı.");
  await sim.setInputFiles("#photoInput", ["on-capraz.jpg", "yan.jpg"].map((f) => path.join(root, "test/fixtures/photos", f)));
  await sim.waitForFunction(() => document.querySelectorAll("#thumbs figure").length === 2);
  await sim.click("#simulate");
  await sim.waitForSelector("#simRank", { timeout: 30000 }).catch(async (e) => { console.log("SİMÜLATÖR:", (await sim.textContent("#result")).slice(0, 800)); throw e; });
  const rtxt = await sim.textContent("#result");
  assert.match(rtxt, /Bu aramadaki 11 ilan arasında tahmini sıran/);
  assert.equal(await sim.locator("ol.simrank li.taslak").count(), 1);
  assert.equal(await sim.locator("ol.simrank li:not(.oneri)").count(), 11);
  assert.match(rtxt, /Tutarlılık/);
  assert.match(rtxt, /1 parça boyalı, 8\.500 TL tramerli/, "dürüst ifade şemadan ve açıklamadaki tramerden");
  assert.match(rtxt, /Gelişmiş sıralama/, "Sahibinden'in kendi sıralamasının hesaba katılmadığı yazmalı");
  const taslakPos = Number((await sim.textContent("ol.simrank li.taslak .pos")).replace(/\D/g, ""));
  assert.ok(taslakPos >= 1 && taslakPos <= 11);
  await sim.screenshot({ path: path.join(out, "simulator-sonuc.png"), fullPage: true });
  // taslak değişince sonuç "eski" olarak işaretlenir ve taslak saklanır
  await sim.fill("#price", "9.999.000");
  await sim.waitForSelector("text=Taslak değişti; sonucu güncellemek için yeniden simüle et.");
  await sim.waitForTimeout(400);
  const saved = await sw.evaluate(async () => (await chrome.storage.local.get("simDraft")).simDraft);
  assert.equal(saved.fiyat, "9.999.000");
  assert.equal(saved.parts["Sol Ön Kapı"], "boyali");
  await sim.close();
  await sp3.close();
  await lp.close();
  console.log(`taslak ilan simülasyonu: Sahibinden formu alanlarıyla taslak, 11 ilan arasında ${taslakPos}. sıra, eski sonuç işareti OK`);
}

// ---------------------------------------------------------------------
// Doğruluk ölçümü: incelenen ilanlar etiketleme tablosu olarak iner
// ---------------------------------------------------------------------
const opt2 = await context.newPage();
await opt2.goto(`chrome-extension://${extId}/src/options/options.html`);
await opt2.waitForFunction(() => /ilan incelendi/.test(document.getElementById("olcumSayi").textContent), null, { timeout: 8000 }).catch(async (e) => {
  console.log("ÖLÇÜM:", await opt2.textContent("#olcumSayi"), JSON.stringify(Object.values((await sw.evaluate(() => chrome.storage.local.get("results"))).results || {}).map((r) => [r.ilanNo, Boolean(r.result)])));
  throw e;
});
const incelenen = Number((await opt2.textContent("#olcumSayi")).match(/\d+/)[0]);
assert.ok(incelenen >= 1, "önceki adımlarda incelenen ilanlar tabloya girmeli");
const [olcumDl] = await Promise.all([opt2.waitForEvent("download"), opt2.click("#olcumIndir")]);
const olcumCsvMetin = fs.readFileSync(await olcumDl.path(), "utf8");
assert.match(olcumDl.suggestedFilename(), /^guven-katmani-olcum-\d{4}-\d{2}-\d{2}\.csv$/);
assert.match(olcumCsvMetin, /^\uFEFFilan_no;baslik;fiyat;adres;eklenti_sonucu;eklenti_puani;bulgular;sema_okundu;incelendi;senin_kararin;neden/);
assert.equal(olcumCsvMetin.trim().split(/\r?\n/).length, incelenen + 1);
console.log(`doğruluk ölçümü: ${incelenen} ilan tabloya indi`);
await opt2.close();

console.log("e2e: tüm senaryolar geçti");
await context.close();
server.close();
web.close();
gem.kill();
