// Sayfa Kurucu uçtan uca: üç hazır içerik → /api/compose (sahte Jev) → HyperUI bileşenleri → önizleme.
// Her sayfada HyperUI'nin örnek metinleri (Northwind, Lorem, Get Started…) kalmamalı; ekran görüntüleri docs/ekran/.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import { startServer } from "./mock-jev-server.mjs";
import { startDevServer } from "../web/dev-server.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || "playwright");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const out = path.join(root, "docs/ekran");
const tmp = path.join(root, "test/out");
fs.mkdirSync(tmp, { recursive: true });
Object.assign(process.env, { JEV_URL: "http://127.0.0.1:8794/v1/systemone", JEV_API_KEY: "test-jev", JEV_MODEL: "mock-jev", GEMINI_API_KEY: "" });
const jev = await startServer(8794);
const web = await startDevServer(3013);
const B = "http://127.0.0.1:3013";

const LEFTOVER = /Northwind|Lorem|ipsum|Get Started|Learn More|Login|Register|Opening hours|Back to top|What's included|Toggle menu|Teams onboarded/;
const browser = await chromium.launch();
const errors = [];
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && !/fonts|images\.unsplash|Failed to load resource/.test(m.text()) && errors.push(m.text()));
  await p.route(/fonts\.(googleapis|gstatic)\.com|images\.unsplash\.com/, (r) => r.abort());
  await p.goto(`${B}/kurucu`);

  for (const preset of ["guven", "kamp", "fatura"]) {
    await p.check(`#presets input[value="${preset}"]`, { force: true });
    await p.waitForFunction(() => document.querySelector("#frame").srcdoc.length > 1000 && !document.querySelector("#build").disabled, null, { timeout: 15000 });
    await p.waitForTimeout(300);
    const html = await p.evaluate(() => document.querySelector("#frame").srcdoc);
    const text = await p.evaluate(() => document.querySelector("#frame").contentDocument.body.innerText);
    assert.doesNotMatch(text, LEFTOVER, `${preset}: HyperUI örnek metni kaldı: ${text.match(LEFTOVER)?.[0]}`);
    assert.match(html, /HyperUI/);
    const picks = await p.evaluate(() => [...document.querySelectorAll(".k-picks > li")].map((li) => li.innerText.split("\n")[0]));
    assert.ok(picks.length >= 6, `${preset}: bölüm sayısı ${picks.length}`);
    assert.doesNotMatch(await p.textContent("#picks"), /\bnull\b|undefined/);
    const marka = { guven: "Güven Katmanı", kamp: "Yayla Kamp", fatura: "Defterim" }[preset];
    assert.match(text, new RegExp(marka));
    const fh = await p.evaluate(() => document.querySelector("#frame").contentDocument.documentElement.scrollHeight);
    // Oluşturulan sayfanın tamamının ekran görüntüsü (ayrı sayfada)
    const g = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await g.route(/fonts\.(googleapis|gstatic)\.com|images\.unsplash\.com/, (r) => r.abort());
    await g.setContent(html.replaceAll('src="/', `src="${B}/`), { waitUntil: "load" });
    await g.screenshot({ path: path.join(tmp, `kurucu-${preset}.png`), fullPage: true });
    const overflow = await g.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 1, `${preset}: masaüstünde ${overflow}px yatay taşma`);
    await g.setViewportSize({ width: 390, height: 844 });
    const overflowM = await g.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflowM <= 1, `${preset}: mobilde ${overflowM}px yatay taşma`);
    await g.close();
    console.log(`  ✓ ${preset}: ${picks.length} bölüm, sayfa yüksekliği ${fh}px`);
  }

  // Elle değiştirme: özellikler bölümünü başka bir adaya çevir, önizleme güncellenmeli
  const before = await p.evaluate(() => document.querySelector("#frame").srcdoc);
  const sel = p.locator('.k-picks select').first();
  const opts = await sel.locator("option").allTextContents();
  await sel.selectOption({ index: opts.length - 1 });
  await p.waitForFunction((b) => document.querySelector("#frame").srcdoc !== b, before);
  assert.match(await p.textContent(".k-picks"), /Sen seçtin/);
  console.log("  ✓ elle bileşen değiştirme");

  // Geçersiz JSON: anlaşılır hata
  await p.fill("#json", "{ bozuk");
  await p.click("#build");
  await p.waitForSelector("#json-err .notice");
  assert.match(await p.textContent("#json-err"), /JSON okunamadı/);
  await p.fill("#json", JSON.stringify({ marka: "X" }));
  await p.click("#build");
  await p.waitForFunction(() => /giris\.baslik/.test(document.querySelector("#json-err").textContent));
  console.log("  ✓ hata mesajları");

  // Kurucu sayfasının kendisi
  await p.check(`#presets input[value="guven"]`, { force: true });
  await p.waitForFunction(() => document.querySelector("#frame").srcdoc.length > 1000 && !document.querySelector("#build").disabled);
  await p.screenshot({ path: path.join(out, "web-kurucu.png"), fullPage: false });
  await p.setViewportSize({ width: 390, height: 844 });
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(ov <= 1, `kurucu sayfası mobilde ${ov}px taşıyor`);
  assert.deepEqual(errors, []);
  console.log("kurucu e2e: geçti");
} finally {
  await browser.close();
  web.close();
  jev.close();
}
