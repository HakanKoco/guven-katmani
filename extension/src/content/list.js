// Arama sonuç listesinde çalışır: satırları okur, arka plana gönderir, gelen kararla satırları
// yeşil / kırmızı / gri işaretler ve her satıra "+" (Listeme ekle) butonu koyar.
// Sahibinden'e hiçbir ek istek göndermez.
(function () {
  "use strict";
  if (window.__itdListLoaded) return;
  window.__itdListLoaded = true;

  const P = "itd";
  const ui = new Map(); // ilanNo -> { tr, badge, plus, row }
  let lastIds = "";
  let sheetAdded = false;

  const CSS_TEXT = `
    tr.${P}-row > td:first-child { box-shadow: inset 5px 0 0 var(--${P}-c, #b0bec5); }
    tr.${P}-yesil { --${P}-c: #2e7d32; background-color: rgba(46,125,50,.07) !important; }
    tr.${P}-kirmizi { --${P}-c: #c0392b; background-color: rgba(192,57,43,.07) !important; }
    tr.${P}-gri { --${P}-c: #b0bec5; }
    tr.${P}-bekliyor { --${P}-c: #d6dde2; }
    tr.${P}-kirmizi.${P}-dim { opacity: .45; }
    tr.${P}-kirmizi.${P}-dim:hover { opacity: 1; }
    .${P}-wrap { display: inline-flex; gap: 6px; align-items: center; margin: 4px 0 0; vertical-align: middle; }
    .${P}-badge { font: 600 11px/1.7 system-ui, sans-serif; padding: 0 8px; border-radius: 99px; white-space: nowrap; cursor: help; }
    .${P}-badge.yesil { background: #e3f2e4; color: #1b5e20; }
    .${P}-badge.kirmizi { background: #fbe4e1; color: #a12a1d; }
    .${P}-badge.gri { background: #eceff1; color: #50606e; }
    .${P}-badge.bekliyor { background: #f1f3f4; color: #8a959e; }
    .${P}-plus { all: unset; box-sizing: border-box; cursor: pointer; width: 22px; height: 22px; border-radius: 50%;
      border: 1.5px solid #1f7a68; color: #1f7a68; display: inline-grid; place-items: center; font: 700 15px/1 system-ui, sans-serif; }
    .${P}-plus:hover { background: #e6f2ee; }
    .${P}-plus.on { background: #1f7a68; color: #fff; }
    .${P}-plus:focus-visible { outline: 2px solid #1f7a68; outline-offset: 2px; }
  `;

  function ensureStyle() {
    if (sheetAdded) return;
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS_TEXT);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    sheetAdded = true;
  }

  function decorate(parsed) {
    ensureStyle();
    for (const row of parsed.rows) {
      const tr = parsed.elements.get(row.ilanNo);
      if (!tr) continue;
      const existing = ui.get(row.ilanNo);
      if (existing && existing.tr === tr && tr.contains(existing.badge)) {
        existing.row = row;
        continue;
      }
      const wrap = document.createElement("span");
      wrap.className = `${P}-wrap`;
      const badge = document.createElement("span");
      badge.className = `${P}-badge bekliyor`;
      badge.textContent = "İnceleniyor…";
      const plus = document.createElement("button");
      plus.type = "button";
      plus.className = `${P}-plus`;
      plus.textContent = "+";
      plus.title = "Listeme ekle";
      plus.setAttribute("aria-label", "Listeme ekle");
      plus.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const item = ui.get(row.ilanNo);
        try {
          const res = await chrome.runtime.sendMessage({ type: "TOGGLE_LIST", row: item.row });
          setPlus(item, res && res.inList);
        } catch (_) { /* eklenti yeniden yüklendiyse */ }
      });
      wrap.append(badge, plus);
      const cell = globalThis.ListParser.titleCell(tr);
      const br = document.createElement("br");
      br.className = `${P}-br`;
      cell.append(br, wrap);
      tr.classList.add(`${P}-row`, `${P}-bekliyor`);
      ui.set(row.ilanNo, { tr, badge, plus, row });
    }
  }

  function setPlus(item, inList) {
    item.plus.classList.toggle("on", Boolean(inList));
    item.plus.textContent = inList ? "✓" : "+";
    item.plus.title = inList ? "Listemden çıkar" : "Listeme ekle";
    item.plus.setAttribute("aria-label", item.plus.title);
  }

  function apply(update, dim) {
    const item = ui.get(update.ilanNo);
    if (!item) return;
    const { tr, badge } = item;
    tr.classList.remove(`${P}-yesil`, `${P}-kirmizi`, `${P}-gri`, `${P}-bekliyor`);
    tr.classList.add(`${P}-${update.status}`);
    tr.classList.toggle(`${P}-dim`, Boolean(dim));
    badge.className = `${P}-badge ${update.status}`;
    const icon = update.status === "yesil" ? "✓ " : update.status === "kirmizi" ? "⚠ " : "";
    badge.textContent = icon + update.label;
    badge.title = (update.reasons || []).map((r) => (r.kind === "red" ? "✗ " : r.kind === "green" ? "✓ " : "• ") + r.text).join("\n");
    setPlus(item, update.inList);
  }

  function scanAndSend() {
    const parsed = globalThis.ListParser.parseList(document, location.href);
    const ids = parsed.rows.map((r) => r.ilanNo).join(",");
    if (!parsed.rows.length || ids === lastIds) return;
    lastIds = ids;
    decorate(parsed);
    chrome.runtime.sendMessage({
      type: "LIST_PARSED",
      page: { url: location.href, title: document.title, rows: parsed.rows, category: parsed.category, diagnostics: parsed.diagnostics },
    }).catch(() => {});
  }

  chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
    if (msg.type === "ROW_STATUS") {
      (msg.items || []).forEach((u) => apply(u, msg.dimRed && u.status === "kirmizi"));
      sendResponse({ ok: true });
    } else if (msg.type === "RESCAN") {
      lastIds = "";
      scanAndSend();
      sendResponse({ ok: true });
    }
    return false;
  });

  scanAndSend();

  // Liste sayfa yenilenmeden değişirse (filtre, sıralama) yeniden oku. Kendi eklediğimiz öğeleri yok say.
  let timer = null;
  const obs = new MutationObserver((muts) => {
    if (muts.every((m) => [...m.addedNodes].every((n) => n.nodeType === 1 && (n.classList?.contains(`${P}-wrap`) || n.classList?.contains(`${P}-br`))))) return;
    clearTimeout(timer);
    timer = setTimeout(scanAndSend, 700);
  });
  obs.observe(document.body, { childList: true, subtree: true });
})();
