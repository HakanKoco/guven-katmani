// POST /api/photo — Tek fotoğrafın analizi (açı, ışık, netlik, arka plan, temizlik, kadraj, plaka).
// İstemci fotoğrafı göndermeden önce en fazla 1024 px'e küçültür. Fotoğraf sunucuda saklanmaz.
import { withApi } from "../lib/http.js";
import { photoAnalyze } from "../lib/providers.js";
import { scorePhoto } from "../public/shared/seller/photocoach.js";

export default withApi(
  async (body) => {
    const { analysis, model } = await photoAnalyze(body.image);
    return { model, analysis, ...scorePhoto(analysis) };
  },
  { route: "photo", maxBytes: 2_500_000 },
);
