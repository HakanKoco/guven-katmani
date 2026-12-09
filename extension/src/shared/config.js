// Sağlayıcılar ve varsayılan ayarlar. Hepsi aynı System One formatını konuşur:
// POST <url>  { model, state, questions }  ->  { answers: { ... } }

export const PROVIDERS = {
  typesafe: {
    label: "TypeSafe (doğrudan)",
    url: "https://api.typesafe.ai/v1/systemone",
    model: "jev-latest",
    needsKey: true,
  },
  openrouter: {
    label: "OpenRouter",
    url: "https://openrouter.ai/api/v1/systemone",
    model: "typesafe/jev-1.13",
    needsKey: true,
  },
  local: {
    label: "Yerel model (LM Studio vb.)",
    url: "http://localhost:1234/v1/systemone",
    model: "openjev",
    needsKey: false,
  },
  custom: {
    label: "Özel adres",
    url: "",
    model: "",
    needsKey: false,
  },
};

export const DEFAULT_SETTINGS = {
  provider: "typesafe",
  apiKey: "",
  url: PROVIDERS.typesafe.url,
  model: PROVIDERS.typesafe.model,
  autoAnalyze: true,
  highlightInPage: false,
  // Bu eşiklerin altındaki cevaplar bulgu sayılmaz, "belirsiz" olarak gösterilir.
  choiceMinConfidence: 0.6,
  noulYes: 0.7,
  noulNo: 0.3,
  cacheHours: 24,
  // Satıcı tarafı: İlan Koçu web uygulaması
  webAppUrl: "https://guven-katmani.vercel.app",
};

export async function getSettings() {
  const stored = await chrome.storage.local.get("settings");
  return { ...DEFAULT_SETTINGS, ...(stored.settings || {}) };
}

export async function saveSettings(settings) {
  await chrome.storage.local.set({ settings });
}
