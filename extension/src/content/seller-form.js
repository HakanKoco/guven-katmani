// İlan verme formunda çalışır (banaozel.sahibinden.com/ilan-ver/...): satıcının forma yazdıklarını okuyup
// yan paneldeki "Satıcı" sekmesine gönderir. Sayfaya hiçbir şey yazmaz, Sahibinden'e ek istek göndermez.
// Fotoğraflar, satıcı bilgisayardan eklediği anda (dosya seçme ya da sürükle-bırak) küçültülüp yalnızca panele verilir.
(function () {
  "use strict";
  const MAX_FOTO = 20;
  const MAX_KENAR = 1280;
  const photos = []; // { id, name, dataUrl }
  let son = "";
  let zaman = null;

  const formda = () => /\/ilan-ver\//.test(location.pathname);

  function gonder(zorla) {
    if (!formda() || !globalThis.IlanFormu) return;
    const r = globalThis.IlanFormu.readForm(document, location.href);
    if (!r.ok) return;
    const anahtar = JSON.stringify([r.draft, photos.map((p) => p.id), r.diagnostics.empty, r.diagnostics.missing]);
    if (!zorla && anahtar === son) return;
    son = anahtar;
    chrome.runtime.sendMessage({ type: "SELLER_FORM", draft: r.draft, photos, diagnostics: r.diagnostics }).catch(() => {});
  }
  const birazSonra = () => { clearTimeout(zaman); zaman = setTimeout(gonder, 600); };

  async function kucult(file) {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, MAX_KENAR / Math.max(bmp.width, bmp.height));
    const c = new OffscreenCanvas(Math.max(1, Math.round(bmp.width * s)), Math.max(1, Math.round(bmp.height * s)));
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.82 });
    return new Promise((ok, hata) => {
      const fr = new FileReader();
      fr.onload = () => ok(fr.result);
      fr.onerror = hata;
      fr.readAsDataURL(blob);
    });
  }
  async function fotolariAl(files) {
    for (const f of [...(files || [])]) {
      if (!/^image\//.test(f.type) || photos.length >= MAX_FOTO) continue;
      const id = `${f.name}-${f.size}-${f.lastModified}`;
      if (photos.some((p) => p.id === id)) continue;
      try {
        photos.push({ id, name: f.name, dataUrl: await kucult(f) });
      } catch (_) { /* okunamayan dosya atlanır */ }
    }
    birazSonra();
  }

  // Dosyalar, sayfanın kendi işleyicisi alanı temizlemeden önce yakalanır (yakalama aşaması)
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t && t.matches && t.matches("input[type='file']") && /image/.test(t.accept || "")) fotolariAl(t.files);
    birazSonra();
  }, true);
  document.addEventListener("drop", (e) => {
    if (e.target && e.target.closest && e.target.closest("#photo-section")) fotolariAl(e.dataTransfer && e.dataTransfer.files);
  }, true);
  for (const ev of ["input", "click", "keyup"]) document.addEventListener(ev, birazSonra, true);
  // Form sayfa içinde (tek sayfalık uygulama) adım adım çizildiği için değişiklikler izlenir
  new MutationObserver(birazSonra).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg && msg.type === "SELLER_FORM_READ") { gonder(true); reply({ ok: true }); }
  });
  birazSonra();
})();
