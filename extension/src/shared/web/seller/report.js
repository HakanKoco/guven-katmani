// OTOMATİK KOPYA: web/public/shared/seller/report.js — burada düzenleme, "npm run sync" ile güncelle.
// Dört kartın sonuçlarını tek bir "İlan puanı"na ve etkisine göre sıralı bir yapılacaklar listesine çevirir.

export const WEIGHTS = { tutarlilik: 0.3, fotograf: 0.3, fiyat: 0.2, metin: 0.2 };

export function overallScore({ consistency, photos, price, text }) {
  const parts = [
    ["tutarlilik", consistency?.score],
    ["fotograf", photos ? photos.score : null],
    ["fiyat", price?.available ? price.score : null],
    ["metin", text?.score],
  ].filter(([, v]) => v != null);
  if (!parts.length) return null;
  const wsum = parts.reduce((s, [k]) => s + WEIGHTS[k], 0);
  return Math.round(parts.reduce((s, [k, v]) => s + WEIGHTS[k] * v, 0) / wsum);
}

export function actionPlan({ consistency, photos, price, text, rank }) {
  const acts = [];
  (consistency?.items || []).forEach((i) =>
    acts.push({ area: "Tutarlılık", key: `t_${i.id}`, text: i.fix, why: `Alıcı bunu görecek: ${i.buyerSees}`, gain: Math.round(i.gain * WEIGHTS.tutarlilik) || 1 }),
  );
  (photos?.actions || []).forEach((a) => acts.push({ area: "Fotoğraf", key: a.key, text: a.text, gain: a.gain }));
  (price?.actions || []).forEach((a) => acts.push({ area: "Fiyat", key: a.key, text: a.text, gain: a.gain }));
  if (text) {
    text.title.issues.forEach((i) => acts.push({ area: "Başlık", key: `b_${i.key}`, text: i.text, gain: Math.max(1, Math.round(i.gain * WEIGHTS.metin)) }));
    if (text.kacamak) acts.push({ area: "Açıklama", key: "kacamak", text: "\"Detaylar telefonda\" yerine bilgileri yazılı ver.", gain: 3 });
    text.missing.forEach((m) => acts.push({ area: "Açıklama", key: `m_${m.key}`, text: `Eksik bilgi: ${m.label}. Örnek cümle: "${m.template}"`, gain: m.gain }));
  }
  if (rank?.available && rank.after < rank.before) {
    acts.push({
      area: "Başlık",
      key: "baslik_oneri",
      text: `Başlığı dürüst ve net yaz: "${text?.title?.suggestion || ""}"`,
      why: `Tahmini liste çekiciliği sırası ${rank.before} → ${rank.after}`,
      gain: Math.max(2, Math.min(8, rank.before - rank.after)),
    });
  }
  return acts.sort((a, b) => b.gain - a.gain);
}
