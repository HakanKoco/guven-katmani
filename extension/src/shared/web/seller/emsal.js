// OTOMATİK KOPYA: web/public/shared/seller/emsal.js — burada düzenleme, "npm run sync" ile güncelle.
// Emsal ilanlar: satıcının aracına uygun Sahibinden araması kurmak ve bir aramanın
// aynı araca ait olup olmadığını anlamak. Saf fonksiyonlar; ağ isteği yok.
// Arama sayfasını satıcının kendi tarayıcısı normal bir sekmede açar; eklenti yalnızca açık sayfayı okur.

const TR = { ç: "c", ğ: "g", ı: "i", İ: "i", ö: "o", ş: "s", ü: "u", Ç: "c", Ğ: "g", Ö: "o", Ş: "s", Ü: "u" };

/** "Mercedes - Benz" → "mercedes-benz", "5 Serisi" → "5-serisi", "3.0 TDI" → "3-0-tdi" */
export function slugify(s) {
  return String(s || "")
    .replace(/[çğıİöşüÇĞÖŞÜ]/g, (c) => TR[c])
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Taslaktan araç: { marka, seri, model, kaynak }.
 * Formdan gelen taslakta draft.vehicle Sahibinden'in kategori yolundandır (en güvenilir).
 * Elle yazılmış modelde ("BMW 320i M Sport") ilk kelime marka, ikincisi seri sayılır.
 */
export function vehicleOf(draft) {
  const v = draft?.vehicle;
  if (v?.marka) return { marka: v.marka, seri: v.seri || "", model: v.model || "", kaynak: v.kaynak || "kategori" };
  const words = String(draft?.model || "").replace(/\s+-\s+/g, "-").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  let seri = words[1] || "";
  if (/^\d+$/.test(seri) && /^seri(si)?$/i.test(words[2] || "")) seri = `${seri} ${words[2]}`; // "5 Serisi"
  return { marka: words[0], seri, model: "", kaynak: "yazi" };
}

/** Aracın Sahibinden araması: kategori adresi + model yılı ±1. Yıl filtresi tanınmazsa Sahibinden yok sayar. */
export function searchUrlFor(vehicle, year) {
  if (!vehicle?.marka || !vehicle.seri) return null;
  const slug = [vehicle.marka, vehicle.seri, vehicle.kaynak === "kategori" ? vehicle.model : ""].filter(Boolean).map(slugify).join("-");
  const y = parseInt(String(year || ""), 10);
  const q = y >= 1950 && y <= 2100 ? `?a5_min=${y - 1}&a5_max=${y + 1}` : "";
  return `https://www.sahibinden.com/${slug}${q}`;
}

const pad = (s) => `-${s}-`;

/**
 * Arama bu araca mı ait? Arama adresine ve sayfa başlığına bakar.
 * @returns {"model"|"seri"|null|"bilinmiyor"}  null: başka bir araç; "bilinmiyor": taslakta araç yok, karar verilemez
 */
export function searchFit(search, vehicle) {
  if (!search) return null;
  if (!vehicle?.marka) return "bilinmiyor";
  let path = "";
  try { path = decodeURIComponent(new URL(search.url).pathname); } catch (_) { path = String(search.url || ""); }
  const hay = pad(slugify(`${path} ${search.title || ""}`));
  const marka = slugify(vehicle.marka);
  const seri = slugify(vehicle.seri);
  if (!marka || !hay.includes(pad(marka))) return null;
  if (seri && !hay.includes(pad(seri))) {
    // "BMW 320i" gibi elle yazılmış modelde seri yerine model kodu olabilir: "bmw-3-serisi-320i"
    return null;
  }
  const model = slugify(vehicle.model);
  return model && hay.includes(pad(model)) ? "model" : "seri";
}

/** Panelde gösterilecek kısa ad: "BMW 5 Serisi 520i" */
export const vehicleLabel = (v) => (v ? [v.marka, v.seri, v.kaynak === "kategori" ? v.model : ""].filter(Boolean).join(" ") : "");
