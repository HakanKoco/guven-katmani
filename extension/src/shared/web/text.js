// OTOMATİK KOPYA: web/public/shared/text.js — burada düzenleme, "npm run sync" ile güncelle.
// Metin yardımcıları (eklentideki parser.js ile aynı kurallar).

export const clean = (s) =>
  (s || "").replace(/ /g, " ").replace(/[ \t\r\f\v]+/g, " ").replace(/ *\n */g, "\n").trim();

export const MAX_SENTENCES = 40;

export function splitSentences(text) {
  const out = [];
  clean(text)
    .split(/\n+/)
    .forEach((line) => {
      line
        .split(/(?<=[.!?…])\s+(?=[A-ZÇĞİÖŞÜ0-9"'(*•\-])/u)
        .map((s) => s.replace(/^[\s*•\-–—>]+/, "").trim())
        .filter((s) => s.replace(/[^\p{L}\p{N}]/gu, "").length >= 2)
        .forEach((s) => out.push(s));
    });
  return out.slice(0, MAX_SENTENCES);
}

export const parseNumber = (s) => {
  if (s == null || s === "") return null;
  if (typeof s === "number") return Number.isFinite(s) ? s : null;
  const n = parseInt(String(s).replace(/[^\d]/g, ""), 10);
  return Number.isNaN(n) ? null : n;
};

export const fmtTL = (n) => (n == null ? "—" : new Intl.NumberFormat("tr-TR").format(Math.round(n)) + " TL");
export const fmtKm = (n) => (n == null ? "—" : new Intl.NumberFormat("tr-TR").format(Math.round(n)) + " km");
