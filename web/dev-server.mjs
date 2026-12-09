// Yerel geliştirme ve test sunucusu: public/ klasörünü servis eder, /api/* isteklerini
// Vercel fonksiyonlarıyla aynı imzaya (req.body, res.status().json()) uyarlayarak çağırır.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const root = path.dirname(new URL(import.meta.url).pathname);
const pub = path.join(root, "public");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json", ".ico": "image/x-icon" };

export function startDevServer(port = Number(process.env.PORT || 3000)) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    res.status = (c) => ((res.statusCode = c), res);
    res.json = (o) => { res.setHeader("Content-Type", "application/json; charset=utf-8"); res.end(JSON.stringify(o)); };

    if (url.pathname.startsWith("/api/")) {
      const name = url.pathname.slice(5).replace(/[^a-z-]/g, "");
      const file = path.join(root, "api", `${name}.js`);
      if (!fs.existsSync(file)) return res.status(404).json({ error: "yok" });
      let raw = "";
      for await (const chunk of req) raw += chunk;
      try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = raw; }
      const mod = await import(file);
      return mod.default(req, res);
    }
    let p = decodeURIComponent(url.pathname);
    if (p.endsWith("/")) p += "index.html";
    let file = path.join(pub, p);
    if (!file.startsWith(pub)) return res.status(403).end();
    if (!fs.existsSync(file) && fs.existsSync(file + ".html")) file += ".html";
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.status(404).end("bulunamadı");
    res.setHeader("Content-Type", TYPES[path.extname(file)] || "application/octet-stream");
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const s = await startDevServer();
  console.log(`http://127.0.0.1:${s.address().port}`);
}
