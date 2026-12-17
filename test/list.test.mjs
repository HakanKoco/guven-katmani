// Güven Katmanı: liste okuyucu (Chromium'da) + sınıflandırma motoru (Node) testleri.
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
import { classifyRow, peerRatios, rankItems, DEFAULT_CRITERIA } from "../extension/src/background/classify.js";
import { buildTitleQuestions, buildTitleState } from "../extension/src/background/list-questions.js";
import { normalizeAnswer } from "../extension/src/background/jev-client.js";
import { compare } from "../extension/src/background/compare.js";
import { buildQuestions, buildState } from "../extension/src/background/questions.js";
import { answer } from "./mock-jev-server.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || "playwright");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const src = (p) => fs.readFileSync(path.join(root, p), "utf8");

// ---------- 1) Liste okuyucu ----------
const browser = await chromium.launch();
const page = await browser.newPage();
await page.route("https://i0.shbdn.com/**", (r) => r.abort());
await page.goto("file://" + path.join(root, "test/fixtures/liste-bmw-320i.html"));
await page.addScriptTag({ content: src("extension/src/content/list-parser.js") });
const parsed = await page.evaluate(() => {
  const r = ListParser.parseList(document, "https://www.sahibinden.com/bmw-3-serisi-320i");
  const viaTitle = r.category;
  // Gerçek sayfadaki gibi kategori bağlantıları (breadcrumb ya da sol ağaç) varsa onlardan okunur
  document.body.insertAdjacentHTML("afterbegin", '<ul class="crumbs"><li><a href="/">Anasayfa</a></li><li><a href="/vasita">Vasıta</a></li><li><a href="/otomobil">Otomobil</a></li><li><a href="https://www.sahibinden.com/bmw">BMW</a></li><li><a href="/bmw-3-serisi">3 Serisi</a></li><li><a href="/bmw-3-serisi-320i">320i</a></li></ul><ul class="tree"><li><a href="/bmw-3-serisi-320i">Tümü</a></li><li><a href="/bmw-3-serisi-320i-m-sport">M Sport (195)</a></li></ul>');
  const viaLinks = ListParser.category(document, "https://www.sahibinden.com/bmw-3-serisi-320i?a5_min=2021");
  return { rows: r.rows, diagnostics: r.diagnostics, viaTitle, viaLinks };
});
assert.deepEqual(parsed.viaTitle, { marka: "BMW", seri: "3 Serisi", model: "320i", kaynak: "baslik" });
assert.deepEqual(parsed.viaLinks, { marka: "BMW", seri: "3 Serisi", model: "320i", kaynak: "baglanti" });
assert.equal(parsed.rows.length, 10, "reklam satırı atlanmalı");
assert.equal(parsed.diagnostics.method, "tr.searchResultsItem");
const r1 = parsed.rows[0];
assert.equal(r1.ilanNo, "1400000001");
assert.equal(r1.title, "2022 BMW 320İ M SPORT HATASIZ BOYASIZ TRAMERSİZ");
assert.equal(r1.url, "https://www.sahibinden.com/ilan/vasita-otomobil-bmw-1400000001/detay");
assert.equal(r1.year, "2022");
assert.equal(r1.km, "45.000");
assert.equal(r1.color, "Siyah");
assert.equal(r1.model, "320i"); // gerçek sayfada "420d M Sport" gibi model + paket
assert.equal(r1.price, "3.650.000 TL");
assert.equal(r1.priceNum, 3650000);
assert.equal(r1.location, "İstanbul / Kadıköy");
assert.match(r1.thumb, /shbdn\.com/);
await browser.close();
console.log("liste okuyucu: 10 satır OK");

// ---------- 2) Sınıflandırma (sahte Jev cevaplarıyla) ----------
const ask = (row) => {
  const a = answer({ model: "m", state: buildTitleState(row), questions: buildTitleQuestions() });
  return Object.fromEntries(Object.entries(a.answers).map(([k, v]) => [k, normalizeAnswer(v)]));
};
const peers = peerRatios(parsed.rows);
assert.ok(peers["1400000006"].ratio <= 0.8, "r6 emsallerinden ucuz olmalı");
assert.ok(!peers["1400000001"] || peers["1400000001"].ratio > 0.8);

const run = (criteria, details = {}) =>
  Object.fromEntries(parsed.rows.map((row) => [row.ilanNo, classifyRow({ row, titleAnswers: ask(row), detail: details[row.ilanNo] || null, peer: peers[row.ilanNo], criteria })]));

let s = run(DEFAULT_CRITERIA);
const byStatus = (st) => Object.entries(s).filter(([, v]) => v.status === st).map(([k]) => k.slice(-2)).sort();
assert.deepEqual(byStatus("yesil"), ["01", "03", "09"]);
assert.deepEqual(byStatus("kirmizi"), ["02", "04", "06", "07", "08"]);
assert.deepEqual(byStatus("gri"), ["05", "10"]);
assert.match(s["1400000006"].reasons[0].text, /Hatasız" diyor ama emsallerinden %\d+ ucuz/);
assert.equal(s["1400000001"].label, "Temiz beyan");

// Kriter: boya kabul → "2 parça boyalı" ilan yeşile döner
s = run({ ...DEFAULT_CRITERIA, boyaKabul: true });
assert.equal(s["1400000002"].status, "yesil");
assert.match(s["1400000002"].reasons.find((r) => r.kind === "green").text, /kriterine uygun/);
// Kriter: tramer kabul → tramerli ilan yeşil; ağır hasar her zaman kırmızı
s = run({ ...DEFAULT_CRITERIA, tramerKabul: true, degisenKabul: true });
assert.equal(s["1400000007"].status, "yesil");
assert.equal(s["1400000004"].status, "yesil");
assert.equal(s["1400000008"].status, "kirmizi");

// Ayrıntılı analiz: r3 başlıkta "hatasız" ama açıklamada lokal boya + tramer → kırmızı, puan detaydan
const html = src("test/fixtures/ilan-bmw-1400000003.html");
const b2 = await chromium.launch();
const p2 = await b2.newPage();
await p2.setContent(html);
await p2.addScriptTag({ content: src("extension/src/content/parser.js") });
const listing = await p2.evaluate(() => IlanParser.parseListing(document, "https://www.sahibinden.com/ilan/vasita-otomobil-bmw-1400000003/detay"));
await b2.close();
const da = answer({ model: "m", state: buildState(listing), questions: buildQuestions(listing) });
const detail = compare(listing, Object.fromEntries(Object.entries(da.answers).map(([k, v]) => [k, normalizeAnswer(v)])), { ...DEFAULT_CRITERIA, choiceMinConfidence: 0.6, noulYes: 0.7, noulNo: 0.3 });
s = run(DEFAULT_CRITERIA, { "1400000003": detail });
assert.equal(s["1400000003"].status, "kirmizi");
assert.equal(s["1400000003"].verified, true);
assert.ok(s["1400000003"].reasons.some((r) => /^Tutarsızlık:/.test(r.text)));

// Ayrıntılı analiz temiz çıkarsa: en üst puan ve "Tutarlı"
const cleanDetail = { score: 100, findings: [], reading: { descLevel: 0, schemaLevel: 0, tramer: false, agirHasar: "Hayır", titleClaim: "hatasiz" } };
s = run(DEFAULT_CRITERIA, { "1400000009": cleanDetail });
assert.equal(s["1400000009"].label, "Tutarlı");
assert.equal(s["1400000009"].score, 100);

// Kişisel liste sıralaması: doğrulanmış temiz > beyan temiz > bilgi yok > riskli
const items = ["1400000009", "1400000001", "1400000005", "1400000002"].map((id) => ({ ...parsed.rows.find((r) => r.ilanNo === id), cls: s[id] }));
assert.deepEqual(rankItems(items).map((i) => i.ilanNo.slice(-2)), ["09", "01", "05", "02"]);

console.log("sınıflandırma: kriterler, fiyat anomalisi, ayrıntılı analiz ve sıralama OK");
