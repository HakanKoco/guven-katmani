// Emsal ilanlar: son okunan Sahibinden araması + Jev'in başlık okumaları.
// Arama yalnızca satıcının aracıyla aynı marka ve seriye aitse emsal sayılır.
// Satıcı sekmesi ve taslak ilan simülatörü aynı kaynağı kullanır.
import { searchFit, vehicleOf } from "./web/seller/emsal.js";
import { readTitle } from "../background/classify.js";
import { getTitleCache, titleKey } from "./storage.js";

export async function loadCompetitors(draft) {
  const { lastSearch } = await chrome.storage.local.get("lastSearch");
  if (!lastSearch?.rows?.length) return { search: null, rows: [], fit: null, read: 0 };
  const fit = searchFit(lastSearch, vehicleOf(draft));
  if (!fit) return { search: lastSearch, rows: [], fit: null, read: 0 };
  const cache = await getTitleCache();
  const rows = lastSearch.rows.map((r) => {
    const a = cache[titleKey(r)]?.answers;
    const t = a ? readTitle(a) : null;
    return t ? { ...r, t: { hasar: t.hasar, tramer: t.tramer } } : r;
  });
  return { search: lastSearch, rows, fit, read: rows.filter((r) => r.t).length };
}
