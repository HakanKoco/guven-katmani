// Taslak ilan simülatörü: aramadan varsayılan taslak, paket seçenekleri, analiz taslağı ve sıra tablosu.
// Saf fonksiyonlar (tarayıcı ya da ağ gerektirmez); test/simulator.test.mjs ile test edilir.
import { parseNumber } from "../shared/web/text.js";
import { PARTS } from "../shared/web/seller/parts.js";

export const DURUMLAR = [
  ["orijinal", "Orijinal"],
  ["lokalBoyali", "Lokal Boyalı"],
  ["boyali", "Boyalı"],
  ["degisen", "Değişen"],
];
export { PARTS };
// Sahibinden ilan verme formundaki satır sırası (radyo adları damagepart-s1 … s13)
export const FORM_PARCALARI = [
  "Ön Tampon", "Motor Kaputu", "Tavan", "Sağ Ön Çamurluk", "Sağ Ön Kapı", "Sağ Arka Kapı", "Sağ Arka Çamurluk",
  "Sol Ön Çamurluk", "Sol Ön Kapı", "Sol Arka Kapı", "Sol Arka Çamurluk", "Bagaj Kapağı", "Arka Tampon",
];

const lowerTr = (s) => String(s || "").toLocaleLowerCase("tr");

function mode(values) {
  const n = new Map();
  values.filter(Boolean).forEach((v) => n.set(v, (n.get(v) || 0) + 1));
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
}

function median(nums) {
  const a = nums.filter((x) => Number.isFinite(x) && x > 0).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

const fmt = (n) => new Intl.NumberFormat("tr-TR").format(n);

/** Arama sayfasının aracı: liste okuyucunun bulduğu kategori, yoksa sayfa başlığından tahmin */
export function searchCategory(search) {
  if (search?.category?.marka) return search.category;
  const name = String(search?.title || "").replace(/\s*(fiyatları|sahibinden|[|]).*$/i, "").replace(/^"|"$/g, "").trim();
  const w = name.split(/\s+/).filter(Boolean);
  if (w.length < 2) return null;
  if (/^\d+$/.test(w[1]) && /^serisi$/i.test(w[2] || "")) return { marka: w[0], seri: `${w[1]} ${w[2]}`, model: w.slice(3).join(" ") };
  return { marka: w[0], seri: w[1], model: w.slice(2).join(" ") };
}

/** Satırlardaki Model sütunundan ("420d M Sport") paketler, en çok görülen önce */
export function packageOptions(rows, model) {
  const m = lowerTr(model);
  const n = new Map();
  for (const r of rows || []) {
    let p = String(r.model || "").trim();
    if (!p) continue;
    if (m && lowerTr(p).startsWith(m)) p = p.slice(model.length).trim();
    if (!p) continue;
    n.set(p, (n.get(p) || 0) + 1);
  }
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
}

/** Aramadaki tipik ilan: en yaygın yıl, paket ve renk; o yılın ortanca km'si ve fiyatı */
export function defaultDraft(search) {
  const rows = search?.rows || [];
  const cat = searchCategory(search) || { marka: "", seri: "", model: "" };
  const paket = packageOptions(rows, cat.model)[0]?.name || "";
  const yil = mode(rows.map((r) => r.year));
  const sameYear = rows.filter((r) => !yil || r.year === yil);
  const km = median(sameYear.map((r) => parseNumber(r.km)));
  const fiyat = median(sameYear.map((r) => r.priceNum ?? parseNumber(r.price)));
  const kmText = km ? fmt(Math.round(km / 1000) * 1000) : "";
  const arac = [cat.marka, cat.seri, cat.model, paket].filter(Boolean).join(" ");
  return {
    searchUrl: search?.url || "",
    kategori: { marka: cat.marka, seri: cat.seri, model: cat.model || "", paket },
    yil,
    baslik: [yil, arac].filter(Boolean).join(" ").slice(0, 64),
    aciklama: [yil && `Aracım ${yil} model${kmText ? `, ${kmText} km'de` : ""}.`, "Bakımları zamanında yapıldı."].filter(Boolean).join(" "),
    fiyat: fiyat ? fmt(Math.round(fiyat / 10000) * 10000) : "",
    km: kmText,
    renk: mode(rows.map((r) => r.color)),
    servisGarantisi: "Hayır",
    takas: "Hayır",
    plaka: "Türkiye (TR) Plakalı",
    aracDurumu: "İkinci El",
    agirHasar: "Hayır",
    il: "",
    ilce: "",
    parts: {}, // yalnızca orijinal olmayan parçalar: { "Sol Ön Kapı": "boyali" }
  };
}

/** Simülatör taslağı → İlan Koçu analiz taslağı (satıcı sekmesindekiyle aynı biçim) */
export function analysisDraft(sim, tramerFromText) {
  const k = sim.kategori || {};
  const tr = tramerFromText ? tramerFromText(sim.aciklama || "") : { durum: "bilinmiyor", tutar: "" };
  return {
    ilanNo: "",
    model: [k.marka, k.seri, k.model, k.paket].filter(Boolean).join(" "),
    vehicle: { marka: k.marka || "", seri: k.seri || "", model: k.model || "", paket: k.paket || "", kaynak: "kategori" },
    year: sim.yil || "",
    km: sim.km || "",
    price: sim.fiyat || "",
    title: sim.baslik || "",
    description: sim.aciklama || "",
    agirHasar: sim.agirHasar || "",
    tramer: { durum: tr.durum, tutar: tr.tutar },
    parts: { ...(sim.parts || {}) },
    damageKnown: true,
  };
}

/**
 * Sıra tablosu: emsaller ve taslak aynı ölçekte puanlanmış olarak, yüksekten düşüğe.
 * Eşitlikte taslak öne yazılır (estimateRank'teki sıra hesabıyla aynı). Önerilerle daha üste
 * çıkılıyorsa "öneri" satırı da yerine konur (numarası rank.after).
 */
export function simTable(rank) {
  if (!rank?.available) return [];
  const items = rank.scores.map((c) => ({ ...c, kind: "emsal" }));
  items.push({ kind: "taslak", score: rank.beforeScore });
  if (rank.after < rank.before) items.push({ kind: "oneri", score: rank.afterScore });
  const order = { oneri: 0, taslak: 1, emsal: 2 };
  items.sort((a, b) => b.score - a.score || order[a.kind] - order[b.kind]);
  let n = 0;
  return items.map((it) => (it.kind === "oneri" ? { ...it, pos: rank.after } : { ...it, pos: ++n }));
}
