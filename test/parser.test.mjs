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

// ---- Yayındaki gerçek ilan sayfasının yapısı (Aralık 2026): şema + parça listesi + dl bilgi listesi ----
const A8 = {
  orijinal: ["Ön Tampon", "Motor Kaputu", "Tavan", "Sağ Ön Kapı", "Sağ Arka Kapı", "Sol Arka Çamurluk", "Bagaj Kapağı", "Arka Tampon"],
  lokalBoyali: ["Sağ Ön Çamurluk", "Sağ Arka Çamurluk", "Sol Ön Çamurluk"],
  boyali: [],
  degisen: ["Sol Ön Kapı", "Sol Arka Kapı"],
};
const a = await parse("ilan-a8-sema.html");
assert.equal(a.ok, true);
assert.equal(a.damage.source, "şema");
for (const k of Object.keys(A8)) assert.deepEqual(a.damage[k], A8[k], `A8 şema: ${k}`);
assert.equal(a.price, "3.500.000 TL");
assert.equal(a.diagnostics.found.fiyat, ".classifiedPriceValue");
assert.equal(a.diagnostics.found.bilgiler, "dl.classifiedInfoList .classifiedInfoItem");
assert.equal(a.fields.ilanNo, "1000000002");
assert.equal(a.fields.kmSayi, 270000);
assert.equal(a.fields.agirHasar, "Hayır");
assert.equal(a.fields.marka, "Audi");
assert.ok(!Object.keys(a.info).some((k) => /cep|telefon/i.test(k)), "iletişim bilgisi toplanmaz");
// renk açıklaması (Orijinal / Lokal Boyalı / Boyalı / Değişen) ve harfler (LB, D) parça sanılmaz
const tumParcalar = Object.values(a.damage).filter(Array.isArray).flat();
assert.ok(!tumParcalar.some((p) => /^(LB|B|D)$|Orijinal|Boyalı$|Değişen$/.test(p)), tumParcalar.join(", "));

// Liste olmadan yalnızca araba çizimi: aynı sonuç (harfler ve sınıflardan)
const yalnizCizim = await page.evaluate(() => {
  document.querySelector(".car-damage-info-list").remove();
  return IlanParser.parseListing(document, location.href).damage;
});
for (const k of Object.keys(A8)) assert.deepEqual(yalnizCizim[k], A8[k], `yalnız çizim: ${k}`);

// "Boyalı" sınıfı (painted-new / B) ve tamamı orijinal şema
const boyaliVeOrijinal = await page.evaluate(() => {
  const parts = [...document.querySelectorAll(".car-parts > div")];
  parts.forEach((d) => { d.className = d.classList[0] + " original-new"; d.querySelector("span").textContent = ""; });
  const tamamiOrijinal = IlanParser.parseListing(document, location.href).damage;
  const tavan = document.querySelector(".car-parts > .roof");
  tavan.className = "roof painted-new"; tavan.querySelector("span").textContent = "B";
  return { tamamiOrijinal, tavanBoyali: IlanParser.parseListing(document, location.href).damage };
});
assert.equal(boyaliVeOrijinal.tamamiOrijinal.orijinal.length, 13);
assert.equal(boyaliVeOrijinal.tamamiOrijinal.available, true);
assert.deepEqual(boyaliVeOrijinal.tavanBoyali.boyali, ["Tavan"]);
assert.equal(boyaliVeOrijinal.tavanBoyali.orijinal.length, 12);

// "Benim ilanım" köprüsü: şemadaki parçalar İlan Koçu taslağına standart adlarıyla geçer
const { draftFromListing } = await import("../extension/src/shared/bridge.js");
const taslak = draftFromListing(a);
assert.equal(taslak.damageKnown, true);
assert.deepEqual(taslak.parts, {
  "Sağ Ön Çamurluk": "lokalBoyali", "Sağ Arka Çamurluk": "lokalBoyali", "Sol Ön Çamurluk": "lokalBoyali",
  "Sol Ön Kapı": "degisen", "Sol Arka Kapı": "degisen",
});
assert.equal(taslak.model, "Audi A8 3.0 TDI Quattro Long");
assert.deepEqual(taslak.vehicle, { marka: "Audi", seri: "A8", model: "3.0 TDI Quattro Long", kaynak: "ilan" });
assert.equal(taslak.km, "270.000");
assert.equal(taslak.agirHasar, "Hayır");

console.log("parser: 4 ilan OK (yayındaki gerçek şema dahil)");
console.log(JSON.stringify({ corolla: c.diagnostics, clio: k.diagnostics, passat: p.diagnostics }, null, 1));
await browser.close();
