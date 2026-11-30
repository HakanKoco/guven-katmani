// Sahibinden arama sonuç listesi okuyucu (tablo görünümü).
// Bilinen sınıf adları önce denenir; olmazsa sütun başlıklarına ve /ilan/vasita-… bağlantılarına göre okunur.
(function (root) {
  "use strict";

  const SEL = {
    table: ["#searchResultsTable", "table.searchResultsTable", "[id*='searchResults'] table", "table"],
    rows: ["tr.searchResultsItem", "#searchResultsTable tbody tr"],
    title: ["a.classifiedTitle", "td.searchResultsTitleValue a", ".searchResultsTitleValue a"],
    price: [".searchResultsPriceValue", "td[class*='Price']"],
    location: [".searchResultsLocationValue", "td[class*='Location']"],
    thumb: [".searchResultsLargeThumbnail img", "td[class*='Thumbnail'] img", "img"],
    attrs: ["td.searchResultsAttributeValue"],
  };
  const ILAN_LINK = /\/ilan\/vasita-[^?#]*?-(\d{6,})\/detay/;

  const lower = (s) => (s || "").toLocaleLowerCase("tr");
  const oneLine = (s) => (s || "").replace(/ /g, " ").replace(/\s+/g, " ").trim();
  const q = (el, list) => {
    for (const s of list) {
      try {
        const f = el.querySelector(s);
        if (f) return f;
      } catch (_) { /* geçersiz seçici */ }
    }
    return null;
  };

  function headerLabels(table) {
    const head = table.querySelector("thead tr") || null;
    if (!head) return [];
    return [...head.children].map((c) => lower(oneLine(c.textContent)));
  }

  function rowContainers(doc, table) {
    for (const s of SEL.rows) {
      const trs = [...table.querySelectorAll(s)].filter((tr) => tr.querySelector("a[href*='/ilan/']"));
      if (trs.length) return { trs, method: s };
    }
    // Yedek: ilan bağlantılarından satıra çık
    const set = new Set();
    doc.querySelectorAll("a[href*='/ilan/vasita-']").forEach((a) => {
      const c = a.closest("tr, li, [data-id]");
      if (c) set.add(c);
    });
    return { trs: [...set], method: "yedek: ilan bağlantıları" };
  }

  function parseRow(tr, headers, baseHref) {
    let link = q(tr, SEL.title);
    if (!link || !ILAN_LINK.test(link.getAttribute("href") || "")) {
      link = [...tr.querySelectorAll("a[href*='/ilan/vasita-']")].sort((a, b) => oneLine(b.textContent).length - oneLine(a.textContent).length)[0];
    }
    if (!link) return null;
    const href = new URL(link.getAttribute("href"), baseHref).href;
    const m = href.match(ILAN_LINK);
    const ilanNo = tr.getAttribute("data-id") || (m && m[1]);
    if (!ilanNo) return null;
    const title = oneLine(link.getAttribute("title") || link.textContent);
    if (!title) return null;

    // Sütun başlığına göre eşleştir (başlık sayısı hücre sayısıyla aynıysa)
    const cells = [...tr.children];
    const byHeader = {};
    if (headers.length && headers.length === cells.length) {
      cells.forEach((c, i) => { if (headers[i]) byHeader[headers[i]] = oneLine(c.textContent); });
    }
    const fromHeader = (re) => {
      const k = Object.keys(byHeader).find((h) => re.test(h));
      return k ? byHeader[k] : null;
    };

    let year = fromHeader(/^yıl$/);
    let km = fromHeader(/^km$|kilometre/);
    let color = fromHeader(/^renk$/);
    const attrCells = [...tr.querySelectorAll(SEL.attrs[0])].map((c) => oneLine(c.textContent));
    if (!year) year = attrCells.find((t) => /^(19|20)\d{2}$/.test(t)) || null;
    if (!km) km = attrCells.find((t) => /^\d{1,3}(\.\d{3})+$|^\d{4,7}$/.test(t) && !/^(19|20)\d{2}$/.test(t)) || null;

    const priceEl = q(tr, SEL.price);
    let price = priceEl ? oneLine(priceEl.textContent) : fromHeader(/fiyat/);
    const pm = (price || oneLine(tr.textContent)).match(/[\d.]{4,}\s*(TL|₺|EUR|USD|€|\$)/i);
    price = pm ? pm[0] : null;

    const locEl = q(tr, SEL.location);
    const img = q(tr, SEL.thumb);
    const thumb = img ? img.getAttribute("data-src") || img.getAttribute("src") : null;

    return {
      ilanNo: String(ilanNo),
      title,
      url: href,
      price,
      priceNum: price ? parseInt(price.replace(/[^\d]/g, ""), 10) : null,
      year,
      km,
      color,
      location: locEl ? oneLine((locEl.innerText || locEl.textContent).replace(/\s*\n\s*/g, " / ")) : fromHeader(/il ?\/ ?ilçe|konum/),
      thumb: thumb && !thumb.startsWith("data:") ? new URL(thumb, baseHref).href : null,
    };
  }

  function parseList(doc, baseHref) {
    const href = baseHref || (doc.location && doc.location.href) || "https://www.sahibinden.com/";
    let table = null;
    for (const s of SEL.table) {
      const t = doc.querySelector(s);
      if (t && t.querySelector("a[href*='/ilan/vasita-']")) { table = t; break; }
    }
    const scope = table || doc;
    const headers = table ? headerLabels(table) : [];
    const { trs, method } = rowContainers(doc, scope);
    const rows = [];
    const elements = new Map();
    for (const tr of trs) {
      const r = parseRow(tr, headers, href);
      if (r && !elements.has(r.ilanNo)) {
        rows.push(r);
        elements.set(r.ilanNo, tr);
      }
    }
    return {
      rows,
      elements,
      diagnostics: { table: Boolean(table), headers: headers.length, method, rows: rows.length },
    };
  }

  // Başlık hücresi: rozet ve "+" butonunun yerleşeceği yer
  function titleCell(tr) {
    const a = q(tr, SEL.title) || tr.querySelector("a[href*='/ilan/vasita-']");
    return (a && (a.closest("td") || a.parentElement)) || tr;
  }

  root.ListParser = { parseList, titleCell, SEL };
})(typeof globalThis !== "undefined" ? globalThis : window);
