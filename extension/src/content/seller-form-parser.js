// Sahibinden ilan verme formu okuyucusu (banaozel.sahibinden.com/ilan-ver/adim-2).
// Satıcının forma o an yazdıklarını İlan Koçu taslağına çevirir. Sayfaya hiçbir şey yazmaz, Sahibinden'e istek göndermez.
// Seçicilerin HEPSİ bu dosyada; Sahibinden formu değiştirirse yalnızca burası güncellenir.
(function (root) {
  "use strict";

  const SELECTORS = {
    title: ["input#title", "input[name='title']"],
    description: [".ql-editor", "[contenteditable='true']"],
    price: ["input#price", "input[name='price']"],
    km: ["input#a4"],
    agirHasar: ["select#a116445"],
    vehicleName: [".category-eurotax .eurotax-name", ".eurotax-name"],
    vehicleData: [".eurotax-data .data-item"],
    breadcrumb: [".category-breadcrumb .breadcrumb-item"],
    damageTable: ["table.damage-selection"],
    allOriginal: ["input#allOriginalDamage", "input[type='checkbox'][id='allOriginalDamage']"],
  };

  // Şema sütunları: hücre sınıfından parça durumuna (değer kimlikleri modele göre değiştiği için sınıfa bakılır)
  const COLUMN_STATE = [
    [/\boriginal\b/, "orijinal"],
    [/local-painted/, "lokalBoyali"],
    [/\bpainted/, "boyali"],
    [/\bchanged/, "degisen"],
  ];

  const clean = (s) => (s || "").replace(/ /g, " ").replace(/[ \t\r\f\v]+/g, " ").replace(/ *\n */g, "\n").trim();
  const oneLine = (s) => clean(s).replace(/\s*\n\s*/g, " ");

  function first(doc, list) {
    for (const sel of list) {
      let el = null;
      try { el = doc.querySelector(sel); } catch (_) { /* geçersiz seçici */ }
      if (el) return el;
    }
    return null;
  }

  function selectedText(sel) {
    if (!sel || sel.tagName !== "SELECT") return "";
    const o = sel.selectedOptions ? sel.selectedOptions[0] : sel.options[sel.selectedIndex];
    if (!o) return "";
    const t = oneLine(o.textContent);
    return /^seçiniz$/i.test(t) || o.value === "null" || o.value === "" ? "" : t;
  }

  /** Açıklama editörü (Quill): satırları korur; boşken yer tutucu metni okunmaz */
  function descriptionText(el) {
    if (!el || el.classList.contains("ql-blank")) return "";
    const blocks = [...el.children].filter((c) => /^(P|DIV|LI|H\d|BLOCKQUOTE|PRE)$/.test(c.tagName));
    const text = blocks.length ? blocks.map((b) => b.innerText ?? b.textContent).join("\n") : (el.innerText ?? el.textContent);
    return clean(text.replace(/\n{3,}/g, "\n\n"));
  }

  function vehicle(doc) {
    const data = {};
    for (const sel of SELECTORS.vehicleData) {
      for (const it of doc.querySelectorAll(sel)) {
        const k = oneLine(it.querySelector(".data-title")?.textContent);
        const v = oneLine(it.querySelector(".data-value")?.textContent);
        if (k && v) data[k] = v;
      }
      if (Object.keys(data).length) break;
    }
    const crumbs = [...doc.querySelectorAll(SELECTORS.breadcrumb.join(","))].map((e) => oneLine(e.textContent)).filter(Boolean);
    // "Vasıta > Otomobil > BMW > 5 Serisi > 520i > M Sport" → "BMW 5 Serisi 520i M Sport"
    const i = crumbs.findIndex((c) => /^otomobil$/i.test(c));
    const fromCrumbs = i >= 0 ? crumbs.slice(i + 1).join(" ") : "";
    const name = oneLine(first(doc, SELECTORS.vehicleName)?.textContent);
    // Kategori yolu emsal araması için de kullanılır: marka / seri / model (paket hariç)
    const arac = i >= 0 && crumbs[i + 1]
      ? { marka: crumbs[i + 1], seri: crumbs[i + 2] || "", model: crumbs[i + 3] || "", paket: crumbs[i + 4] || "", kaynak: "kategori" }
      : null;
    return { model: fromCrumbs || name, year: data["Yıl"] || "", data, crumbs, vehicle: arac };
  }

  /** Boya-değişen şeması: her satır bir parça; işaretli radyonun bulunduğu sütunun sınıfı durumu verir */
  function damage(doc) {
    const table = first(doc, SELECTORS.damageTable);
    const allOriginal = Boolean(first(doc, SELECTORS.allOriginal)?.checked);
    if (!table) return { found: false, answered: allOriginal, allOriginal, parts: {}, rows: 0 };
    const parts = {};
    let rows = 0;
    let answered = 0;
    for (const tr of table.querySelectorAll("tr")) {
      const radios = tr.querySelectorAll("input[type='radio']");
      if (!radios.length) continue;
      rows++;
      const name = oneLine(tr.querySelector("td")?.textContent);
      const checked = [...radios].find((r) => r.checked);
      if (!name || !checked) continue;
      answered++;
      const cls = checked.closest("td")?.className || "";
      const state = (COLUMN_STATE.find(([re]) => re.test(cls)) || [null, null])[1];
      if (state && state !== "orijinal") parts[name] = state;
    }
    return { found: true, answered: allOriginal || answered > 0, allOriginal, parts: allOriginal ? {} : parts, rows, answeredRows: answered };
  }

  /** Formda tramer alanı yok; satıcı genelde açıklamaya yazar. Yalnızca "tramer" geçen cümle okunur. */
  function tramerFromText(text) {
    // cümlelere bölerken binlik ayracı noktalar ("8.500") bölmez
    const s = (String(text || "").split(/\n|[!?]|\.(?!\d)/).find((c) => /tramer/i.test(c)) || "").toLocaleLowerCase("tr");
    if (!s) return { durum: "bilinmiyor", tutar: "", kaynak: "" };
    if (/tramersiz|tramer(i)?\s*(kaydı\s*)?yok|tramer\s*:?\s*0\b/.test(s)) return { durum: "yok", tutar: "", kaynak: "aciklama" };
    const amount = (s.match(/\d{1,3}(?:[.,]\d{3})+|\d{3,}/) || [""])[0];
    return amount ? { durum: "var", tutar: amount.replace(/,/g, "."), kaynak: "aciklama" } : { durum: "bilinmiyor", tutar: "", kaynak: "" };
  }

  function readForm(doc, href) {
    const titleEl = first(doc, SELECTORS.title);
    const descEl = first(doc, SELECTORS.description);
    const priceEl = first(doc, SELECTORS.price);
    const kmEl = first(doc, SELECTORS.km);
    const hasarEl = first(doc, SELECTORS.agirHasar);
    const v = vehicle(doc);
    const d = damage(doc);
    const description = descriptionText(descEl);
    const tramer = tramerFromText(description);
    let ilanNo = "";
    try { ilanNo = new URL(href || doc.location?.href || "").searchParams.get("classifiedId") || ""; } catch (_) { /* adres yok */ }

    const draft = {
      ilanNo,
      model: v.model,
      vehicle: v.vehicle,
      year: v.year,
      km: oneLine(kmEl?.value),
      price: oneLine(priceEl?.value),
      title: oneLine(titleEl?.value),
      description,
      agirHasar: selectedText(hasarEl),
      tramer: { durum: tramer.durum, tutar: tramer.tutar },
      parts: d.parts,
      damageKnown: d.answered,
    };

    // bulunamayan alan: formda yok (Sahibinden yapıyı değiştirmiş olabilir); boş alan: satıcı henüz doldurmamış
    const found = { "İlan başlığı": titleEl, "Açıklama": descEl, "Fiyat": priceEl, "KM": kmEl, "Ağır hasar kaydı": hasarEl, "Boya-değişen şeması": d.found ? true : null, "Araç modeli": v.model || null };
    const missing = Object.entries(found).filter(([, e]) => !e).map(([k]) => k);
    const empty = [
      ["İlan başlığı", titleEl && !draft.title],
      ["Açıklama", descEl && !draft.description],
      ["Fiyat", priceEl && !draft.price],
      ["KM", kmEl && !draft.km],
      ["Ağır hasar kaydı", hasarEl && !draft.agirHasar],
      ["Boya-değişen şeması", d.found && !d.answered],
    ].filter(([, bos]) => bos).map(([k]) => k);

    return {
      ok: Boolean(titleEl || descEl || priceEl),
      draft,
      diagnostics: {
        missing,
        empty,
        damageRows: d.rows,
        damageAnswered: d.answeredRows || 0,
        allOriginal: d.allOriginal,
        tramerFrom: tramer.kaynak || null,
        vehicle: v.data,
      },
    };
  }

  root.IlanFormu = { readForm, tramerFromText, SELECTORS };
})(typeof globalThis !== "undefined" ? globalThis : window);
