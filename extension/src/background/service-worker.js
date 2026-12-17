import { PROVIDERS, getSettings } from "../shared/config.js";
import {
  getTabState, setTabState, clearTabState, getCachedResult, saveResult,
  getDetailResults, getTitleCache, saveTitleAnswers, titleKey, getCriteria, getMyList, toggleMyList, tabKey,
} from "../shared/storage.js";
import { buildState, buildQuestions } from "./questions.js";
import { buildTitleState, buildTitleQuestions } from "./list-questions.js";
import { askJev } from "./jev-client.js";
import { compare } from "./compare.js";
import { classifyRow, peerRatios, DEFAULT_CRITERIA, STATUS_LABEL } from "./classify.js";

const SAHIBINDEN = /^https:\/\/(www|banaozel)\.sahibinden\.com\//; // banaozel: ilan verme formu (satıcı)
const CONCURRENCY = 4;

chrome.runtime.onInstalled.addListener((details) => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  if (details.reason === "install") chrome.runtime.openOptionsPage();
});
chrome.runtime.onStartup.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

const needsKey = (settings) => PROVIDERS[settings.provider]?.needsKey && !settings.apiKey;

// =====================================================================
// 1) TEK İLAN: açılan ilanın ayrıntılı analizi (başlık × açıklama × şema)
// =====================================================================
let runCounter = 0;

async function analyze(tabId, { force = false } = {}) {
  const state = await getTabState(tabId);
  if (!state || !state.listing || !state.listing.ok) return;
  const listing = state.listing;
  const settings = await getSettings();

  if (needsKey(settings)) {
    await setTabState(tabId, { ...state, status: "needs_key", error: null });
    return;
  }
  if (!force) {
    const cached = await getCachedResult(listing, settings.cacheHours);
    if (cached) {
      await setTabState(tabId, { ...state, status: "done", result: cached.result, answers: cached.answers, meta: { ...cached.meta, cached: true } });
      return;
    }
  }

  const runId = ++runCounter;
  await setTabState(tabId, { ...state, status: "analyzing", runId, error: null });
  try {
    const started = Date.now();
    const { answers, usage, model } = await askJev(settings, buildState(listing), buildQuestions(listing));
    const result = compare(listing, answers, settings);
    const meta = { model, usage, ms: Date.now() - started, provider: settings.provider, cached: false };
    const latest = await getTabState(tabId);
    if (!latest || latest.runId !== runId) return;
    await setTabState(tabId, { ...latest, status: "done", result, answers, meta });
    await saveResult(listing, { result, answers, meta }); // → açık liste sekmeleri yeniden boyanır
  } catch (e) {
    const latest = await getTabState(tabId);
    if (!latest || latest.runId !== runId) return;
    await setTabState(tabId, { ...latest, status: "error", error: e.message || String(e) });
  }
}

// =====================================================================
// 2) LİSTE: arama sonuçlarındaki her satırı yeşil / kırmızı / gri işaretle
// =====================================================================
const lists = new Map(); // tabId -> { runId, page, rows, titles, statuses, progress, status, error }
let listRun = 0;
const saveTimers = new Map();

function scheduleSave(tabId) {
  clearTimeout(saveTimers.get(tabId));
  saveTimers.set(tabId, setTimeout(() => saveListState(tabId), 200));
}

async function saveListState(tabId) {
  const st = lists.get(tabId);
  if (!st) return;
  await setTabState(tabId, {
    kind: "list",
    status: st.status,
    error: st.error,
    page: st.page,
    rows: st.rows,
    statuses: st.statuses,
    progress: st.progress,
  });
}

// Service worker yeniden başladıysa liste durumunu oturum deposundan ve önbellekten kur.
async function ensureList(tabId) {
  if (lists.has(tabId)) return lists.get(tabId);
  const saved = await getTabState(tabId);
  if (!saved || saved.kind !== "list") return null;
  const cache = await getTitleCache();
  const titles = {};
  for (const r of saved.rows) {
    const hit = cache[titleKey(r)];
    if (hit) titles[r.ilanNo] = hit.answers;
  }
  const st = { runId: 0, page: saved.page, rows: saved.rows, titles, statuses: saved.statuses || {}, progress: saved.progress, status: saved.status === "classifying" ? "done" : saved.status, error: saved.error };
  lists.set(tabId, st);
  return st;
}

async function recolor(tabId) {
  const st = await ensureList(tabId);
  if (!st) return;
  const [criteria, details, myList] = await Promise.all([getCriteria(DEFAULT_CRITERIA), getDetailResults(), getMyList()]);
  const peers = peerRatios(st.rows);
  const statuses = {};
  for (const row of st.rows) {
    const titleAnswers = st.titles[row.ilanNo];
    const detail = details[row.ilanNo]?.result || null;
    if (!titleAnswers && !detail && st.status === "classifying") {
      statuses[row.ilanNo] = { status: "bekliyor", label: STATUS_LABEL.bekliyor, score: null, reasons: [], verified: false };
    } else {
      statuses[row.ilanNo] = classifyRow({ row, titleAnswers, detail, peer: peers[row.ilanNo], criteria });
    }
    statuses[row.ilanNo].inList = Boolean(myList[row.ilanNo]);
  }
  st.statuses = statuses;
  chrome.tabs
    .sendMessage(tabId, {
      type: "ROW_STATUS",
      dimRed: criteria.soluklastir,
      items: st.rows.map((r) => ({ ilanNo: r.ilanNo, ...statuses[r.ilanNo] })),
    })
    .catch(() => {});
  scheduleSave(tabId);
}

let recolorAllTimer = null;
function recolorAllSoon() {
  clearTimeout(recolorAllTimer);
  recolorAllTimer = setTimeout(async () => {
    const all = await chrome.storage.session.get(null);
    const ids = new Set([...lists.keys()]);
    for (const [k, v] of Object.entries(all)) if (k.startsWith("tab:") && v?.kind === "list") ids.add(Number(k.slice(4)));
    for (const id of ids) await recolor(id);
  }, 150);
}

async function runPool(items, n, fn) {
  let i = 0;
  const worker = async () => {
    while (i < items.length) {
      const item = items[i++];
      await fn(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
}

async function handleListParsed(tabId, page) {
  const runId = ++listRun;
  // Satıcı tarafı: son açılan arama, İlan Koçu'nda emsal olarak kullanılır (ek istek yok, zaten açık sayfa).
  if (page.rows?.length) {
    chrome.storage.local.set({ lastSearch: { url: page.url, title: page.title, category: page.category || null, rows: page.rows.slice(0, 200), at: Date.now() } });
  }
  const cache = await getTitleCache();
  const titles = {};
  for (const r of page.rows) {
    const hit = cache[titleKey(r)];
    if (hit) titles[r.ilanNo] = hit.answers;
  }
  const pending = page.rows.filter((r) => !titles[r.ilanNo]);
  const st = {
    runId,
    page: { url: page.url, title: page.title, category: page.category || null, diagnostics: page.diagnostics },
    rows: page.rows,
    titles,
    statuses: {},
    progress: { done: page.rows.length - pending.length, total: page.rows.length },
    status: pending.length ? "classifying" : "done",
    error: null,
  };
  lists.set(tabId, st);

  const settings = await getSettings();
  if (pending.length && needsKey(settings)) {
    st.status = "needs_key";
    await recolor(tabId);
    return;
  }
  await recolor(tabId);
  if (!pending.length) return;

  let aborted = false;
  const fresh = [];
  await runPool(pending, CONCURRENCY, async (row) => {
    if (aborted || lists.get(tabId)?.runId !== runId) return;
    try {
      const { answers } = await askJev(settings, buildTitleState(row), buildTitleQuestions(), { timeoutMs: 20000 });
      st.titles[row.ilanNo] = answers;
      fresh.push([titleKey(row), answers]);
    } catch (e) {
      // Anahtar/adres hatasında bütün kuyruğu durdur; tek satırlık hatada devam et.
      if ([401, 403, 404].includes(e.status) || /bağlanılamadı/.test(e.message)) {
        aborted = true;
        st.error = e.message;
      }
    }
    st.progress.done++;
    if (lists.get(tabId)?.runId === runId) await recolor(tabId);
  });

  await saveTitleAnswers(fresh);
  if (lists.get(tabId)?.runId !== runId) return;
  st.status = aborted ? "error" : "done";
  await recolor(tabId);
}

// Kriterler, kişisel liste ya da ayrıntılı analiz sonucu değişince açık listeleri yeniden boya.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.criteria || changes.myList || changes.results)) recolorAllSoon();
});

// =====================================================================
// Mesajlar
// =====================================================================
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    if (msg.type === "LISTING_PARSED" && sender.tab) {
      const tabId = sender.tab.id;
      const listing = msg.data;
      lists.delete(tabId);
      await setTabState(tabId, { kind: "ilan", status: listing.ok ? "parsed" : "parse_failed", listing, result: null, error: null });
      const settings = await getSettings();
      if (listing.ok && settings.autoAnalyze) await analyze(tabId);
      return { ok: true };
    }
    if (msg.type === "SELLER_FORM" && sender.tab) {
      // İlan verme formu (satıcı tarafı): taslağı sekme durumuna yaz, panel buradan okur.
      lists.delete(sender.tab.id);
      await setTabState(sender.tab.id, { kind: "seller", status: "form", draft: msg.draft, photos: msg.photos || [], diagnostics: msg.diagnostics || null, at: Date.now() });
      return { ok: true };
    }
    if (msg.type === "LIST_PARSED" && sender.tab) {
      handleListParsed(sender.tab.id, msg.page); // arka planda sürer
      return { ok: true };
    }
    if (msg.type === "RECLASSIFY_LIST") {
      const st = await ensureList(msg.tabId);
      if (st) await handleListParsed(msg.tabId, { ...st.page, rows: st.rows });
      return { ok: true };
    }
    if (msg.type === "TOGGLE_LIST") {
      // Emsal fiyat oranını da sakla: kişisel listede "fazla ucuz" sinyali kaybolmasın.
      const fromTab = msg.tabId ?? sender.tab?.id;
      const st = fromTab != null ? await ensureList(fromTab) : null;
      const peer = st ? peerRatios(st.rows)[msg.row.ilanNo] || null : null;
      return { ok: true, inList: await toggleMyList({ ...msg.row, peer }) };
    }
    if (msg.type === "ANALYZE") {
      await analyze(msg.tabId, { force: Boolean(msg.force) });
      return { ok: true };
    }
    if (msg.type === "TEST_CONNECTION") {
      const { answers } = await askJev(
        msg.settings,
        "Araç hatasızdır. Sadece ön tamponda küçük bir lokal boya var.",
        { boya_var: { type: "noul", instructions: "Metin araçta boya olduğunu söylüyor mu?" } },
        { timeoutMs: 15000 },
      );
      const a = answers.boya_var;
      if (!a) throw new Error("Cevapta beklenen soru yok.");
      return { ok: true, sample: `boya var mı → ${a.p?.toFixed?.(2) ?? JSON.stringify(a)}` };
    }
    return { ok: false, error: "Bilinmeyen mesaj" };
  })()
    .then(sendResponse)
    .catch((e) => sendResponse({ ok: false, error: e.message || String(e) }));
  return true;
});

// Sekme Sahibinden dışına çıkarsa eski durumu sil; Sahibinden içinde yeni sayfa yükleniyorsa "yükleniyor" göster.
chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (info.url && !SAHIBINDEN.test(info.url)) {
    lists.delete(tabId);
    await clearTabState(tabId);
  } else if (info.status === "loading" && info.url) {
    lists.delete(tabId);
    await setTabState(tabId, { status: "loading" });
  }
});
chrome.tabs.onRemoved.addListener((tabId) => {
  lists.delete(tabId);
  clearTabState(tabId);
});

export { tabKey };
