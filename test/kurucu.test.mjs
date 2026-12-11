// Sayfa Kurucu: içerik doğrulama, uygunluk kuralları ve Jev cevaplarının bileşen seçimine çevrilmesi.
import assert from "node:assert/strict";
import fs from "node:fs";
import { validateContent, contentStats, safeHref, safeImage, ContentError } from "../web/public/shared/kurucu/content.js";
import { CATALOG } from "../web/public/shared/kurucu/catalog.js";
import { eligibility, buildComposeQuestions, interpretPicks } from "../web/public/shared/kurucu/secim.js";
import { PRESETS } from "../web/public/shared/kurucu/presets.js";

let n = 0;
const t = (name, fn) => { fn(); n++; console.log(`  ✓ ${name}`); };
const ch = (value, confidence = 0.8, probabilities = null) => ({ type: "choice", value, confidence, probabilities });

t("katalogdaki her bileşen dosyası var ve her bölümde en az bir aday", () => {
  for (const c of CATALOG) assert.ok(fs.existsSync(new URL(`../web/public/bilesen/hyperui/${c.file}.html`, import.meta.url)), c.file);
  for (const s of ["ust", "giris", "ozellikler", "adimlar", "rakamlar", "fiyatlar", "sss", "cagri", "alt"]) assert.ok(CATALOG.some((c) => c.section === s), s);
  assert.equal(new Set(CATALOG.map((c) => c.id)).size, CATALOG.length, "kimlikler tekil olmalı");
});

t("doğrulama: zorunlu alanlar, güvenli bağlantılar, sınırlar", () => {
  assert.throws(() => validateContent(null), ContentError);
  assert.throws(() => validateContent({ marka: "X" }), /giris\.baslik/);
  assert.equal(safeHref("javascript:alert(1)"), "#");
  assert.equal(safeHref("//kotu.example"), "#");
  assert.equal(safeHref("/koc"), "/koc");
  assert.equal(safeHref("mailto:a@b.co"), "mailto:a@b.co");
  assert.equal(safeImage("http://duz.example/a.jpg"), "", "yalnızca https görsel");
  const c = validateContent({ marka: "A", renk: "kırmızı", giris: { baslik: "Merhaba dünya", vurgu: "yok böyle" }, ozellikler: { liste: Array.from({ length: 20 }, (_, i) => ({ baslik: `Ö${i}`, metin: "x" })) } });
  assert.equal(c.renk, "#4f46e5", "geçersiz renk varsayılana döner");
  assert.equal(c.giris.vurgu, "", "başlıkta olmayan vurgu atılır");
  assert.equal(c.ozellikler.liste.length, 8, "en fazla 8 özellik");
  assert.equal(c.fiyatlar, null);
  assert.match(c.alt.metin, /© \d{4} A/);
});

t("uygunluk: görsel isteyen ve yerleşimi bozulacak adaylar elenir", () => {
  const base = PRESETS.fatura.icerik;
  const e = eligibility(validateContent(base));
  assert.ok(e.giris.elenen.some((x) => x.id === "giris_gorsel"), "görsel yokken fotoğraflı giriş elenmeli");
  const ids = e.ozellikler.adaylar.map((c) => c.id);
  assert.ok(!ids.includes("oz_kart3"), "8 özellik 3 sütuna dengeli sığmaz");
  assert.ok(ids.includes("oz_ikon4") && ids.includes("oz_kart2"));
  const g = eligibility(validateContent(PRESETS.guven.icerik));
  assert.ok(!g.ozellikler.adaylar.some((c) => c.id === "oz_ikon4"), "uzun açıklamalar 4 sütuna sığmaz");
  assert.deepEqual(g.fiyatlar.adaylar.map((c) => c.id), ["fiyat_coklu"], "4 paket için tek aday");
  assert.ok(eligibility(validateContent(PRESETS.kamp.icerik)).alt.adaylar.some((c) => c.id === "alt_iletisim"));
});

t("sorular: yalnızca birden çok uygun adayı olan bölümler sorulur, ölçütler adaylarla aynı", () => {
  const c = validateContent(PRESETS.guven.icerik);
  const q = buildComposeQuestions(c);
  assert.ok(!q.bolum_adimlar && !q.bolum_fiyatlar, "tek adaylı bölümler sorulmaz");
  const e = eligibility(c);
  for (const [k, v] of Object.entries(q)) {
    assert.equal(v.type, "choice");
    assert.deepEqual(Object.keys(v.criteria), e[k.slice(6)].adaylar.map((x) => x.id));
  }
});

t("seçim: Jev'in güvenli cevabı kullanılır; düşük güven ya da geçersiz cevapta kural devreye girer", () => {
  const c = validateContent(PRESETS.fatura.icerik);
  const p = interpretPicks(c, { bolum_giris: ch("giris_sol", 0.9, { giris_sol: 0.9, giris_orta: 0.08, giris_cizim: 0.02 }), bolum_sss: ch("sss_serit", 0.2), bolum_alt: ch("alt_iletisim", 0.99) });
  assert.equal(p.giris.id, "giris_sol");
  assert.equal(p.giris.kaynak, "jev");
  assert.equal(p.giris.olasiliklar.giris_sol, 0.9);
  assert.equal(p.sss.kaynak, "kural", "güveni 0.2 olan cevap kullanılmaz");
  assert.equal(p.sss.id, "sss_cizgi", "6 soru için kural: çizgili");
  assert.equal(p.alt.kaynak, "kural", "uygun olmayan aday (adres yok) seçilemez");
  assert.equal(p.rakamlar.kaynak, "tek");
  const none = interpretPicks(c, {});
  assert.ok(Object.values(none).every((x) => x.kaynak !== "jev"));
});

t("ölçümler", () => {
  const s = contentStats(validateContent(PRESETS.kamp.icerik));
  assert.equal(s.giris.gorsel, true);
  assert.equal(s.ozellikler.sayi, 3);
  assert.equal(s.alt.iletisim, true);
});

console.log(`\nkurucu: ${n} test geçti`);
