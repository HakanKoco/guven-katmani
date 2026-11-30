# Güven Katmanı: Sahibinden için ince bir karar katmanı

> MYAZ381 Deneyim Mühendisliği · "Jev / System One Haftası" MVP'si
> Hakan · Sahibinden: *Güven Katmanı*

Sahibinden'de araç ararken **liste sayfasındaki her ilanı**, senin kriterlerine göre işaretleyen bir Chrome eklentisi:

- 🟢 **Yeşil:** temiz.
- 🔴 **Kırmızı:** hasar, tramer ya da tutarsızlık var.
- ⚪ **Gri:** başlıkta bilgi yok.

Beğendiğin ilanları **"+"** ile kişisel listene eklersin. Liste güvene göre sıralanır, **Hızlı karar** modunda da ← → tuşlarıyla tek tek elersin.

Kararları **Jev (TypeSafe, System One modeli)** veriyor. Jev metin yazmaz; her soruda önceden tanımlı **sabit bir aday havuzundan** birini seçer ve olasılığını söyler.

### 🎬 Demo videosu
[![Güven Katmanı demo videosu](https://img.youtube.com/vi/ZKxwHpxJyxc/hqdefault.jpg)](https://youtu.be/ZKxwHpxJyxc)

**İzle:** https://youtu.be/ZKxwHpxJyxc

| Liste sayfası | Bu sayfa | Listem | Hızlı karar |
|---|---|---|---|
| ![](docs/ekran/1-liste-renkli.png) | ![](docs/ekran/2-panel-bu-sayfa.png) | ![](docs/ekran/4-panel-listem.png) | ![](docs/ekran/5-hizli-karar.png) |

> Bu ekran görüntüleri otomatik testlerdeki örnek sayfadan alındı. Eklenti gerçek Sahibinden arama sonuçlarında da denendi ve çalışıyor. Gerçek kullanım için yukarıdaki [demo videosuna](https://youtu.be/ZKxwHpxJyxc) bak.

---

## Deneyime Katkısı Ne?

### 1. Sürtünme ve problem
Kullanıcı bir model aradığında (ör. "BMW 320i") karşısına onlarca satır çıkıyor ve hepsi aynı görünüyor. Sürtünme üç anda yaşanıyor:

- **Hangi ilanı açacağına karar verirken (karar yorgunluğu).** 50 satırın hepsi eşit aday. Hick yasasına göre karar süresi seçenek sayısıyla artar ve kullanıcı ilanları tek tek açmak zorunda kalır.
- **Satıcının beyanına güvenip güvenmeyeceğine karar verirken (güvensizlik).** Başlıkta "HATASIZ" yazıyor, ama açıklamada "sadece tamponda lokal boya var" deniyor ya da fiyat emsallerinin çok altında. Bu tutarsızlıkları fark etmek için başlığı, açıklamayı, boya-değişen şemasını ve fiyatı birlikte okumak gerekiyor.
- **Adayları karşılaştırırken (bağlam kaybı).** Açılan ilanlar sekmelerde kayboluyor. Hangisinin "kazasız ama tramerli" olduğu kullanıcının kısa süreli belleğine kalıyor. Kısa süreli bellek ancak birkaç öğe tutabiliyor (Cowan, ~4).

### 2. Aday havuzu ve refleks
Model hiçbir yerde serbest metin yazmıyor. Her soru sabit bir havuzdan seçiyor:

| Ne zaman (tetikleyici) | Soru | Sabit aday havuzu |
|---|---|---|
| **Liste sayfası açılınca**, her satır için | Başlık hasar hakkında ne diyor? | `temiz` · `boya` · `değişen` · `ağır hasar` · `belirtilmemiş` |
| | Başlık tramer hakkında ne diyor? | `tramersiz` · `tramerli` · `belirtilmemiş` |
| **Bir ilan açılınca** | Satıcı ne iddia ediyor? (başlık / açıklama) | `hatasız` · `kazasız` · `değişensiz` · `iddia yok` |
| | Açıklamada anlatılan en ağır hasar? | `yok` · `lokal boya` · `boya` · `değişen` · `ağır hasar` |
| | Tramerden söz ediliyor mu? Açıklama kaçamak mı? | evet olasılığı (0–1) |
| | Kanıt hangi cümlede? | `1. cümle` … `N. cümle` · `yok` |

Jev'in cevaplarından sonra son kararı **kod** veriyor, Jev'e "çelişiyor mu?" diye sorulmuyor:

- Kod, Jev'in okumasını boya-değişen şeması, "Ağır Hasar Kayıtlı" alanı, aynı sayfadaki emsal fiyatlar ve **kullanıcının kriterleri** (boya / değişen / tramer kabul ediyor muyum?) ile karşılaştırır.
- Sonuç üç renkten biridir: `yeşil` · `kırmızı` · `gri`.
- Güveni eşiğin altında kalan cevaplar bulgu sayılmaz, "belirsiz" olarak gösterilir.

Kullanıcının kendi refleksi de sabit bir havuzdan seçiyor: Hızlı karar modunda `İlgilenirim (→)` · `Geç (←)` · `Geri al (Z)`.

Sinyaller:
- Liste sayfasının yüklenmesi
- Bir ilanın açılması
- "+" tıklaması
- Kriter anahtarlarının değişmesi
- ← → tuşları

### 3. Deneyime katkı (V1 → V2)
- **Bilişsel yük azalıyor.** Liste açıldığı anda satırlar renkli, kırmızılar soluk. Göz doğrudan yeşillere gidiyor: renk, bilinçli okuma olmadan algılanan bir işaret. Fiilen karşılaştırılan aday sayısı düştüğü için Hick yasası lehe işliyor.
- **Güven artıyor.** "Hatasız diyor ama emsallerinden %21 ucuz" ya da "hatasız diyor ama açıklamada lokal boya var" gibi tek başına fark edilmesi zor tutarsızlıklar satırın üstünde görünüyor. Bir ilan açıldığında rengi açıklama ve şemaya göre kendiliğinden güncelleniyor. Her kırmızının gerekçesi rozetin üzerine gelince görünüyor, sistem kara kutu değil. Panelde de "Satıcıya sor" için hazır bir soru veriliyor.
- **Bağlam kaybı bitiyor.** "+" listesi neyi neden beğendiğini hatırlama yükünü kullanıcıdan alıp sisteme taşıyor (Tesler). Liste güvene göre kendini sıralıyor.
- **Karar hızlanıyor.** Hızlı karar modu aynı anda tek bir karar istiyor, ← → ile refleksle elenebiliyor. **Geri al** olduğu için hata korkusu olmadan hızlı gidiliyor.
- **Net bir kapanış var.** Akış "Kısa listen: 2 ilan, ekspertiz için ilk sıradakinden başla" ekranıyla bitiyor (Peak-End).
- **Henüz ölçülmedi:** Bir aramada açılan ilan sayısı ve ilk kısa listeye ulaşma süresi, katmanlı ve katmansız kullanımda karşılaştırılarak ölçülebilir.

### 4. Yapay zekâ ve kaynak beyanı
- **Claude (Anthropic):** Eklentinin kodu, testleri, örnek test sayfaları ve bu README'nin taslağı Claude ile sohbet içinde yazıldı.
- **Jev (TypeSafe AI):** Eklentinin çalışma anındaki sınıflandırma modeli. İstek biçimi TypeSafe'in System One API dokümanlarına göre kuruldu.
- **Benim kararlarım:**
  - Fikir ve platform: ders dağılımındaki Sahibinden Güven Katmanı.
  - Ek istek göndermeme kararı: Sahibinden'e ek istek atılmıyor, yalnızca açık sayfa okunuyor. Gerekçe: Sahibinden daha önce bir eklentiyi kullanım koşullarına aykırı bulup engelledi.
  - Kişisel liste ve hızlı karar modunu seçmek.
  - Jev'i (TypeSafe) seçip bakiye yüklemek ve eklentiyi gerçek bir BMW 320i ilanında denemek.
- **Kendi mühendislik yargımla değiştirdiklerim:**
  - İlk sürüm yalnızca tek bir ilan sayfasını inceliyordu. Görev tanımına göre kapsamı liste geneline (yeşil/kırmızı satırlar ve "+" listesi) taşıma kararını ben verdim.
  - Eklentinin listedeki ilanları arka planda tek tek açması seçeneğini, Sahibinden'in bot koruması ve kullanım koşulları riski nedeniyle reddettim. Yalnızca açık sayfayı okuyan tasarımı seçtim.
  - Kişisel listede yalnızca sıralı liste yerine "Hızlı karar" (← →) modunu istedim, çünkü ödevdeki "anlık refleks" fikrine uyuyor.
  - Ücretsiz alternatifler (yerel model, Gemini) yerine gerçek Jev'i kullanmak için TypeSafe hesabı açıp bakiye yükledim.
  - Eklentiyi gerçek bir BMW 320i ilanında denedim ve boya-değişen şemasının okunamadığını tespit ettim (bkz. Bilinen sınırlar).

---

## Kurulum

1. Kurulum paketini indir: [**release/guven-katmani-v0.2.0.zip**](https://github.com/HakanKoco/guven-katmani/raw/main/release/guven-katmani-v0.2.0.zip). Zip'i bir klasöre çıkar; `manifest.json` en üstte.
2. `chrome://extensions` → sağ üstte **Geliştirici modu** → **Paketlenmemiş öğe yükle** → `manifest.json` dosyasının bulunduğu klasörü seç.
3. Açılan **Ayarlar** sayfasında Jev sağlayıcısını seç ve API anahtarını gir. Önce **Bağlantıyı test et**, sonra **Kaydet**.
   - TypeSafe: https://console.typesafe.ai/settings/keys (girdi fiyatı milyon token başına 0,042 dolar, çıktı ücretsiz)
   - Alternatifler: OpenRouter (`typesafe/jev-1.13`) ya da LM Studio + OpenJev ile yerel model
4. Sahibinden'de bir araç ara. Satırlar renklenir. Araç çubuğundaki simgeye tıklayınca yan panel açılır.

## Nasıl çalışır

```
Liste sayfası ──list-parser.js──► satırlar (başlık, fiyat, yıl, km, ilan no)
      │                                     │  her başlık → Jev (2 soru, sabit havuz)
      │                                     ▼
      │        classify.js: başlık × kullanıcı kriterleri × emsal fiyat × (varsa) ilanın ayrıntılı analizi
      │                                     ▼
      ◄────────── yeşil / kırmızı / gri + gerekçe + "+" ──────────── service worker
İlan sayfası ──parser.js──► başlık, açıklama cümleleri, şema → Jev (7 soru) → compare.js → bulgular + puan
```

- **Sahibinden'e hiçbir ek istek gönderilmez.** Yalnızca kullanıcının zaten açtığı sayfa okunur. Metinler sadece seçilen Jev sağlayıcısına gider.
- **Önbellek:** Aynı başlık için Jev'e ikinci kez gidilmez, ilan sonuçları 24 saat saklanır.
- **Kriterler** (panelde "Kriterlerim"): boya / değişen / tramer kabul ediyor musun, kırmızılar soluklaştırılsın mı. Ağır hasar ve tutarsızlık her zaman kırmızıdır.
- **Gri neden var?** Başlıkta hasar bilgisi olmayan bir ilanı yeşil yapmak yanıltıcı olur, kırmızı yapmak da haksızlık. İlanı açınca ayrıntılı analiz yapılır ve rengi güncellenir.

## Bilinen sınırlar
- Liste rengi **yalnızca başlığa** dayanır, açıklamadaki tutarsızlık ancak ilan açılınca görülür. Bu, Sahibinden'e ek istek göndermeme kararının bedeli.
- Liste okuyucu gerçek Sahibinden arama sonuçlarında (tablo görünümü) denendi. Galeri görünümü desteklenmiyor. Sayfa yapısı değişirse `extension/src/content/list-parser.js` ve `parser.js` güncellenmeli.
- Boya-değişen şeması gerçek ilan sayfasında henüz okunamıyor. Seçici güncellemesi bekliyor.
- Jev'in Türkçe kalibrasyonu ölçülmedi. Fotoğraflar incelenmiyor.

## Geliştirme
```bash
npm install && npx playwright install chromium
npm test        # birim + okuyucu + liste + uçtan uca (sahte Jev sunucusuyla, gerçek Chromium'da)
npm run mock    # sahte Jev: http://127.0.0.1:8787/v1/systemone
```

```
extension/
  manifest.json
  src/content/list-parser.js   liste satırı okuyucu
  src/content/list.js          satırları boyar, "+" butonu
  src/content/parser.js        ilan sayfası okuyucu
  src/content/content.js       ilan sayfası, cümle vurgulama
  src/background/list-questions.js   başlık soruları (sabit havuz)
  src/background/classify.js   yeşil/kırmızı/gri kararı, puan, sıralama
  src/background/questions.js  ilan soruları
  src/background/compare.js    ilan içi tutarsızlık kuralları
  src/background/jev-client.js System One istemcisi
  src/background/service-worker.js
  src/sidepanel/               Bu ilan · Bu sayfa · Listem · Hızlı karar
test/                          testler, sahte Jev, örnek sayfalar
```
