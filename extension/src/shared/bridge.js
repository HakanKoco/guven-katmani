// Alıcı eklentisinden satıcı tarafındaki İlan Koçu'na veri köprüsü.
// Veri adresin # kısmında (fragment) taşınır: tarayıcı bunu sunucuya göndermez,
// İlan Koçu sayfası yalnızca kullanıcının kendi tarayıcısında okur.

import { readTitle } from "../background/classify.js";

export function encodePayload(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function coachUrl(base, kind, payload) {
  return `${String(base || "").replace(/\/+$/, "")}/koc#${kind}=${encodePayload(payload)}`;
}

/** Arama sonuç sayfasındaki ilanları emsal olarak paketler (en fazla 200). */
export function competitorsPayload(state, titleCache, titleKey) {
  const rows = (state?.rows || []).slice(0, 200).map((r) => {
    const answers = titleCache?.[titleKey(r)]?.answers;
    const t = answers ? readTitle(answers) : null;
    return {
      ilanNo: r.ilanNo,
      title: r.title,
      year: r.year,
      km: r.km,
      price: r.price,
      priceNum: r.priceNum,
      ...(t ? { t: { hasar: t.hasar, tramer: t.tramer } } : {}),
    };
  });
  return { url: state?.page?.url || "", title: state?.page?.title || "", rows };
}

/** Açık ilanı (satıcının kendi ilanı) İlan Koçu taslağına çevirir. */
export function listingPayload(listing) {
  const f = listing?.fields || {};
  const model = [f.marka, f.seri, f.model].filter(Boolean).join(" ");
  return {
    ilanNo: listing?.ilanNo || "",
    title: listing?.title || "",
    description: listing?.descriptionText || "",
    price: listing?.price || "",
    year: f.yil || "",
    km: f.km || "",
    model,
    agirHasar: f.agirHasar || "",
    tramer: f.tramer || "",
    damage: listing?.damage?.available
      ? { lokalBoyali: listing.damage.lokalBoyali, boyali: listing.damage.boyali, degisen: listing.damage.degisen }
      : null,
  };
}
