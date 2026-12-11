# Sahte Gemini sunucusu (test için). Fotoğrafın baskın rengine göre açı ve kaliteyi "uydurur":
#   kırmızı → ön çapraz, yeşil → yan, mavi → arka çapraz, sarı → ön konsol, mor → gösterge, camgöbeği → bagaj,
#   çok karanlık → ışık kötü, gri → araç değil. Metin soruları (enum şeması) için ilk seçeneği değil,
#   istemdeki ipuçlarına göre basit bir cevap döner.
import base64, io, json, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer as HTTPServer
from PIL import Image

def analyze(img):
    im = img.convert("RGB").resize((32, 32))
    raw = im.tobytes()
    px = [raw[i:i + 3] for i in range(0, len(raw), 3)]
    r = sum(p[0] for p in px) / len(px); g = sum(p[1] for p in px) / len(px); b = sum(p[2] for p in px) / len(px)
    bright = (r + g + b) / 3
    a = {"arac_mi": "arac", "aci": "diger", "isik": "iyi", "netlik": "net", "arka_plan": "sade",
         "arac_temizligi": "temiz", "kadraj": "iyi", "plaka": "gorunmuyor"}
    if max(r, g, b) - min(r, g, b) < 25 and bright > 60:
        a["arac_mi"] = "arac_degil"; return a
    if bright < 45:
        a["isik"] = "kotu"
    dom = max((r, "r"), (g, "g"), (b, "b"))[1]
    if r > 150 and g > 150 and b < 100: a["aci"] = "ic_on_konsol"
    elif r > 150 and b > 150 and g < 100: a["aci"] = "gosterge_km"
    elif g > 150 and b > 150 and r < 100: a["aci"] = "bagaj"
    elif dom == "r": a["aci"] = "on_capraz"
    elif dom == "g": a["aci"] = "yan"
    elif dom == "b": a["aci"] = "arka_capraz"
    return a

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
        if self.headers.get("x-goog-api-key") != "test-gemini":
            self.send_response(403); self.end_headers(); self.wfile.write(b'{"error":{"message":"bad key"}}'); return
        if "missing-model" in self.path:
            self.send_response(404); self.end_headers(); self.wfile.write(b"{}"); return
        if "busy-model" in self.path:
            self.send_response(503); self.end_headers(); self.wfile.write(b'{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}'); return
        if "slow-model" in self.path:
            import time; time.sleep(3)
        if "no-thinking" in self.path and "thinkingConfig" in body["generationConfig"]:
            self.send_response(400); self.end_headers(); self.wfile.write(b'{"error":{"message":"thinking_level is not supported"}}'); return
        parts = body["contents"][0]["parts"]
        props = body["generationConfig"]["responseSchema"]["properties"]
        img = next((p["inlineData"] for p in parts if "inlineData" in p), None)
        if img:
            out = analyze(Image.open(io.BytesIO(base64.b64decode(img["data"]))))
        else:
            out = {k: (v["enum"][0] if k != "baslik_hasar" else "belirtilmemis") for k, v in props.items()}
        resp = {"candidates": [{"content": {"parts": [{"text": json.dumps(out)}]}}]}
        data = json.dumps(resp).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(data)

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8790
    HTTPServer(("127.0.0.1", port), H).serve_forever()
