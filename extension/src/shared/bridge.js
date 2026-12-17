// Alıcı eklentisinden satıcı tarafındaki İlan Koçu'na veri köprüsü.
// Veri adresin # kısmında (fragment) taşınır: tarayıcı bunu sunucuya göndermez,
// İlan Koçu sayfası yalnızca kullanıcının kendi tarayıcısında okur.

import { readTitle } from "../background/classify.js";
import { PARTS } from "./web/seller/parts.js";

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
    vehicle: f.marka ? { marka: f.marka, seri: f.seri || "", model: f.model || "", kaynak: "ilan" } : null,
    agirHasar: f.agirHasar || "",
    tramer: f.tramer || "",
    damage: listing?.damage?.available
      ? { lokalBoyali: listing.damage.lokalBoyali, boyali: listing.damage.boyali, degisen: listing.damage.degisen }
      : null,
  };
}

// ---------- Satıcı sekmesi: yayındaki ilanı İlan Koçu taslağına çevir ----------
const norm = (s) => (s || "").toLocaleLowerCase("tr").replace(/\s+/g, " ").trim();
export function matchPart(name) {
  const n = norm(name);
  return PARTS.find((p) => norm(p) === n) || PARTS.find((p) => n.includes(norm(p).split(" ").at(-1)) && n.includes(norm(p).split(" ")[0])) || null;
}

export function parseTramer(text) {
  const tr = String(text || "").toLocaleLowerCase("tr");
  if (!tr) return { durum: "bilinmiyor", tutar: "" };
  if (/yok|tramersiz|^0\b/.test(tr)) return { durum: "yok", tutar: "" };
  const amount = (tr.match(/\d[\d.]*/) || [""])[0];
  return amount ? { durum: "var", tutar: amount } : { durum: "bilinmiyor", tutar: "" };
}

export function draftFromListing(listing) {
  const p = listingPayload(listing);
  const parts = {};
  for (const [key, state] of [["lokalBoyali", "lokalBoyali"], ["boyali", "boyali"], ["degisen", "degisen"]]) {
    (p.damage?.[key] || []).forEach((x) => { const m = matchPart(x); if (m) parts[m] = state; });
  }
  return {
    ilanNo: p.ilanNo,
    model: p.model,
    vehicle: p.vehicle,
    year: p.year,
    km: p.km,
    price: p.price,
    title: p.title,
    description: p.description,
    agirHasar: /^evet/i.test(p.agirHasar) ? "Evet" : /^hay/i.test(p.agirHasar) ? "Hayır" : "",
    tramer: parseTramer(p.tramer),
    parts,
    damageKnown: Boolean(p.damage),
  };
}
