// Sekme durumu: chrome.storage.session (tarayıcı kapanınca silinir).
// Sonuç önbelleği: chrome.storage.local, ilan numarasıyla. İleride "gezindikçe biriktir ve sırala"
// (seçenek C) bu önbellekten beslenecek.

const MAX_RESULTS = 300;

export const tabKey = (tabId) => `tab:${tabId}`;

export async function getTabState(tabId) {
  const k = tabKey(tabId);
  return (await chrome.storage.session.get(k))[k] || null;
}

export async function setTabState(tabId, state) {
  await chrome.storage.session.set({ [tabKey(tabId)]: { ...state, updatedAt: Date.now() } });
}

export async function clearTabState(tabId) {
  await chrome.storage.session.remove(tabKey(tabId));
}

// İlan metni değişirse önbellek geçersiz olsun diye basit bir parmak izi.
export function fingerprint(listing) {
  const s = JSON.stringify([listing.title, listing.sentences, listing.damage, listing.fields?.agirHasar]);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

export async function getCachedResult(listing, maxAgeHours) {
  if (!listing.ilanNo) return null;
  const { results = {} } = await chrome.storage.local.get("results");
  const r = results[listing.ilanNo];
  if (!r || r.fingerprint !== fingerprint(listing)) return null;
  if (Date.now() - r.savedAt > maxAgeHours * 3600 * 1000) return null;
  return r;
}

export async function saveResult(listing, payload) {
  if (!listing.ilanNo) return;
  const { results = {} } = await chrome.storage.local.get("results");
  results[listing.ilanNo] = {
    ...payload,
    ilanNo: listing.ilanNo,
    title: listing.title,
    price: listing.price,
    url: listing.url,
    fingerprint: fingerprint(listing),
    savedAt: Date.now(),
  };
  const keys = Object.keys(results);
  if (keys.length > MAX_RESULTS) {
    keys
      .sort((a, b) => results[a].savedAt - results[b].savedAt)
      .slice(0, keys.length - MAX_RESULTS)
      .forEach((k) => delete results[k]);
  }
  await chrome.storage.local.set({ results });
}

// ---------------- Liste katmanı ----------------

// Ayrıntılı analiz sonucu (ilan açıldıysa) — liste renklendirmesi bunu kullanır.
export async function getDetailResults() {
  const { results = {} } = await chrome.storage.local.get("results");
  return results;
}

// Başlık sınıflandırma önbelleği: aynı başlık için Jev'e ikinci kez gidilmez.
const MAX_TITLES = 3000;
export const titleKey = (row) => `${row.ilanNo}:${fingerprint({ title: row.title, sentences: [], damage: null, fields: {} })}`;

export async function getTitleCache() {
  const { titleCache = {} } = await chrome.storage.local.get("titleCache");
  return titleCache;
}

export async function saveTitleAnswers(entries) {
  if (!entries.length) return;
  const { titleCache = {} } = await chrome.storage.local.get("titleCache");
  for (const [key, answers] of entries) titleCache[key] = { answers, savedAt: Date.now() };
  const keys = Object.keys(titleCache);
  if (keys.length > MAX_TITLES) {
    keys
      .sort((a, b) => titleCache[a].savedAt - titleCache[b].savedAt)
      .slice(0, keys.length - MAX_TITLES)
      .forEach((k) => delete titleCache[k]);
  }
  await chrome.storage.local.set({ titleCache });
}

// Kullanıcının kriterleri
export async function getCriteria(defaults) {
  const { criteria = {} } = await chrome.storage.local.get("criteria");
  return { ...defaults, ...criteria };
}

export async function saveCriteria(criteria) {
  await chrome.storage.local.set({ criteria });
}

// "+" ile oluşturulan kişisel liste: { ilanNo: { ...satır, addedAt, decision } }
export async function getMyList() {
  const { myList = {} } = await chrome.storage.local.get("myList");
  return myList;
}

export async function toggleMyList(row) {
  const myList = await getMyList();
  let inList;
  if (myList[row.ilanNo]) {
    delete myList[row.ilanNo];
    inList = false;
  } else {
    myList[row.ilanNo] = {
      ilanNo: row.ilanNo, title: row.title, url: row.url, price: row.price, year: row.year, km: row.km,
      thumb: row.thumb || null, location: row.location || null, peer: row.peer || null, addedAt: Date.now(), decision: null,
    };
    inList = true;
  }
  await chrome.storage.local.set({ myList });
  return inList;
}

export async function updateMyListItem(ilanNo, patch) {
  const myList = await getMyList();
  if (!myList[ilanNo]) return;
  myList[ilanNo] = { ...myList[ilanNo], ...patch };
  await chrome.storage.local.set({ myList });
}

export async function setMyList(myList) {
  await chrome.storage.local.set({ myList });
}
