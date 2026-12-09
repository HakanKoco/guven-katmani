// İlan Koçu sayfası uçtan uca: örnek ilan → fotoğraflar → kontrol → rapor. Sahte Jev ve sahte Gemini ile.
// Ekran görüntüleri docs/ekran/ klasörüne yazılır (README'de kullanılır).
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { startServer } from "./mock-jev-server.mjs";
import { startDevServer } from "../web/dev-server.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || "playwright");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const out = path.join(root, "docs/ekran");
fs.mkdirSync(out, { recursive: true });
Object.assign(process.env, {
  JEV_URL: "http://127.0.0.1:8789/v1/systemone", JEV_API_KEY: "test-jev", JEV_MODEL: "mock-jev",
  GEMINI_BASE: "http://127.0.0.1:8792", GEMINI_API_KEY: "test-gemini",
});
const jev = await startServer(8789);
const gem = spawn("python3", [path.join(root, "test/mock_gemini.py"), "8792"], { stdio: "inherit" });
const web = await startDevServer(3012);
const B = "http://127.0.0.1:3012";
await new Promise((r) => setTimeout(r, 700));

const browser = await chromium.launch();
const errors = [];
async function open(url, viewport) {
  const p = await browser.newPage({ viewport });
  p.on("pageerror", (e) => errors.push(`${url}: ${e.message}`));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await p.goto(B + url);
  return p;
}

try {
  // Açılış sayfası
  let p = await open("/", { width: 1280, height: 860 });
  await p.screenshot({ path: path.join(out, "web-acilis.png") });
  // Diyagram etkileşimli değil (açılışta), ama koç sayfasında tıklanınca durum değiştirir
  await p.close();

  p = await open("/koc", { width: 1280, height: 900 });
  // Şemada bir parçaya tıkla: orijinal → lokal boyalı
  await p.click('[data-part="Tavan"]');
  assert.equal(await p.getAttribute('[data-part="Tavan"]', "data-state"), "lokalBoyali");
  await p.keyboard.press("Enter");
  assert.equal(await p.getAttribute('[data-part="Tavan"]', "data-state"), "boyali");

  await p.click("#sampleBtn");
  assert.equal(await p.inputValue("#title"), "SAHİBİNDEN HATASIZ 2021 BMW 320İ M SPORT!!");
  const dir = path.join(root, "test/fixtures/photos");
  await p.setInputFiles("#photoInput", ["on-capraz.jpg", "yan.jpg", "arka-capraz.jpg", "konsol.jpg", "karanlik-on.jpg", "belge.jpg"].map((f) => path.join(dir, f)));
  await p.waitForFunction(() => {
    const pills = [...document.querySelectorAll(".thumb .pill")];
    return pills.length >= 6 && pills.every((e) => /^\d+$/.test(e.textContent));
  }, null, { timeout: 20000 });
  await p.click("#analyzeBtn");
  await p.waitForSelector(".score", { timeout: 20000 });

  const score = parseInt(await p.textContent(".score .num"), 10);
  assert.ok(score > 0 && score < 70, `tutarsız örnek ilan düşük puan almalı: ${score}`);
  const report = await p.textContent("#report");
  assert.match(report, /hatasız \/ boyasız/);
  assert.match(report, /1 parça boyalı, 8\.500 TL tramerli/);
  assert.match(report, /Eksik açı: Gösterge/);
  assert.match(report, /belge\.jpg/);
  assert.match(report, /Önerileri uygularsan/);
  assert.ok(await p.$(".thumb.cover"), "kapak işaretlenmeli");
  await p.evaluate(() => document.querySelectorAll("details.sec").forEach((d) => (d.open = true)));
  await p.screenshot({ path: path.join(out, "web-koc-rapor.png"), fullPage: true });
  await p.close();
  console.log(`  ✓ İlan Koçu: örnek ilan, 6 fotoğraf, rapor (puan ${score || "?"})`);

  for (const [url, file] of [["/fiyatlandirma", "web-fiyatlandirma.png"], ["/is-modeli", "web-is-modeli.png"]]) {
    p = await open(url, { width: 1280, height: 900 });
    await p.screenshot({ path: path.join(out, file), fullPage: true });
    await p.close();
  }

  // Mobil: yatay taşma olmamalı
  for (const url of ["/", "/koc", "/fiyatlandirma", "/is-modeli"]) {
    p = await open(url, { width: 375, height: 800 });
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `${url} mobilde ${overflow}px yatay taşıyor`);
    if (url === "/koc") await p.screenshot({ path: path.join(out, "web-koc-mobil.png") });
    await p.close();
  }
  console.log("  ✓ mobil görünümde yatay taşma yok");

  assert.deepEqual(errors, []);
  console.log("koc e2e: geçti");
} finally {
  await browser.close();
  web.close();
  jev.close();
  gem.kill();
}
