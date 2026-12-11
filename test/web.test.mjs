// İlan Koçu API testleri: yerel geliştirme sunucusu + sahte Jev + sahte Gemini (Python, PIL).
// Gerçek bir anahtar ya da ağ erişimi gerekmez.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { startServer } from "./mock-jev-server.mjs";
import { startDevServer } from "../web/dev-server.mjs";
import { PRESETS } from "../web/public/shared/kurucu/presets.js";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const setEnv = (o) => { for (const [k, v] of Object.entries(o)) v == null ? delete process.env[k] : (process.env[k] = v); };
setEnv({
  JEV_URL: "http://127.0.0.1:8788/v1/systemone", JEV_API_KEY: "test-jev", JEV_MODEL: "mock-jev",
  GEMINI_BASE: "http://127.0.0.1:8791", GEMINI_API_KEY: "test-gemini", GEMINI_MODEL: "gemini-test", GEMINI_FALLBACK_MODEL: "gemini-yedek",
});

const jev = await startServer(8788);
const gem = spawn("python3", [path.join(root, "test/mock_gemini.py"), "8791"], { stdio: "inherit" });
const web = await startDevServer(3011);
const B = "http://127.0.0.1:3011";
await new Promise((r) => setTimeout(r, 700));

const post = async (route, body) => {
  const res = await fetch(`${B}/api/${route}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};
const photo = (f) => ({ image: "data:image/jpeg;base64," + fs.readFileSync(path.join(root, "test/fixtures/photos", f)).toString("base64") });

const draft = {
  model: "BMW 320i M Sport", year: "2021", km: "48.000", price: "3.390.000",
  title: "SAHİBİNDEN HATASIZ 2021 BMW 320İ M SPORT!!",
  description: "Araç hatasızdır, kazasızdır.\nSadece sol ön kapıda park sırasında oluşan çizik nedeniyle boya vardır.\nBakımları yetkili serviste yapıldı.\nCiddi alıcılar arasın, detaylar telefonda.",
  agirHasar: "Hayır", tramer: { durum: "var", tutar: "8.500" }, parts: { "Sol Ön Kapı": "boyali" },
};

let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log(`  ✓ ${name}`); };

try {
  await t("sağlık: metin Jev, fotoğraf açık", async () => {
    const r = await fetch(`${B}/api/health`).then((x) => x.json());
    assert.deepEqual(r, { text: "jev", photo: true });
  });

  await t("tutarlılık: 'hatasız' + boyalı şema + tramer bulunur", async () => {
    const r = await post("check", { draft });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.provider, "jev");
    const ids = r.body.consistency.items.map((i) => i.id);
    assert.ok(ids.includes("iddia-sema") && ids.includes("tramer-iddia"), ids.join(","));
    assert.equal(r.body.consistency.badge, false);
  });

  await t("başlık ve açıklama koçu", async () => {
    const r = await post("text-coach", { draft });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(r.body.text.missing.some((m) => m.key === "tramer"));
    assert.ok(r.body.text.title.issues.some((i) => i.key === "buyuk_harf"));
  });

  await t("fotoğraf: açı ve ışık okunur, araç olmayan fotoğraf işaretlenir", async () => {
    let r = await post("photo", photo("on-capraz.jpg"));
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.analysis.aci, "on_capraz");
    assert.equal(r.body.score, 100);
    r = await post("photo", photo("karanlik-on.jpg"));
    assert.equal(r.body.analysis.isik, "kotu");
    assert.ok(r.body.score < 100 && r.body.tips.length);
    r = await post("photo", photo("belge.jpg"));
    assert.equal(r.body.analysis.arac_mi, "arac_degil");
    assert.equal(r.body.irrelevant, true);
  });

  await t("geçersiz istekler", async () => {
    assert.equal((await post("photo", { image: "data:text/plain;base64,AAAA" })).status, 400);
    assert.equal((await post("photo", { image: "data:image/jpeg;base64," + "A".repeat(3_000_000) })).status, 413);
    assert.equal((await post("check", { draft: "x" })).status, 400);
    assert.equal((await fetch(`${B}/api/check`)).status, 405);
  });

  await t("Jev anahtarı yoksa metin kararları Gemini'ye düşer", async () => {
    setEnv({ JEV_API_KEY: "" });
    const h = await fetch(`${B}/api/health`).then((x) => x.json());
    assert.equal(h.text, "gemini");
    const r = await post("check", { draft });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.provider, "gemini");
    setEnv({ JEV_API_KEY: "test-jev" });
  });

  await t("Gemini modeli bulunamazsa yedek modele geçer", async () => {
    setEnv({ GEMINI_MODEL: "missing-model" });
    const r = await post("photo", photo("yan.jpg"));
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.model, "gemini-yedek");
    assert.equal(r.body.analysis.aci, "yan");
    setEnv({ GEMINI_MODEL: "gemini-test" });
  });

  await t("yavaş model zaman aşımına uğrarsa yedek modele geçer", async () => {
    setEnv({ GEMINI_MODEL: "slow-model", GEMINI_TIMEOUT_MS: "1000" });
    const r = await post("photo", photo("arka-capraz.jpg"));
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.model, "gemini-yedek");
    setEnv({ GEMINI_MODEL: "gemini-test", GEMINI_TIMEOUT_MS: null });
  });

  await t("model yoğunsa (503) yedek modele geçer, ikisi de yoğunsa anlaşılır hata", async () => {
    setEnv({ GEMINI_MODEL: "busy-model" });
    let r = await post("photo", photo("yan.jpg"));
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.model, "gemini-yedek");
    setEnv({ GEMINI_FALLBACK_MODEL: "busy-model-2" });
    r = await post("photo", photo("yan.jpg"));
    assert.equal(r.status, 503);
    assert.match(r.body.error, /yoğun/);
    setEnv({ GEMINI_MODEL: "gemini-test", GEMINI_FALLBACK_MODEL: "gemini-yedek" });
  });

  await t("düşünme ayarını desteklemeyen model ayarsız yeniden denenir", async () => {
    setEnv({ GEMINI_MODEL: "no-thinking" });
    const r = await post("photo", photo("konsol.jpg"));
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.model, "no-thinking");
    assert.equal(r.body.analysis.aci, "ic_on_konsol");
    setEnv({ GEMINI_MODEL: "gemini-test" });
  });

  await t("sayfa kurucu: Jev bölüm başına bileşen seçer, geçersiz içerik 400", async () => {
    const r = await post("compose", { content: PRESETS.fatura.icerik });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.provider, "jev");
    assert.equal(r.body.picks.giris.kaynak, "jev");
    assert.equal(r.body.picks.rakamlar.kaynak, "tek");
    assert.ok(r.body.picks.giris.adaylar.length >= 2);
    assert.equal((await post("compose", { content: { marka: "X" } })).status, 400);
    assert.equal((await post("compose", { content: "x" })).status, 400);
  });

  await t("sayfa kurucu: model yoksa kurallarla seçer ve bunu söyler", async () => {
    setEnv({ JEV_API_KEY: "", GEMINI_API_KEY: "" });
    const r = await post("compose", { content: PRESETS.kamp.icerik });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.provider, null);
    assert.match(r.body.uyari, /kurallara göre/);
    assert.ok(Object.values(r.body.picks).every((p) => p.kaynak !== "jev"));
    setEnv({ JEV_API_KEY: "test-jev", GEMINI_API_KEY: "test-gemini" });
  });

  await t("anahtar yoksa anlaşılır hata", async () => {
    setEnv({ JEV_API_KEY: "", GEMINI_API_KEY: "" });
    const h = await fetch(`${B}/api/health`).then((x) => x.json());
    assert.deepEqual(h, { text: null, photo: false });
    const r = await post("check", { draft });
    assert.equal(r.status, 503);
    assert.match(r.body.error, /anahtar|API|ayarlı/i);
    setEnv({ JEV_API_KEY: "test-jev", GEMINI_API_KEY: "test-gemini" });
  });

  await t("sayfalar servis ediliyor", async () => {
    for (const p of ["/", "/koc", "/kurucu", "/fiyatlandirma", "/is-modeli", "/shared/ext/compare.js", "/assets/site.css", "/bilesen/hyperui/hyperui.css", "/bilesen/hyperui/banners-1.html"]) {
      const res = await fetch(B + p);
      assert.equal(res.status, 200, p);
    }
  });
  console.log(`\nweb: ${n} test geçti`);
} finally {
  web.close();
  jev.close();
  gem.kill();
}
