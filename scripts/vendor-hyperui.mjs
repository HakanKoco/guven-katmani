// HyperUI (MIT, github.com/markmead/hyperui) bileşenlerinden Sayfa Kurucu'nun aday havuzunu kopyalar.
// Yalnızca açık tema (light) dosyaları alınır, <script> etiketleri çıkarılır; içerik doldurma çalışma anında yapılır.
// Kullanım: node scripts/vendor-hyperui.mjs /yol/hyperui   (varsayılan: ../vendor/hyperui)
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const src = path.resolve(process.argv[2] || path.join(root, "../vendor/hyperui"));
const out = path.join(root, "web/public/bilesen/hyperui");
const FILES = [
  "headers/1", "headers/2", "headers/3",
  "banners/1", "banners/2", "banners/3", "sections/5",
  "feature-grids/1", "feature-grids/2", "feature-grids/3", "feature-grids/4", "feature-grids/5",
  "stats/1", "pricing/1", "pricing/2",
  "faqs/1", "faqs/2", "faqs/3",
  "ctas/5", "ctas/7", "ctas/1",
  "footers/2", "footers/3", "footers/5", "footers/6",
];

fs.mkdirSync(out, { recursive: true });
for (const f of FILES) {
  const html = fs.readFileSync(path.join(src, "public/examples/marketing", `${f}.html`), "utf8");
  let body = html.split(/<body[^>]*>/)[1].split("</body>")[0];
  body = body.replace(/<script[\s\S]*?<\/script>/g, "").trim() + "\n";
  fs.writeFileSync(path.join(out, `${f.replace("/", "-")}.html`), body);
}
// Derlenmiş Tailwind CSS (bütün HyperUI bileşenlerinin sınıfları). Uzak yazı tipi içe aktarımı çıkarılır.
let css = fs.readFileSync(path.join(src, "public/component.css"), "utf8");
css = css.replace(/@import\s+"https:\/\/fonts\.googleapis\.com[^"]*";/, "");
fs.writeFileSync(path.join(out, "hyperui.css"), css);
fs.copyFileSync(path.join(src, "LICENSE"), path.join(out, "LICENSE.txt"));
let commit = "";
try { commit = fs.readFileSync(path.join(src, ".git/HEAD"), "utf8").trim(); if (commit.startsWith("ref:")) commit = fs.readFileSync(path.join(src, ".git", commit.slice(5)), "utf8").trim(); } catch {}
fs.writeFileSync(path.join(out, "KAYNAK.md"), `# HyperUI bileşenleri\n\nKaynak: https://github.com/markmead/hyperui (MIT lisansı, Copyright (c) Mark Mead)\nCommit: ${commit}\nKopyalanan dosyalar: ${FILES.length} bileşen (yalnızca açık tema) ve derlenmiş component.css.\nYeniden üretmek için: node scripts/vendor-hyperui.mjs <hyperui klasörü>\n`);
console.log(`${FILES.length} bileşen →`, path.relative(root, out), "| commit", commit.slice(0, 7));
