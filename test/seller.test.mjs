// Satıcı tarafı (İlan Koçu) motorları için birim testleri. Node, tarayıcı gerekmez.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compare } from "../extension/src/background/compare.js";
import { buildQuestions } from "../extension/src/background/questions.js";
import { encodePayload, coachUrl, competitorsPayload, listingPayload } from "../extension/src/shared/bridge.js";
import { damageFromDraft, damageLevel, damageCounts } from "../web/public/shared/seller/parts.js";
import { toListing, honestPhrase, sellerConsistency } from "../web/public/shared/seller/consistency.js";
import { suggestTitle, interpretTextCoach, buildTextCoachQuestions } from "../web/public/shared/seller/textcoach.js";
import { scorePhoto, summarizePhotos } from "../web/public/shared/seller/photocoach.js";
import { pricePosition } from "../web/public/shared/seller/price.js";
import { estimateRank, listScore } from "../web/public/shared/seller/rank.js";
import { overallScore, actionPlan, WEIGHTS } from "../web/public/shared/seller/report.js";
import { COPIES } from "../scripts/sync-shared.mjs";
import { slugify, vehicleOf, searchUrlFor, searchFit, vehicleLabel } from "../web/public/shared/seller/emsal.js";

let n = 0;
const t = (name, fn) => { fn(); n++; console.log(`  ✓ ${name}`); };

const base = {
  model: "BMW 320i M Sport", year: "2021", km: "48.000", price: "3.390.000",
  title: "SAHİBİNDEN HATASIZ 2021 BMW 320İ M SPORT!!",
  description: "Araç hatasızdır, kazasızdır.\nSadece sol ön kapıda park sırasında oluşan çizik nedeniyle boya vardır.\nBakımları yetkili serviste yapıldı.\nCiddi alıcılar arasın, detaylar telefonda.",
  agirHasar: "Hayır", tramer: { durum: "var", tutar: "8.500" }, parts: { "Sol Ön Kapı": "boyali" },
};
const ch = (value, confidence = 0.9) => ({ type: "choice", value, confidence });
const nl = (p) => ({ type: "noul", p });

console.log("parçalar");
t("şemadan hasar seviyesi", () => {
  assert.equal(damageLevel({ parts: {} }), 0);
  assert.equal(damageLevel({ parts: { Tavan: "lokalBoyali" } }), 1);
  assert.equal(damageLevel({ parts: { Tavan: "boyali" } }), 2);
  assert.equal(damageLevel({ parts: { Tavan: "boyali", "Motor Kaputu": "degisen" } }), 3);
  const d = damageFromDraft(base);
  assert.deepEqual(d.boyali, ["Sol Ön Kapı"]);
  assert.equal(d.available, true);
  assert.equal(damageCounts(base).boya, 1);
});

console.log("tutarlılık");
t("dürüst ifade şemadan ve tramerden üretilir", () => {
  assert.equal(honestPhrase(base), "1 parça boyalı, 8.500 TL tramerli");
  assert.equal(honestPhrase({ parts: {}, tramer: { durum: "yok" } }), "Boyasız değişensiz, Tramersiz");
});
t("toListing, eklentinin karşılaştırma motoruna uygun ilan üretir", () => {
  const l = toListing(base);
  assert.ok(l.sentences.length >= 4);
  assert.equal(l.fields.agirHasar, "Hayır");
  const qs = buildQuestions(l);
  assert.ok(qs.baslik_iddia && qs.aciklama_hasar);
});
t("'hatasız' başlık + boyalı şema → yüksek önemli bulgu ve düzeltme", () => {
  const l = toListing(base);
  const res = compare(l, { baslik_iddia: ch("hatasiz"), aciklama_iddia: ch("hatasiz"), aciklama_hasar: ch("boya"), tramer: nl(0.1), kacamak: nl(0.9), iddia_cumlesi: ch("c1"), hasar_cumlesi: ch("c2") },
    { choiceMinConfidence: 0.6, noulYes: 0.7, noulNo: 0.3 });
  const c = sellerConsistency(base, res);
  assert.ok(c.items.some((i) => i.id === "iddia-sema" && i.severity === "yuksek"));
  assert.ok(c.items.every((i) => i.fix && i.buyerSees));
  assert.ok(c.items.some((i) => i.id === "tramer-iddia"), "tramer varken 'hatasız' iddiası bulgu olmalı");
  assert.equal(c.badge, false);
  assert.ok(c.score < 50);
});
t("tutarlı ilan rozet alır", () => {
  const d = { ...base, title: "2021 BMW 320i M Sport 48.000 km, 1 parça boyalı, 8.500 TL tramerli", description: "Sol ön kapı boyalıdır. 8.500 TL tramer kaydı var. Bakımları yetkili serviste yapıldı." };
  const res = compare(toListing(d), { baslik_iddia: ch("kismi"), aciklama_iddia: ch("kismi"), aciklama_hasar: ch("boya"), tramer: nl(0.95), kacamak: nl(0.05) },
    { choiceMinConfidence: 0.6, noulYes: 0.7, noulNo: 0.3 });
  const c = sellerConsistency(d, res);
  assert.equal(c.items.filter((i) => i.severity !== "dusuk").length, 0, JSON.stringify(c.items));
  assert.equal(c.badge, true);
});

console.log("başlık ve açıklama");
t("önerilen başlık dürüst ifadeyi içerir, büyük harf ve ünlem uyarısı", () => {
  assert.equal(suggestTitle(base), "2021 BMW 320i M Sport, 48.000 km, 1 parça boyalı, 8.500 TL tramerli");
  const qs = buildTextCoachQuestions(base);
  assert.ok(qs.baslik_abarti && qs.info_tramer && qs.kacamak);
  const answers = Object.fromEntries(Object.keys(qs).map((k) => [k, nl(0.05)]));
  answers.info_boya_degisen = nl(0.95);
  answers.kacamak = nl(0.9);
  const r = interpretTextCoach(base, answers);
  assert.ok(r.title.issues.some((i) => i.key === "buyuk_harf"));
  assert.ok(r.title.issues.some((i) => i.key === "unlem"));
  assert.ok(r.missing.some((m) => m.key === "tramer"));
  assert.ok(r.present.some((p) => p.key === "boya_degisen"));
  assert.match(r.descriptionTemplate, /Tramer kaydı: 8\.500 TL/);
  assert.ok(r.kacamak);
});

console.log("fotoğraf");
const ph = (id, aci, extra = {}) => ({ id, name: `${id}.jpg`, analysis: { arac_mi: "arac", aci, isik: "iyi", netlik: "net", arka_plan: "sade", arac_temizligi: "temiz", kadraj: "iyi", plaka: "gorunmuyor", ...extra } });
t("iyi fotoğraf 100, karanlık fotoğraf düşük ve ipucu verir, araç yoksa alakasız", () => {
  assert.equal(scorePhoto(ph(1, "yan").analysis).score, 100);
  const dark = scorePhoto(ph(2, "yan", { isik: "kotu" }).analysis);
  assert.ok(dark.score < 100 && dark.tips.length);
  assert.equal(scorePhoto(ph(3, "diger", { arac_mi: "arac_degil" }).analysis).irrelevant, true);
});
t("eksik açılar, kapak seçimi ve sıra", () => {
  const s = summarizePhotos([ph("a", "yan"), ph("b", "on_capraz", { isik: "kotu" }), ph("c", "on_capraz"), ph("d", "arka_capraz")], { damageLevel: 2 });
  assert.equal(s.cover.id, "c", "aynı açıda daha iyi olan kapak olmalı");
  assert.deepEqual(s.missingRequired, ["ic_on_konsol", "gosterge_km"]);
  assert.equal(s.order[0], "c");
  assert.ok(s.actions.some((a) => a.key === "hasar_foto"), "boyalı araçta hasar fotoğrafı önerilmeli");
  assert.ok(s.actions.some((a) => a.key === "az_foto"));
  assert.equal(summarizePhotos([]).score, 0);
});

console.log("fiyat ve sıra");
const comps = [3.2, 3.25, 3.3, 3.28, 3.35, 3.31, 3.22, 3.4, 3.15, 3.6].map((m, i) => ({ ilanNo: String(100 + i), year: "2021", km: "60.000", priceNum: Math.round(m * 1e6), t: { hasar: i % 3 ? "temiz" : "boya", tramer: "tramersiz" } }));
t("pahalı fiyat bulunur, bant önerilir", () => {
  const p = pricePosition({ ...base, price: "3.900.000" }, comps);
  assert.equal(p.status, "pahali");
  assert.ok(p.actions.length);
  assert.ok(p.bands.dengeli[1] <= p.p75 + 1);
  assert.equal(pricePosition({ ...base, price: "" }, comps).available, false);
  assert.equal(pricePosition(base, comps.slice(0, 3)).available, false);
});
t("bant içindeki fiyat tam puan alır", () => {
  const p = pricePosition({ ...base, price: "3.290.000" }, comps);
  assert.equal(p.status, "uygun");
  assert.equal(p.score, 100);
});
t("tutarsız ilanın sırası iyileşir, tutarlı ilanın sırası öneriyle kötüleşmez", () => {
  const price = pricePosition(base, comps);
  const bad = estimateRank({ draft: base, titleBefore: { hasar: "temiz", tramer: "belirtilmemis" }, price, competitors: comps, flagged: true });
  assert.ok(bad.available);
  assert.ok(bad.after <= bad.before, JSON.stringify(bad));
  assert.ok(bad.before > 1);
  const good = estimateRank({ draft: base, titleBefore: { hasar: "boya", tramer: "tramerli" }, price, competitors: comps, flagged: false });
  assert.ok(good.after <= good.before);
  assert.ok(listScore({ hasar: "temiz", tramer: "tramersiz" }, 1, true) < listScore({ hasar: "boya", tramer: "tramerli" }, 1, false),
    "çelişkili 'hatasız' başlık, dürüst başlıktan yüksek puan almamalı");
});

console.log("rapor");
t("ağırlıklar toplamı 1, puan ve plan", () => {
  assert.equal(Object.values(WEIGHTS).reduce((a, b) => a + b, 0).toFixed(5), "1.00000");
  assert.equal(overallScore({ consistency: { score: 100 }, photos: { score: 100 }, price: { score: 100, available: true }, text: { score: 100 } }), 100);
  const plan = actionPlan({ consistency: { items: [{ id: "x", fix: "düzelt", gain: 30, severity: "yuksek", buyerSees: "a" }] }, photos: { actions: [{ key: "y", text: "çek", gain: 3 }] }, price: { actions: [] }, text: { missing: [], title: { issues: [] } } });
  assert.ok(plan.length >= 2);
  assert.ok(plan[0].gain >= plan[1].gain);
});

console.log("eklenti köprüsü");
const decode = (s) => {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
};
t("Türkçe karakterli veri base64url ile bozulmadan taşınır", () => {
  const obj = { title: "Şahin ğüşıöç İĞÜŞÖÇ ✓", n: [1, 2] };
  const enc = encodePayload(obj);
  assert.doesNotMatch(enc, /[+/=]/);
  assert.deepEqual(decode(enc), obj);
  assert.equal(coachUrl("https://x.app/", "ilan", obj), `https://x.app/koc#ilan=${enc}`);
});
t("liste ve ilan paketleri", () => {
  const rows = [{ ilanNo: "1", title: "A", year: "2021", km: "1", price: "1 TL", priceNum: 1 }, { ilanNo: "2", title: "B", year: "2020", km: "2", price: "2 TL", priceNum: 2 }];
  const cache = { k1: { answers: { baslik_hasar: ch("temiz"), baslik_tramer: ch("tramersiz", 0.3) } } };
  const p = competitorsPayload({ rows, page: { url: "u", title: "T" } }, cache, (r) => `k${r.ilanNo}`);
  assert.equal(p.rows.length, 2);
  assert.deepEqual(p.rows[0].t, { hasar: "temiz", tramer: null }, "düşük güvenli cevap kullanılmamalı");
  assert.equal(p.rows[1].t, undefined);
  const l = listingPayload({ ilanNo: "9", title: "X", descriptionText: "Y", price: "1 TL", fields: { marka: "BMW", seri: "3 Serisi", model: "320i", yil: "2021", km: "5", agirHasar: "Hayır" }, damage: { available: true, lokalBoyali: [], boyali: ["Tavan"], degisen: [] } });
  assert.equal(l.model, "BMW 3 Serisi 320i");
  assert.deepEqual(l.damage.boyali, ["Tavan"]);
});

console.log("emsal araması");
t("Türkçe karakterli kategori adları Sahibinden adresine çevrilir", () => {
  assert.equal(slugify("Mercedes - Benz"), "mercedes-benz");
  assert.equal(slugify("5 Serisi"), "5-serisi");
  assert.equal(slugify("Şahin 1.6 Doğan SLX"), "sahin-1-6-dogan-slx");
});
t("formdaki kategori yolundan arama: marka-seri-model, yıl ±1", () => {
  const v = { marka: "BMW", seri: "5 Serisi", model: "520i", paket: "M Sport", kaynak: "kategori" };
  assert.equal(searchUrlFor(v, "2021"), "https://www.sahibinden.com/bmw-5-serisi-520i?a5_min=2020&a5_max=2022");
  assert.equal(searchUrlFor(v, ""), "https://www.sahibinden.com/bmw-5-serisi-520i");
  assert.equal(vehicleLabel(v), "BMW 5 Serisi 520i");
  // yayındaki ilandan gelen modelde kategori düzeyi bilinmez: marka-seri ile aranır
  assert.equal(searchUrlFor({ marka: "Audi", seri: "A8", model: "3.0 TDI Quattro Long", kaynak: "ilan" }, "2012"), "https://www.sahibinden.com/audi-a8?a5_min=2011&a5_max=2013");
  assert.equal(searchUrlFor({ marka: "BMW", seri: "", kaynak: "kategori" }, "2021"), null);
});
t("son arama yalnızca aynı marka ve seriye aitse emsal sayılır", () => {
  const v = { marka: "BMW", seri: "5 Serisi", model: "520i", kaynak: "kategori" };
  const s = (url, title = "") => ({ url, title });
  assert.equal(searchFit(s("https://www.sahibinden.com/bmw-5-serisi-520i?a5_min=2020"), v), "model");
  assert.equal(searchFit(s("https://www.sahibinden.com/bmw-5-serisi"), v), "seri");
  assert.equal(searchFit(s("https://www.sahibinden.com/bmw-3-serisi-320i", "BMW 3 Serisi 320i Fiyatları"), v), null);
  assert.equal(searchFit(s("https://www.sahibinden.com/audi-a8"), v), null);
  assert.equal(searchFit(s("https://www.sahibinden.com/otomobil?query_text=520i", "BMW 5 Serisi 520i Fiyatları & Modelleri"), v), "model");
  assert.equal(searchFit(null, v), null);
  assert.equal(searchFit(s("https://www.sahibinden.com/bmw-3-serisi-320i"), null), "bilinmiyor");
});
t("elle yazılan modelden araç: ilk kelime marka, sonraki seri", () => {
  assert.deepEqual(vehicleOf({ model: "BMW 320i M Sport" }), { marka: "BMW", seri: "320i", model: "", kaynak: "yazi" });
  assert.equal(vehicleOf({ model: "BMW 5 Serisi 520i" }).seri, "5 Serisi");
  assert.equal(vehicleOf({ model: "" }), null);
  assert.equal(searchFit({ url: "https://www.sahibinden.com/bmw-3-serisi-320i" }, vehicleOf({ model: "BMW 320i M Sport" })), "seri");
  assert.equal(searchFit({ url: "", title: "örnek BMW 320i araması" }, vehicleOf({ model: "BMW 320i M Sport" })), "seri");
  assert.equal(searchFit({ url: "https://www.sahibinden.com/bmw-5-serisi-520i" }, vehicleOf({ model: "BMW 320i M Sport" })), null);
  // kategori bilgisi varsa yazıya değil ona bakılır
  assert.equal(vehicleOf({ model: "x", vehicle: { marka: "Audi", seri: "A8", kaynak: "ilan" } }).marka, "Audi");
});
t("yayındaki ilan paketi araç bilgisini taşır", () => {
  const l = listingPayload({ fields: { marka: "Audi", seri: "A8", model: "3.0 TDI Quattro Long" } });
  assert.deepEqual(l.vehicle, { marka: "Audi", seri: "A8", model: "3.0 TDI Quattro Long", kaynak: "ilan" });
  assert.equal(listingPayload({ fields: {} }).vehicle, null);
});

console.log("paylaşılan motor kopyaları");
t("eklenti ve web arasındaki kopyalar güncel (npm run sync)", () => {
  for (const { from, to } of COPIES) {
    const src = readFileSync(new URL(`../${from}`, import.meta.url), "utf8");
    const dst = readFileSync(new URL(`../${to}`, import.meta.url), "utf8");
    assert.ok(dst.endsWith(src), `${to} eski; 'npm run sync' çalıştır`);
  }
});

console.log(`\n${n} test geçti`);
