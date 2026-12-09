// POST /api/check — Tutarlılık ön kontrolü (alıcı tarafındaki motorun aynısı) + başlığın liste okuması
import { withApi, validateDraft } from "../lib/http.js";
import { textAsk } from "../lib/providers.js";
import { toListing, sellerConsistency } from "../public/shared/seller/consistency.js";
import { buildQuestions, buildState } from "../public/shared/ext/questions.js";
import { buildTitleQuestions } from "../public/shared/ext/list-questions.js";
import { compare } from "../public/shared/ext/compare.js";
import { readTitle } from "../public/shared/ext/classify.js";

const THRESHOLDS = { choiceMinConfidence: 0.6, noulYes: 0.7, noulNo: 0.3 };

export default withApi(
  async (body) => {
    const draft = validateDraft(body.draft);
    if (!draft.title) throw Object.assign(new Error("Başlık boş olamaz."), { status: 400 });
    const listing = toListing(draft);
    const questions = { ...buildQuestions(listing), ...buildTitleQuestions() };
    const { answers, provider, model } = await textAsk(buildState(listing), questions);
    const result = compare(listing, answers, THRESHOLDS);
    return {
      provider,
      model,
      consistency: sellerConsistency(draft, result),
      titleRead: readTitle(answers),
      reading: result.reading,
    };
  },
  { route: "check" },
);
