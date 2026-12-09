// Eklentideki saf (chrome API'si kullanmayan) modülleri web uygulamasına kopyalar.
// Böylece tutarlılık motoru eklentide ve sunucuda birebir aynı kalır.
// Çalıştırma: node scripts/sync-shared.mjs   (test/web.test.mjs farklılık varsa hata verir)
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
export const SHARED = ["compare.js", "questions.js", "classify.js", "list-questions.js", "jev-client.js"];
const from = path.join(root, "extension/src/background");
const to = path.join(root, "web/public/shared/ext");

if (import.meta.url === `file://${process.argv[1]}`) {
  fs.mkdirSync(to, { recursive: true });
  for (const f of SHARED) {
    const src = fs.readFileSync(path.join(from, f), "utf8");
    fs.writeFileSync(path.join(to, f), "// OTOMATİK KOPYA: extension/src/background/" + f + " — burada düzenleme, scripts/sync-shared.mjs ile güncelle.\n" + src);
    console.log("kopyalandı:", f);
  }
}
