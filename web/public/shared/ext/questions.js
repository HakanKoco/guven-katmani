// OTOMATİK KOPYA: extension/src/background/questions.js — burada düzenleme, scripts/sync-shared.mjs ile güncelle.
// Jev'e sorulan sorular. Jev yalnızca METNİ okur (başlık + numaralı açıklama cümleleri).
// Boya-değişen şeması ve "Ağır Hasar Kayıtlı" alanı Jev'e gönderilmez; onları karşılaştırma kodu okur.
// Böylece Jev'in metin okuması şemadan etkilenmez ve karşılaştırma açıklanabilir kalır.

// Hasarsızlık iddiası türleri ve her birinin izin verdiği en ağır hasar seviyesi.
export const CLAIMS = {
  hatasiz: { label: "hatasız / boyasız / orijinal", allows: 0 },
  kazasiz: { label: "kazasız", allows: 2 },
  degisensiz: { label: "değişensiz", allows: 2 },
  yok: { label: "iddia yok", allows: Infinity },
};

// Açıklamada anlatılan hasarın seviyesi.
export const DAMAGE = {
  yok: { label: "hasar anlatılmıyor", level: 0 },
  lokal_boya: { label: "lokal boya", level: 1 },
  boya: { label: "boya", level: 2 },
  degisen: { label: "değişen parça", level: 3 },
  agir_hasar: { label: "ağır hasar", level: 4 },
};

const CLAIM_CRITERIA = {
  hatasiz: "Aracın hatasız, boyasız, kusursuz ya da tamamen orijinal olduğunu iddia ediyor",
  kazasiz: "Aracın kazasız ya da hasar kaydı olmadığını iddia ediyor ama boyadan söz etmiyor",
  degisensiz: "Yalnızca değişen parça olmadığını söylüyor; boya olabileceğini dışlamıyor",
  yok: "Hasarsızlığa dair bir iddia yok ya da hasar olduğunu açıkça söylüyor",
};

const short = (s, n = 110) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

function sentenceCriteria(sentences, noneText) {
  const c = {};
  sentences.forEach((s, i) => (c[`c${i + 1}`] = `${i + 1}) ${short(s)}`));
  c.yok = noneText;
  return c;
}

export function buildState(listing) {
  return {
    baslik: listing.title,
    aciklama_cumleleri: listing.sentences.map((s, i) => `${i + 1}) ${s}`),
  };
}

export function buildQuestions(listing) {
  const q = {
    baslik_iddia: {
      type: "choice",
      instructions: "Yalnızca İLAN BAŞLIĞINA bak. Satıcı başlıkta aracın hasar durumu hakkında ne iddia ediyor?",
      criteria: CLAIM_CRITERIA,
    },
  };
  if (!listing.sentences.length) return q;

  Object.assign(q, {
    aciklama_iddia: {
      type: "choice",
      instructions: "Yalnızca AÇIKLAMA cümlelerine bak. Satıcı açıklamada aracın hasar durumu hakkında ne iddia ediyor?",
      criteria: CLAIM_CRITERIA,
    },
    aciklama_hasar: {
      type: "choice",
      instructions:
        "Yalnızca AÇIKLAMA cümlelerine bak. Hasarsızlık iddialarını değil, somut olarak anlatılan hasarları dikkate al. " +
        "Açıklamaya göre araçta bulunan EN AĞIR hasar hangisi?",
      criteria: {
        yok: "Hiçbir boya, değişen parça ya da hasar anlatılmıyor",
        lokal_boya: "Yalnızca lokal (bölgesel, küçük) boya anlatılıyor",
        boya: "En az bir parçanın boyalı olduğu anlatılıyor",
        degisen: "En az bir parçanın değiştiği anlatılıyor",
        agir_hasar: "Ağır hasar, pert, çekme belgesi, şasi ya da direk işlemi anlatılıyor",
      },
    },
    tramer: {
      type: "noul",
      instructions:
        "Açıklamada araç için bir tramer kaydı ya da sigortadan ödenmiş hasar tutarı OLDUĞU söyleniyor mu? " +
        "'Tramer yoktur' gibi olumsuz ifadeler hayır sayılır.",
    },
    kacamak: {
      type: "noul",
      instructions:
        "Açıklama, aracın boya, değişen ve hasar durumu hakkında somut bilgi vermek yerine alıcıyı telefonla aramaya " +
        "ya da gelip görmeye mi yönlendiriyor?",
    },
    iddia_cumlesi: {
      type: "choice",
      instructions: "Hasarsızlık iddiasının (hatasız, boyasız, orijinal, kazasız, değişensiz) geçtiği açıklama cümlesi hangisi?",
      criteria: sentenceCriteria(listing.sentences, "Hiçbir cümlede böyle bir iddia yok"),
    },
    hasar_cumlesi: {
      type: "choice",
      instructions: "Somut bir hasarın (boya, lokal boya, değişen parça, ağır hasar) anlatıldığı açıklama cümlesi hangisi?",
      criteria: sentenceCriteria(listing.sentences, "Hiçbir cümlede somut hasar anlatılmıyor"),
    },
  });
  return q;
}

// Panelde "ham cevaplar" bölümünde gösterilecek kısa adlar.
export const QUESTION_LABELS = {
  baslik_iddia: "Başlıktaki iddia",
  aciklama_iddia: "Açıklamadaki iddia",
  aciklama_hasar: "Açıklamada anlatılan hasar",
  tramer: "Tramer kaydından söz ediliyor mu",
  kacamak: "Açıklama kaçamak mı",
  iddia_cumlesi: "İddia cümlesi",
  hasar_cumlesi: "Hasar cümlesi",
};
