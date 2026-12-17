// Sahibinden araba ilanı okuyucu.
// Sayfa seçicilerinin HEPSİ bu dosyada. Sahibinden sayfa yapısını değiştirirse sadece burası güncellenir.
// Her alan için önce bilinen seçici, olmazsa metne dayalı yedek yöntem denenir.
(function (root) {
  "use strict";

  const SELECTORS = {
    title: [".classifiedDetailTitle h1", "h1.classifiedDetailTitle", "[class*='classifiedDetailTitle'] h1", "h1"],
    price: [".classifiedPriceValue", ".classifiedInfo > h3", ".classified-price-wrapper", "[class*='classifiedInfo'] h3", "[class*='price']"],
    // Sahibinden (Aralık 2026): <dl class="classifiedInfoList"><div class="classifiedInfoItem"><dt>KM</dt><dd>…</dd></div>
    infoItems: ["dl.classifiedInfoList .classifiedInfoItem", "[class*='classifiedInfoList'] .classifiedInfoItem", "ul.classifiedInfoList li", "[class*='classifiedInfoList'] li"],
    description: ["#classifiedDescription", "[id*='lassifiedDescription']", "[class*='classifiedDescription']", "[class*='description']"],
    // Sahibinden'in kendi şeması: .damage-area > .car-parts (araba çizimi) + .car-damage-info-list (parça listesi).
    // .car-damage-info yalnızca renk açıklamasıdır (Orijinal / Lokal Boyalı / Boyalı / Değişen); şema değildir.
    schemaParts: ".damage-area .car-parts > div",
    schemaList: ".car-damage-info-list ul",
    schemaLegend: ".car-damage-info",
    damageRoot: ["#classifiedDamage", ".damage-area", "[class*='carDamage']", "[class*='car-parts']", "[class*='damage']", "[class*='boya']"],
  };

  const MAX_SENTENCES = 40;

  const lower = (s) => (s || "").toLocaleLowerCase("tr");
  const clean = (s) => (s || "").replace(/ /g, " ").replace(/[ \t\r\f\v]+/g, " ").replace(/ *\n */g, "\n").trim();
  const oneLine = (s) => clean(s).replace(/\s*\n\s*/g, " ");

  function firstMatch(doc, list) {
    for (const sel of list) {
      let el = null;
      try { el = doc.querySelector(sel); } catch (_) { /* geçersiz seçici */ }
      if (el && oneLine(el.textContent)) return { el, sel };
    }
    return { el: null, sel: null };
  }

  // ---------- İlan bilgileri (Yıl, KM, Ağır Hasar Kayıtlı ...) ----------
  const FIELD_MAP = [
    [/^ilan no/, "ilanNo"],
    [/^marka$/, "marka"],
    [/^seri$/, "seri"],
    [/^model$/, "model"],
    [/^yıl$|^model yılı$/, "yil"],
    [/^km$|^kilometre$/, "km"],
    [/ağır hasar/, "agirHasar"],
    [/tramer/, "tramer"],
    [/^kimden$/, "kimden"],
    [/^vites/, "vites"],
    [/^yakıt/, "yakit"],
    [/^araç durumu$/, "aracDurumu"],
  ];

  const CONTACT_KEY = /^(cep|tel|telefon|gsm|whatsapp|e-?posta)\b/;
  const PHONE = /(\+?90|0)\s*\(?\d{3}\)?\s*\d{3}\s*\d{2}\s*\d{2}/;

  function parseInfo(doc) {
    const info = {};
    let sel = null;
    for (const s of SELECTORS.infoItems) {
      const items = doc.querySelectorAll(s);
      if (items.length) {
        sel = s;
        items.forEach((li) => {
          const k = li.querySelector("strong, b, dt, .label");
          const v = li.querySelector("span, dd, .value");
          const key = oneLine(k ? k.textContent : "");
          const val = oneLine(v ? v.textContent : "");
          if (key && val) info[key] = val;
        });
        if (Object.keys(info).length) break;
      }
    }
    // Yedek: "İlan No" yazan her strong/dt'nin yanındaki değeri topla.
    // Satıcının iletişim bilgileri (telefon vb.) hiçbir zaman toplanmaz.
    if (!Object.keys(info).length) {
      doc.querySelectorAll("strong, dt, th").forEach((k) => {
        const key = oneLine(k.textContent);
        if (!key || key.length > 30 || CONTACT_KEY.test(lower(key))) return;
        const v = k.nextElementSibling;
        const val = oneLine(v ? v.textContent : "");
        if (val && val.length < 80 && !PHONE.test(val)) info[key] = val;
      });
      if (Object.keys(info).length) sel = "yedek: etiket-değer çiftleri";
    }
    const fields = {};
    for (const [label, val] of Object.entries(info)) {
      const l = lower(label).replace(/[:.]/g, "").trim();
      for (const [re, key] of FIELD_MAP) {
        if (re.test(l) && fields[key] === undefined) fields[key] = val;
      }
    }
    if (fields.km) {
      const n = parseInt(fields.km.replace(/\D/g, ""), 10);
      if (!Number.isNaN(n)) fields.kmSayi = n;
    }
    return { info, fields, sel };
  }

  // ---------- Boya / değişen şeması ----------
  const DAMAGE_CATS = [
    ["lokalBoyali", /lokal\s*(boyal[ıi]|boyanm[ıi]ş|boya)/],
    ["degisen", /^(değişen|değişmiş|değiştirilmiş)(\s*parça(lar)?)?$/],
    ["boyali", /^(boyal[ıi]|boyanm[ıi]ş)(\s*parça(lar)?)?$/],
    ["orijinal", /^(orijinal|orjinal)(\s*parça(lar)?)?$/],
  ];

  function damageCat(text) {
    const t = lower(oneLine(text)).replace(/[:()]/g, "").trim();
    if (!t || t.length > 40) return null;
    for (const [cat, re] of DAMAGE_CATS) if (re.test(t)) return cat;
    return null;
  }

  const NOT_A_PART = /belirtilmemiş|bilgi yok|yoktur|^-$|^yok$/;

  function emptyDamage() {
    return { orijinal: [], lokalBoyali: [], boyali: [], degisen: [], available: false, source: null };
  }

  function addPart(dmg, cat, part) {
    const p = oneLine(part).replace(/[,;]+$/, "");
    if (!p || p.length > 50 || damageCat(p) || NOT_A_PART.test(lower(p))) return;
    if (!dmg[cat].includes(p)) dmg[cat].push(p);
  }

  // ---------- Sahibinden'in kendi boya-değişen şeması ----------
  // Araba çizimi: <div class="car-parts"><div class="front-left-door changed-new"><span>D</span></div>…
  // Parça listesi: <div class="car-damage-info-list"><ul><li class="pair-title changed-new">Değişen Parçalar</li>
  //                <li class="selected-damage">Sol Ön Kapı</li>…</ul></div>
  const SCHEMA_PARTS = {
    "front-bumper": "Ön Tampon",
    "front-hood": "Motor Kaputu",
    "roof": "Tavan",
    "front-right-mudguard": "Sağ Ön Çamurluk",
    "front-right-door": "Sağ Ön Kapı",
    "rear-right-door": "Sağ Arka Kapı",
    "rear-right-mudguard": "Sağ Arka Çamurluk",
    "front-left-mudguard": "Sol Ön Çamurluk",
    "front-left-door": "Sol Ön Kapı",
    "rear-left-door": "Sol Arka Kapı",
    "rear-left-mudguard": "Sol Arka Çamurluk",
    "rear-hood": "Bagaj Kapağı",
    "rear-bumper": "Arka Tampon",
  };
  const SCHEMA_LETTERS = { LB: "lokalBoyali", B: "boyali", D: "degisen" };

  // Sınıf adından durum: "localpainted-new" / "local-painted-new" / "painted-new" / "changed-new" / "original-new"
  function schemaState(className) {
    const c = lower(className);
    if (/local-?painted/.test(c)) return "lokalBoyali";
    if (/(^|\s)painted/.test(c)) return "boyali";
    if (/(^|\s)changed/.test(c)) return "degisen";
    if (/(^|\s)original/.test(c)) return "orijinal";
    return null;
  }

  function damageFromSchema(doc, dmg) {
    let seen = 0;
    doc.querySelectorAll(SELECTORS.schemaParts).forEach((el) => {
      const cls = [...el.classList];
      const key = cls.find((c) => SCHEMA_PARTS[c]);
      if (!key) return;
      const letter = oneLine(el.textContent).toUpperCase();
      const state = schemaState(el.className) || SCHEMA_LETTERS[letter] || (letter ? null : "orijinal");
      if (!state) return;
      addPart(dmg, state, SCHEMA_PARTS[key]);
      seen++;
    });
    // Liste, çizimle aynı bilgiyi parça adlarıyla verir; çizim yoksa ya da eksikse tamamlar.
    doc.querySelectorAll(SELECTORS.schemaList).forEach((ul) => {
      const title = ul.querySelector(".pair-title");
      const state = title ? schemaState(title.className) || damageCat(title.textContent) : null;
      if (!state) return;
      ul.querySelectorAll(".selected-damage").forEach((li) => {
        const part = oneLine(li.textContent);
        // Çizimde başka durumda görünüyorsa listeye uy (liste parça adını açıkça yazar).
        for (const k of ["orijinal", "lokalBoyali", "boyali", "degisen"]) {
          if (k !== state) dmg[k] = dmg[k].filter((x) => x !== part);
        }
        addPart(dmg, state, part);
        seen++;
      });
    });
    if (seen) dmg.source = "şema";
  }

  // Tablo biçimi: satırlar parça, sütunlar Orijinal / Boyalı / Değişen.
  function damageFromTable(scope, dmg) {
    scope.querySelectorAll("table").forEach((table) => {
      const headRow = table.querySelector("thead tr") || table.querySelector("tr");
      if (!headRow) return;
      const heads = [...headRow.children].map((c) => damageCat(c.textContent));
      if (heads.filter(Boolean).length < 2) return;
      [...table.querySelectorAll("tr")].forEach((tr) => {
        if (tr === headRow) return;
        const cells = [...tr.children];
        const part = oneLine(cells[0] ? cells[0].textContent : "");
        cells.forEach((cell, i) => {
          if (i === 0 || !heads[i]) return;
          const marked = /✓|✔|x|•|●/i.test(cell.textContent) ||
            /selected|checked|active|marked/i.test(cell.className + " " + [...cell.querySelectorAll("*")].map((e) => e.className).join(" ")) ||
            cell.querySelector("input:checked");
          if (marked) addPart(dmg, heads[i], part);
        });
      });
      dmg.source = "tablo";
    });
  }

  // Liste biçimi: "Boyalı Parçalar" etiketi + ardından parça listesi.
  function damageFromLabels(scope, dmg, exclude) {
    const labels = [...scope.querySelectorAll("li, dt, h3, h4, h5, strong, b, span, div, p, th")]
      .filter((el) => el.children.length <= 1 && damageCat(el.textContent) && !(exclude && exclude.contains(el)) &&
        !el.closest(SELECTORS.schemaLegend)); // renk açıklaması şema değildir
    labels.forEach((label) => {
      const cat = damageCat(label.textContent);
      if (label.tagName === "LI") {
        // <ul><li>Boyalı</li><li>Kaput</li><li>Tavan</li></ul>
        let sib = label.nextElementSibling;
        while (sib && !damageCat(sib.textContent)) {
          addPart(dmg, cat, sib.textContent);
          sib = sib.nextElementSibling;
        }
      } else {
        const next = label.nextElementSibling || (label.parentElement && label.parentElement.nextElementSibling);
        if (!next || damageCat(next.textContent)) return;
        const lis = next.querySelectorAll("li");
        if (lis.length) lis.forEach((li) => addPart(dmg, cat, li.textContent));
        else clean(next.innerText || next.textContent).split(/[,\n;]+/).forEach((p) => addPart(dmg, cat, p));
      }
    });
    if (labels.length && !dmg.source) dmg.source = "etiket";
  }

  function parseDamage(doc) {
    const dmg = emptyDamage();
    const { el: rootEl, sel } = firstMatch(doc, SELECTORS.damageRoot);
    const descEl = findDescriptionEl(doc).el; // açıklamadaki "Boyalı" kelimesi şema sanılmasın
    const scope = rootEl || doc.body;
    damageFromSchema(doc, dmg);
    if (!dmg.source) damageFromTable(scope, dmg);
    if (!dmg.source) damageFromLabels(scope, dmg, descEl);
    // Kökte hiçbir şey çıkmadıysa bütün sayfada bir kez daha dene.
    if (!dmg.source && rootEl) {
      damageFromTable(doc.body, dmg);
      if (!dmg.source) damageFromLabels(doc.body, dmg, descEl);
    }
    const total = dmg.orijinal.length + dmg.lokalBoyali.length + dmg.boyali.length + dmg.degisen.length;
    dmg.available = total > 0;
    dmg.rootSelector = sel;
    return dmg;
  }

  // ---------- Açıklama ve cümleler ----------
  function splitSentences(text) {
    const out = [];
    clean(text).split(/\n+/).forEach((line) => {
      line
        .split(/(?<=[.!?…])\s+(?=[A-ZÇĞİÖŞÜ0-9"'(*•\-])/u)
        .map((s) => s.replace(/^[\s*•\-–—>]+/, "").trim())
        .filter((s) => s.replace(/[^\p{L}\p{N}]/gu, "").length >= 2)
        .forEach((s) => out.push(s));
    });
    return out;
  }

  function findDescriptionEl(doc) {
    return firstMatch(doc, SELECTORS.description);
  }

  function parseListing(doc, url) {
    const href = url || (doc.location && doc.location.href) || "";
    const diagnostics = { found: {}, missing: [] };

    const t = firstMatch(doc, SELECTORS.title);
    const title = t.el ? oneLine(t.el.textContent) : "";
    t.el ? (diagnostics.found.baslik = t.sel) : diagnostics.missing.push("başlık");

    const p = firstMatch(doc, SELECTORS.price);
    const priceMatch = p.el ? oneLine(p.el.textContent).match(/[\d.]+\s*(TL|₺|EUR|USD|€|\$)/i) : null;
    const price = priceMatch ? priceMatch[0] : "";
    price ? (diagnostics.found.fiyat = p.sel) : diagnostics.missing.push("fiyat");

    const { info, fields, sel: infoSel } = parseInfo(doc);
    Object.keys(info).length ? (diagnostics.found.bilgiler = infoSel) : diagnostics.missing.push("ilan bilgileri");

    const d = findDescriptionEl(doc);
    const descriptionText = d.el ? clean(d.el.innerText || d.el.textContent) : "";
    descriptionText ? (diagnostics.found.aciklama = d.sel) : diagnostics.missing.push("açıklama");

    let sentences = splitSentences(descriptionText);
    const truncated = sentences.length > MAX_SENTENCES;
    if (truncated) sentences = sentences.slice(0, MAX_SENTENCES);

    const damage = parseDamage(doc);
    damage.available ? (diagnostics.found.boyaDegisen = damage.source) : diagnostics.missing.push("boya-değişen şeması");

    let ilanNo = fields.ilanNo || "";
    if (!ilanNo) {
      const m = href.match(/(\d{8,})\/detay/) || href.match(/-(\d{8,})(?:[/?#]|$)/);
      if (m) ilanNo = m[1];
    }

    return {
      ok: Boolean(title && (descriptionText || Object.keys(info).length)),
      url: href,
      ilanNo,
      title,
      price,
      info,
      fields,
      damage,
      descriptionText,
      sentences,
      sentencesTruncated: truncated,
      diagnostics,
      parsedAt: new Date().toISOString(),
    };
  }

  root.IlanParser = { parseListing, splitSentences, findDescriptionEl, damageCat, SELECTORS };
})(typeof globalThis !== "undefined" ? globalThis : window);
