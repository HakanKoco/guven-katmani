// Karşılaştırma motoru, soru üretimi ve Jev istemcisi için birim testleri (Node, tarayıcı gerekmez).
import assert from "node:assert/strict";
import { compare } from "../extension/src/background/compare.js";
import { buildQuestions, buildState } from "../extension/src/background/questions.js";
import { askJev, normalizeAnswer } from "../extension/src/background/jev-client.js";
import { DEFAULT_SETTINGS } from "../extension/src/shared/config.js";
import { startServer, answer } from "./mock-jev-server.mjs";

const S = { ...DEFAULT_SETTINGS };
const dmg = (o = {}) => ({ orijinal: [], lokalBoyali: [], boyali: [], degisen: [], available: true, source: "test", ...o });
const ch = (value, confidence = 0.9) => ({ type: "choice", value, confidence });
const nl = (p) => ({ type: "noul", p });

// --- Corolla: "hatasız" + açıklamada lokal boya + şema orijinal + tramer + "detaylar telefonda"
const corolla = {
  title: "SAHİBİNDEN HATASIZ 2019 TOYOTA COROLLA",
  sentences: [
    "Aracım hatasızdır, boyasız değişensizdir.",
    "Tüm bakımları yetkili serviste yapıldı.",
    "Sadece sağ ön çamurlukta park sırasında oluşan çizik nedeniyle lokal boya vardır.",
    "Geçen yıl 18.500 TL tramer kaydı mevcuttur.",
    "Ciddi alıcılar arasın, detaylar telefonda.",
  ],
  fields: { agirHasar: "Hayır" },
  damage: dmg({ orijinal: ["Kaput", "Sağ Ön Çamurluk"] }),
};
let r = compare(corolla, {
  baslik_iddia: ch("hatasiz"), aciklama_iddia: ch("hatasiz"), aciklama_hasar: ch("lokal_boya"),
  tramer: nl(0.95), kacamak: nl(0.86), iddia_cumlesi: ch("c1"), hasar_cumlesi: ch("c3"),
}, S);
assert.deepEqual(r.findings.map((f) => f.id).sort(), ["aciklama-sema", "iddia-aciklama", "kacamak", "tramer-iddia"].sort());
assert.equal(r.score, 100 - 15 - 15 - 15 - 5);
assert.equal(r.verdict.key, "dikkat");
const f2 = r.findings.find((f) => f.id === "iddia-aciklama");
assert.equal(f2.evidence.find((e) => e.index === 3).text, corolla.sentences[2]);
assert.match(r.findings.find((f) => f.id === "tramer-iddia").title, /18\.500 TL/);

// --- Clio: başlıkta "2 parça boyalı", açıklama "değişen yok", boya anlatılıyor, şemada boyalı → tutarlı
const clio = {
  title: "Renault Clio 2021 - 2 parça boyalı",
  sentences: ["Araçta sol arka kapı ve bagaj kapağı boyalıdır.", "Değişen parça yoktur.", "Tramer kaydı yoktur."],
  fields: { agirHasar: "Hayır" },
  damage: dmg({ orijinal: ["Kaput"], boyali: ["Sol Arka Kapı", "Bagaj Kapağı"] }),
};
r = compare(clio, {
  baslik_iddia: ch("yok"), aciklama_iddia: ch("degisensiz"), aciklama_hasar: ch("boya"),
  tramer: nl(0.04), kacamak: nl(0.08), iddia_cumlesi: ch("c2"), hasar_cumlesi: ch("c1"),
}, S);
assert.equal(r.findings.length, 0, JSON.stringify(r.findings));
assert.equal(r.score, 100);
assert.equal(r.verdict.key, "tutarli");

// --- Passat: "kazasız" ama ağır hasar Evet ve şemada değişen
const passat = {
  title: "VW PASSAT 1.6 TDI KAZASIZ",
  sentences: ["ARAÇ KAZASIZDIR.", "MOTOR YÜRÜR AKSAM SORUNSUZ."],
  fields: { agirHasar: "Evet" },
  damage: dmg({ degisen: ["Kaput", "Ön Tampon"], boyali: ["Sol Ön Çamurluk"] }),
};
r = compare(passat, {
  baslik_iddia: ch("kazasiz"), aciklama_iddia: ch("kazasiz"), aciklama_hasar: ch("yok"),
  tramer: nl(0.04), kacamak: nl(0.1), iddia_cumlesi: ch("c1"), hasar_cumlesi: ch("yok"),
}, S);
assert.deepEqual(r.findings.map((f) => f.id).sort(), ["agir-hasar-iddia", "iddia-sema"].sort());
assert.ok(r.findings.every((f) => f.severity === "yuksek"));
assert.equal(r.score, 40);
assert.equal(r.verdict.key, "riskli");

// --- Düşük güvenli cevap bulgu üretmez, "belirsiz" listesine girer
r = compare(corolla, {
  baslik_iddia: ch("hatasiz", 0.4), aciklama_iddia: ch("hatasiz", 0.45), aciklama_hasar: ch("lokal_boya", 0.5),
  tramer: nl(0.5), kacamak: nl(0.1), iddia_cumlesi: ch("c1"), hasar_cumlesi: ch("c3"),
}, S);
assert.equal(r.findings.length, 0);
assert.equal(r.uncertain.length, 4);

// --- Şema okunamadı: şema kuralları çalışmaz, not düşülür
r = compare({ ...corolla, damage: { ...dmg(), available: false } }, {
  baslik_iddia: ch("hatasiz"), aciklama_iddia: ch("hatasiz"), aciklama_hasar: ch("lokal_boya"),
  tramer: nl(0.04), kacamak: nl(0.1), iddia_cumlesi: ch("c1"), hasar_cumlesi: ch("c3"),
}, S);
assert.deepEqual(r.findings.map((f) => f.id), ["iddia-aciklama"]);
assert.ok(r.notes.some((n) => /şema/i.test(n)));

// --- Boş açıklama: yalnızca başlık sorusu gider
const q0 = buildQuestions({ title: "x", sentences: [] });
assert.deepEqual(Object.keys(q0), ["baslik_iddia"]);
r = compare({ title: "x", sentences: [], fields: {}, damage: { ...dmg(), available: false } }, { baslik_iddia: ch("yok") }, S);
assert.deepEqual(r.findings.map((f) => f.id), ["bos-aciklama"]);

// --- Soru biçimi: cümle seçenekleri c1..cN + yok
const q = buildQuestions(corolla);
assert.deepEqual(Object.keys(q.hasar_cumlesi.criteria), ["c1", "c2", "c3", "c4", "c5", "yok"]);
assert.equal(q.tramer.type, "noul");
assert.equal(q.tramer.criteria, undefined);
assert.deepEqual(buildState(corolla).aciklama_cumleleri[0], "1) Aracım hatasızdır, boyasız değişensizdir.");

// --- Cevap normalizasyonu
assert.deepEqual(normalizeAnswer({ type: "noul", noul: 0.68 }), { type: "noul", p: 0.68 });
const n = normalizeAnswer({ type: "choice", choice: "mixed", probabilities: { mixed: 0.7, positive: 0.3 } });
assert.equal(n.value, "mixed");
assert.equal(n.confidence, 0.7);

// --- İstemci: sahte sunucuya gerçek HTTP isteği, anahtar kontrolü ve hata mesajı
const server = await startServer(8799, { requireKey: "gizli" });
const base = { ...S, provider: "custom", url: "http://127.0.0.1:8799/v1/systemone", model: "mock" };
const ok = await askJev({ ...base, apiKey: "gizli" }, buildState(corolla), buildQuestions(corolla));
assert.equal(ok.answers.aciklama_hasar.value, "lokal_boya");
assert.equal(ok.answers.hasar_cumlesi.value, "c3");
assert.equal(server.lastRequest.model, "mock");
await assert.rejects(askJev({ ...base, apiKey: "yanlis" }, "x", { a: { type: "noul", instructions: "?" } }), /API anahtarı geçersiz/);
await assert.rejects(askJev({ ...base, url: "http://127.0.0.1:8799/yanlis" }, "x", {}), /bulunamadı/);
await assert.rejects(askJev({ ...base, url: "http://127.0.0.1:1/v1/systemone" }, "x", {}), /bağlanılamadı/);
server.close();

// --- Sahte sunucu + motor birlikte: üç ilanın uçtan uca sonucu
for (const [name, listing, expect] of [["corolla", corolla, "dikkat"], ["clio", clio, "tutarli"], ["passat", passat, "riskli"]]) {
  const a = answer({ model: "m", state: buildState(listing), questions: buildQuestions(listing) });
  const ans = Object.fromEntries(Object.entries(a.answers).map(([k, v]) => [k, normalizeAnswer(v)]));
  const res = compare(listing, ans, S);
  assert.equal(res.verdict.key, expect, `${name}: ${JSON.stringify(res.findings.map((f) => f.id))}`);
}

console.log("logic: tüm testler geçti");
