// OTOMATİK KOPYA: web/public/shared/seller/consistency.js — burada düzenleme, "npm run sync" ile güncelle.
// Satıcı için tutarlılık ön kontrolü: alıcı tarafındaki motorun (compare.js) aynısı,
// ama bulgular "alıcı bunu kırmızı görecek → şöyle düzelt" diliyle sunulur.
import { splitSentences, parseNumber } from "../text.js";
import { damageFromDraft, damageCounts } from "./parts.js";

export function toListing(draft) {
  const sentences = splitSentences(draft.description || "");
  return {
    ok: true,
    title: (draft.title || "").trim(),
    price: draft.price ? String(draft.price) : "",
    sentences,
    sentencesTruncated: false,
    fields: {
      agirHasar: draft.agirHasar || "",
      yil: draft.year ? String(draft.year) : "",
      km: draft.km ? String(draft.km) : "",
      kmSayi: parseNumber(draft.km),
      tramer: draft.tramer?.durum === "var" && draft.tramer?.tutar ? `${draft.tramer.tutar} TL` : "",
    },
    damage: damageFromDraft(draft),
  };
}

// Satıcının verdiği yapılandırılmış bilgilerden dürüst bir başlık ifadesi üretir (şablon, model yazmaz).
export function honestPhrase(draft) {
  const c = damageCounts(draft);
  const bits = [];
  if (draft.agirHasar === "Evet") bits.push("Ağır hasar kayıtlı");
  if (c.degisen) bits.push(`${c.degisen} parça değişen`);
  if (c.boya) bits.push(`${c.boya} parça boyalı`);
  if (c.lokal) bits.push(`${c.lokal} parça lokal boyalı`);
  if (!c.degisen && !c.boya && !c.lokal && draft.agirHasar !== "Evet") bits.push("Boyasız değişensiz");
  if (draft.tramer?.durum === "yok") bits.push("Tramersiz");
  else if (draft.tramer?.durum === "var") bits.push(draft.tramer.tutar ? `${new Intl.NumberFormat("tr-TR").format(parseNumber(draft.tramer.tutar))} TL tramerli` : "Tramerli");
  return bits.join(", ");
}

const FIX = {
  "iddia-sema": (d) => `Başlık ya da açıklamadaki "hatasız / boyasız" ifadesini kaldır. Şemaya uygun dürüst ifade: "${honestPhrase(d)}".`,
  "iddia-aciklama": (d) => `İddiayı açıklamada anlattığın hasarla uyumlu yap. Önerilen ifade: "${honestPhrase(d)}".`,
  "aciklama-sema": () => "Açıklamada anlattığın boya/değişen işlemini boya-değişen şemasında da işaretle.",
  "agir-hasar-iddia": () => "Ağır hasar kaydı varken \"kazasız/hatasız\" deme; kaydın nedenini ve onarımı açıkla.",
  "agir-hasar-aciklama": () => "Açıklamada ağır hasar anlatıyorsan \"Ağır Hasar Kayıtlı\" alanını doğru doldur.",
  "tramer-iddia": () => "Tramer tutarını ve hangi parçayla ilgili olduğunu açıkça yaz.",
  kacamak: () => "\"Detaylar telefonda\" yerine boya, değişen ve tramer bilgisini yazılı ver.",
  "bos-aciklama": () => "Kısa da olsa bir açıklama yaz: hasar, bakım ve tramer durumu.",
};

const GAIN = { yuksek: 30, orta: 15, dusuk: 5 };

export function sellerConsistency(draft, result) {
  const findings = [...(result.findings || [])];

  // Yapılandırılmış tramer bilgisi ile iddia çelişkisi (açıklamada geçmese bile)
  const claims = [result.reading?.titleClaim, result.reading?.descClaim];
  if (draft.tramer?.durum === "var" && claims.some((k) => k === "hatasiz" || k === "kazasiz") && !findings.some((f) => f.id === "tramer-iddia")) {
    findings.push({
      id: "tramer-iddia",
      severity: "orta",
      title: "\"Hatasız / kazasız\" diyorsun ama tramer kaydı var",
      detail: "Alıcılar tramer sorgusu yaptığında bunu görecek.",
      evidence: [],
    });
  }

  const items = findings.map((f) => ({
    id: f.id,
    severity: f.severity,
    buyerSees: f.title,
    detail: f.detail,
    fix: (FIX[f.id] || (() => "Bu tutarsızlığı düzelt."))(draft),
    gain: GAIN[f.severity] || 5,
    evidence: f.evidence || [],
  }));

  const serious = items.filter((i) => i.severity !== "dusuk");
  const score = Math.max(0, 100 - items.reduce((s, i) => s + i.gain, 0));
  return {
    score,
    items,
    badge: serious.length === 0,
    honestPhrase: honestPhrase(draft),
    notes: result.notes || [],
  };
}
