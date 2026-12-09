// OTOMATİK KOPYA: extension/src/background/list-questions.js — burada düzenleme, scripts/sync-shared.mjs ile güncelle.
// Liste sayfası için Jev soruları. Liste satırında yalnızca BAŞLIK metni var;
// Jev her başlığı iki sabit aday havuzundan birine yerleştirir (serbest metin yazmaz).

export const TITLE_DAMAGE = {
  temiz: "Hatasız, boyasız, değişensiz, orijinal, kazasız ya da hasarsız olduğunu söylüyor",
  boya: "Boya ya da lokal boya olduğunu söylüyor (değişen parçadan söz etmiyor)",
  degisen: "Değişen parça olduğunu söylüyor",
  agir_hasar: "Ağır hasar kaydı, pert, çekme belgesi ya da hasar kayıtlı olduğunu söylüyor",
  belirtilmemis: "Hasar durumu hakkında hiçbir şey söylemiyor",
};

export const TITLE_TRAMER = {
  tramersiz: "Tramer kaydı olmadığını söylüyor (tramersiz, tramer yok)",
  tramerli: "Tramer kaydı olduğunu söylüyor ya da bir tramer tutarı yazıyor",
  belirtilmemis: "Tramer hakkında hiçbir şey söylemiyor",
};

export function buildTitleState(row) {
  return { baslik: row.title };
}

export function buildTitleQuestions() {
  return {
    baslik_hasar: {
      type: "choice",
      instructions:
        "İlan başlığı aracın hasar durumu hakkında ne söylüyor? Yalnızca başlıkta yazana bak, tahmin yürütme. " +
        "PPF, kaplama ya da folyo boya sayılmaz.",
      criteria: TITLE_DAMAGE,
    },
    baslik_tramer: {
      type: "choice",
      instructions: "İlan başlığı tramer (sigorta hasar kaydı) hakkında ne söylüyor?",
      criteria: TITLE_TRAMER,
    },
  };
}
