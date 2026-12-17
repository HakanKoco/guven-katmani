// Doğruluk ölçümü: eklentiden indirilen ve "senin_kararin" sütunu doldurulan tabloyu okur,
// eklentinin kararlarını kullanıcının kararlarıyla karşılaştırır.
// Kullanım: node scripts/olcum.mjs guven-katmani-olcum.csv [--cikti rapor.md]
import fs from "node:fs";

/** ";" ya da "," ayraçlı CSV (tırnaklı hücreler dahil); ayraç başlık satırından anlaşılır */
export function csvOku(metin) {
  const t = metin.replace(/^\uFEFF/, "");
  const ilkSatir = t.slice(0, t.search(/\r?\n/) >>> 0 || t.length);
  const ayrac = (ilkSatir.match(/;/g) || []).length >= (ilkSatir.match(/,/g) || []).length ? ";" : ",";
  const satirlar = [];
  let satir = [];
  let hucre = "";
  let tirnak = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (tirnak) {
      if (c === '"' && t[i + 1] === '"') { hucre += '"'; i++; }
      else if (c === '"') tirnak = false;
      else hucre += c;
    } else if (c === '"') tirnak = true;
    else if (c === ayrac) { satir.push(hucre); hucre = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      satir.push(hucre); hucre = "";
      if (satir.some((x) => x.trim())) satirlar.push(satir);
      satir = [];
    } else hucre += c;
  }
  if (hucre || satir.length) { satir.push(hucre); if (satir.some((x) => x.trim())) satirlar.push(satir); }
  const [bas, ...govde] = satirlar;
  const anahtar = bas.map((x) => x.trim().toLocaleLowerCase("tr"));
  return govde.map((s) => Object.fromEntries(anahtar.map((k, i) => [k, (s[i] ?? "").trim()])));
}

/** Kullanıcının yazdığı kararı üç sınıftan birine çevirir; boşsa null (etiketlenmemiş) */
export function kararOku(v) {
  const s = String(v || "").toLocaleLowerCase("tr").replace(/\s+/g, " ").trim();
  if (!s) return null;
  if (/^(emin|bilm|\?|belirsiz|kararsız)/.test(s)) return "belirsiz";
  if (/tutars[ıi]z|^ts$|^x$|^hayır$|^riskli/.test(s)) return "tutarsiz";
  if (/tutarl[ıi]|^t$|^ok$|^evet$|^temiz/.test(s)) return "tutarli";
  return "tanimsiz";
}

/** Eklentinin kararı: "katı" okumada yalnızca riskli, "geniş" okumada dikkat ve riskli tutarsız sayılır */
const eklentiKarari = (sonuc, okuma) => (sonuc === "riskli" || (okuma === "genis" && sonuc === "dikkat") ? "tutarsiz" : "tutarli");

/** Wilson %95 güven aralığı (küçük örneklemde yüzdeyi tek başına vermemek için) */
function wilson(k, n) {
  if (!n) return [0, 0];
  const z = 1.96;
  const p = k / n;
  const m = (p + (z * z) / (2 * n)) / (1 + (z * z) / n);
  const e = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n);
  return [Math.max(0, m - e), Math.min(1, m + e)];
}

export function olc(satirlar) {
  const etiketli = satirlar.map((r) => ({ ...r, karar: kararOku(r.senin_kararin) })).filter((r) => r.karar);
  const tanimsiz = etiketli.filter((r) => r.karar === "tanimsiz");
  const belirsiz = etiketli.filter((r) => r.karar === "belirsiz");
  const kesin = etiketli.filter((r) => r.karar === "tutarli" || r.karar === "tutarsiz");
  const okumalar = {};
  for (const okuma of ["kati", "genis"]) {
    const m = { dp: 0, yp: 0, yn: 0, dn: 0 }; // tutarsız = pozitif
    const ayrilan = [];
    for (const r of kesin) {
      const e = eklentiKarari(r.eklenti_sonucu, okuma);
      if (e === "tutarsiz" && r.karar === "tutarsiz") m.dp++;
      else if (e === "tutarsiz") { m.yp++; ayrilan.push(r); }
      else if (r.karar === "tutarsiz") { m.yn++; ayrilan.push(r); }
      else m.dn++;
    }
    const n = kesin.length;
    const dogru = m.dp + m.dn;
    const kesinlik = m.dp + m.yp ? m.dp / (m.dp + m.yp) : null;
    const duyarlilik = m.dp + m.yn ? m.dp / (m.dp + m.yn) : null;
    const f1 = kesinlik && duyarlilik ? (2 * kesinlik * duyarlilik) / (kesinlik + duyarlilik) : null;
    okumalar[okuma] = { matris: m, n, dogruluk: n ? dogru / n : null, aralik: wilson(dogru, n), kesinlik, duyarlilik, f1, ayrilan };
  }
  return { toplam: satirlar.length, etiketli: etiketli.length, kesin: kesin.length, belirsiz: belirsiz.length, tanimsiz: tanimsiz.map((r) => r.ilan_no), okumalar };
}

const yuz = (v) => (v == null ? "hesaplanamadı" : `%${(v * 100).toFixed(0)}`);
export function rapor(s) {
  const satir = [];
  satir.push("# Güven Katmanı doğruluk ölçümü", "");
  satir.push(`Tablodaki ilan: ${s.toplam}. Etiketlenen: ${s.etiketli}. Karşılaştırmaya giren (tutarlı/tutarsız): ${s.kesin}. "Emin değilim": ${s.belirsiz}.`);
  if (s.tanimsiz.length) satir.push(`Anlaşılamayan karar yazılan ilanlar (tutarlı, tutarsız ya da emin değilim yazılmalı): ${s.tanimsiz.join(", ")}.`);
  if (s.kesin < 30) satir.push("", `> Not: ${s.kesin} ilan küçük bir örneklem. Yüzdelerin yanındaki güven aralığı bu belirsizliği gösteriyor.`);
  for (const [okuma, ad, aciklama] of [["kati", "Katı okuma", "yalnızca \"Ciddi tutarsızlık var\" (riskli) sonucu tutarsız sayılır"], ["genis", "Geniş okuma", "\"Satıcıya sorulacak noktalar var\" (dikkat) sonucu da tutarsız sayılır"]]) {
    const o = s.okumalar[okuma];
    satir.push("", `## ${ad}`, "", `${aciklama}.`, "");
    satir.push(`- Doğruluk: ${yuz(o.dogruluk)} (%95 güven aralığı ${yuz(o.aralik[0])}–${yuz(o.aralik[1])}, ${o.n} ilan)`);
    satir.push(`- Kesinlik (eklenti "tutarsız" dediğinde haklı olma oranı): ${yuz(o.kesinlik)}`);
    satir.push(`- Duyarlılık (gerçek tutarsızlıkların yakalanma oranı): ${yuz(o.duyarlilik)}`);
    satir.push(`- F1: ${o.f1 == null ? "hesaplanamadı" : o.f1.toFixed(2)}`, "");
    satir.push("| | Sen: tutarsız | Sen: tutarlı |", "|---|---|---|");
    satir.push(`| Eklenti: tutarsız | ${o.matris.dp} | ${o.matris.yp} |`, `| Eklenti: tutarlı | ${o.matris.yn} | ${o.matris.dn} |`);
    if (o.ayrilan.length) {
      satir.push("", "Ayrıştığınız ilanlar:", "", "| İlan no | Başlık | Eklenti | Sen | Neden | Eklentinin bulguları |", "|---|---|---|---|---|---|");
      for (const r of o.ayrilan) satir.push(`| ${r.ilan_no} | ${(r.baslik || "").replace(/\|/g, "/")} | ${r.eklenti_sonucu} | ${r.karar === "tutarsiz" ? "tutarsız" : "tutarlı"} | ${(r.neden || "").replace(/\|/g, "/")} | ${(r.bulgular || "").replace(/\|/g, "/")} |`);
    }
  }
  return satir.join("\n") + "\n";
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dosya, ...kalan] = process.argv.slice(2);
  if (!dosya) {
    console.error("Kullanım: node scripts/olcum.mjs <doldurulmuş tablo.csv> [--cikti rapor.md]");
    process.exit(1);
  }
  const metin = rapor(olc(csvOku(fs.readFileSync(dosya, "utf8"))));
  const i = kalan.indexOf("--cikti");
  if (i >= 0 && kalan[i + 1]) { fs.writeFileSync(kalan[i + 1], metin); console.log(`Rapor yazıldı: ${kalan[i + 1]}`); }
  else process.stdout.write(metin);
}
