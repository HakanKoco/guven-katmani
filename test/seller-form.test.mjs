// İlan verme formu okuyucusu: kaydedilmiş gerçek form yapısını (kişisel bilgiler çıkarılmış) Chromium'da açar,
// satıcı gibi doldurur ve okunan taslağı denetler.
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || "playwright");

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const src = fs.readFileSync(path.join(root, "extension/src/content/seller-form-parser.js"), "utf8");
const URL_ = "https://banaozel.sahibinden.com/ilan-ver/adim-2?classifiedId=1000000001";
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto("file://" + path.join(root, "test/fixtures/ilan-ver-adim-2.html"));
await page.addScriptTag({ content: src });
const oku = () => page.evaluate((u) => IlanFormu.readForm(document, u), URL_);
let n = 0;
const t = async (ad, fn) => { await fn(); n++; console.log(`  ✓ ${ad}`); };

await t("boş form: araç bilgisi okunur, bütün alanlar bulunur, boş alanlar listelenir", async () => {
  const r = await oku();
  assert.equal(r.ok, true);
  assert.equal(r.draft.ilanNo, "1000000001");
  assert.equal(r.draft.model, "BMW 5 Serisi 520i M Sport");
  assert.deepEqual(r.draft.vehicle, { marka: "BMW", seri: "5 Serisi", model: "520i", paket: "M Sport", kaynak: "kategori" });
  assert.equal(r.draft.year, "2021");
  assert.deepEqual(r.diagnostics.missing, [], "formda bulunamayan alan olmamalı");
  assert.deepEqual(r.diagnostics.empty, ["İlan başlığı", "Açıklama", "Fiyat", "KM", "Ağır hasar kaydı", "Boya-değişen şeması"]);
  assert.equal(r.draft.description, "", "editörün yer tutucu metni açıklama sayılmaz");
  assert.equal(r.draft.damageKnown, false);
  assert.equal(r.diagnostics.damageRows, 13);
  assert.equal(r.diagnostics.vehicle["Vites"], "Otomatik");
});

await t("dolu form: başlık, açıklama, fiyat, km, ağır hasar ve şema okunur", async () => {
  await page.fill("#title", "SAHİBİNDEN HATASIZ 2021 BMW 520İ M SPORT");
  await page.fill(".ql-editor", "Araç hatasızdır.\nSadece sol ön kapıda boya var, 8.500 TL tramer kaydı var.");
  await page.evaluate(() => document.querySelector(".ql-editor").classList.remove("ql-blank")); // Quill doluyken bu sınıfı kaldırır
  await page.fill("#price", "1.850.000");
  await page.fill("#a4", "62.000");
  await page.selectOption("#a116445", { label: "Hayır" });
  // sol ön kapı boyalı, ön tampon lokal boyalı, bagaj kapağı değişen, diğerleri orijinal
  for (let i = 1; i <= 13; i++) await page.check(`#s${i}_-1-input`);
  await page.check("#s9_101962-input");
  await page.check("#s1_116179-input");
  await page.check("#s12_101968-input");
  const r = await oku();
  assert.equal(r.draft.title, "SAHİBİNDEN HATASIZ 2021 BMW 520İ M SPORT");
  assert.equal(r.draft.description, "Araç hatasızdır.\nSadece sol ön kapıda boya var, 8.500 TL tramer kaydı var.");
  assert.equal(r.draft.price, "1.850.000");
  assert.equal(r.draft.km, "62.000");
  assert.equal(r.draft.agirHasar, "Hayır");
  assert.deepEqual(r.draft.parts, { "Ön Tampon": "lokalBoyali", "Sol Ön Kapı": "boyali", "Bagaj Kapağı": "degisen" });
  assert.equal(r.draft.damageKnown, true);
  assert.deepEqual(r.draft.tramer, { durum: "var", tutar: "8.500" });
  assert.equal(r.diagnostics.tramerFrom, "aciklama");
  assert.deepEqual(r.diagnostics.empty, []);
});

await t("\"Aracımın boyanan ya da değişen parçası yok\" işaretliyse bütün parçalar orijinal", async () => {
  await page.check("input#allOriginalDamage");
  const r = await oku();
  assert.deepEqual(r.draft.parts, {});
  assert.equal(r.draft.damageKnown, true);
  assert.equal(r.diagnostics.allOriginal, true);
});

await t("tramer yalnızca 'tramer' geçen cümleden okunur", async () => {
  const tr = (s) => page.evaluate((x) => IlanFormu.tramerFromText(x), s);
  assert.deepEqual(await tr("Araç tramersizdir."), { durum: "yok", tutar: "", kaynak: "aciklama" });
  assert.deepEqual(await tr("Tramer kaydı yok, 2021 model."), { durum: "yok", tutar: "", kaynak: "aciklama" });
  assert.deepEqual(await tr("62.000 km'de. Toplam 12.300 TL tramer."), { durum: "var", tutar: "12.300", kaynak: "aciklama" });
  assert.equal((await tr("62.000 km, bakımlı.")).durum, "bilinmiyor", "tramer geçmeyen metindeki sayı tramer sayılmaz");
});

await browser.close();
console.log(`\nilan verme formu: ${n} test geçti`);
