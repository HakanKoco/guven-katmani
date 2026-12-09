// OTOMATİK KOPYA: web/public/shared/seller/price.js — burada düzenleme, "npm run sync" ile güncelle.
// Fiyat konumu: satıcının fiyatı, aynı aramadaki emsal ilanların neresinde duruyor?
// Not: bunlar İLAN fiyatlarıdır, gerçekleşen satış fiyatları değil. Arayüz bunu açıkça söyler.
import { parseNumber, fmtTL } from "../text.js";

function quantile(sorted, q) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function peersFor(draft, competitors) {
  const year = parseNumber(draft.year);
  const all = (competitors || [])
    .filter((c) => !draft.ilanNo || String(c.ilanNo) !== String(draft.ilanNo))
    .map((c) => ({ ...c, p: c.priceNum ?? parseNumber(c.price), y: parseNumber(c.year), k: parseNumber(c.km) }))
    .filter((c) => c.p);
  const near = year ? all.filter((c) => c.y && Math.abs(c.y - year) <= 1) : all;
  return near.length >= 4 ? { peers: near, scope: year ? "±1 yıl" : "tüm ilanlar" } : { peers: all, scope: "tüm ilanlar" };
}

export function pricePosition(draft, competitors) {
  const price = parseNumber(draft.price);
  if (!price) return { available: false, reason: "Fiyat girilmedi.", score: null, actions: [] };
  const { peers, scope } = peersFor(draft, competitors);
  if (peers.length < 4) {
    return {
      available: false,
      reason: competitors?.length
        ? "Karşılaştırma için en az 4 emsal ilan gerekli."
        : "Emsal ilan yok. Sahibinden'de aracının aramasını açıp eklentiden \"İlan Koçu'na gönder\" de.",
      score: null,
      actions: [],
    };
  }
  const prices = peers.map((c) => c.p).sort((a, b) => a - b);
  const med = quantile(prices, 0.5);
  const p10 = quantile(prices, 0.1);
  const p25 = quantile(prices, 0.25);
  const p75 = quantile(prices, 0.75);
  const p90 = quantile(prices, 0.9);
  const cheaper = prices.filter((p) => p < price).length;
  const percentile = Math.round((cheaper / prices.length) * 100);
  const ratio = price / med;

  const kms = peers.map((c) => c.k).filter(Boolean).sort((a, b) => a - b);
  const medKm = kms.length >= 3 ? quantile(kms, 0.5) : null;
  const km = parseNumber(draft.km);
  const kmNote = medKm && km ? (km < medKm * 0.85 ? "dusuk" : km > medKm * 1.15 ? "yuksek" : "benzer") : null;

  let status = "uygun";
  if (price > p90 || ratio > 1.15) status = "pahali";
  else if (price < p10 || ratio < 0.85) status = "ucuz";
  const inBand = price >= p25 * 0.98 && price <= p75 * 1.02; // küçük sapmalar bant içinde sayılır
  const score = status === "pahali" ? 40 : status === "ucuz" ? 60 : inBand ? 100 : 80;

  const actions = [];
  if (status === "pahali") {
    actions.push({
      key: "fiyat_pahali",
      text: `Fiyatın emsallerin %${percentile}'inden yüksek. Dengeli bant ${fmtTL(med)} – ${fmtTL(p75)}.` +
        (kmNote === "dusuk" ? " Km'n emsallerden düşük; bandın üst ucunu savunabilirsin, bunu açıklamada belirt." : ""),
      gain: Math.round((100 - score) * 0.2),
    });
  } else if (status === "ucuz") {
    actions.push({
      key: "fiyat_ucuz",
      text: `Fiyatın emsallerin çok altında (medyan ${fmtTL(med)}). Alıcılar şüphelenebilir; Güven Katmanı "hatasız ama fazla ucuz" diye işaretler. Ucuzluğun nedenini açıklamaya yaz ya da fiyatı ${fmtTL(p25)} civarına çek.`,
      gain: Math.round((100 - score) * 0.2),
    });
  } else if (!inBand) {
    actions.push({ key: "fiyat_bant", text: `Fiyatını ${fmtTL(p25)} – ${fmtTL(p75)} bandına yaklaştırmak görünürlüğü artırır.`, gain: Math.round((100 - score) * 0.2) });
  }

  return {
    available: true,
    scope,
    n: peers.length,
    price,
    median: med,
    p25,
    p75,
    min: prices[0],
    max: prices[prices.length - 1],
    percentile,
    ratio,
    status,
    score,
    kmNote,
    medianKm: medKm,
    bands: { hizli: [p25, med], dengeli: [med, p75] },
    actions,
  };
}
