// Taslak ilan simülatörü: aramadan varsayılan taslak, paketler, analiz taslağı ve sıra tablosu.
import assert from "node:assert/strict";
import { defaultDraft, packageOptions, analysisDraft, simTable, searchCategory, FORM_PARCALARI, PARTS } from "../extension/src/simulator/taslak.js";
import { estimateRank } from "../web/public/shared/seller/rank.js";
import { pricePosition } from "../web/public/shared/seller/price.js";
import { SECENEKLER } from "../extension/src/simulator/secenekler.js";

let n = 0;
const t = (name, fn) => { fn(); n++; console.log(`  ✓ ${name}`); };

const row = (i, o) => ({ ilanNo: String(1500000000 + i), title: `İlan ${i}`, model: "420d M Sport", year: "2014", km: "200.000", color: "Mavi", price: "2.000.000 TL", priceNum: 2000000, ...o });
const search = {
  url: "https://www.sahibinden.com/bmw-4-serisi-420d",
  title: "BMW 4 Serisi 420d Fiyatları & Modelleri sahibinden.com'da",
  category: { marka: "BMW", seri: "4 Serisi", model: "420d" },
  rows: [
    row(1, { km: "189.000", price: "2.880.000 TL", priceNum: 2880000 }),
    row(2, { km: "252.000", price: "1.919.000 TL", priceNum: 1919000, t: { hasar: "temiz", tramer: "belirtilmemis" } }),
    row(3, { km: "278.000", color: "Siyah", price: "1.895.000 TL", priceNum: 1895000, t: { hasar: "temiz", tramer: "belirtilmemis" } }),
    row(4, { year: "2016", model: "420d Luxury Line", km: "150.000", price: "2.400.000 TL", priceNum: 2400000, t: { hasar: "boya", tramer: "tramerli" } }),
    row(5, { km: "230.000", price: "2.100.000 TL", priceNum: 2100000, t: { hasar: "degisen", tramer: "belirtilmemis" } }),
    row(6, { km: "210.000", price: "1.990.000 TL", priceNum: 1990000, t: { hasar: "belirtilmemis", tramer: "belirtilmemis" } }),
  ],
};

console.log("taslak ilan simülatörü");
t("Sahibinden formunun seçenekleri gerçek formdan", () => {
  assert.ok(SECENEKLER.renk.includes("Füme") && SECENEKLER.renk.includes("Şampanya"));
  assert.deepEqual(SECENEKLER.agirHasar, ["Evet", "Hayır"]);
  assert.deepEqual(SECENEKLER.plaka, ["Türkiye (TR) Plakalı", "Mavi (MA) Plakalı", "Özel Plaka"]);
  assert.equal(SECENEKLER.il.length, 81);
});
t("boya-değişen tablosu Sahibinden formundaki 13 parça, standart adlarla", () => {
  assert.equal(FORM_PARCALARI.length, 13);
  assert.deepEqual([...FORM_PARCALARI].sort(), [...PARTS].sort());
  assert.equal(FORM_PARCALARI[8], "Sol Ön Kapı"); // damagepart-s9
});
t("Model sütunundan paketler, en çok görülen önce", () => {
  assert.deepEqual(packageOptions(search.rows, "420d"), [{ name: "M Sport", count: 5 }, { name: "Luxury Line", count: 1 }]);
});
t("varsayılan taslak aramadaki tipik ilan: yaygın yıl, paket, renk; o yılın ortanca km ve fiyatı", () => {
  const d = defaultDraft(search);
  assert.deepEqual(d.kategori, { marka: "BMW", seri: "4 Serisi", model: "420d", paket: "M Sport" });
  assert.equal(d.yil, "2014");
  assert.equal(d.km, "230.000");
  assert.equal(d.fiyat, "1.990.000");
  assert.equal(d.renk, "Mavi");
  assert.equal(d.baslik, "2014 BMW 4 Serisi 420d M Sport");
  assert.equal(d.agirHasar, "Hayır");
  assert.deepEqual(d.parts, {});
  assert.equal(d.searchUrl, search.url);
});
t("kategori yoksa sayfa başlığından", () => {
  assert.deepEqual(searchCategory({ title: "BMW 4 Serisi 420d Fiyatları & Modelleri" }), { marka: "BMW", seri: "4 Serisi", model: "420d" });
  assert.deepEqual(searchCategory({ title: "Audi A8 Fiyatları" }), { marka: "Audi", seri: "A8", model: "" });
  assert.equal(defaultDraft(null).baslik, "");
});
t("analiz taslağı Satıcı sekmesindekiyle aynı biçimde; tramer açıklamadan", () => {
  const sim = { ...defaultDraft(search), aciklama: "Sol ön kapı boyalı. 12.500 TL tramer kaydı var.", parts: { "Sol Ön Kapı": "boyali" } };
  const tr = (txt) => (/(\d{1,3}(?:\.\d{3})+) TL tramer/.exec(txt) ? { durum: "var", tutar: RegExp.$1 } : { durum: "bilinmiyor", tutar: "" });
  const d = analysisDraft(sim, tr);
  assert.equal(d.model, "BMW 4 Serisi 420d M Sport");
  assert.deepEqual(d.vehicle, { marka: "BMW", seri: "4 Serisi", model: "420d", paket: "M Sport", kaynak: "kategori" });
  assert.deepEqual(d.tramer, { durum: "var", tutar: "12.500" });
  assert.deepEqual(d.parts, { "Sol Ön Kapı": "boyali" });
  assert.equal(d.price, "1.990.000");
});
t("sıra tablosu: taslak estimateRank'in sırasında, önerilerle satırı kendi sırasında", () => {
  const draft = analysisDraft({ ...defaultDraft(search), fiyat: "2.600.000" }, null);
  const price = pricePosition(draft, search.rows);
  const rank = estimateRank({ draft, titleBefore: { hasar: "belirtilmemis", tramer: "belirtilmemis" }, price, competitors: search.rows });
  assert.equal(rank.available, true);
  assert.equal(rank.scores.length, 6);
  const rows = simTable(rank);
  const taslak = rows.find((r) => r.kind === "taslak");
  assert.equal(taslak.pos, rank.before);
  assert.equal(rows.filter((r) => r.kind !== "oneri").length, 7);
  if (rank.after < rank.before) assert.equal(rows.find((r) => r.kind === "oneri").pos, rank.after);
  // puanlar yüksekten düşüğe
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].score >= rows[i].score);
});

console.log(`\nsimülatör: ${n} test geçti`);
