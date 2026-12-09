// OTOMATİK KOPYA: web/public/shared/seller/photocoach.js — burada düzenleme, "npm run sync" ile güncelle.
// Fotoğraf koçu. Görsel model her fotoğraf için yalnızca sabit seçeneklerden birini seçer
// (açı, ışık, netlik, arka plan, temizlik, kadraj, plaka). Puan, kapak seçimi ve öneriler bu dosyadaki
// kurallardan gelir. Fotoğrafa hiçbir filtre uygulanmaz: koç yalnızca yeniden çekmeyi ya da sıralamayı önerir.

export const PHOTO_FIELDS = {
  arac_mi: { arac: "Fotoğrafta bir otomobil ya da otomobilin bir bölümü var", arac_degil: "Otomobil yok (belge, manzara, alakasız)" },
  aci: {
    on_capraz: "Aracın önü ve bir yanı birlikte görünüyor (ön çapraz, ~45°)",
    on: "Tam önden",
    yan: "Tam yandan",
    arka_capraz: "Aracın arkası ve bir yanı birlikte (arka çapraz)",
    arka: "Tam arkadan",
    ic_on_konsol: "İç mekân: direksiyon, ön konsol, ekran",
    ic_koltuk: "İç mekân: koltuklar",
    gosterge_km: "Gösterge paneli / kilometre",
    motor: "Motor bölümü (kaput açık)",
    bagaj: "Bagaj",
    jant_lastik: "Jant ya da lastik yakın çekim",
    hasar_detay: "Bir parçanın boya, çizik ya da hasar detayı yakından",
    diger: "Yukarıdakilerin hiçbiri",
  },
  isik: { iyi: "İyi ve dengeli ışık", orta: "Biraz karanlık ya da sert gölgeli", kotu: "Çok karanlık, ters ışık ya da patlamış" },
  netlik: { net: "Net", bulanik: "Bulanık ya da titremiş" },
  arka_plan: { sade: "Sade, dikkat dağıtmayan arka plan", dagnik: "Kalabalık, dağınık ya da başka araçlarla dolu arka plan" },
  arac_temizligi: { temiz: "Araç temiz görünüyor", kirli: "Araç kirli, tozlu ya da çamurlu", belirsiz: "Anlaşılmıyor" },
  kadraj: { iyi: "Konu kadraja iyi oturmuş", kesik: "Aracın bir kısmı kadrajdan taşmış", cok_uzak: "Araç çok uzakta, küçük kalmış" },
  plaka: { gizli: "Plaka kapatılmış ya da bulanık", okunuyor: "Plaka okunabiliyor", gorunmuyor: "Plaka görünmüyor" },
};

// Gemini responseSchema (OpenAPI alt kümesi)
export function photoSchema() {
  const properties = {};
  for (const [k, opts] of Object.entries(PHOTO_FIELDS)) properties[k] = { type: "STRING", enum: Object.keys(opts) };
  return { type: "OBJECT", properties, required: Object.keys(PHOTO_FIELDS) };
}

export function photoPrompt() {
  const lines = ["Bu fotoğraf bir ikinci el otomobil ilanına konacak. Her alan için yalnızca verilen seçeneklerden birini seç:"];
  for (const [k, opts] of Object.entries(PHOTO_FIELDS)) {
    lines.push(`- ${k}: ` + Object.entries(opts).map(([v, d]) => `${v} = ${d}`).join("; "));
  }
  return lines.join("\n");
}

export const REQUIRED_ANGLES = ["on_capraz", "yan", "arka_capraz", "ic_on_konsol", "gosterge_km"];
export const RECOMMENDED_ANGLES = ["ic_koltuk", "bagaj", "motor", "jant_lastik"];

export const ANGLE_GUIDE = {
  on_capraz: "Ön çapraz (kapak fotoğrafı): aracın sol önünden yaklaşık 45° açıyla, diz hizasından; tekerlekler hafif sana dönük.",
  on: "Tam ön: aracın ortasının karşısından, far hizasında.",
  yan: "Tam yan: aracın ortasının karşısından, aracın tamamı kadrajda.",
  arka_capraz: "Arka çapraz: sağ arkadan yaklaşık 45° açıyla.",
  arka: "Tam arka: bagaj ortasının karşısından.",
  ic_on_konsol: "Ön konsol: arka koltuktan, direksiyon ve ekran görünecek şekilde.",
  gosterge_km: "Gösterge: kontak açıkken kilometre okunacak şekilde.",
  ic_koltuk: "Koltuklar: ön ve arka koltukların genel durumu.",
  bagaj: "Bagaj: kapak açık, boş ve temiz.",
  motor: "Motor: kaput açık, motor bölümü.",
  jant_lastik: "Jant ve lastik: diş derinliği görünecek şekilde yakından.",
  hasar_detay: "Boya/değişen detayı: boyalı ya da değişen parçayı yakından ve dürüstçe göster. Saklamak yerine göstermek alıcı güvenini artırır.",
};

export const ANGLE_LABEL = {
  on_capraz: "Ön çapraz", on: "Ön", yan: "Yan", arka_capraz: "Arka çapraz", arka: "Arka",
  ic_on_konsol: "Ön konsol", ic_koltuk: "Koltuklar", gosterge_km: "Gösterge", motor: "Motor",
  bagaj: "Bagaj", jant_lastik: "Jant/lastik", hasar_detay: "Hasar detayı", diger: "Diğer",
};

const TIPS = {
  isik_kotu: { text: "Gün ışığında, güneş arkanda olacak şekilde ya da bulutlu bir havada yeniden çek.", pen: 30 },
  isik_orta: { text: "Daha aydınlık bir saatte çek; sert gölgeden kaçın.", pen: 10 },
  bulanik: { text: "Telefonu iki elle sabitle, odaklamak için ekranda araca dokun.", pen: 35 },
  dagnik: { text: "Arkasında başka araç ya da kalabalık olmayan sade bir yer seç (boş otopark, düz duvar).", pen: 15 },
  kirli: { text: "Aracı yıkatıp içini temizledikten sonra çek.", pen: 20 },
  kesik: { text: "Aracın tamamı kadraja girecek kadar geri çekil.", pen: 20 },
  cok_uzak: { text: "Araca yaklaş; araç kadrajın en az üçte ikisini kaplasın.", pen: 15 },
  plaka: { text: "Gizlilik için plakayı kapat ya da bulanıklaştır.", pen: 5 },
};

export function scorePhoto(a) {
  if (!a) return { score: null, issues: [], tips: [] };
  if (a.arac_mi === "arac_degil") return { score: 0, issues: ["alakasiz"], tips: ["Bu fotoğrafta araç yok; ilandan çıkar."], irrelevant: true };
  const keys = [];
  if (a.isik === "kotu") keys.push("isik_kotu");
  else if (a.isik === "orta") keys.push("isik_orta");
  if (a.netlik === "bulanik") keys.push("bulanik");
  if (a.arka_plan === "dagnik") keys.push("dagnik");
  if (a.arac_temizligi === "kirli") keys.push("kirli");
  if (a.kadraj === "kesik") keys.push("kesik");
  if (a.kadraj === "cok_uzak") keys.push("cok_uzak");
  if (a.plaka === "okunuyor") keys.push("plaka");
  const score = Math.max(0, 100 - keys.reduce((s, k) => s + TIPS[k].pen, 0));
  return { score, issues: keys, tips: keys.map((k) => TIPS[k].text) };
}

const COVER_ORDER = ["on_capraz", "on", "yan", "arka_capraz"];

/**
 * @param {{id, name, analysis}[]} photos
 * @param {{damageLevel:number}} ctx
 */
export function summarizePhotos(photos, { damageLevel = 0 } = {}) {
  const analyzed = photos.filter((p) => p.analysis).map((p) => ({ ...p, ...scorePhoto(p.analysis) }));
  const relevant = analyzed.filter((p) => !p.irrelevant);
  const angles = new Set(relevant.map((p) => p.analysis.aci));
  const missingRequired = REQUIRED_ANGLES.filter((a) => !angles.has(a));
  const missingRecommended = RECOMMENDED_ANGLES.filter((a) => !angles.has(a));

  // Kapak: tercih sırasına göre en iyi açıdaki en yüksek puanlı fotoğraf
  let cover = null;
  for (const ang of COVER_ORDER) {
    const c = relevant.filter((p) => p.analysis.aci === ang).sort((x, y) => y.score - x.score)[0];
    if (c) { cover = c; break; }
  }

  const quality = relevant.length ? relevant.reduce((s, p) => s + p.score, 0) / relevant.length : 0;
  const coverage = (REQUIRED_ANGLES.length - missingRequired.length) / REQUIRED_ANGLES.length;
  let score = photos.length ? Math.round(0.6 * quality + 0.4 * coverage * 100) : 0;
  const needsDamagePhoto = damageLevel >= 1 && !angles.has("hasar_detay");
  if (needsDamagePhoto) score = Math.max(0, score - 5);

  const actions = [];
  if (!photos.length) actions.push({ key: "foto_yok", text: "Fotoğraf ekle: en az 8–10 fotoğraf, ön çapraz açıyla başlayarak.", gain: 15 });
  missingRequired.forEach((a) => actions.push({ key: `eksik_${a}`, text: `Eksik açı: ${ANGLE_GUIDE[a]}`, gain: 3 }));
  if (cover && cover.score < 70) actions.push({ key: "kapak_yeniden", text: `Kapak fotoğrafını yeniden çek: ${cover.tips[0] || "ışık ve kadrajı iyileştir."}`, gain: 4 });
  if (!cover && photos.length) actions.push({ key: "kapak_yok", text: `Kapak için uygun açı yok. ${ANGLE_GUIDE.on_capraz}`, gain: 5 });
  if (needsDamagePhoto) actions.push({ key: "hasar_foto", text: ANGLE_GUIDE.hasar_detay, gain: 2 });
  relevant
    .filter((p) => p.score < 70 && p !== cover)
    .forEach((p) => actions.push({ key: `foto_${p.id}`, text: `"${p.name}" (${ANGLE_LABEL[p.analysis.aci] || p.analysis.aci}): ${p.tips[0]}`, gain: 1 }));
  analyzed.filter((p) => p.irrelevant).forEach((p) => actions.push({ key: `alakasiz_${p.id}`, text: `"${p.name}": fotoğrafta araç yok, ilandan çıkar.`, gain: 1 }));
  if (photos.length && photos.length < 8) actions.push({ key: "az_foto", text: `Fotoğraf sayısı ${photos.length}. En az 8 fotoğraf alıcının güvenini artırır.`, gain: 2 });

  // Önerilen sıra: kapak, sonra zorunlu açılar, sonra diğerleri (puana göre)
  const orderRank = (p) => (p === cover ? -1 : REQUIRED_ANGLES.includes(p.analysis.aci) ? REQUIRED_ANGLES.indexOf(p.analysis.aci) : 10);
  const order = [...relevant].sort((a, b) => orderRank(a) - orderRank(b) || b.score - a.score).map((p) => p.id);

  return {
    score,
    count: photos.length,
    analyzed: analyzed.length,
    quality: Math.round(quality),
    coverage,
    cover: cover ? { id: cover.id, name: cover.name, score: cover.score, angle: cover.analysis.aci } : null,
    missingRequired,
    missingRecommended,
    perPhoto: analyzed.map((p) => ({ id: p.id, name: p.name, angle: p.analysis.aci, score: p.score, tips: p.tips, irrelevant: Boolean(p.irrelevant) })),
    order,
    actions,
  };
}
