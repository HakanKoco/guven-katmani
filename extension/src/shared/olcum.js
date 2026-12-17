// Doğruluk ölçümü: eklentinin incelediği ilanları (chrome.storage.local "results") etiketleme tablosuna çevirir.
// Satıcı ya da alıcı bilgisi değil, yalnızca ilan numarası, başlık, fiyat ve eklentinin kararı yazılır.
// Kullanıcı "senin_kararin" sütununa kendi kararını yazar; scripts/olcum.mjs iki kararı karşılaştırır.

export const SUTUNLAR = ["ilan_no", "baslik", "fiyat", "adres", "eklenti_sonucu", "eklenti_puani", "bulgular", "sema_okundu", "incelendi", "senin_kararin", "neden"];

const hucre = (v) => {
  const s = String(v ?? "").replace(/\r?\n/g, " ").trim();
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Sonuç önbelleğinden CSV (Türkçe Excel için ";" ayraçlı, UTF-8 BOM'lu); en yeni inceleme en üstte */
export function olcumCsv(results) {
  const satirlar = Object.values(results || {})
    .filter((r) => r && r.ilanNo && r.result)
    .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))
    .map((r) => [
      r.ilanNo,
      r.title,
      r.price,
      r.url,
      r.result.verdict?.key || "",
      r.result.score ?? "",
      (r.result.findings || []).map((f) => f.title).join(" | "),
      r.result.reading?.schema ? "evet" : "hayır",
      r.savedAt ? new Date(r.savedAt).toISOString().slice(0, 16).replace("T", " ") : "",
      "",
      "",
    ]);
  return "\uFEFF" + [SUTUNLAR, ...satirlar].map((s) => s.map(hucre).join(";")).join("\r\n") + "\r\n";
}

export const olcumSayisi = (results) => Object.values(results || {}).filter((r) => r && r.ilanNo && r.result).length;
