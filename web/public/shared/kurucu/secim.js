// Sayfa Kurucu: Jev'e sorulacak sorular ve cevapların bileşen seçimine çevrilmesi.
// Her bölüm için tek bir "choice" sorusu: adaylar sabit, Jev yalnızca birini seçer ve olasılığını verir.
// Uygun olmayan adaylar (ör. görsel gerektiren ama görseli olmayan) soruya hiç konmaz.
import { presentSections, contentStats, SECTION_LABEL } from "./content.js";
import { candidatesFor } from "./catalog.js";

const cut = (s, n) => (s && s.length > n ? s.slice(0, n - 1) + "…" : s || "");

/** Her bölüm için uygun adaylar ve elenenler (gerekçesiyle). */
export function eligibility(content, stats = contentStats(content)) {
  const out = {};
  for (const sec of presentSections(content)) {
    const s = stats[sec];
    const all = candidatesFor(sec);
    const ok = [];
    const elenen = [];
    for (const c of all) {
      const r = c.uygun(s, content);
      if (r === true) ok.push(c);
      else elenen.push({ id: c.id, neden: r });
    }
    out[sec] = { adaylar: ok.length ? ok : all.slice(0, 1), elenen };
  }
  return out;
}

/** Jev'in okuyacağı içerik özeti: metinler kısaltılmış, ölçümler sayı olarak. */
export function buildComposeState(content, stats = contentStats(content)) {
  const c = content;
  return {
    marka: c.marka,
    menu: c.menu.map((l) => l.etiket),
    giris: { baslik: c.giris.baslik, metin: cut(c.giris.metin, 240), dugmeler: [c.giris.birincil?.etiket, c.giris.ikincil?.etiket].filter(Boolean), gorsel_var: Boolean(c.giris.gorsel), gorsel_aciklama: c.giris.gorsel_aciklama || undefined },
    ozellikler: c.ozellikler ? { baslik: c.ozellikler.baslik, liste: c.ozellikler.liste.map((x) => `${x.baslik}: ${cut(x.metin, 120)}`) } : undefined,
    adimlar: c.adimlar ? c.adimlar.liste.map((x) => x.baslik) : undefined,
    rakamlar: c.rakamlar ? c.rakamlar.liste.map((x) => `${x.deger} ${x.etiket}`) : undefined,
    fiyatlar: c.fiyatlar ? c.fiyatlar.liste.map((x) => `${x.ad} ${x.fiyat}${x.one_cikan ? " (öne çıkan)" : ""}, ${x.ozellikler.length} özellik`) : undefined,
    sss: c.sss ? c.sss.liste.map((x) => cut(x.soru, 90)) : undefined,
    cagri: c.cagri ? { baslik: c.cagri.baslik, dugmeler: [c.cagri.birincil?.etiket, c.cagri.ikincil?.etiket].filter(Boolean), gorsel_var: Boolean(c.cagri.gorsel) } : undefined,
    alt: { baglanti_sayisi: c.alt.baglantilar.length, adres_var: Boolean(c.alt.adres), saatler_var: Boolean(c.alt.saatler), eposta_var: Boolean(c.alt.eposta) },
    olcumler: stats,
  };
}

export function buildComposeQuestions(content, elig = eligibility(content)) {
  const q = {};
  for (const [sec, { adaylar }] of Object.entries(elig)) {
    if (adaylar.length < 2) continue;
    q[`bolum_${sec}`] = {
      type: "choice",
      instructions:
        `Bu web sitesinin ana sayfasındaki "${SECTION_LABEL[sec]}" bölümü için hazır bileşenlerden hangisi içeriğe en uygun? ` +
        "İçeriğin miktarına (öğe sayısı), metinlerin uzunluğuna, görsel olup olmadığına ve sitenin türüne (ürün, yazılım, yerel işletme…) bak. Bileşenin tasarımını değil, içerikle uyumunu değerlendir.",
      criteria: Object.fromEntries(adaylar.map((c) => [c.id, `${c.ad}: ${c.olcut}`])),
    };
  }
  return q;
}

function ruleBest(adaylar, s) {
  return [...adaylar].sort((a, b) => b.kural(s) - a.kural(s))[0];
}

/**
 * Cevapları bileşen seçimine çevirir. Jev'in seçimi güveni eşiğin üstündeyse kullanılır;
 * değilse (ya da cevap yoksa) kural puanı en yüksek aday seçilir ve bu açıkça işaretlenir.
 * @returns {{[section]: {id, kaynak:"jev"|"kural"|"tek", guven:number|null, olasiliklar:object|null, adaylar:string[], elenen:object[]}}}
 */
export function interpretPicks(content, answers, { minConfidence = 0.4, stats = contentStats(content), elig = eligibility(content, stats) } = {}) {
  const out = {};
  for (const [sec, { adaylar, elenen }] of Object.entries(elig)) {
    const ids = adaylar.map((c) => c.id);
    const base = { adaylar: ids, elenen };
    if (adaylar.length === 1) {
      out[sec] = { ...base, id: ids[0], kaynak: "tek", guven: null, olasiliklar: null };
      continue;
    }
    const a = answers?.[`bolum_${sec}`];
    const val = a && a.type === "choice" && ids.includes(a.value) ? a.value : null;
    const conf = val ? (typeof a.confidence === "number" ? a.confidence : null) : null;
    if (val && (conf == null || conf >= minConfidence)) {
      out[sec] = { ...base, id: val, kaynak: "jev", guven: conf, olasiliklar: a.probabilities || null };
    } else {
      out[sec] = { ...base, id: ruleBest(adaylar, stats[sec]).id, kaynak: "kural", guven: conf, olasiliklar: a?.probabilities || null };
    }
  }
  return out;
}
