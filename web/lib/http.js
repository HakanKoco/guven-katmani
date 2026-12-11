// API yardımcıları: yöntem kontrolü, basit hız sınırı, gövde boyutu, hata biçimi.
import { ProviderError } from "./providers.js";

const buckets = new Map(); // ip|route -> { n, reset }
const LIMITS = { check: 40, "text-coach": 40, photo: 80, health: 200, compose: 40 };
const WINDOW_MS = 10 * 60 * 1000;

function rateLimited(ip, route) {
  const key = `${ip}|${route}`;
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { n: 1, reset: now + WINDOW_MS });
    return false;
  }
  b.n++;
  return b.n > (LIMITS[route] || 60);
}

export function withApi(fn, { route, method = "POST", maxBytes = 200_000 } = {}) {
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== method) {
      res.setHeader("Allow", method);
      return res.status(405).json({ error: "Yöntem desteklenmiyor." });
    }
    const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "?").split(",")[0].trim();
    if (rateLimited(ip, route)) return res.status(429).json({ error: "Çok fazla istek. Birkaç dakika sonra yeniden dene." });
    let body = req.body;
    if (typeof body === "string") {
      try { body = JSON.parse(body); } catch { body = null; }
    }
    if (method === "POST") {
      const size = Buffer.byteLength(JSON.stringify(body || {}));
      if (!body || typeof body !== "object") return res.status(400).json({ error: "Geçersiz istek gövdesi." });
      if (size > maxBytes) return res.status(413).json({ error: "İstek çok büyük." });
    }
    try {
      const out = await fn(body || {}, req);
      return res.status(200).json(out);
    } catch (e) {
      const status = e instanceof ProviderError || e.status ? e.status || 502 : 500;
      return res.status(status).json({ error: e.message || "Beklenmeyen hata." });
    }
  };
}

const num = (v, max) => {
  const n = parseInt(String(v ?? "").replace(/[^\d]/g, ""), 10);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : null;
};
const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");

// İstemciden gelen ilan taslağını sınırlar ve temizler.
export function validateDraft(d) {
  if (!d || typeof d !== "object") throw Object.assign(new Error("İlan bilgileri eksik."), { status: 400 });
  const parts = {};
  if (d.parts && typeof d.parts === "object") {
    for (const [k, v] of Object.entries(d.parts).slice(0, 20)) {
      if (["orijinal", "lokalBoyali", "boyali", "degisen"].includes(v)) parts[str(k, 40)] = v;
    }
  }
  const tramerDurum = ["yok", "var", "bilinmiyor"].includes(d.tramer?.durum) ? d.tramer.durum : "bilinmiyor";
  return {
    ilanNo: str(d.ilanNo, 20),
    title: str(d.title, 200),
    model: str(d.model, 80),
    description: str(d.description, 8000),
    price: num(d.price, 1e11),
    year: num(d.year, 2100),
    km: num(d.km, 5e6),
    agirHasar: d.agirHasar === "Evet" ? "Evet" : d.agirHasar === "Hayır" ? "Hayır" : "",
    tramer: { durum: tramerDurum, tutar: num(d.tramer?.tutar, 1e9) },
    parts,
  };
}
