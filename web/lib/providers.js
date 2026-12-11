// Sunucu tarafı model sağlayıcıları. API anahtarları yalnızca burada, ortam değişkenlerinde durur;
// tarayıcıya ya da eklentiye hiç gitmez.
//   Metin kararları: Jev (System One). Jev anahtarı yoksa Gemini aynı soruları sabit enum şemasıyla yanıtlar.
//   Fotoğraf kararları: Gemini (görsel + enum şeması).
import { askJev } from "../public/shared/ext/jev-client.js";
import { PHOTO_FIELDS, photoSchema, photoPrompt } from "../public/shared/seller/photocoach.js";

export class ProviderError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

const env = (k, d = "") => (process.env[k] ?? d).trim();

export function config() {
  return {
    jev: {
      provider: env("JEV_PROVIDER", "typesafe"),
      url: env("JEV_URL", "https://api.typesafe.ai/v1/systemone"),
      model: env("JEV_MODEL", "jev-latest"),
      apiKey: env("JEV_API_KEY"),
    },
    gemini: {
      base: env("GEMINI_BASE", "https://generativelanguage.googleapis.com"),
      model: env("GEMINI_MODEL", "gemini-3.5-flash-lite"),
      fallbackModel: env("GEMINI_FALLBACK_MODEL", "gemini-3.5-flash"),
      apiKey: env("GEMINI_API_KEY"),
    },
  };
}

export const hasJev = () => Boolean(config().jev.apiKey);
export const hasGemini = () => Boolean(config().gemini.apiKey);

// ---------------- Gemini ----------------
// Sıra: önce hızlı model, olmazsa yedek. Her deneme kendi süre sınırıyla çalışır; zaman aşımı ya da
// "model yok" durumunda sıradaki modele geçilir. Düşünme seviyesi "low": sabit şemalı sınıflandırma için
// uzun düşünmeye gerek yok, gecikmeyi düşürür. Model bu ayarı desteklemezse ayarsız yeniden denenir.
async function geminiGenerate(parts, schema) {
  const g = config().gemini;
  if (!g.apiKey) throw new ProviderError("Görsel analiz için GEMINI_API_KEY ayarlı değil.", 503);
  const models = [g.model, g.fallbackModel].filter((m, i, a) => m && a.indexOf(m) === i);
  const timeoutMs = Number(env("GEMINI_TIMEOUT_MS", "12000")) || 12000;
  let lastErr;
  const started = Date.now();
  const chain = [...models, models[0]]; // yoğunlukta ilk modele son bir kez daha dön
  for (const [i, model] of chain.entries()) {
    if (i === models.length) {
      // Son tur yalnızca geçici hatalarda ve süre yetiyorsa (Vercel sınırı 30 sn)
      if (!(lastErr && [429, 503].includes(lastErr.status)) || Date.now() - started > 12000) break;
      await new Promise((r) => setTimeout(r, 1500));
    }
    for (const withThinking of [true, false]) {
      const generationConfig = { responseMimeType: "application/json", responseSchema: schema, temperature: 0 };
      if (withThinking) generationConfig.thinkingConfig = { thinkingLevel: "low" };
      let res;
      try {
        res = await fetch(`${g.base}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": g.apiKey },
          body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig }),
          signal: AbortSignal.timeout(Math.max(3000, Math.min(timeoutMs, 27000 - (Date.now() - started)))),
        });
      } catch (e) {
        const timedOut = e?.name === "TimeoutError" || e?.name === "AbortError";
        console.error(`[gemini] ${model}: ${timedOut ? "zaman aşımı" : e?.message || e}`);
        lastErr = new ProviderError(timedOut ? "Görsel model zamanında cevap vermedi, biraz sonra yeniden dene." : "Gemini'ye bağlanılamadı.", timedOut ? 504 : 502);
        break; // sıradaki modele geç
      }
      if (res.status === 404) {
        console.error(`[gemini] model bulunamadı: ${model}`);
        lastErr = new ProviderError(`Gemini modeli bulunamadı: ${model}`);
        break;
      }
      if (res.status === 401 || res.status === 403) throw new ProviderError("Gemini API anahtarı geçersiz.", 502);
      if (res.status === 429 || res.status >= 500) {
        // Model yoğun ya da kota dolu: sıradaki modeli dene (yoğunluk genelde modele özeldir).
        const t = await res.text().catch(() => "");
        console.error(`[gemini] ${model}: HTTP ${res.status} ${t.slice(0, 200)}`);
        lastErr = res.status === 429
          ? new ProviderError("Görsel modelin kotası doldu, biraz sonra yeniden dene.", 429)
          : new ProviderError("Görsel model şu an çok yoğun, biraz sonra yeniden dene.", 503);
        break;
      }
      if (!res.ok) {
        const t = await res.text().catch(() => "");
        if (res.status === 400 && withThinking && /thinking/i.test(t)) continue; // ayarsız yeniden dene
        console.error(`[gemini] ${model}: HTTP ${res.status} ${t.slice(0, 300)}`);
        throw new ProviderError(`Gemini isteği reddedildi (HTTP ${res.status}).`);
      }
      const json = await res.json();
      const text = (json.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
      try {
        return { data: JSON.parse(text), model };
      } catch {
        console.error(`[gemini] ${model}: JSON olmayan cevap: ${text.slice(0, 200)}`);
        throw new ProviderError("Gemini cevabı JSON değil.");
      }
    }
  }
  throw lastErr || new ProviderError("Gemini modeli bulunamadı.");
}

// Jev sorularını (choice / noul) Gemini'ye aynı sabit havuzla sorar.
async function geminiAskQuestions(state, questions, context) {
  const properties = {};
  const lines = [
    context || "Aşağıda bir ikinci el araç ilanının verisi var. Her soru için YALNIZCA verilen seçeneklerden birini seç.",
    "VERİ:",
    JSON.stringify(state, null, 1),
    "SORULAR:",
  ];
  for (const [k, q] of Object.entries(questions)) {
    if (q.type === "noul") {
      properties[k] = { type: "STRING", enum: ["evet", "hayir"] };
      lines.push(`- ${k}: ${q.instructions} (evet / hayir)`);
    } else {
      properties[k] = { type: "STRING", enum: Object.keys(q.criteria) };
      lines.push(`- ${k}: ${q.instructions} Seçenekler: ` + Object.entries(q.criteria).map(([v, d]) => `${v} = ${d}`).join("; "));
    }
  }
  const { data, model } = await geminiGenerate([{ text: lines.join("\n") }], { type: "OBJECT", properties, required: Object.keys(questions) });
  const answers = {};
  for (const [k, q] of Object.entries(questions)) {
    const v = data[k];
    if (q.type === "noul") answers[k] = { type: "noul", p: v === "evet" ? 0.9 : v === "hayir" ? 0.1 : 0.5 };
    else answers[k] = q.criteria[v] ? { type: "choice", value: v, confidence: null } : null;
  }
  return { answers, provider: "gemini", model };
}

// ---------------- Metin kararları ----------------
export async function textAsk(state, questions, { context } = {}) {
  const c = config();
  if (c.jev.apiKey) {
    try {
      const r = await askJev({ ...c.jev }, state, questions, { timeoutMs: 25000 });
      return { answers: r.answers, provider: "jev", model: r.model };
    } catch (e) {
      console.error(`[jev] ${e.status || ""} ${e.message || e}`.trim());
      if (!hasGemini()) throw new ProviderError(e.message || "Jev isteği başarısız.", e.status || 502);
      // Jev geçici olarak çalışmıyorsa Gemini ile aynı soruları sor
    }
  }
  if (hasGemini()) return geminiAskQuestions(state, questions, context);
  throw new ProviderError("Sunucuda JEV_API_KEY ya da GEMINI_API_KEY ayarlı değil.", 503);
}

// ---------------- Fotoğraf kararları ----------------
export async function photoAnalyze(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || "");
  if (!m) throw new ProviderError("Fotoğraf biçimi desteklenmiyor (JPEG, PNG ya da WebP).", 400);
  const { data, model } = await geminiGenerate([{ text: photoPrompt() }, { inlineData: { mimeType: m[1], data: m[2] } }], photoSchema());
  // Şemaya uymayan değer gelirse güvenli varsayılana çek
  const analysis = {};
  for (const [k, opts] of Object.entries(PHOTO_FIELDS)) analysis[k] = opts[data[k]] ? data[k] : Object.keys(opts).at(-1);
  if (!PHOTO_FIELDS.arac_mi[data.arac_mi]) analysis.arac_mi = "arac";
  return { analysis, model };
}
