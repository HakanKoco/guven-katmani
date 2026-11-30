// İlan sayfasında çalışır: ilanı okur, arka plana gönderir, istenirse cümleyi vurgular.
// Sahibinden'e hiçbir ek istek göndermez; yalnızca zaten açık olan sayfayı okur.
(function () {
  "use strict";
  const HL_NAME = "ilan-tutarlilik";

  function parseAndSend() {
    const data = globalThis.IlanParser.parseListing(document, location.href);
    chrome.runtime.sendMessage({ type: "LISTING_PARSED", data }).catch(() => {});
    return data;
  }

  // Açıklama geç yüklenirse bir kez daha dene.
  let first = parseAndSend();
  if (!first.descriptionText) {
    setTimeout(() => {
      const again = globalThis.IlanParser.parseListing(document, location.href);
      if (again.descriptionText) parseAndSend();
    }, 1500);
  }

  // ---- Vurgulama: CSS Custom Highlight API, sayfanın DOM'unu değiştirmez ----
  let sheetAdded = false;
  function ensureStyle() {
    if (sheetAdded || !document.adoptedStyleSheets) return;
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`::highlight(${HL_NAME}) { background-color: #ffe27a; color: inherit; }`);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    sheetAdded = true;
  }

  const norm = (c) => c.toLocaleLowerCase("tr");

  // Açıklama kutusundaki metin düğümlerinden, boşlukları sıkıştırılmış bir arama metni ve
  // her karakterin hangi düğümden geldiğini tutan bir eşleme çıkarır.
  function buildIndex(rootEl) {
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
    let hay = "";
    const map = [];
    let lastSpace = true;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const t = node.nodeValue;
      for (let i = 0; i < t.length; i++) {
        const ch = t[i];
        if (/\s/.test(ch)) {
          if (!lastSpace) { hay += " "; map.push([node, i]); lastSpace = true; }
        } else {
          hay += norm(ch);
          map.push([node, i]);
          lastSpace = false;
        }
      }
    }
    return { hay, map };
  }

  function highlight(text) {
    clearHighlight();
    if (!("highlights" in CSS)) return { ok: false, error: "Tarayıcı vurgulamayı desteklemiyor." };
    const { el } = globalThis.IlanParser.findDescriptionEl(document);
    if (!el) return { ok: false, error: "Açıklama bulunamadı." };
    const { hay, map } = buildIndex(el);
    const needle = norm(text.replace(/\s+/g, " ").trim());
    let start = hay.indexOf(needle);
    let len = needle.length;
    if (start < 0) {
      const head = needle.slice(0, 40);
      start = hay.indexOf(head);
      len = head.length;
    }
    if (start < 0) return { ok: false, error: "Cümle sayfada bulunamadı." };
    const [sNode, sOff] = map[start];
    const [eNode, eOff] = map[start + len - 1];
    const range = document.createRange();
    range.setStart(sNode, sOff);
    range.setEnd(eNode, eOff + 1);
    ensureStyle();
    CSS.highlights.set(HL_NAME, new Highlight(range));
    const rect = range.getBoundingClientRect();
    window.scrollTo({ top: window.scrollY + rect.top - window.innerHeight / 3, behavior: "smooth" });
    return { ok: true };
  }

  function clearHighlight() {
    if ("highlights" in CSS) CSS.highlights.delete(HL_NAME);
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === "REPARSE") {
      sendResponse({ ok: true, data: parseAndSend() });
    } else if (msg.type === "HIGHLIGHT") {
      sendResponse(highlight(msg.text || ""));
    } else if (msg.type === "CLEAR_HIGHLIGHT") {
      clearHighlight();
      sendResponse({ ok: true });
    }
    return false;
  });
})();
