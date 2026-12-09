// OTOMATİK KOPYA: web/public/shared/seller/textcoach.js — burada düzenleme, "npm run sync" ile güncelle.
// Başlık ve açıklama koçu. Jev her bilgi kalemi için yalnızca "açıklama bunu söylüyor mu?" sorusuna
// evet/hayır olasılığı verir (sabit havuz). Öneri cümleleri modelden değil, aşağıdaki şablonlardan gelir.
import { splitSentences, parseNumber } from "../text.js";
import { honestPhrase } from "./consistency.js";

const fmt = (n) => new Intl.NumberFormat("tr-TR").format(n);

export const INFO_ITEMS = [
  {
    key: "boya_degisen",
    label: "Boya ve değişen durumu",
    q: "Açıklama aracın boya ve değişen parça durumunu (boyasız, lokal boya, boyalı ya da değişen parçalar) belirtiyor mu?",
    template: (d) => `Boya-değişen durumu: ${honestPhrase(d).split(", ").filter((x) => !/tramer/i.test(x)).join(", ") || "boyasız değişensiz"}.`,
    weight: 3,
  },
  {
    key: "tramer",
    label: "Tramer kaydı",
    q: "Açıklama tramer kaydının olup olmadığını ya da tramer tutarını belirtiyor mu? 'Tramer yoktur' gibi ifadeler de evet sayılır.",
    template: (d) =>
      d.tramer?.durum === "yok"
        ? "Tramer kaydı yoktur."
        : d.tramer?.durum === "var"
          ? `Tramer kaydı: ${d.tramer.tutar ? fmt(parseNumber(d.tramer.tutar)) + " TL" : "____ TL"} (ilgili parça: ____).`
          : "Tramer kaydı: ____ TL (yoksa \"yoktur\" yazın).",
    weight: 3,
  },
  {
    key: "agir_hasar",
    label: "Ağır hasar / kaza geçmişi",
    q: "Açıklama aracın kaza ya da ağır hasar geçmişi olup olmadığını belirtiyor mu?",
    template: (d) => (d.agirHasar === "Evet" ? "Ağır hasar kaydı vardır; nedeni: ____, onarım: ____." : "Ağır hasar kaydı ve kaza geçmişi yoktur."),
    weight: 2,
  },
  {
    key: "bakim",
    label: "Bakım geçmişi",
    q: "Açıklama aracın bakım geçmişini (servis bakımlı, son bakım zamanı ya da kilometresi) belirtiyor mu?",
    template: () => "Bakımları ____ servisinde düzenli yapıldı; son bakım ____ km'de.",
    weight: 2,
  },
  {
    key: "ekspertiz",
    label: "Ekspertize izin",
    q: "Açıklama ekspertiz raporu olduğunu ya da alıcının ekspertize götürebileceğini belirtiyor mu?",
    template: () => "Dilediğiniz ekspertize götürebilirsiniz.",
    weight: 2,
  },
  {
    key: "kullanim",
    label: "Kullanım ve sahiplik",
    q: "Açıklama aracın kaçıncı sahibinden olduğunu ya da nasıl kullanıldığını (şehir içi, uzun yol) belirtiyor mu?",
    template: () => "Aracın ____. sahibiyim; ağırlıklı ____ kullanıldı.",
    weight: 1,
  },
  {
    key: "lastik",
    label: "Lastik durumu",
    q: "Açıklama lastiklerin durumunu, mevsimini ya da yaşını belirtiyor mu?",
    template: () => "Lastikler ____ (yaz/kış), ____ üretim, dişleri iyi durumda.",
    weight: 1,
  },
  {
    key: "muayene",
    label: "Muayene",
    q: "Açıklama aracın muayene tarihini ya da muayenesinin geçerli olduğunu belirtiyor mu?",
    template: () => "Muayenesi ____ tarihine kadar geçerlidir.",
    weight: 1,
  },
  {
    key: "donanim",
    label: "Donanım",
    q: "Açıklama donanım paketini ya da öne çıkan özellikleri (sunroof, cam tavan, navigasyon vb.) belirtiyor mu?",
    template: () => "Donanım: ____ paketi; ____ ve ____ mevcuttur.",
    weight: 1,
  },
];

export function buildTextCoachState(draft) {
  return {
    baslik: draft.title || "",
    aciklama_cumleleri: splitSentences(draft.description || "").map((s, i) => `${i + 1}) ${s}`),
  };
}

export function buildTextCoachQuestions(draft) {
  const q = {
    baslik_abarti: {
      type: "noul",
      instructions:
        "Yalnızca BAŞLIĞA bak. Başlık somut bilgi yerine 'acil', 'kaçmaz', 'fırsat', 'çok temiz' gibi abartılı ya da boş ifadelerle mi dolu?",
    },
  };
  if (!splitSentences(draft.description || "").length) return q;
  for (const it of INFO_ITEMS) q[`info_${it.key}`] = { type: "noul", instructions: it.q };
  q.kacamak = {
    type: "noul",
    instructions:
      "Açıklama, aracın boya, değişen ve hasar durumu hakkında somut bilgi vermek yerine alıcıyı telefonla aramaya ya da gelip görmeye mi yönlendiriyor?",
  };
  return q;
}

export function suggestTitle(draft) {
  const head = [draft.year ? String(draft.year) : "", (draft.model || "").trim()].filter(Boolean).join(" ");
  const km = parseNumber(draft.km);
  return [head, km ? `${fmt(km)} km` : "", honestPhrase(draft)].filter(Boolean).join(", ");
}

function titleChecks(draft) {
  const t = (draft.title || "").trim();
  const issues = [];
  if (!t) return [{ key: "bos", text: "Başlık boş.", gain: 10 }];
  const letters = t.replace(/[^\p{L}]/gu, "");
  const upper = letters.replace(/[^\p{Lu}]/gu, "");
  if (letters.length >= 10 && upper.length / letters.length > 0.7) issues.push({ key: "buyuk_harf", text: "Başlık tamamen büyük harfle yazılmış; okunması zor ve bağırıyor gibi görünüyor.", gain: 4 });
  if (/!{2,}|[\u{1F300}-\u{1FAFF}]/u.test(t)) issues.push({ key: "unlem", text: "Başlıkta art arda ünlem ya da emoji var; güveni azaltır.", gain: 3 });
  if (draft.year && !t.includes(String(draft.year))) issues.push({ key: "yil", text: "Başlıkta model yılı yok.", gain: 3 });
  if (t.length < 25) issues.push({ key: "kisa", text: "Başlık çok kısa; model, paket ve durum bilgisi ekle.", gain: 4 });
  return issues;
}

export function interpretTextCoach(draft, answers, { yes = 0.6, no = 0.4 } = {}) {
  const hasDesc = splitSentences(draft.description || "").length > 0;
  const present = [];
  const missing = [];
  const unsure = [];
  if (hasDesc) {
    for (const it of INFO_ITEMS) {
      const a = answers[`info_${it.key}`];
      const p = a && a.type === "noul" ? a.p : null;
      const entry = { key: it.key, label: it.label, template: it.template(draft), weight: it.weight };
      if (p == null) unsure.push(entry);
      else if (p >= yes) present.push(entry);
      else if (p <= no) missing.push(entry);
      else unsure.push(entry);
    }
  } else {
    INFO_ITEMS.forEach((it) => missing.push({ key: it.key, label: it.label, template: it.template(draft), weight: it.weight }));
  }

  const totalW = INFO_ITEMS.reduce((s, i) => s + i.weight, 0);
  const presentW = present.reduce((s, i) => s + i.weight, 0) + unsure.reduce((s, i) => s + i.weight, 0) * 0.5;
  const titleIssues = titleChecks(draft);
  const abarti = answers.baslik_abarti?.p >= yes;
  if (abarti) titleIssues.push({ key: "abarti", text: "Başlıkta somut bilgi yerine abartılı ifadeler var (acil, kaçmaz, fırsat…).", gain: 5 });
  const kacamak = answers.kacamak?.p >= yes;

  let score = Math.round((presentW / totalW) * 100);
  score -= Math.min(20, titleIssues.reduce((s, i) => s + i.gain, 0));
  if (kacamak) score -= 15;
  score = Math.max(0, Math.min(100, score));

  const pointsPerWeight = 20 / totalW; // genel puandaki 20 puanlık payın kalem başına karşılığı
  missing.forEach((m) => (m.gain = Math.max(1, Math.round(m.weight * pointsPerWeight))));

  return {
    score,
    hasDesc,
    present,
    missing,
    unsure,
    kacamak,
    title: { issues: titleIssues, suggestion: suggestTitle(draft) },
    descriptionTemplate: [...missing, ...unsure].map((m) => m.template).join("\n"),
  };
}
