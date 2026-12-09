// OTOMATİK KOPYA: web/public/shared/seller/parts.js — burada düzenleme, "npm run sync" ile güncelle.
// Sahibinden boya-değişen şemasındaki standart parçalar ve satıcı taslağından şema üretimi.

export const PARTS = [
  "Motor Kaputu",
  "Tavan",
  "Bagaj Kapağı",
  "Ön Tampon",
  "Arka Tampon",
  "Sol Ön Çamurluk",
  "Sol Ön Kapı",
  "Sol Arka Kapı",
  "Sol Arka Çamurluk",
  "Sağ Ön Çamurluk",
  "Sağ Ön Kapı",
  "Sağ Arka Kapı",
  "Sağ Arka Çamurluk",
];

export const PART_STATES = {
  orijinal: "Orijinal",
  lokalBoyali: "Lokal boyalı",
  boyali: "Boyalı",
  degisen: "Değişen",
};

// draft.parts: { "Motor Kaputu": "orijinal" | "lokalBoyali" | "boyali" | "degisen", ... }
export function damageFromDraft(draft) {
  const d = { orijinal: [], lokalBoyali: [], boyali: [], degisen: [], available: true, source: "satici" };
  for (const p of PARTS) {
    const st = draft.parts?.[p] || "orijinal";
    (d[st] || d.orijinal).push(p);
  }
  return d;
}

// 0: temiz, 1: lokal boya, 2: boya, 3: değişen
export function damageLevel(draft) {
  const d = damageFromDraft(draft);
  if (d.degisen.length) return 3;
  if (d.boyali.length) return 2;
  if (d.lokalBoyali.length) return 1;
  return 0;
}

export function damageCounts(draft) {
  const d = damageFromDraft(draft);
  return { lokal: d.lokalBoyali.length, boya: d.boyali.length, degisen: d.degisen.length };
}
