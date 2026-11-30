// Örnek ilan sayfalarını gerçek Chromium'da açıp parser'ı çalıştırır.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || "playwright");
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const parserSrc = fs.readFileSync(path.join(root, "extension/src/content/parser.js"), "utf8");
const fx = (n) => "file://" + path.join(root, "test/fixtures", n);

const browser = await chromium.launch();
const page = await browser.newPage();
async function parse(name) {
  await page.goto(fx(name));
  await page.addScriptTag({ content: parserSrc });
  return page.evaluate(() => IlanParser.parseListing(document, "https://www.sahibinden.com/ilan/vasita-otomobil-x-1234567890/detay"));
}

const c = await parse("ilan-corolla.html");
assert.equal(c.ok, true);
assert.equal(c.title, "SAHİBİNDEN HATASIZ 2019 TOYOTA COROLLA 1.6 VISION");
assert.equal(c.price, "985.000 TL");
assert.equal(c.fields.agirHasar, "Hayır");
assert.equal(c.fields.kmSayi, 85000);
assert.equal(c.ilanNo, "1234567890");
assert.equal(c.sentences.length, 5);
assert.match(c.sentences[2], /lokal boya vardır/);
assert.deepEqual(c.damage.orijinal, ["Kaput", "Tavan", "Sağ Ön Çamurluk", "Sol Ön Çamurluk", "Bagaj Kapağı"]);
assert.equal(c.damage.boyali.length + c.damage.degisen.length + c.damage.lokalBoyali.length, 0);

const k = await parse("ilan-clio.html");
assert.equal(k.damage.source, "tablo");
assert.deepEqual(k.damage.boyali, ["Sol Arka Kapı", "Bagaj Kapağı"]);
assert.deepEqual(k.damage.orijinal, ["Kaput", "Tavan"]);
assert.equal(k.sentences.length, 5);

const p = await parse("ilan-passat.html");
assert.equal(p.fields.agirHasar, "Evet");
assert.deepEqual(p.damage.degisen, ["Kaput", "Ön Tampon"]);
assert.deepEqual(p.damage.boyali, ["Sol Ön Çamurluk"]);
assert.equal(p.sentences.length, 3);

console.log("parser: 3 ilan OK");
console.log(JSON.stringify({ corolla: c.diagnostics, clio: k.diagnostics, passat: p.diagnostics }, null, 1));
await browser.close();
