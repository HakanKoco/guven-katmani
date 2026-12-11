// POST /api/compose — Sayfa Kurucu: içeriğe göre her bölüm için HyperUI bileşeni seçer.
// Jev (System One) her bölüm için sabit aday havuzundan birini seçer; Jev yoksa ya da güveni düşükse
// kural puanı en yüksek aday kullanılır ve bu cevapta açıkça belirtilir. Sayfa HTML'i tarayıcıda birleştirilir.
import { withApi } from "../lib/http.js";
import { textAsk, ProviderError } from "../lib/providers.js";
import { validateContent, contentStats, ContentError } from "../public/shared/kurucu/content.js";
import { eligibility, buildComposeState, buildComposeQuestions, interpretPicks } from "../public/shared/kurucu/secim.js";

const CONTEXT = "Aşağıda bir web sitesi ana sayfasının içeriği var. Her soru için YALNIZCA verilen seçeneklerden birini seç.";

export default withApi(
  async (body) => {
    let content;
    try {
      content = validateContent(body.content);
    } catch (e) {
      if (e instanceof ContentError) throw Object.assign(new Error(e.message), { status: 400 });
      throw e;
    }
    const stats = contentStats(content);
    const elig = eligibility(content, stats);
    const questions = buildComposeQuestions(content, elig);
    let answers = {};
    let provider = null;
    let model = null;
    let uyari = null;
    if (Object.keys(questions).length) {
      try {
        ({ answers, provider, model } = await textAsk(buildComposeState(content, stats), questions, { context: CONTEXT }));
      } catch (e) {
        if (!(e instanceof ProviderError)) throw e;
        uyari = `Model şu an cevap veremedi (${e.message}); bileşenler kurallara göre seçildi.`;
      }
    }
    const picks = interpretPicks(content, answers, { stats, elig });
    return { provider, model, uyari, content, picks };
  },
  { route: "compose", maxBytes: 60_000 },
);
