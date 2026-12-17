// OTOMATİK KOPYA: web/public/shared/seller/rank.js — burada düzenleme, "npm run sync" ile güncelle.
// Liste sırası tahmini. Sahibinden'in sıralama algoritmasını BİLMİYORUZ; bu yüzden tahmin,
// alıcının liste satırında gördüğü iki sinyale dayanır: başlığın netliği/dürüstlüğü ve fiyatın emsallere göre yeri.
// Arayüz bunu "liste çekiciliği sırası" olarak ve açıklamasıyla gösterir.
import { parseNumber } from "../text.js";
import { damageLevel } from "./parts.js";

const CLARITY = { temiz: 80, boya: 72, degisen: 62, agir_hasar: 25, belirtilmemis: 45 };
const TRAMER = { tramersiz: 10, tramerli: 0, belirtilmemis: -5 };

export function clarityScore(t) {
  const h = CLARITY[t?.hasar] ?? CLARITY.belirtilmemis;
  const r = TRAMER[t?.tramer] ?? TRAMER.belirtilmemis;
  return Math.max(0, Math.min(100, h + r));
}

export function priceFactor(ratio) {
  if (ratio == null || !Number.isFinite(ratio)) return 60;
  if (ratio < 0.85) return 65; // fazla ucuz: şüphe
  if (ratio <= 1.0) return 100;
  if (ratio <= 1.15) return Math.round(100 - ((ratio - 1) / 0.15) * 40);
  return 45;
}

// flagged: satıcının kendi bilgileriyle çelişen bir iddia var (alıcı ilanı açınca Güven Katmanı kırmızı gösterir)
export const listScore = (t, ratio, flagged = false) =>
  Math.round(0.5 * (flagged ? 30 : clarityScore(t)) + 0.5 * priceFactor(ratio));

// Satıcı önerileri uygularsa başlık ne söyler?
export function titleAfter(draft, before) {
  const lvl = draftDamage(draft);
  const hasar = draft.agirHasar === "Evet" ? "agir_hasar" : lvl === 0 ? "temiz" : lvl === 3 ? "degisen" : "boya";
  const tramer = draft.tramer?.durum === "yok" ? "tramersiz" : draft.tramer?.durum === "var" ? "tramerli" : before?.tramer || "belirtilmemis";
  return { hasar, tramer };
}
const draftDamage = (d) => damageLevel(d);

/**
 * @param {object} p
 * @param {object} p.draft
 * @param {{hasar,tramer}} p.titleBefore   satıcının şu anki başlığının okuması
 * @param {object} p.price                 pricePosition() çıktısı
 * @param {object[]} p.competitors         [{ilanNo, priceNum, t:{hasar,tramer}}]
 * @param {boolean} [p.flagged]            tutarlılık kontrolünde yüksek/orta önemde bulgu var
 */
export function estimateRank({ draft, titleBefore, price, competitors, flagged = false }) {
  const comps = (competitors || []).filter((c) => !draft.ilanNo || String(c.ilanNo) !== String(draft.ilanNo));
  if (comps.length < 4 || !price?.available) return { available: false };
  const med = price.median;
  const compScores = comps.map((c) => listScore(c.t, (c.priceNum ?? parseNumber(c.price)) / med));
  const rankOf = (s) => 1 + compScores.filter((x) => x > s).length;

  const beforeScore = listScore(titleBefore, price.ratio, flagged);
  let afterRatio = price.ratio;
  if (price.status === "pahali" || price.ratio > price.p75 / med) afterRatio = Math.min(price.ratio, price.p75 / med);
  if (price.status === "ucuz") afterRatio = Math.max(price.ratio, price.p25 / med);
  const tAfter = titleAfter(draft, titleBefore);
  const afterScore = Math.max(beforeScore, listScore(tAfter, afterRatio));

  return {
    available: true,
    total: comps.length + 1,
    before: rankOf(beforeScore),
    after: rankOf(afterScore),
    beforeScore,
    afterScore,
    titleAfter: tAfter,
    // Simülasyon tablosu için: emsallerin aynı ölçekteki puanları
    scores: comps.map((c, i) => ({ ilanNo: c.ilanNo, title: c.title, year: c.year, km: c.km, price: c.price, score: compScores[i], t: c.t || null })),
  };
}
