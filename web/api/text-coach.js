// POST /api/text-coach — Başlık ve açıklama koçu (eksik bilgi kalemleri, başlık sorunları, şablon öneriler)
import { withApi, validateDraft } from "../lib/http.js";
import { textAsk } from "../lib/providers.js";
import { buildTextCoachQuestions, buildTextCoachState, interpretTextCoach } from "../public/shared/seller/textcoach.js";

export default withApi(
  async (body) => {
    const draft = validateDraft(body.draft);
    const { answers, provider, model } = await textAsk(buildTextCoachState(draft), buildTextCoachQuestions(draft));
    return { provider, model, text: interpretTextCoach(draft, answers) };
  },
  { route: "text-coach" },
);
