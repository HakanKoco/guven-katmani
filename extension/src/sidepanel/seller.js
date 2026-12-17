// Yan panel: "Satıcı" sekmesi (İlan Koçu eklentinin içinde).
// Kaynak: Sahibinden ilan verme formu (content/seller-form.js) ya da satıcının yayındaki ilanı.
// Analiz İlan Koçu sunucusunda yapılır (Jev ve Gemini anahtarları sunucuda). Emsaller, aynı araca ait
// son aramadan gelir; "Benzer ilanları bul" bu aramayı satıcının tarayıcısında normal bir sekmede açar.
// Eklenti Sahibinden'e kendisi istek göndermez, yalnızca açık sayfayı okur.
import { h } from "./dom.js";
import { runSellerAnalysis, analyzePhoto, getHealth } from "../shared/web/seller/analyze.js";
import { honestPhrase } from "../shared/web/seller/consistency.js";
import { fmtTL, parseNumber } from "../shared/web/text.js";
import { draftFromListing } from "../shared/bridge.js";
import { vehicleOf, searchUrlFor, vehicleLabel } from "../shared/web/seller/emsal.js";
import { loadCompetitors } from "../shared/emsal-store.js";

const S = {
  health: null,
  healthBase: null,
  photos: new Map(), // fotoğraf id → { status: "bekliyor"|"analiz"|"tamam"|"hata", analysis, score, tips, error }
  reports: new Map(), // kaynak id → { key, report }
  running: null, // kaynak id
  finding: null, // { src, url, tabId, at }: "Benzer ilanları bul" ile açılan arama sekmesi
  progress: "",
  error: null,
  rerender: () => {},
};

export function initSeller(rerender) {
  S.rerender = rerender;
}

function sourceFrom(state, tabId) {
  if (state?.kind === "seller" && state.draft) {
    return { id: `form:${tabId}`, type: "form", draft: state.draft, photos: state.photos || [], diagnostics: state.diagnostics };
  }
  if (state?.listing?.ok) {
    const draft = draftFromListing(state.listing);
    return { id: `ilan:${draft.ilanNo || tabId}`, type: "ilan", draft, photos: [] };
  }
  return null;
}

const keyOf = (src) => JSON.stringify([src.draft, src.photos.map((p) => p.id)]);

const competitors = (draft) => loadCompetitors(draft);

async function findSimilar(src, url) {
  try {
    const tab = await chrome.tabs.create({ url, active: false });
    S.finding = { src: src.id, url, tabId: tab.id, at: Date.now() };
  } catch (e) {
    S.error = `Arama sekmesi açılamadı: ${e.message || e}`;
  }
  S.rerender();
  setTimeout(() => S.rerender(), 21000); // uzun sürerse ipucu göster
}

// Açık arama sayfasından (ya da son okunan aramadan) taslak ilan simülasyonuna giriş
async function simulatorEntry(state) {
  const onList = state?.kind === "list" && state.rows?.length ? state : null;
  const { lastSearch } = await chrome.storage.local.get("lastSearch");
  const search = onList ? { url: onList.page?.url, title: onList.page?.title } : lastSearch;
  if (!search?.url) return null;
  const n = onList ? onList.rows.length : lastSearch.rows?.length || 0;
  const open = async () => {
    // Panel hangi aramaya bakıyorsa simülasyon onu emsal alır
    if (onList && lastSearch?.url !== onList.page.url) {
      await chrome.storage.local.set({ lastSearch: { url: onList.page.url, title: onList.page.title, category: onList.page.category || null, rows: onList.rows.slice(0, 200), at: Date.now() } });
    }
    await chrome.tabs.create({ url: chrome.runtime.getURL("src/simulator/simulator.html") });
  };
  return h("section", { class: "card" },
    h("h2", { style: "font-size:15px;margin:0 0 6px" }, "Bu aramaya taslak ilan koy"),
    h("p", { class: "small muted", style: "margin:0 0 10px" },
      `${searchName(search)} araması, ${n} ilan. Sahibinden'in ilan verme formundaki alanlarla bir taslak kur; Jev okusun, bu ilanların arasında kaçıncı sırada duracağını ve neyi düzeltmen gerektiğini gör. Taslak yayınlanmaz.`),
    h("button", { class: "primary", onclick: open }, "Taslak ilan oluştur"),
  );
}

const searchName = (search) => (search?.title || "").replace(/\s*(fiyatları|sahibinden|[|-]).*$/i, "").trim() || "son arama";

function emsalView(src, comp) {
  const d = src.draft;
  const veh = vehicleOf(d);
  const url = searchUrlFor(veh, d.year);
  const y = parseInt(d.year, 10);
  const what = `${vehicleLabel(veh)}${y ? `, ${y - 1}–${y + 1} model` : ""}`;
  const f = S.finding?.src === src.id ? S.finding : null;
  if (f) {
    const slow = Date.now() - f.at > 20000;
    return h("section", { class: "card small" },
      h("div", { class: "row" }, h("div", { class: "spinner", "aria-hidden": "true" }), `Benzer ilanlar (${what}) yeni sekmede açıldı; eklenti sayfayı okuyor…`),
      slow && h("p", { class: "muted", style: "margin:6px 0 0" }, "Uzun sürdüyse sekmeye bak: Sahibinden bir doğrulama istiyorsa tamamla. Arama sonuç vermediyse aracının aramasını Sahibinden'de kendin aç; eklenti onu otomatik alır."),
      h("button", { class: "ghost small-btn", onclick: () => chrome.tabs.update(f.tabId, { active: true }).catch(() => {}) }, "Sekmeye git"),
    );
  }
  if (comp.search && comp.fit) {
    const total = comp.rows.length;
    return h("div", { class: "notice info small" },
      `Emsal: ${searchName(comp.search)} araması, ${total} ilan, ${ago(comp.search.at)}. `,
      comp.read < total ? `Jev ${comp.read}/${total} başlığı okudu; sıra tahmini başlıklar okundukça netleşir. ` : "Bütün başlıklar Jev ile okundu. ",
      comp.fit === "bilinmiyor" ? "Aracın seçilmediği için modelin uyduğu kontrol edilemedi. " : "",
      url && h("button", { class: "ghost small-btn", onclick: () => findSimilar(src, url) }, "Yeniden ara"),
    );
  }
  return h("section", { class: "card small" },
    h("p", { style: "margin:0 0 8px" }, comp.search
      ? `Son açtığın arama (${searchName(comp.search)}) aracınla aynı model değil; emsal olarak kullanılmıyor.`
      : "Fiyat konumu ve liste sırası için aynı araçtan emsal ilanlar gerekiyor."),
    url
      ? h("div", { class: "row" }, h("button", { onclick: () => findSimilar(src, url) }, "Benzer ilanları bul"), h("span", { class: "muted" }, what))
      : h("p", { class: "muted", style: "margin:0" }, veh ? "Aracının serisi okunamadı; Sahibinden'de aracının aramasını kendin aç, eklenti onu otomatik alır." : "Önce formda aracını seç."),
    h("p", { class: "muted", style: "margin:8px 0 0" }, "Arama Sahibinden'de normal bir sekmede açılır; eklenti yalnızca o sayfayı okur."),
  );
}

const ago = (ms) => {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return "az önce";
  if (m < 60) return `${m} dk önce`;
  const hr = Math.round(m / 60);
  return hr < 24 ? `${hr} saat önce` : `${Math.round(hr / 24)} gün önce`;
};

// ---------- Analiz ----------
async function analyzePhotos(base, photos) {
  const queue = photos.filter((p) => !S.photos.get(p.id) || S.photos.get(p.id).status === "hata");
  let done = 0;
  const worker = async () => {
    while (queue.length) {
      const p = queue.shift();
      S.photos.set(p.id, { status: "analiz" });
      try {
        const r = await analyzePhoto(base, p.dataUrl);
        S.photos.set(p.id, { status: "tamam", ...r });
      } catch (e) {
        S.photos.set(p.id, { status: "hata", error: e.message });
      }
      done++;
      S.progress = `Fotoğraflar inceleniyor… ${done}/${photos.length}`;
      S.rerender();
    }
  };
  await Promise.all([worker(), worker()]);
}

async function run(src, settings) {
  if (S.running) return;
  S.running = src.id;
  S.error = null;
  S.progress = "İlanın bir alıcının gözüyle okunuyor…";
  S.rerender();
  try {
    const base = settings.webAppUrl;
    if (!S.health || S.healthBase !== base || S.health.offline) {
      S.health = await getHealth(base);
      S.healthBase = base;
    }
    if (S.health.offline) throw new Error("İlan Koçu sunucusuna ulaşılamadı. İnternet bağlantını ya da Ayarlar'daki İlan Koçu adresini kontrol et.");
    if (!S.health.text) throw new Error("İlan Koçu sunucusunda model anahtarı ayarlı değil.");
    if (S.health.photo && src.photos.length) await analyzePhotos(base, src.photos);
    S.progress = "İlanın bir alıcının gözüyle okunuyor…";
    S.rerender();
    const { search, rows } = await competitors(src.draft);
    const photos = src.photos.map((p) => ({ id: p.id, name: p.name, analysis: S.photos.get(p.id)?.analysis }));
    const report = await runSellerAnalysis({ base, draft: src.draft, photos, photoEnabled: S.health.photo, competitors: rows });
    const failed = src.photos.filter((p) => S.photos.get(p.id)?.status === "hata").length;
    if (failed) report.errors.push(`${failed} fotoğraf analiz edilemedi.`);
    report.search = rows.length ? search : null;
    S.reports.set(src.id, { key: keyOf(src), report });
  } catch (e) {
    S.error = e.message || String(e);
  } finally {
    S.running = null;
    S.progress = "";
    S.rerender();
  }
}

async function copy(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
    const old = btn.textContent;
    btn.textContent = "Kopyalandı";
    setTimeout(() => (btn.textContent = old), 1500);
  } catch {
    btn.textContent = "Kopyalanamadı";
  }
}

// ---------- Görünüm ----------
export async function sellerView(state, settings, tabId) {
  const src = sourceFrom(state, tabId);
  if (!src) {
    const sim = await simulatorEntry(state);
    return [sim, h("section", { class: "card empty" },
      h("div", { class: "icon", "aria-hidden": "true" }, "🏷️"),
      h("h2", {}, "İlanını yayınlamadan önce kontrol et"),
      h("p", { class: "muted" }, "Sahibinden'de \"Ücretsiz İlan Ver\" sayfasını aç; eklenti formu okuyup ilanını bir alıcının gözüyle kontrol eder. Yayındaki ilanını açarsan onu da kontrol edebilirsin."),
      h("p", { class: "small muted" }, "Fiyat konumu ve liste sırası için eklenti aynı araçtan emsal ilanları bulur ve ilanını onlarla karşılaştırır."),
    )];
  }
  const d = src.draft;
  const comp = await competitors(d);
  // Açılan arama okunduysa (ya da başka bir araca çıktıysa) beklemeyi bitir
  if (S.finding?.src === src.id && comp.search && comp.search.at > S.finding.at) S.finding = null;
  const saved = S.reports.get(src.id);
  const stale = saved && saved.key !== keyOf(src);
  const parts = [];

  // Kaynak
  const meta = [d.price && fmtTL(parseNumber(d.price)), d.year, d.km && `${d.km} km`].filter(Boolean).join(" · ");
  parts.push(h("section", { class: "card listing" },
    h("div", { class: "small muted" }, src.type === "form" ? "İlan verme formundan okundu" : "Yayındaki ilanından okundu"),
    h("h2", {}, d.title || "Başlık henüz yazılmadı"),
    meta && h("div", { class: "meta small muted" }, meta),
    h("div", { class: "small", style: "margin-top:6px" }, h("b", {}, "Şemaya göre dürüst ifade: "), honestPhrase(d)),
    src.type === "form" && h("div", { class: "small muted" }, src.photos.length ? `${src.photos.length} fotoğraf (bilgisayardan eklediklerin; telefondan eklenenler burada görünmez)` : "Henüz fotoğraf eklemedin. Bilgisayardan eklediğin fotoğraflar burada sayılır."),
    src.type === "form" && src.diagnostics?.empty?.length > 0 && h("div", { class: "small muted" }, `Henüz doldurmadığın alanlar: ${src.diagnostics.empty.join(", ")}`),
    src.type === "form" && src.diagnostics?.tramerFrom === "aciklama" && h("div", { class: "small muted" }, "Formda tramer alanı yok; tramer bilgisi açıklamandan okundu."),
    src.type === "ilan" && !d.damageKnown && h("div", { class: "small muted" }, "Boya-değişen şeması bu sayfadan okunamadı; kontrol başlık ve açıklamaya dayanır."),
    src.diagnostics?.missing?.length > 0 && h("div", { class: "small muted" }, `Formda okunamayan alanlar: ${src.diagnostics.missing.join(", ")}`),
  ));

  // Emsal
  parts.push(emsalView(src, comp));

  // Eylem
  if (S.running === src.id) {
    parts.push(h("section", { class: "card row" }, h("div", { class: "spinner", "aria-hidden": "true" }), S.progress));
  } else {
    const label = !saved ? "İlanımı kontrol et" : stale ? "Değişiklikleri kontrol et" : "Yeniden kontrol et";
    parts.push(h("div", { class: "row" },
      h("button", { class: "primary", disabled: S.running ? true : null, onclick: () => run(src, settings) }, label),
      stale && h("span", { class: "small muted" }, "İlanında değişiklik var; rapor eski."),
    ));
  }
  if (S.error) parts.push(h("div", { class: "notice err" }, S.error));
  if (saved) parts.push(...reportView(saved.report, { stale, draft: d }));
  return parts;
}

const GRADE = (s) => (s >= 80 ? ["v-tutarli", "Yayına hazır"] : s >= 60 ? ["v-dikkat", "İyileştirilebilir"] : ["v-riskli", "Önce düzelt"]);

function rankNoGain(rank, draft) {
  if (rank.before <= Math.max(2, Math.ceil(rank.total * 0.15))) return "Bu sinyallerde zaten öndesin.";
  if (draft.agirHasar === "Evet") return "Ağır hasar kaydını dürüstçe yazmak liste sırasını yükseltmez; ama alıcı ilanı açınca güveni korur. Sırayı en çok fiyat etkiler.";
  return "Başlık bu sinyallerde sıranı değiştirmiyor; sırayı en çok fiyat etkiler.";
}

export function reportView(r, { stale, draft, hideRank = false }) {
  const out = [];
  if (r.errors.length) out.push(h("div", { class: "notice err small" }, r.errors.join(" ")));
  if (r.overall != null) {
    const [cls, label] = GRADE(r.overall);
    out.push(h("section", { class: `card score ${cls}${stale ? " stale" : ""}` },
      h("div", { class: "num" }, r.overall, h("small", {}, "/100")),
      h("div", { class: "verdict" }, label),
      h("div", { class: "meter" }, h("span", { style: `width:${r.overall}%` })),
      h("div", { class: "sbars" },
        sbar("Tutarlılık", r.consistency?.score),
        sbar("Fotoğraf", r.photos ? r.photos.score : null),
        sbar("Fiyat", r.price?.available ? r.price.score : null),
        sbar("Başlık ve açıklama", r.text?.score),
      ),
    ));
  }

  if (r.rank?.available && !hideRank) {
    out.push(h("section", { class: "card" },
      h("div", {}, `Bu aramadaki ${r.rank.total} ilan arasında tahmini liste çekiciliği sıran: `,
        h("b", { class: "big" }, `${r.rank.before}.`),
        r.rank.after < r.rank.before ? [" Önerilerle: ", h("b", { class: "big ok" }, `${r.rank.after}.`)] : ` ${rankNoGain(r.rank, draft)}`),
      h("p", { class: "small muted", style: "margin:6px 0 0" }, "Tahmin, alıcının liste satırında gördüğü başlığa ve fiyatın emsallere göre yerine dayanır; Sahibinden'in sıralama algoritması değildir."),
    ));
  }

  if (r.consistency) {
    const today = new Date().toLocaleDateString("tr-TR");
    const badgeText = `✓ Güven Katmanı tutarlılık kontrolünden geçti (${today})`;
    out.push(r.consistency.badge
      ? h("div", { class: "notice ok row between" }, h("b", {}, "✓ Tutarlı ilan rozetini alabilirsin"),
        h("button", { class: "small-btn", onclick: (e) => copy(badgeText, e.target) }, "Rozet metnini kopyala"))
      : h("div", { class: "notice info small" }, "Tutarlı ilan rozeti için önce tutarsızlıkları düzelt."));
  }

  if (r.actions.length) {
    out.push(h("h3", { class: "section" }, "Yapılacaklar, etkisine göre"));
    out.push(h("ol", { class: "todo card" }, r.actions.slice(0, 10).map((a) =>
      h("li", {},
        h("div", { class: "tbody" },
          h("span", { class: "tag area" }, a.area),
          h("div", {}, a.text),
          a.why && h("div", { class: "small muted" }, a.why)),
        h("span", { class: "gain", title: "Tahmini puan katkısı" }, `+${a.gain}`),
      ))));
  } else if (r.overall != null) {
    out.push(h("div", { class: "notice ok" }, "Önemli bir sorun bulunmadı. İlanın yayına hazır."));
  }

  const t = r.text;
  if (t?.title?.suggestion) {
    out.push(h("section", { class: "card" },
      h("div", { class: "row between" }, h("b", {}, "Önerilen başlık"), h("button", { class: "small-btn", onclick: (e) => copy(t.title.suggestion, e.target) }, "Kopyala")),
      h("p", { class: "suggest" }, t.title.suggestion),
    ));
  }
  if (t?.descriptionTemplate) {
    out.push(h("section", { class: "card" },
      h("div", { class: "row between" }, h("b", {}, "Açıklamaya eklenecek cümleler"), h("button", { class: "small-btn", onclick: (e) => copy(t.descriptionTemplate, e.target) }, "Kopyala")),
      h("p", { class: "small muted", style: "margin:4px 0" }, "Boşlukları kendi bilgilerinle doldur. Doğru olmayan cümleyi ekleme."),
      h("pre", { class: "tmpl" }, t.descriptionTemplate),
    ));
  }
  const p = r.price;
  if (p?.available) {
    out.push(h("section", { class: "card small" },
      h("b", {}, "Fiyat"),
      h("div", {}, `Fiyatın emsal ilanların %${p.percentile}'inden yüksek (${p.n} ilan, ${p.scope}).`),
      h("div", {}, "Hızlı satış bandı: ", h("b", {}, `${fmtTL(p.bands.hizli[0])} – ${fmtTL(p.bands.hizli[1])}`)),
      h("div", {}, "Dengeli bant: ", h("b", {}, `${fmtTL(p.bands.dengeli[0])} – ${fmtTL(p.bands.dengeli[1])}`)),
      h("div", { class: "muted" }, "Bunlar ilan fiyatlarıdır, gerçekleşen satış fiyatları değil."),
    ));
  }
  out.push(h("p", { class: "small muted" },
    `Kararlar sabit seçeneklerden verildi (${r.provider === "jev" ? "Jev, System One" : r.provider === "gemini" ? "Gemini" : "model"}). Fotoğraflara filtre uygulanmaz; koç yalnızca yeniden çekmeyi ve sırayı önerir.`));
  return out;
}

function sbar(label, v) {
  return h("div", { class: "sbar" },
    h("span", {}, label),
    h("div", { class: "meter", role: "img", "aria-label": v == null ? `${label}: değerlendirilmedi` : `${label}: ${v}/100` }, h("span", { style: `width:${v ?? 0}%` })),
    h("b", {}, v == null ? "—" : v),
  );
}
