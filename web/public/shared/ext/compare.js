// OTOMATİK KOPYA: extension/src/background/compare.js — burada düzenleme, scripts/sync-shared.mjs ile güncelle.
// Karşılaştırma motoru: Jev'in metin okumasını ilanın yapılandırılmış verisiyle karşılaştırır.
// Saf fonksiyon (chrome API'si kullanmaz) → Node'da test edilebilir.
import { CLAIMS, DAMAGE, QUESTION_LABELS } from "./questions.js";

const PENALTY = { yuksek: 30, orta: 15, dusuk: 5 };
const lower = (s) => (s || "").toLocaleLowerCase("tr");
const short = (s, n = 90) => (s && s.length > n ? s.slice(0, n - 1) + "…" : s || "");

function schemaLevel(damage) {
  if (!damage || !damage.available) return null;
  if (damage.degisen.length) return 3;
  if (damage.boyali.length) return 2;
  if (damage.lokalBoyali.length) return 1;
  return 0;
}

function schemaSummary(damage) {
  const parts = [];
  if (damage.degisen.length) parts.push(`değişen: ${damage.degisen.join(", ")}`);
  if (damage.boyali.length) parts.push(`boyalı: ${damage.boyali.join(", ")}`);
  if (damage.lokalBoyali.length) parts.push(`lokal boyalı: ${damage.lokalBoyali.join(", ")}`);
  return parts.length ? parts.join(" · ") : "tüm parçalar orijinal";
}

const LEVEL_TEXT = ["hasar yok", "lokal boya", "boya", "değişen parça", "ağır hasar"];

export function compare(listing, answers, settings) {
  const minConf = settings.choiceMinConfidence ?? 0.6;
  const yesT = settings.noulYes ?? 0.7;
  const noT = settings.noulNo ?? 0.3;
  const uncertain = [];

  const choice = (key) => {
    const a = answers[key];
    if (!a || a.type !== "choice") return null;
    if (a.confidence != null && a.confidence < minConf) {
      uncertain.push({ key, label: QUESTION_LABELS[key] || key, value: a.value, confidence: a.confidence });
      return null;
    }
    return a.value;
  };
  const noul = (key) => {
    const a = answers[key];
    if (!a || a.type !== "noul" || Number.isNaN(a.p)) return null;
    if (a.p >= yesT) return true;
    if (a.p <= noT) return false;
    uncertain.push({ key, label: QUESTION_LABELS[key] || key, value: `olasılık ${a.p.toFixed(2)}`, confidence: null });
    return null;
  };
  const sentenceOf = (key) => {
    const v = choice(key);
    const m = v && /^c(\d+)$/.exec(v);
    if (!m) return null;
    const index = Number(m[1]);
    const text = listing.sentences[index - 1];
    return text ? { index, text } : null;
  };

  // --- Jev'in okuması ---
  const titleClaim = choice("baslik_iddia");
  const descClaim = choice("aciklama_iddia");
  const descDamageKey = choice("aciklama_hasar");
  const descLevel = descDamageKey && DAMAGE[descDamageKey] ? DAMAGE[descDamageKey].level : null;
  const tramer = noul("tramer");
  const kacamak = noul("kacamak");
  const claimSentence = sentenceOf("iddia_cumlesi");
  const damageSentence = sentenceOf("hasar_cumlesi");

  // --- Yapılandırılmış veri (Jev'e gönderilmedi) ---
  const sLevel = schemaLevel(listing.damage);
  const agir = lower(listing.fields?.agirHasar);
  const agirEvet = agir.startsWith("evet");
  const agirHayir = agir.startsWith("hayır") || agir.startsWith("hayir");

  // İddia kaynakları: en katı iddia (en düşük "allows") belirleyicidir.
  const claims = [];
  if (titleClaim && CLAIMS[titleClaim] && titleClaim !== "yok") claims.push({ src: "Başlık", key: titleClaim, text: listing.title });
  if (descClaim && CLAIMS[descClaim] && descClaim !== "yok") {
    claims.push({ src: "Açıklama", key: descClaim, text: claimSentence ? claimSentence.text : null, index: claimSentence?.index });
  }
  const strictest = claims.length ? claims.reduce((a, b) => (CLAIMS[a.key].allows <= CLAIMS[b.key].allows ? a : b)) : null;
  const claimEvidence = (maxAllowed) =>
    claims
      .filter((c) => CLAIMS[c.key].allows < maxAllowed)
      .map((c) => ({ label: `${c.src} iddiası: "${CLAIMS[c.key].label}"`, text: c.text, index: c.index }));
  const claimNames = (maxAllowed) =>
    [...new Set(claims.filter((c) => CLAIMS[c.key].allows < maxAllowed).map((c) => CLAIMS[c.key].label))].join(" / ");

  const findings = [];
  const add = (f) => findings.push(f);

  // R1: İddia ↔ boya-değişen şeması
  if (strictest && sLevel !== null && sLevel > CLAIMS[strictest.key].allows) {
    add({
      id: "iddia-sema",
      severity: sLevel - CLAIMS[strictest.key].allows >= 2 || sLevel >= 3 ? "yuksek" : "orta",
      title: `"${claimNames(sLevel)}" diyor ama şemada ${LEVEL_TEXT[sLevel]} var`,
      detail: `Boya-değişen şeması: ${schemaSummary(listing.damage)}.`,
      evidence: [...claimEvidence(sLevel), { label: "Şema", text: schemaSummary(listing.damage) }],
      ask: `Şemadaki ${schemaSummary(listing.damage)} için ekspertiz raporu paylaşabilir misiniz?`,
    });
  }

  // R2: Açıklama kendi içinde (ya da başlıkla) çelişiyor: iddia ↔ anlatılan hasar
  if (strictest && descLevel !== null && descLevel > CLAIMS[strictest.key].allows) {
    const ev = claimEvidence(descLevel);
    ev.push({ label: `Anlatılan: ${LEVEL_TEXT[descLevel]}`, text: damageSentence?.text || null, index: damageSentence?.index });
    add({
      id: "iddia-aciklama",
      severity: descLevel === 1 ? "orta" : "yuksek",
      title: `"${claimNames(descLevel)}" diyor ama açıklamada ${LEVEL_TEXT[descLevel]} anlatılıyor`,
      detail:
        descLevel === 1
          ? 'Bazı satıcılar "hatasız" derken yalnızca değişen olmadığını kastediyor; yine de lokal boya iddiayla çelişiyor.'
          : "Satıcının iddiası ile açıklamada anlattığı hasar birbirini tutmuyor.",
      evidence: ev,
      ask: damageSentence
        ? `Açıklamada "${short(damageSentence.text, 70)}" yazıyor. Hangi parçada ne işlem yapıldı, ekspertiz raporu var mı?`
        : "Açıklamada anlatılan işlem hangi parçada yapıldı, ekspertiz raporu var mı?",
    });
  }

  // R3: Açıklama ↔ şema (açıklama, şemadan daha ağır hasar anlatıyor)
  if (sLevel !== null && descLevel !== null && descLevel > sLevel) {
    add({
      id: "aciklama-sema",
      severity: descLevel === 1 ? "orta" : "yuksek",
      title:
        sLevel === 0
          ? `Şema tüm parçaları orijinal gösteriyor ama açıklamada ${LEVEL_TEXT[descLevel]} var`
          : `Açıklamadaki ${LEVEL_TEXT[descLevel]} şemada görünmüyor`,
      detail: `Şema: ${schemaSummary(listing.damage)}.`,
      evidence: [
        { label: `Anlatılan: ${LEVEL_TEXT[descLevel]}`, text: damageSentence?.text || null, index: damageSentence?.index },
        { label: "Şema", text: schemaSummary(listing.damage) },
      ],
      ask: "Açıklamadaki işlem boya-değişen şemasında işaretli değil. Şemayı güncelleyebilir ya da ekspertiz raporu paylaşabilir misiniz?",
    });
  }

  // R4: Ağır hasar kaydı "Evet" ama hasarsızlık iddiası var
  if (agirEvet && claims.length) {
    add({
      id: "agir-hasar-iddia",
      severity: "yuksek",
      title: `"Ağır Hasar Kayıtlı: Evet" ama ilan "${claimNames(Infinity)}" diyor`,
      detail: "İlan bilgilerindeki ağır hasar kaydı, satıcının iddiasıyla çelişiyor.",
      evidence: [...claimEvidence(Infinity), { label: "İlan bilgisi", text: `Ağır Hasar Kayıtlı: ${listing.fields.agirHasar}` }],
      ask: "Ağır hasar kaydının nedeni nedir? Hasar dosyası ve onarım faturaları var mı?",
    });
  }

  // R5: Ağır hasar kaydı "Hayır" ama açıklama ağır hasar anlatıyor
  if (agirHayir && descKeyIs(descDamageKey, "agir_hasar")) {
    add({
      id: "agir-hasar-aciklama",
      severity: "yuksek",
      title: '"Ağır Hasar Kayıtlı: Hayır" ama açıklama ağır hasar anlatıyor',
      detail: "Açıklamadaki bilgi, ilan bilgilerindeki ağır hasar kaydıyla uyuşmuyor.",
      evidence: [
        { label: "Anlatılan: ağır hasar", text: damageSentence?.text || null, index: damageSentence?.index },
        { label: "İlan bilgisi", text: `Ağır Hasar Kayıtlı: ${listing.fields.agirHasar}` },
      ],
      ask: "Açıklamada anlatılan ağır hasar neden ilan bilgisinde görünmüyor?",
    });
  }

  // R6: Hatasız/kazasız iddiası + tramer kaydı
  const tramerClaims = claims.filter((c) => c.key === "hatasiz" || c.key === "kazasiz");
  if (tramer === true && tramerClaims.length) {
    const sentence = listing.sentences.findIndex((s) => /tramer|hasar kayd/i.test(s));
    const amount = (listing.sentences[sentence] || listing.fields?.tramer || "").match(/[\d.]+\s*(TL|₺|bin)/i);
    add({
      id: "tramer-iddia",
      severity: "orta",
      title: `"${[...new Set(tramerClaims.map((c) => CLAIMS[c.key].label))].join(" / ")}" diyor ama tramer kaydı var${amount ? ` (${amount[0]})` : ""}`,
      detail: "Tramer kaydı her zaman boya ya da değişen demek değildir, ama bu iddiayla birlikte mutlaka sorulmalı.",
      evidence: [
        ...tramerClaims.map((c) => ({ label: `${c.src} iddiası: "${CLAIMS[c.key].label}"`, text: c.text, index: c.index })),
        { label: "Tramer", text: sentence >= 0 ? listing.sentences[sentence] : null, index: sentence >= 0 ? sentence + 1 : undefined },
      ],
      ask: "Tramer kaydının tutarı ne ve hangi parçalarla ilgili? Hasar dökümünü paylaşabilir misiniz?",
    });
  }

  // R7: Kaçamak açıklama
  if (kacamak === true) {
    add({
      id: "kacamak",
      severity: "dusuk",
      title: "Açıklama somut bilgi yerine telefona yönlendiriyor",
      detail: "Boya, değişen ve tramer durumu yazılı olarak verilmemiş.",
      evidence: [],
      ask: "Aracın boya, değişen ve tramer durumunu yazılı olarak paylaşabilir misiniz?",
    });
  }

  // R8: Boş açıklama (Jev'e sorulmadan)
  if (!listing.sentences.length) {
    add({
      id: "bos-aciklama",
      severity: "dusuk",
      title: "Açıklama boş",
      detail: "Açıklama olmadığı için başlık dışında bir karşılaştırma yapılamadı.",
      evidence: [],
      ask: "Aracın hasar, bakım ve tramer geçmişini yazabilir misiniz?",
    });
  }

  const order = { yuksek: 0, orta: 1, dusuk: 2 };
  findings.sort((a, b) => order[a.severity] - order[b.severity]);
  const score = Math.max(0, 100 - findings.reduce((s, f) => s + PENALTY[f.severity], 0));
  const verdict =
    score >= 80
      ? { key: "tutarli", label: "Belirgin bir tutarsızlık yok" }
      : score >= 50
        ? { key: "dikkat", label: "Satıcıya sorulacak noktalar var" }
        : { key: "riskli", label: "Ciddi tutarsızlık var" };

  const notes = [];
  if (sLevel === null) notes.push("Boya-değişen şeması okunamadı; şemayla karşılaştırma yapılmadı.");
  if (!listing.fields?.agirHasar) notes.push("“Ağır Hasar Kayıtlı” bilgisi okunamadı.");
  if (listing.sentencesTruncated) notes.push("Açıklama çok uzun; yalnızca ilk 40 cümle incelendi.");

  return {
    score,
    verdict,
    findings,
    uncertain,
    notes,
    reading: {
      titleClaim,
      descClaim,
      descDamage: descDamageKey,
      tramer,
      kacamak,
      schema: sLevel === null ? null : schemaSummary(listing.damage),
      schemaLevel: sLevel,
      descLevel,
      agirHasar: listing.fields?.agirHasar || null,
    },
  };
}

function descKeyIs(key, want) {
  return key === want;
}
