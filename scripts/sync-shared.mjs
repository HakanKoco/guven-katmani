// İki yönlü paylaşım: aynı motor hem eklentide hem web uygulamasında birebir aynı kalsın.
//  1) Eklentideki saf modüller (tutarlılık motoru)  → web/public/shared/ext/
//  2) Web'deki satıcı modülleri (İlan Koçu motoru)  → extension/src/shared/web/
// Çalıştırma: npm run sync   (test/seller.test.mjs kopyalar eskiyse hata verir)
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

export const SHARED = ["compare.js", "questions.js", "classify.js", "list-questions.js", "jev-client.js"];
export const SELLER = ["text.js", "seller/parts.js", "seller/consistency.js", "seller/textcoach.js", "seller/photocoach.js", "seller/price.js", "seller/rank.js", "seller/report.js", "seller/analyze.js", "seller/emsal.js"];

export const COPIES = [
  ...SHARED.map((f) => ({ from: `extension/src/background/${f}`, to: `web/public/shared/ext/${f}` })),
  ...SELLER.map((f) => ({ from: `web/public/shared/${f}`, to: `extension/src/shared/web/${f}` })),
];
export const header = (from) => `// OTOMATİK KOPYA: ${from} — burada düzenleme, "npm run sync" ile güncelle.\n`;

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const { from, to } of COPIES) {
    const src = fs.readFileSync(path.join(root, from), "utf8");
    fs.mkdirSync(path.dirname(path.join(root, to)), { recursive: true });
    fs.writeFileSync(path.join(root, to), header(from) + src);
    console.log("kopyalandı:", from, "→", to);
  }
}
