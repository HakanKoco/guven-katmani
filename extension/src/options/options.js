import { PROVIDERS, DEFAULT_SETTINGS, getSettings, saveSettings } from "../shared/config.js";

const $ = (id) => document.getElementById(id);
const fields = ["provider", "apiKey", "url", "model", "autoAnalyze", "highlightInPage"];

function fillProviders() {
  for (const [key, p] of Object.entries(PROVIDERS)) {
    const opt = document.createElement("option");
    opt.value = key;
    opt.textContent = p.label;
    $("provider").append(opt);
  }
}

function readForm(base) {
  return {
    ...base,
    provider: $("provider").value,
    apiKey: $("apiKey").value.trim(),
    url: $("url").value.trim(),
    model: $("model").value.trim(),
    autoAnalyze: $("autoAnalyze").checked,
    highlightInPage: $("highlightInPage").checked,
    webAppUrl: ($("webAppUrl").value.trim() || DEFAULT_SETTINGS.webAppUrl).replace(/\/+$/, ""),
  };
}

function writeForm(s) {
  $("provider").value = s.provider;
  $("apiKey").value = s.apiKey;
  $("url").value = s.url;
  $("model").value = s.model;
  $("autoAnalyze").checked = s.autoAnalyze;
  $("highlightInPage").checked = s.highlightInPage;
  $("webAppUrl").value = s.webAppUrl;
  updateKeyRow();
}

function updateKeyRow() {
  const p = PROVIDERS[$("provider").value];
  $("keyRow").hidden = p && p.needsKey === false && $("provider").value === "local";
}

// Özel ya da manifest dışındaki bir adres için kullanıcıdan izin iste (tıklama anında olmalı).
async function ensureHostPermission(url) {
  let origin;
  try {
    origin = new URL(url).origin + "/*";
  } catch {
    throw new Error("Adres geçerli bir URL değil.");
  }
  const has = await chrome.permissions.contains({ origins: [origin] });
  if (has) return;
  const granted = await chrome.permissions.request({ origins: [origin] });
  if (!granted) throw new Error("Bu adrese erişim izni verilmedi.");
}

let current;

async function init() {
  fillProviders();
  current = await getSettings();
  writeForm(current);

  $("provider").addEventListener("change", () => {
    const p = PROVIDERS[$("provider").value];
    if (p.url) $("url").value = p.url;
    if (p.model) $("model").value = p.model;
    if ($("provider").value === "custom") {
      $("url").value = "";
      $("model").value = "";
      $("url").focus();
    }
    updateKeyRow();
  });

  $("save").addEventListener("click", async () => {
    const next = readForm(current);
    try {
      if (!next.url) throw new Error("Adres boş olamaz.");
      if (!/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(next.webAppUrl)) throw new Error("İlan Koçu adresi https:// ile başlamalı.");
      await ensureHostPermission(next.url);
      await saveSettings(next);
      current = next;
      $("saved").textContent = "Kaydedildi ✓";
      setTimeout(() => ($("saved").textContent = ""), 2500);
    } catch (e) {
      $("saved").textContent = e.message;
    }
  });

  $("test").addEventListener("click", async () => {
    const out = $("testResult");
    out.className = "small";
    out.textContent = "Deneniyor…";
    $("test").disabled = true;
    try {
      const settings = readForm(current);
      await ensureHostPermission(settings.url);
      const res = await chrome.runtime.sendMessage({ type: "TEST_CONNECTION", settings });
      if (!res || !res.ok) throw new Error(res?.error || "Cevap alınamadı.");
      out.className = "small ok";
      out.textContent = `Bağlantı çalışıyor ✓ (deneme cevabı: ${res.sample})`;
    } catch (e) {
      out.className = "small err";
      out.textContent = e.message;
    } finally {
      $("test").disabled = false;
    }
  });
}

init();
// Formdaki alan adları dışarıdan da kullanılabilsin diye:
export { fields };
