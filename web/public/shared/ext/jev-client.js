// OTOMATİK KOPYA: extension/src/background/jev-client.js — burada düzenleme, scripts/sync-shared.mjs ile güncelle.
// System One API istemcisi. TypeSafe, OpenRouter ve uyumlu yerel sunucular aynı formatı kullanır:
// POST <url> { model, state, questions } -> { model, answers: { ad: { type, ... } }, usage }

export class JevError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function statusMessage(status, detail) {
  if (status === 401 || status === 403) return "API anahtarı geçersiz ya da bu modele erişimin yok. Ayarlar'ı kontrol et.";
  if (status === 404) return "Adres ya da model bulunamadı. Ayarlar'daki adresi ve model adını kontrol et.";
  if (status === 429) return "Çok fazla istek gönderildi. Biraz bekleyip yeniden dene.";
  if (status === 400 || status === 422) return `İstek reddedildi${detail ? ": " + detail : "."}`;
  if (status >= 500) return "Jev sunucusunda bir sorun var. Biraz sonra yeniden dene.";
  return `Beklenmeyen cevap (HTTP ${status})${detail ? ": " + detail : ""}`;
}

// Farklı sağlayıcıların cevap biçimlerini tek biçime indirir.
export function normalizeAnswer(a) {
  if (!a || typeof a !== "object") return null;
  const probs = a.probabilities && typeof a.probabilities === "object" ? a.probabilities : null;
  const maxProb = probs ? Math.max(...Object.values(probs).map(Number).filter((n) => !Number.isNaN(n))) : null;
  if (a.type === "noul" || typeof a.noul === "number") {
    return { type: "noul", p: Number(a.noul) };
  }
  if (a.type === "choice" || a.choice !== undefined) {
    return {
      type: "choice",
      value: String(a.choice),
      confidence: typeof a.confidence === "number" ? a.confidence : Number.isFinite(maxProb) ? maxProb : null,
      probabilities: probs,
    };
  }
  if (a.type === "score" || typeof a.score === "number") {
    return {
      type: "score",
      value: Number(a.score),
      confidence: typeof a.confidence === "number" ? a.confidence : Number.isFinite(maxProb) ? maxProb : null,
      probabilities: probs,
    };
  }
  return null;
}

export async function askJev(settings, state, questions, { timeoutMs = 25000, fetchImpl = fetch } = {}) {
  if (!settings.url) throw new JevError("Jev adresi ayarlanmamış. Ayarlar'dan bir sağlayıcı seç.");
  const headers = { "Content-Type": "application/json" };
  if (settings.apiKey) headers.Authorization = `Bearer ${settings.apiKey}`;
  if (settings.provider === "openrouter") headers["X-Title"] = "Ilan Tutarlilik Denetcisi";

  let res;
  try {
    res = await fetchImpl(settings.url, {
      method: "POST",
      headers,
      body: JSON.stringify({ model: settings.model, state, questions }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    if (e && (e.name === "TimeoutError" || e.name === "AbortError")) {
      throw new JevError("Jev zamanında cevap vermedi. Yeniden dene.");
    }
    throw new JevError("Jev'e bağlanılamadı. İnternet bağlantını ve Ayarlar'daki adresi kontrol et.");
  }

  if (!res.ok) {
    let detail = "";
    try {
      const body = await res.text();
      try {
        const j = JSON.parse(body);
        detail = j.error?.message || j.message || j.detail || j.error || "";
        if (typeof detail !== "string") detail = JSON.stringify(detail);
      } catch {
        detail = body.slice(0, 200);
      }
    } catch { /* gövde okunamadı */ }
    throw new JevError(statusMessage(res.status, detail), res.status);
  }

  let json;
  try {
    json = await res.json();
  } catch {
    throw new JevError("Jev'in cevabı okunamadı (JSON değil).");
  }
  if (!json || typeof json.answers !== "object") {
    throw new JevError("Jev'in cevabında 'answers' alanı yok. Adres System One uyumlu mu?");
  }
  const answers = {};
  for (const [k, v] of Object.entries(json.answers)) answers[k] = normalizeAnswer(v);
  return { answers, raw: json, usage: json.usage || null, model: json.model || settings.model };
}
