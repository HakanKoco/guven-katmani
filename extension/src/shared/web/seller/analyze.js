// OTOMATİK KOPYA: web/public/shared/seller/analyze.js — burada düzenleme, "npm run sync" ile güncelle.
// İlan Koçu analizi: sunucu çağrıları + tarayıcıdaki hesaplar tek yerde.
// Hem eklentinin "Satıcı" sekmesi hem de web sayfası bu modülü kullanır; ortam bağımsızdır
// (base adresi ve fetch dışarıdan verilir).
import { summarizePhotos } from "./photocoach.js";
import { pricePosition } from "./price.js";
import { estimateRank } from "./rank.js";
import { overallScore, actionPlan } from "./report.js";
import { damageLevel } from "./parts.js";

const join = (base, path) => `${String(base || "").replace(/\/+$/, "")}${path}`;

export async function apiPost(base, path, body, { fetchImpl = fetch, timeoutMs = 40000 } = {}) {
  let res;
  try {
    res = await fetchImpl(join(base, path), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new Error("İlan Koçu sunucusuna ulaşılamadı. İnternet bağlantını ya da Ayarlar'daki İlan Koçu adresini kontrol et.");
  }
  let json = null;
  try { json = await res.json(); } catch { /* boş */ }
  if (!res.ok) throw new Error(json?.error || `Sunucu hatası (HTTP ${res.status}).`);
  return json;
}

export async function getHealth(base, { fetchImpl = fetch } = {}) {
  try {
    const res = await fetchImpl(join(base, "/api/health"), { signal: AbortSignal.timeout(10000) });
    return res.ok ? await res.json() : { text: null, photo: false };
  } catch {
    return { text: null, photo: false, offline: true };
  }
}

/** Tek fotoğraf: { analysis, score, tips, irrelevant } */
export const analyzePhoto = (base, dataUrl, opts) => apiPost(base, "/api/photo", { image: dataUrl }, opts);

/**
 * @param {object} p
 * @param {string} p.base                 İlan Koçu sunucusu (ör. https://guven-katmani.vercel.app)
 * @param {object} p.draft                satıcının taslağı (model, year, km, price, title, description, agirHasar, tramer, parts)
 * @param {object[]} [p.photos]           [{id, name, analysis}] (analiz edilmiş fotoğraflar)
 * @param {boolean} [p.photoEnabled]      sunucuda görsel model açık mı
 * @param {object[]} [p.competitors]      emsal ilanlar [{ilanNo, title, year, km, price, priceNum, t}]
 */
export async function runSellerAnalysis({ base, draft, photos = [], photoEnabled = true, competitors = [], fetchImpl = fetch }) {
  const [chk, txt] = await Promise.allSettled([
    apiPost(base, "/api/check", { draft }, { fetchImpl }),
    apiPost(base, "/api/text-coach", { draft }, { fetchImpl }),
  ]);
  const errors = [];
  const consistency = chk.status === "fulfilled" ? chk.value.consistency : (errors.push(`Tutarlılık: ${chk.reason.message}`), null);
  const text = txt.status === "fulfilled" ? txt.value.text : (errors.push(`Başlık ve açıklama: ${txt.reason.message}`), null);
  const titleRead = chk.status === "fulfilled" ? chk.value.titleRead : null;
  const provider = chk.status === "fulfilled" ? chk.value.provider : txt.status === "fulfilled" ? txt.value.provider : null;

  const photoSummary = photoEnabled || !photos.length
    ? summarizePhotos(photos, { damageLevel: damageLevel(draft) })
    : null;

  const price = pricePosition(draft, competitors);
  const flagged = Boolean(consistency?.items?.some((i) => i.severity !== "dusuk"));
  const rank = estimateRank({
    draft,
    titleBefore: titleRead || { hasar: "belirtilmemis", tramer: "belirtilmemis" },
    price,
    competitors,
    flagged,
  });
  const parts = { consistency, photos: photoSummary, price, text, rank };
  return { ...parts, overall: overallScore(parts), actions: actionPlan(parts), errors, provider, titleRead, at: Date.now() };
}
