# Güven Katmanı: ikinci el araç ilanları için ince bir güven katmanı

> MYAZ381 Deneyim Mühendisliği · "Jev / System One Haftası" MVP'si
> Hakan · Sahibinden: *Güven Katmanı*

Güven Katmanı iki taraflı bir ürün:

- **Satıcılar için İlan Koçu (v0.7: eklentinin "Satıcı" sekmesi + taslak ilan simülasyonu + web sürümü):** Satıcı ilanını yayınlamadan önce bir alıcının gözüyle kontrol eder. Sahibinden'in ilan verme formunda, satıcı yazarken yan paneldeki **Satıcı** sekmesinde çalışır; aynı kontroller https://guven-katmani.vercel.app/koc adresinde eklentisiz de kullanılabilir. Uygulama başlık ile şemanın çelişip çelişmediğine, fotoğrafların yeterli olup olmadığına, fiyatın emsallerin neresinde durduğuna ve alıcının soracağı bilgilerin eksik olup olmadığına bakar. Satıcı ne yapması gerektiğini etkisine göre sıralı bir listede görür.
- **Alıcılar için tarayıcı eklentisi (v0.2'den beri):** Sahibinden arama listesindeki her ilanı alıcının kriterlerine göre yeşil, kırmızı ya da gri işaretler. Alıcı beğendiği ilanları "+" ile listesine ekler ve Hızlı karar moduyla eler.

4 Aralık dersindeki geri bildirim üzerine ürünün odağı satıcıya kaydı: *"Güven Katmanı alıcıları değil satıcıları hedeflemeli."* Para satıcı tarafından gelir. Ücretsiz alıcı eklentisi ise talebi yaratır: alıcı tutarsız ilanı kırmızı görür, satıcı da ilanının kırmızı görünmesini istemez. Ayrıntılar [İş modeli](#iş-modeli) bölümünde.

Kararları **Jev (TypeSafe, System One modeli)** veriyor. Jev metin yazmaz; her soruda önceden tanımlı **sabit bir aday havuzundan** birini seçer ve olasılığını söyler. Fotoğraflar için de görsel model aynı mantıkla kullanılıyor: serbest yorum değil, sabit seçenekli bir şema (açı, ışık, netlik…).

### Demo videosu (alıcı eklentisi, v0.2)
[![Güven Katmanı demo videosu](https://img.youtube.com/vi/ZKxwHpxJyxc/hqdefault.jpg)](https://youtu.be/ZKxwHpxJyxc)

**İzle:** https://youtu.be/ZKxwHpxJyxc

| Liste sayfası | Bu sayfa | Listem | Hızlı karar |
|---|---|---|---|
| ![](docs/ekran/1-liste-renkli.png) | ![](docs/ekran/2-panel-bu-sayfa.png) | ![](docs/ekran/4-panel-listem.png) | ![](docs/ekran/5-hizli-karar.png) |

> Ekran görüntüleri otomatik testlerdeki örnek sayfalardan alındı. Eklenti gerçek Sahibinden arama sonuçlarında da denendi; gerçek kullanım için demo videosuna bak.

---

## Satıcılar için: İlan Koçu

![İlan Koçu: form ve rapor](docs/ekran/web-koc-ust.png)

Satıcı aracın bilgilerini, ilan başlığını ve açıklamasını girer. Boya-değişen şemasını araç diyagramında parçalara tıklayarak işaretler (orijinal → lokal boyalı → boyalı → değişen). Ardından fotoğrafları ekler. "İlanımı kontrol et" deyince dört kontrol çalışır:

| Kontrol | Alıcının sorusu | Örnek bulgu ve düzeltme |
|---|---|---|
| **Tutarlılık** | Başlık, açıklama, şema ve ağır hasar kaydı birbirini tutuyor mu? | *"Hatasız" diyor ama şemada sol ön kapı boyalı.* → Dürüst ifade: "1 parça boyalı, 8.500 TL tramerli". |
| **Fotoğraf** | Kapak için doğru açı var mı? Işık ve netlik yeterli mi? Eksik açı var mı? | *Gösterge fotoğrafı yok; kapak karanlık.* → Önerilen kapak ve sıra; gün ışığında yeniden çek. |
| **Fiyat** | Fiyat aynı aramadaki emsallerin neresinde? | *Emsallerin %75'inden yüksek.* → Hızlı satış ve dengeli fiyat bantları, km gerekçesi. |
| **Başlık ve açıklama** | Alıcının telefonda soracağı bilgiler yazılı mı? | *Tramer ve ekspertiz bilgisi yok.* → Boşlukları doldurulacak hazır cümleler, önerilen başlık. |

Rapor şunları gösterir:
- 100 üzerinden bir ilan puanı (ağırlıklar: tutarlılık %30, fotoğraf %30, fiyat %20, metin %20)
- Etkisine göre sıralı yapılacaklar listesi
- **Liste çekiciliği sırası** tahmini (ör. "21 ilan arasında 20. → önerileri uygularsan 6.")
- Tutarsızlık kalmadıysa kopyalanabilir bir **Tutarlı ilan rozeti** metni

Dürüstlük ilkeleri:
- **Fotoğrafa filtre uygulanmaz, hasar gizletilmez.** Koç yalnızca yeniden çekmeyi, kapak seçmeyi ve sıralamayı önerir. İlanın yeşil görünmesinin tek yolu doğruyu net yazmaktır.
- **Model metin yazmaz.** Öneriler hazır şablonlardır; uydurma cümle üretilmez.
- **Sıra bir tahmindir.** Sahibinden'in sıralama algoritmasını bilmiyoruz. Tahmin, alıcının liste satırında gördüğü iki sinyale dayanır: başlığın netliği ve fiyatın emsallere göre yeri. Tutarsız bir ilan "hatasız" yazsa bile yüksek puan almaz, çünkü alıcı onu açınca eklenti kırmızı gösterir. Arayüz bunu açıkça yazar.
- **Fiyatlar ilan fiyatıdır**, gerçekleşen satış fiyatı değil. Arayüz bunu da açıkça yazar.

### Eklentide: Satıcı sekmesi (v0.5)
- Sahibinden'de yan paneli açıp **Satıcı** sekmesine geçince eklenti ilanını okur:
  - **İlan verme formunda** (`banaozel.sahibinden.com/ilan-ver/…`): satıcı yazarken başlığı, açıklamayı, fiyatı, km'yi, ağır hasar kaydını ve boya-değişen şemasını formdan okur; araç modeli ve yılı formun üstündeki araç bilgisinden gelir. Formda tramer alanı yok; satıcı açıklamaya yazdıysa yalnızca "tramer" geçen cümleden okunur. Henüz doldurulmamış alanlar panelde listelenir. Okuyucu (`extension/src/content/seller-form-parser.js`) Sahibinden'in gerçek form yapısıyla test edilir (`test/fixtures/ilan-ver-adim-2.html`, kişisel bilgiler çıkarılmış).
  - **Fotoğraflar:** Satıcı bilgisayardan fotoğraf eklediği anda (dosya seçme ya da sürükle-bırak) eklenti onları küçültüp yalnızca panele verir; Sahibinden'e bir şey yazılmaz.
  - **Yayındaki ilanında:** başlığı, açıklamayı, fiyatı ve km'yi ilan sayfasından alır.
- **Emsaller (v0.6):** Satıcı sekmesindeki **Benzer ilanları bul** düğmesi, formdaki kategori yolundan (marka / seri / model) ve model yılından (±1) Sahibinden araması kurar, örneğin `sahibinden.com/bmw-5-serisi-520i?a5_min=2020&a5_max=2022`. Arama satıcının tarayıcısında arka planda normal bir sekmede açılır; mevcut liste okuyucu sayfayı okur, Jev başlıkları okur, panel emsalleri kendisi alır. Fiyat konumu ve "bu aramadaki N ilan arasında kaçıncısın" tahmini bu emsallere göre hesaplanır.
  - Eklenti Sahibinden'e kendisi istek göndermez ve ilanları tek tek açmaz; rakip ilanlar liste satırındaki başlık ve fiyatla puanlanır. Satıcının kendi ilanı ise başlık, açıklama, şema ve fotoğraflarıyla tam puanlanır.
  - Son arama başka bir araca aitse (marka ve seri uyuşmuyorsa) emsal sayılmaz; panel bunu söyler ve doğru aramayı önerir. Web sürümü de "Benim ilanım" ile başka araca ait eski emsalleri kaldırır.
- **Kontroller:** İlan Koçu sunucusunda (Vercel) çalışır; Jev ve Gemini anahtarları orada durur, eklentiye anahtar girmek gerekmez. Rapor panelde gösterilir: puan, yapılacaklar, liste sırası tahmini, kopyalanabilir başlık ve açıklama cümleleri, fiyat bantları.
- **Değişiklik takibi:** İlan değişince rapor "eski" olarak işaretlenir ve tek tıkla yeniden kontrol edilir.

### Taslak ilan simülasyonu (v0.7)
"Bu aramaya bir ilan koysam nerede dururdu?" sorusunu yayınlamadan cevaplar.
- Sahibinden'de bir arama açıkken (örneğin BMW 4 Serisi 420d) yan panelin **Satıcı** sekmesinde **Taslak ilan oluştur** düğmesi çıkar. Düğme eklentinin kendi sayfasını açar (`extension/src/simulator/`).
- Sayfadaki alanlar Sahibinden'in ilan verme formuyla aynıdır: kategori (marka › seri › model › paket), yıl, ilan başlığı (64 karakter), açıklama, fiyat, km, renk, servis garantisi, ağır hasar kaydı, takas, plaka / uyruk, araç durumu, il / ilçe, 13 parçalık boya-değişen tablosu ("Aracımın boyanan ya da değişen parçası yok" dahil) ve fotoğraflar. Seçenek listeleri kaydedilmiş gerçek formdan alındı (`secenekler.js`).
- Taslak aramadaki tipik ilanla dolu gelir: kategori sayfanın kategori bağlantılarından (yoksa başlığından), paket satırların Model sütunundan, yıl ve renk en yaygın değerden, km ve fiyat o yılın ortancasından. Satıcı kendi aracına göre değiştirir; taslak tarayıcıda saklanır, Sahibinden'e gönderilmez.
- **Simüle et:** Jev taslağı Satıcı sekmesindeki gibi okur (tutarlılık, başlık ve açıklama, fotoğraflar). Taslak ve aramadaki ilanlar aynı ölçekte puanlanıp sıralanır; sayfa taslağın kaçıncı sırada durduğunu, önerileri uygularsa kaçıncıya çıkacağını ve sıralı yapılacaklar listesini gösterir.
- Bu sıra Güven Katmanı'nın alıcıya gösterdiği sıradır (başlığın netliği ve dürüstlüğü + fiyatın emsallere göre yeri). Sahibinden'in kendi "Gelişmiş sıralama"sı (doping, mağaza, ilan tarihi) dışarıdan bilinemez; sayfa bunu açıkça yazar.

### Eklentiden web sürümüne köprü
- **Bu sayfa** sekmesinde "Emsal olarak İlan Koçu'na gönder" düğmesi var. Satıcı kendi aracının aramasını açıp bu düğmeye basar; listedeki ilanlar (başlık okumalarıyla birlikte) İlan Koçu'na emsal olarak gider.
- **Bu ilan** sekmesinde "Benim ilanım: İlan Koçu'nda düzelt" düğmesi var. Yayındaki ilanın başlığı, açıklaması ve boya-değişen şeması forma gelir.
- Veri adresin `#` kısmında taşınır. Tarayıcı bu kısmı sunucuya göndermez; İlan Koçu sayfası veriyi yalnızca kullanıcının tarayıcısında okur ve adresten siler. Sahibinden'e yine hiçbir ek istek gönderilmez.

| Fiyatlandırma | İş modeli | Mobil |
|---|---|---|
| ![](docs/ekran/web-fiyatlandirma.png) | ![](docs/ekran/web-is-modeli.png) | ![](docs/ekran/web-koc-mobil.png) |

---

## İş modeli

Ayrıntılı sürüm web uygulamasında: `/is-modeli` ve `/fiyatlandirma` sayfaları.

- **Problem:** Alıcı satıcının beyanına güvenemiyor. Dürüst satıcı da ilanının neden ilgi görmediğini bilmiyor: fotoğraf mı kötü, fiyat mı yüksek, eksik bilgi mi var? Pazar büyük: 2025'te ikinci el otomobil pazarı 7,5 milyon adedi aştı ve her sıfır otomobile karşılık yaklaşık 7 ikinci el otomobil el değiştirdi.
- **Değer önerisi:** Satıcıya: *"İlanını yayınlamadan önce alıcının gözüyle kontrol et; dürüstçe düzelt, daha hızlı sat."* Alıcıya: *"Hangi ilanın tutarlı olduğunu açmadan gör."*
- **Segmentler:** bireysel satıcı (ilan başına öder), galeri (aylık paket), alıcı (ücretsiz, talebi yaratır). İleride ilan platformları ve ekspertiz firmaları (B2B lisans, ortaklık).
- **Gelir modeli (freemium + galeri paketi), önerilen fiyatlar:**

  | Ücretsiz | İlan paketi | Galeri | Galeri Pro |
  |---|---|---|---|
  | 0 TL | 149 TL / ilan, 30 gün | 1.490 TL / ay, 50 ilan | 3.490 TL / ay, 200 ilan, 5 kişi |
  | tutarlılık, fiyat özeti, 3 fotoğraf | tam koçluk, sıra tahmini, rozet, yeniden kontrol | toplu kontrol | toplu kontrol, ekip |

- **Satış kanıtı iadesi:** Aracı satılan satıcı satış belgesini yüklerse 20 TL iade alır. Bu hem sadakati artırır hem de hangi önerilerin gerçekten satışa yardım ettiğini öğreten veriyi sağlar.
- **Birim maliyet:** Metin kararları küçük, sabit seçenekli sorular. Jev'in girdisi milyon token başına 0,042 dolar, çıktısı ücretsiz; bir ilan kontrolü bu yüzden sentin çok altında. Fotoğraf analizi ilan başına birkaç kuruş (varsayım). Asıl giderler müşteri edinimi ve sabit altyapı.
- **Büyüme döngüsü:** alıcı eklentisi → satıcı kırmızı görünmek istemez → İlan Koçu ve rozet → rozetli ilanlar alıcıya güven verir → daha çok alıcı eklentiyi kurar.
- **Riskler:**
  - Platform benzer bir ürünü kendisi yapabilir. → Ürün platformdan bağımsız tasarlandı.
  - Kullanım koşulları. → Sahibinden'e ek istek gönderilmiyor.
  - Model yanılabilir. → Güveni düşük cevaplar bulgu sayılmıyor.
  - Rozet kötüye kullanılabilir. → Sonraki adım: doğrulanabilir rozet sayfası.
- **Yol haritası:**
  1. Ödeme ve hesap
  2. Doğrulanabilir rozet
  3. Galeri paneli
  4. Satıcının videosundan alıcı sorularını yanıtlama
  5. PriceQuest'in "amirale sor" fikriyle fiyat danışmanlığı

---

## Deneyime Katkısı Ne?

### 1. Sürtünme ve problem
**Alıcı tarafında** (v0.2): Bir model aranınca onlarca satır çıkıyor ve hepsi aynı görünüyor. Sürtünme üç anda yaşanıyor:
- **Hangi ilanı açacağına karar verirken (karar yorgunluğu):** Hick yasasına göre karar süresi seçenek sayısıyla artar.
- **Satıcının beyanına güvenip güvenmeyeceğine karar verirken:** Başlıkta "HATASIZ" yazıyor ama açıklamada lokal boya anlatılıyor.
- **Adayları karşılaştırırken (bağlam kaybı):** Kısa süreli bellek ancak birkaç öğe tutar (Cowan, ~4).

**Satıcı tarafında** (v0.3): Satıcı ilanını tek başına yazıyor ve sürtünme dört noktada yaşanıyor:
- **Belirsizlik:** Satıcı ilanının alıcıya nasıl göründüğünü bilmiyor. "Hatasız" yazmanın, şemada boyalı parça varken güveni bitirdiğinin farkında değil.
- **Sessiz ilan:** Kimse aramıyor, ama nedenini kimse söylemiyor.
- **Tekrar eden sorular:** Aynı sorular ("tramer ne kadar?", "ekspertize götürebilir miyim?") telefonda tek tek geliyor.
- **Fiyat:** Satıcı fiyatın emsallere göre nerede durduğunu görmüyor.

### 2. Aday havuzu ve refleks
Model hiçbir yerde serbest metin yazmıyor. Her soru sabit bir havuzdan seçiyor:

| Ne zaman (tetikleyici) | Soru | Sabit aday havuzu |
|---|---|---|
| **Liste sayfası açılınca**, her satır için | Başlık hasar hakkında ne diyor? | `temiz` · `boya` · `değişen` · `ağır hasar` · `belirtilmemiş` |
| | Başlık tramer hakkında ne diyor? | `tramersiz` · `tramerli` · `belirtilmemiş` |
| **Bir ilan açılınca** ya da **satıcı "kontrol et" deyince** | Satıcı ne iddia ediyor? (başlık / açıklama) | `hatasız` · `kazasız` · `değişensiz` · `iddia yok` |
| | Açıklamada anlatılan en ağır hasar? | `yok` · `lokal boya` · `boya` · `değişen` · `ağır hasar` |
| | Tramerden söz ediliyor mu? Açıklama kaçamak mı? | evet olasılığı (0–1) |
| **Satıcı "kontrol et" deyince** | Açıklamada şu bilgi var mı? (boya-değişen, tramer, bakım, ekspertiz, kullanım, lastik, muayene, donanım) | evet olasılığı (0–1), her bilgi için ayrı |
| | Başlık abartılı mı ("acil", "kaçmaz")? | evet olasılığı (0–1) |
| **Her fotoğraf yüklenince** | Açı | `ön çapraz` · `yan` · `arka çapraz` · `ön konsol` · `gösterge` · `koltuk` · `bagaj` · `motor` · `jant` · `hasar detayı` · `diğer` |
| | Işık · netlik · arka plan · temizlik · kadraj · plaka | ör. `iyi` · `orta` · `kötü` |

Son kararı her iki tarafta da **kod** veriyor. Kod, modelin okumasını şemayla, ağır hasar kaydıyla, emsal fiyatlarla ve (alıcıda) kullanıcının kriterleriyle karşılaştırır. Güveni eşiğin altında kalan cevaplar bulgu sayılmaz.

Refleksler:
- **Alıcı:** `İlgilenirim (→)` · `Geç (←)` · `Geri al (Z)`
- **Satıcı:** şemada bir parçaya tıklamak (durumlar arasında döner), önerilen başlığı ya da cümleleri tek tıkla kopyalamak

### 3. Deneyime katkı
**Alıcı (V1 → V2):** Renkli satırlar bilişsel yükü azaltıyor. Gerekçeli kırmızılar güveni artırıyor. "+" listesi bağlam kaybını bitiriyor (Tesler). Hızlı karar modu ve geri al ile karar hızlanıyor. Akış net bir kısa listeyle kapanıyor (Peak-End).

**Satıcı (V2 → V3):**
- **Belirsizlik yerine somut bir yapılacaklar listesi.** "İlanın kötü" yerine "1. Başlıktaki 'hatasız'ı kaldır (+9), 2. Gösterge fotoğrafı ekle (+3)…" deniyor. Her madde alıcının ne göreceğini söylüyor.
- **Dürüstlük ödüllendiriliyor.** Dürüst ifade şemadan otomatik üretiliyor ("1 parça boyalı, 8.500 TL tramerli"). Tutarsızlık kalmayınca rozet veriliyor. Satıcı "hasarı söylersem satamam" korkusu yerine "doğruyu yazınca daha üstte görünürüm" geri bildirimini alıyor.
- **İlerleme görünür.** "20. → 6." sıra tahmini ve önce/sonra puanı, düzeltmenin karşılığını gösteriyor (hedef gradyanı etkisi).
- **Telefon trafiği azalıyor.** Eksik bilgiler için hazır cümleler veriliyor; alıcının soracağı sorular ilanda cevaplanıyor.
- **Henüz ölçülmedi:** Rozetli ve rozetsiz ilanların favori ve mesaj sayısı, ilanın yayından satışa kadar geçen süre.

### 4. Yapay zekâ ve kaynak beyanı
- **Claude (Anthropic):** Eklentinin ve web uygulamasının kodu, testleri, örnek test sayfaları, iş modeli sayfası ve bu README'nin taslağı Claude ile sohbet içinde yazıldı. Pazar verileri web aramasıyla bulunup kaynaklarıyla `/is-modeli` sayfasına eklendi.
- **Jev (TypeSafe AI):** Çalışma anında metin kararlarını veren model. İstek biçimi TypeSafe'in System One API dokümanlarına göre kuruldu.
- **Gemini (Google):** Fotoğraf koçundaki görsel model (sabit seçenekli şema ile). Jev anahtarı yoksa metin kararları için yedek.
- **Benim kararlarım:**
  - Fikir ve platform: ders dağılımındaki Sahibinden Güven Katmanı.
  - Ek istek göndermeme kararı: Sahibinden'e ek istek atılmıyor, yalnızca açık sayfa okunuyor. Gerekçe: Sahibinden daha önce bir eklentiyi kullanım koşullarına aykırı bulup engelledi.
  - Kişisel liste ve hızlı karar modunu seçmek.
  - Jev'i (TypeSafe) seçip bakiye yüklemek ve eklentiyi gerçek bir BMW 320i ilanında denemek.
  - 4 Aralık dersindeki geri bildirimle ürünü satıcı tarafına yönlendirmek.
  - Satıcı tarafının biçimi: web uygulaması ve mevcut eklentiyle köprü.
  - Dört satıcı özelliği: tutarlılık ön kontrolü, fotoğraf koçu, fiyat konumu, başlık ve açıklama koçu.
  - Gelir modeli: freemium ve galeri paketi.
- **Kendi mühendislik yargımla değiştirdiklerim:**
  - İlk sürüm yalnızca tek bir ilan sayfasını inceliyordu. Görev tanımına göre kapsamı liste geneline (yeşil/kırmızı satırlar ve "+" listesi) taşıma kararını ben verdim.
  - Eklentinin listedeki ilanları arka planda tek tek açması seçeneğini, Sahibinden'in bot koruması ve kullanım koşulları riski nedeniyle reddettim. Yalnızca açık sayfayı okuyan tasarımı seçtim.
  - Kişisel listede yalnızca sıralı liste yerine "Hızlı karar" (← →) modunu istedim, çünkü ödevdeki "anlık refleks" fikrine uyuyor.
  - Ücretsiz alternatifler (yerel model, Gemini) yerine gerçek Jev'i kullanmak için TypeSafe hesabı açıp bakiye yükledim.
  - Eklentiyi gerçek bir BMW 320i ilanında denedim ve boya-değişen şemasının okunamadığını tespit ettim. Gerçek bir ilan sayfasını kaydedip yapısını çıkararak bunu v0.5.1'de düzelttim (bkz. Bilinen sınırlar).

---

## Kurulum

### Alıcı eklentisi
1. Kurulum paketini indir: [**release/guven-katmani-v0.7.0.zip**](https://github.com/HakanKoco/guven-katmani/raw/main/release/guven-katmani-v0.7.0.zip). Zip'i bir klasöre çıkar; `manifest.json` en üstte olmalı.
2. `chrome://extensions` → sağ üstte **Geliştirici modu** → **Paketlenmemiş öğe yükle** → `manifest.json` dosyasının bulunduğu klasörü seç.
3. Açılan **Ayarlar** sayfasında Jev sağlayıcısını seç ve API anahtarını gir. Önce **Bağlantıyı test et**, sonra **Kaydet**. İlan Koçu adresi varsayılan olarak `https://guven-katmani.vercel.app`; farklı bir adrese kurduysan burada değiştir.
   - TypeSafe: https://console.typesafe.ai/settings/keys
   - Alternatifler: OpenRouter (`typesafe/jev-1.13`) ya da LM Studio + OpenJev ile yerel model
4. Sahibinden'de bir araç ara. Satırlar renklenir. Araç çubuğundaki simgeye tıklayınca yan panel açılır.

### İlan Koçu (Vercel)
1. https://vercel.com → **Add New… → Project** → GitHub'dan `guven-katmani` deposunu içe aktar.
2. **Root Directory:** `web`. Framework: **Other**. Build komutu yok.
3. **Environment Variables** bölümüne şunları ekle:
   - `JEV_API_KEY` (TypeSafe konsolundan)
   - `GEMINI_API_KEY` (Google AI Studio'dan)

   Anahtarlar yalnızca sunucuda durur; tarayıcıya ya da eklentiye hiç gitmez. İsteğe bağlı ayarlar `web/.env.example` dosyasında.
4. **Deploy.** Proje adı `guven-katmani` olursa adres `https://guven-katmani.vercel.app` olur.
5. Notlar:
   - Vercel'in ücretsiz Hobby planı yalnızca kişisel ve ticari olmayan kullanım içindir. Ücret almaya başlamadan önce Pro plana geçmek gerekir.
   - Gemini'nin ücretsiz kotasında gönderilen içerik Google'ın ürünlerini geliştirmek için kullanılabilir. Gerçek kullanıcı fotoğrafları için faturalandırması açık bir proje kullanılmalı.

## Nasıl çalışır

```
ALICI (eklenti)
Liste sayfası ──list-parser.js──► satırlar ──► Jev (başlık başına 2 soru) ──► classify.js ──► yeşil / kırmızı / gri
İlan sayfası  ──parser.js──► başlık, açıklama, şema ──► Jev (7 soru) ──► compare.js ──► bulgular + puan
      │ "Emsal olarak gönder" / "Benim ilanım"  (veri adresin # kısmında)
      ▼
SATICI (web/, Vercel)
koc.html ──► /api/check        ─► compare.js (eklentiyle aynı motor) + satıcı düzeltmeleri
         ──► /api/text-coach   ─► eksik bilgi, başlık kontrolleri, hazır cümleler
         ──► /api/photo        ─► Gemini (sabit şema) ─► açı, kalite, kapak, sıra
         └─► tarayıcıda: fiyat konumu, liste çekiciliği sırası, ilan puanı, yapılacaklar
```

- **Aynı motor iki yerde.** `extension/src/background/` altındaki saf modüller `node scripts/sync-shared.mjs` ile `web/public/shared/ext/` klasörüne kopyalanır. Test, kopyaların güncel olduğunu denetler.
- **Sahibinden'e hiçbir ek istek gönderilmez.** Yalnızca kullanıcının zaten açtığı sayfa okunur.
- **Taslak ve emsaller** yalnızca satıcının tarayıcısında (localStorage) durur. Sunucu istekleri işler, kaydetmez. Basit bir istek sınırı (IP başına 10 dakikada belirli sayıda istek) uygulanır.

## Doğruluk ölçümü

Eklentinin kararlarının bir insanın kararıyla ne kadar örtüştüğünü ölçmek için:

1. Eklenti açıkken bir aramadan 30–50 ilanı tek tek aç; eklenti her birini inceler ve sonucu saklar.
2. Eklentinin **Ayarlar** sayfasında "Doğruluk ölçümü" bölümünden **İncelenen ilanları indir (CSV)** düğmesine bas. Tabloda ilan numarası, başlık, fiyat, eklentinin sonucu ve bulguları var; satıcı bilgisi yok.
3. Her satırın `senin_kararin` sütununa kendi kararını yaz: `tutarlı`, `tutarsız` ya da `emin değilim`. İstersen `neden` sütununa kısa bir not ekle. Excel ya da Google E-Tablolar ile açılabilir.
4. `node scripts/olcum.mjs doldurulmus.csv --cikti rapor.md` doğruluğu (%95 güven aralığıyla), kesinliği, duyarlılığı, karışıklık tablosunu ve ayrıştığınız ilanları yazar. İki okuma verilir: **katı** (yalnızca "Ciddi tutarsızlık var" tutarsız sayılır) ve **geniş** ("Satıcıya sorulacak noktalar var" da tutarsız sayılır).

## Bilinen sınırlar
- Liste rengi **yalnızca başlığa** dayanır; açıklamadaki tutarsızlık ancak ilan açılınca görülür. Bu, Sahibinden'e ek istek göndermeme kararının bedeli.
- Liste okuyucu gerçek Sahibinden arama sonuçlarında (tablo görünümü) denendi. Galeri görünümü desteklenmiyor.
- Yayındaki ilanın boya-değişen şeması Sahibinden'in Aralık 2026 sayfa yapısına göre okunur: araba çizimi (`.car-parts`) ve altındaki parça listesi (`.car-damage-info-list`). Yapı gerçek bir ilan sayfasından alındı (`test/fixtures/ilan-a8-sema.html`, satıcı bilgileri çıkarılmış). Şeması hiç doldurulmamış bir ilanın nasıl göründüğü henüz bir örnekle denenmedi.
- İlan Koçu'ndaki sıra tahmini Sahibinden'in sıralama algoritması değildir. Fiyat bantları ilan fiyatlarına dayanır.
- "Benzer ilanları bul" ve taslak ilan simülasyonu aramanın yalnızca açık sayfasını (çoğunlukla ilk 20–50 ilan) okur; sıra bu ilanlar arasındadır. Arama adresi Sahibinden'in kategori adreslerinden türetilir; yıl filtresi (`a5_min` / `a5_max`) gerçek sitede henüz denenmedi. Sahibinden tanımazsa filtreyi yok sayar, arama yine aynı modelde kalır. Adres sonuç vermezse panel aramayı satıcının elle açmasını önerir.
- Ödeme, kullanıcı hesabı ve ücretsiz kota henüz yok; demo sürümünde bütün özellikler açık.
- Satıcı sekmesi fotoğrafları yalnızca bilgisayardan eklendikleri anda görür: telefondan eklenen ya da sayfa yenilenmeden önce eklenmiş fotoğraflar sayılmaz, formdan silinen fotoğraf panelden düşmez.
- İlan verme formunda tramer alanı yok; tramer yalnızca açıklamada yazıyorsa okunur.
- Görsel model (Gemini) yoğun olduğunda yedek modele geçilir; ikisi de yoğunsa fotoğraf "Yeniden dene" olarak işaretlenir.
- Jev'in Türkçe kalibrasyonu ve fotoğraf modelinin doğruluğu henüz elle etiketlenmiş verilerle ölçülmedi; ölçüm araçları hazır (bkz. [Doğruluk ölçümü](#doğruluk-ölçümü)).

## Geliştirme
```bash
npm install && npx playwright install chromium
npm test         # bütün testler: birim, okuyucu, liste, satıcı motorları, API, eklenti e2e (köprü dahil), İlan Koçu e2e
npm run dev      # İlan Koçu: http://127.0.0.1:3000 (anahtarlar için web/.env.example'a bak)
npm run sync     # eklentideki motorları web/public/shared/ext/ klasörüne kopyalar
npm run mock     # sahte Jev: http://127.0.0.1:8787/v1/systemone
```
Testler gerçek anahtar gerektirmez: sahte bir Jev sunucusu (`test/mock-jev-server.mjs`) ve renklerden açı ile ışığı "okuyan" sahte bir Gemini sunucusu (`test/mock_gemini.py`, Python + Pillow) kullanılır.

```
extension/                     alıcı eklentisi (Manifest V3)
  src/content/                 liste ve ilan sayfası okuyucuları
  src/background/              Jev soruları, karşılaştırma motoru, sınıflandırma, service worker
  src/sidepanel/               Bu ilan · Bu sayfa · Listem · Hızlı karar (+ İlan Koçu düğmeleri)
  src/shared/bridge.js         eklenti → İlan Koçu veri köprüsü
web/                           İlan Koçu (Vercel kök dizini)
  api/                         check · text-coach · photo · health (sunucu fonksiyonları)
  lib/                         Jev ve Gemini istemcileri, istek doğrulama ve sınırı
  public/                      index · koc · fiyatlandirma · is-modeli sayfaları
  public/shared/seller/        satıcı motorları: tutarlılık, metin, fotoğraf, fiyat, sıra, rapor
  public/shared/ext/           eklenti motorlarının otomatik kopyası
scripts/sync-shared.mjs
test/                          testler, sahte Jev ve Gemini, örnek sayfalar ve fotoğraflar
```
