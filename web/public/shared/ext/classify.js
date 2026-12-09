// OTOMATİK KOPYA: extension/src/background/classify.js — burada düzenleme, scripts/sync-shared.mjs ile güncelle.
// Güven Katmanı: bir liste satırını kullanıcının kriterlerine göre YEŞİL / KIRMIZI / GRİ sınıflandırır.
// Saf fonksiyonlar (chrome API'si yok) → hem service worker'da hem panelde hem Node testlerinde çalışır.
//
// Girdiler:
//   - başlık okuması (Jev: baslik_hasar, baslik_tramer)
//   - ilan daha önce açıldıysa ayrıntılı analiz sonucu (compare.js çıktısı)
//   - aynı sayfadaki emsal ilanlara göre fiyat oranı
//   - kullanıcının kriterleri

export const DEFAULT_CRITERIA = {
  boyaKabul: false, // boya / lokal boya olabilir
  degisenKabul: false, // değişen parça olabilir
  tramerKabul: false, // tramer kaydı olabilir
  ucuzEsik: 0.8, // emsallerinin %80'inden ucuzsa "fazla ucuz"
  soluklastir: true, // kırmızı satırları sayfada soluk göster
};

export const STATUS_LABEL = {
  yesil: "Temiz",
  kirmizi: "Riskli",
  gri: "Bilgi yok",
  bekliyor: "İnceleniyor…",
};

// --- Yardımcılar -------------------------------------------------------------

export const parseNumber = (s) => {
  if (s == null) return null;
  const n = parseInt(String(s).replace(/[^\d]/g, ""), 10);
  return Number.isNaN(n) ? null : n;
};

const median = (arr) => {
  const a = [...arr].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};

const pct = (r) => Math.round((1 - r) * 100);

// Aynı sayfadaki ±1 yıl emsallerinin medyan fiyatına oran. En az 4 emsal gerekir.
export function peerRatios(rows) {
  const out = {};
  const parsed = rows.map((r) => ({ id: r.ilanNo, price: r.priceNum ?? parseNumber(r.price), year: parseNumber(r.year) }));
  for (const r of parsed) {
    if (!r.price || !r.year) continue;
    const peers = parsed.filter((p) => p.id !== r.id && p.price && p.year && Math.abs(p.year - r.year) <= 1).map((p) => p.price);
    if (peers.length < 4) continue;
    const med = median(peers);
    out[r.id] = { ratio: r.price / med, median: med, peers: peers.length };
  }
  return out;
}

export function readTitle(answers, minConf = 0.6) {
  const pick = (key) => {
    const a = answers?.[key];
    if (!a || a.type !== "choice") return { value: null, uncertain: false };
    if (a.confidence != null && a.confidence < minConf) return { value: null, uncertain: true };
    return { value: a.value, uncertain: false };
  };
  const h = pick("baslik_hasar");
  const t = pick("baslik_tramer");
  return { hasar: h.value, tramer: t.value, uncertain: h.uncertain || t.uncertain };
}

// --- Ana sınıflandırma ---------------------------------------------------------

/**
 * @param {object} p
 * @param {object} p.row          liste satırı {ilanNo, title, price, year, km ...}
 * @param {object} [p.titleAnswers]  Jev'in başlık cevapları (normalize edilmiş)
 * @param {object} [p.detail]     compare.js sonucu (ilan açıldıysa)
 * @param {object} [p.peer]       {ratio, median, peers}
 * @param {object} p.criteria
 * @returns {{status, label, score, verified, reasons: {kind:'red'|'green'|'info', text}[]}}
 */
export function classifyRow({ row, titleAnswers, detail, peer, criteria }) {
  const c = { ...DEFAULT_CRITERIA, ...(criteria || {}) };
  const red = [];
  const green = [];
  const info = [];
  const t = readTitle(titleAnswers);

  // 1) Başlıktaki beyan
  if (t.hasar === "agir_hasar") red.push("Başlıkta ağır hasar / pert / çekme belgesi");
  if (t.hasar === "degisen") (c.degisenKabul ? green : red).push("Başlıkta değişen parça" + (c.degisenKabul ? " (kriterine uygun)" : ""));
  if (t.hasar === "boya") (c.boyaKabul ? green : red).push("Başlıkta boya" + (c.boyaKabul ? " (kriterine uygun)" : ""));
  if (t.tramer === "tramerli") (c.tramerKabul ? green : red).push("Başlıkta tramer kaydı" + (c.tramerKabul ? " (kriterine uygun)" : ""));
  if (t.hasar === "temiz") green.push("Başlıkta hatasız / boyasız beyanı");
  if (t.tramer === "tramersiz") green.push("Başlıkta tramersiz beyanı");
  if (t.uncertain) info.push("Jev başlıktan emin olamadı");

  // 2) Ayrıntılı analiz (kullanıcı ilanı açtıysa)
  let detailIssues = 0;
  if (detail) {
    const serious = (detail.findings || []).filter((f) => f.severity === "yuksek" || f.severity === "orta");
    serious.forEach((f) => red.push(`Tutarsızlık: ${f.title}`));
    detailIssues = serious.length;
    const rd = detail.reading || {};
    const lvl = (n) => (n == null ? null : n);
    const dl = lvl(rd.descLevel);
    const sl = lvl(rd.schemaLevel);
    const worst = Math.max(dl ?? -1, sl ?? -1);
    if (worst >= 4) red.push("Açıklamada ağır hasar");
    else if (worst === 3) (c.degisenKabul ? green : red).push("İlanda değişen parça" + (c.degisenKabul ? " (kriterine uygun)" : ""));
    else if (worst >= 1) (c.boyaKabul ? green : red).push("İlanda boya" + (c.boyaKabul ? " (kriterine uygun)" : ""));
    if (String(rd.agirHasar || "").toLocaleLowerCase("tr").startsWith("evet")) red.push("Ağır Hasar Kayıtlı: Evet");
    if (rd.tramer === true) (c.tramerKabul ? green : red).push("Açıklamada tramer kaydı" + (c.tramerKabul ? " (kriterine uygun)" : ""));
    if (!serious.length && worst <= 0 && rd.tramer !== true) green.push("Ayrıntılı analiz: tutarlı");
  }

  // 3) Fiyat: "hatasız" deyip emsallerinden çok ucuzsa bu da bir tutarsızlıktır
  const claimsClean = t.hasar === "temiz" || (detail && (detail.reading?.titleClaim === "hatasiz" || detail.reading?.descClaim === "hatasiz"));
  if (peer && peer.ratio <= c.ucuzEsik) {
    const text = `Emsallerinden %${pct(peer.ratio)} ucuz`;
    if (claimsClean) red.push(`"Hatasız" diyor ama ${text.toLocaleLowerCase("tr")}`);
    else info.push(text);
  }

  // --- Karar ---
  const uniq = (a) => [...new Set(a)];
  const reds = uniq(red);
  const greens = uniq(green);
  let status;
  if (reds.length) status = "kirmizi";
  else if (greens.length) status = "yesil";
  else status = "gri";

  // Puan (kişisel listede sıralama için): ayrıntılı analiz edilmiş temiz ilan en üstte.
  let score;
  if (detail) {
    score = (detail.score ?? 100) - 25 * Math.max(0, reds.length - detailIssues);
  } else if (status === "yesil") {
    score = t.hasar === "temiz" ? 75 : 70; // yalnızca satıcının beyanı, doğrulanmadı
  } else if (status === "gri") {
    score = 50;
  } else {
    score = 30 - 8 * (reds.length - 1);
  }
  score = Math.max(0, Math.min(100, Math.round(score)));

  const reasons = [
    ...reds.map((text) => ({ kind: "red", text })),
    ...greens.map((text) => ({ kind: "green", text })),
    ...info.map((text) => ({ kind: "info", text })),
  ];
  if (!detail) reasons.push({ kind: "info", text: status === "gri" ? "İlanı açınca ayrıntılı incelenir" : "Yalnızca başlığa göre; ilanı açınca ayrıntılı incelenir" });

  const label = status === "yesil" ? (detail ? "Tutarlı" : "Temiz beyan") : STATUS_LABEL[status];
  return { status, label, score, verified: Boolean(detail), reasons };
}

// Kişisel liste sıralaması: puan ↓, ayrıntılı analiz edilmiş önce, fiyat ↑
export function rankItems(items) {
  return [...items].sort(
    (a, b) =>
      b.cls.score - a.cls.score ||
      Number(b.cls.verified) - Number(a.cls.verified) ||
      (parseNumber(a.price) ?? Infinity) - (parseNumber(b.price) ?? Infinity),
  );
}
