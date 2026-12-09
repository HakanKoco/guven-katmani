// Gerçek Jev yerine test için sahte bir System One sunucusu.
// Basit anahtar kelime kurallarıyla cevap uydurur; yalnızca eklentinin uçtan uca akışını test etmek içindir.
// Çalıştırma:  node test/mock-jev-server.mjs   (varsayılan port 8787)
import http from "node:http";

const lower = (s) => (s || "").toLocaleLowerCase("tr");
const RE = {
  hatasiz: /hatasız|boyasız|orijinal|orjinal|kusursuz/,
  kazasiz: /kazasız/,
  degisensiz: /değişensiz|değişen( parça)? yok/,
  agir: /ağır hasar|\bpert\b|çekme belge|şasi|direk/,
  degisen: /değişti|değiştirildi|değişen (parça )?(var|mevcut)/,
  lokal: /lokal/,
  boya: /boyalı|boyalıdır|boya var|boyandı/,
};

function claimOf(text) {
  const t = lower(text);
  if (RE.hatasiz.test(t)) return "hatasiz";
  if (RE.kazasiz.test(t)) return "kazasiz";
  if (RE.degisensiz.test(t)) return "degisensiz";
  return "yok";
}
function damageOf(text) {
  const t = lower(text);
  if (RE.agir.test(t)) return "agir_hasar";
  if (RE.degisen.test(t)) return "degisen";
  if (RE.lokal.test(t)) return "lokal_boya";
  if (RE.boya.test(t)) return "boya";
  return "yok";
}

// İlan Koçu açıklama kalemleri
const INFO_RE = {
  boya_degisen: /boya|değişen|orijinal|orjinal/,
  tramer: /tramer/,
  agir_hasar: /ağır hasar|kaza/,
  bakim: /bakım|servis/,
  ekspertiz: /ekspertiz/,
  kullanim: /sahib|şehir içi|uzun yol/,
  lastik: /lastik/,
  muayene: /muayene/,
  donanim: /paket|sunroof|cam tavan|navigasyon|donanım/,
};

// Liste başlıkları için (Güven Katmanı)
function titleDamage(text) {
  const t = lower(text);
  if (/ağır hasar|\bpert\b|çekme belge|hasar kayıtlı/.test(t)) return "agir_hasar";
  if (/değişenli|değişen var|\d+ parça değişen|kaput değişen/.test(t)) return "degisen";
  if (/\d+ parça boya|boyalı|lokal boya/.test(t)) return "boya";
  if (/hatasız|boyasız|değişensiz|orijinal|kazasız|hasarsız/.test(t)) return "temiz";
  return "belirtilmemis";
}
function titleTramer(text) {
  const t = lower(text);
  if (/tramersiz|tramer yok/.test(t)) return "tramersiz";
  if (/tramer/.test(t)) return "tramerli";
  return "belirtilmemis";
}

const choice = (value, options) => ({
  type: "choice",
  choice: value,
  confidence: 0.92,
  probabilities: Object.fromEntries(Object.keys(options).map((k) => [k, k === value ? 0.92 : 0.08 / (Object.keys(options).length - 1)])),
});
const noul = (p) => ({ type: "noul", noul: p });

export function answer(body) {
  const st = typeof body.state === "string" ? { baslik: "", aciklama_cumleleri: [body.state] } : body.state;
  const sentences = (st.aciklama_cumleleri || []).map((s) => s.replace(/^\d+\)\s*/, ""));
  const desc = sentences.join(" ");
  const out = {};
  for (const [name, q] of Object.entries(body.questions || {})) {
    switch (name) {
      case "baslik_iddia": out[name] = choice(claimOf(st.baslik), q.criteria); break;
      case "aciklama_iddia": out[name] = choice(claimOf(desc), q.criteria); break;
      case "aciklama_hasar": out[name] = choice(damageOf(desc), q.criteria); break;
      case "tramer": out[name] = noul(/tramer/.test(lower(desc)) && !/tramer (kaydı )?yok/.test(lower(desc)) ? 0.95 : 0.04); break;
      case "kacamak": out[name] = noul(/telefonda|arayın|arasın|gelip görün/.test(lower(desc)) ? 0.86 : 0.08); break;
      case "iddia_cumlesi": {
        const i = sentences.findIndex((s) => claimOf(s) !== "yok");
        out[name] = choice(i >= 0 ? `c${i + 1}` : "yok", q.criteria); break;
      }
      case "hasar_cumlesi": {
        const i = sentences.findIndex((s) => damageOf(s) !== "yok");
        out[name] = choice(i >= 0 ? `c${i + 1}` : "yok", q.criteria); break;
      }
      case "baslik_abarti": out[name] = noul(/acil|kaçmaz|fırsat|çok temiz/.test(lower(st.baslik)) ? 0.85 : 0.1); break;
      case "baslik_hasar": out[name] = choice(titleDamage(st.baslik), q.criteria); break;
      case "baslik_tramer": out[name] = choice(titleTramer(st.baslik), q.criteria); break;
      default:
        if (name.startsWith("info_")) {
          const re = INFO_RE[name.slice(5)];
          out[name] = noul(re && re.test(lower(desc)) ? 0.92 : 0.06);
          break;
        }
        out[name] = q.type === "noul" ? noul(0.97) : choice(Object.keys(q.criteria || { yok: 1 })[0], q.criteria || { yok: 1 });
    }
  }
  return { model: body.model || "mock-jev", answers: out, usage: { input_tokens: JSON.stringify(body.state).length / 4 | 0, output_tokens: 0 } };
}

export function startServer(port = 8787, { requireKey = null } = {}) {
  const server = http.createServer((req, res) => {
    if (req.method === "OPTIONS") { res.writeHead(204, cors()); return res.end(); }
    if (req.method !== "POST" || !req.url.endsWith("/v1/systemone")) { res.writeHead(404, cors()); return res.end("{}"); }
    if (requireKey && req.headers.authorization !== `Bearer ${requireKey}`) {
      res.writeHead(401, { ...cors(), "Content-Type": "application/json" });
      return res.end(JSON.stringify({ error: { message: "invalid api key" } }));
    }
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      try {
        const body = JSON.parse(raw);
        server.lastRequest = body;
        res.writeHead(200, { ...cors(), "Content-Type": "application/json" });
        res.end(JSON.stringify(answer(body)));
      } catch (e) {
        res.writeHead(400, { ...cors(), "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { message: e.message } }));
      }
    });
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}
const cors = () => ({ "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "POST, OPTIONS" });

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT || 8787);
  await startServer(port);
  console.log(`Sahte Jev: http://127.0.0.1:${port}/v1/systemone`);
}
