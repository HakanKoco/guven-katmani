// Sayfa Kurucu: içerik şeması, doğrulama ve içerik ölçümleri.
// İçerik Türkçe anahtarlarla yazılır; model metin yazmaz, yalnızca bileşen seçer. Metnin tamamı kullanıcıdan gelir.

export const SECTIONS = ["ust", "giris", "ozellikler", "adimlar", "rakamlar", "fiyatlar", "sss", "cagri", "alt"];

export const SECTION_LABEL = {
  ust: "Üst menü",
  giris: "Giriş (hero)",
  ozellikler: "Özellikler",
  adimlar: "Adımlar",
  rakamlar: "Rakamlar",
  fiyatlar: "Fiyatlar",
  sss: "Sık sorulanlar",
  cagri: "Çağrı",
  alt: "Alt bilgi",
};

const LIMITS = { short: 80, title: 140, text: 600, list: 12, links: 8, features: 8, tierFeatures: 10 };

export class ContentError extends Error {}

const str = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);

/** Yalnızca güvenli bağlantılar: http(s), site içi yol, çapa, e-posta, telefon. */
export function safeHref(v) {
  const s = str(v, 300);
  if (!s) return "#";
  if (/^(https?:\/\/|\/(?!\/)|#|mailto:|tel:)/i.test(s)) return s;
  return "#";
}
export function safeImage(v) {
  const s = str(v, 500);
  return /^(https:\/\/|\/(?!\/))/i.test(s) ? s : "";
}
const link = (l) => (l && str(l.etiket, LIMITS.short) ? { etiket: str(l.etiket, LIMITS.short), adres: safeHref(l.adres) } : null);
const links = (v, max = LIMITS.links) => arr(v, max).map(link).filter(Boolean);

export function validateContent(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new ContentError("İçerik bir JSON nesnesi olmalı.");
  const c = {};
  c.marka = str(raw.marka, 60);
  if (!c.marka) throw new ContentError('"marka" alanı boş olamaz.');
  c.renk = /^#[0-9a-f]{6}$/i.test(raw.renk || "") ? raw.renk.toLowerCase() : "#4f46e5";
  c.menu = links(raw.menu, 7);
  c.dugme = link(raw.dugme);

  const g = raw.giris || {};
  c.giris = {
    baslik: str(g.baslik, LIMITS.title),
    vurgu: str(g.vurgu, 40),
    metin: str(g.metin, LIMITS.text),
    birincil: link(g.birincil),
    ikincil: link(g.ikincil),
    gorsel: safeImage(g.gorsel),
    gorsel_aciklama: str(g.gorsel_aciklama, 160),
  };
  if (!c.giris.baslik) throw new ContentError('"giris.baslik" alanı boş olamaz; sayfanın ana başlığı bu.');
  if (c.giris.vurgu && !c.giris.baslik.includes(c.giris.vurgu)) c.giris.vurgu = "";

  const block = (b, itemFn, max) => {
    if (!b || typeof b !== "object") return null;
    const liste = arr(b.liste, max).map(itemFn).filter(Boolean);
    return liste.length ? { baslik: str(b.baslik, LIMITS.title), metin: str(b.metin, LIMITS.text), liste } : null;
  };
  const titled = (x) => (x && str(x.baslik, LIMITS.short) ? { baslik: str(x.baslik, LIMITS.short), metin: str(x.metin, 400) } : null);

  c.ozellikler = block(raw.ozellikler, titled, LIMITS.features);
  c.adimlar = block(raw.adimlar, titled, 6);
  c.rakamlar = block(raw.rakamlar, (x) => (x && str(x.deger, 20) && str(x.etiket, 60) ? { deger: str(x.deger, 20), etiket: str(x.etiket, 60) } : null), 4);
  c.fiyatlar = block(raw.fiyatlar, (x) => {
    if (!x || !str(x.ad, 40) || !str(x.fiyat, 30)) return null;
    return {
      ad: str(x.ad, 40),
      fiyat: str(x.fiyat, 30),
      donem: str(x.donem, 30),
      aciklama: str(x.aciklama, 200),
      ozellikler: arr(x.ozellikler, LIMITS.tierFeatures).map((f) => str(f, 90)).filter(Boolean),
      one_cikan: x.one_cikan === true,
      dugme: link(x.dugme),
    };
  }, 4);
  c.sss = block(raw.sss, (x) => (x && str(x.soru, 160) && str(x.cevap, 600) ? { soru: str(x.soru, 160), cevap: str(x.cevap, 600) } : null), 10);

  const k = raw.cagri;
  c.cagri = k && str(k.baslik, LIMITS.title)
    ? { baslik: str(k.baslik, LIMITS.title), metin: str(k.metin, 300), birincil: link(k.birincil), ikincil: link(k.ikincil), not: str(k.not, 120), gorsel: safeImage(k.gorsel), gorsel_aciklama: str(k.gorsel_aciklama, 160) }
    : null;

  const a = raw.alt || {};
  c.alt = {
    metin: str(a.metin, 160) || `© ${new Date().getFullYear()} ${c.marka}`,
    baglantilar: links(a.baglantilar, 10),
    adres: str(a.adres, 200),
    saatler: str(a.saatler, 120),
    eposta: /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(str(a.eposta, 120)) ? str(a.eposta, 120) : "",
  };
  return c;
}

/** Bölüm var mı? Üst menü, giriş ve alt bilgi her zaman var. */
export function presentSections(c) {
  return SECTIONS.filter((s) => (["ust", "giris", "alt"].includes(s) ? true : Boolean(c[s])));
}

const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

/** Bileşen seçimini etkileyen, kodla ölçülebilen özellikler. */
export function contentStats(c) {
  const s = {};
  s.ust = { menu: c.menu.length, dugme: Boolean(c.dugme) };
  s.giris = {
    baslikUzunluk: c.giris.baslik.length,
    metinUzunluk: c.giris.metin.length,
    dugme: [c.giris.birincil, c.giris.ikincil].filter(Boolean).length,
    gorsel: Boolean(c.giris.gorsel),
    vurgu: Boolean(c.giris.vurgu),
  };
  if (c.ozellikler) {
    const l = c.ozellikler.liste;
    s.ozellikler = { sayi: l.length, ortMetin: avg(l.map((x) => x.metin.length)), enUzunMetin: Math.max(...l.map((x) => x.metin.length)), girisMetni: Boolean(c.ozellikler.metin), baslik: Boolean(c.ozellikler.baslik) };
  }
  if (c.adimlar) s.adimlar = { sayi: c.adimlar.liste.length };
  if (c.rakamlar) s.rakamlar = { sayi: c.rakamlar.liste.length };
  if (c.fiyatlar) {
    const l = c.fiyatlar.liste;
    s.fiyatlar = { sayi: l.length, oneCikan: l.some((x) => x.one_cikan), aciklama: l.some((x) => x.aciklama), ortOzellik: avg(l.map((x) => x.ozellikler.length)) };
  }
  if (c.sss) s.sss = { sayi: c.sss.liste.length, ortCevap: avg(c.sss.liste.map((x) => x.cevap.length)) };
  if (c.cagri) s.cagri = { metinUzunluk: c.cagri.metin.length, dugme: [c.cagri.birincil, c.cagri.ikincil].filter(Boolean).length, gorsel: Boolean(c.cagri.gorsel), not: Boolean(c.cagri.not) };
  s.alt = { baglanti: c.alt.baglantilar.length, iletisim: Boolean(c.alt.adres || c.alt.saatler || c.alt.eposta) };
  return s;
}
