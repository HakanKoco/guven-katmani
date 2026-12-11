// Sayfa Kurucu: hazır içerik örnekleri. Üç farklı türde site, böylece Jev'in içeriğe göre farklı bileşenler seçtiği görülebilir.
// Fiyatlar ve rakamlar örnektir; "Güven Katmanı" dışındaki iki işletme hayalidir.

export const PRESETS = {
  guven: {
    ad: "Güven Katmanı",
    icerik: {
      marka: "Güven Katmanı",
      renk: "#1f7a68",
      menu: [
        { etiket: "İlan Koçu", adres: "/koc" },
        { etiket: "Fiyatlandırma", adres: "/fiyatlandirma" },
        { etiket: "İş modeli", adres: "/is-modeli" },
        { etiket: "Eklenti", adres: "https://github.com/HakanKoco/guven-katmani" },
      ],
      dugme: { etiket: "İlanımı kontrol et", adres: "/koc" },
      giris: {
        baslik: "Arabanı dürüstçe, daha hızlı sat.",
        vurgu: "dürüstçe",
        metin: "İlan Koçu, ilanını yayınlamadan önce bir alıcının gözüyle okur: başlık ile boya-değişen şeması çelişiyor mu, fotoğraflar yeterli mi, fiyat emsallerin neresinde, alıcının soracağı bilgiler yazılı mı?",
        birincil: { etiket: "İlanımı kontrol et", adres: "/koc" },
        ikincil: { etiket: "Neye bakıyor?", adres: "#ozellikler" },
        gorsel: "/bilesen/ornek/ilan-kocu.jpg",
        gorsel_aciklama: "İlan Koçu raporu: ilan puanı ve yapılacaklar listesi",
      },
      ozellikler: {
        baslik: "Neye bakıyor?",
        metin: "Dört kontrol, alıcının ilanı açtığında aklına gelen dört soruya karşılık geliyor.",
        liste: [
          { baslik: "Tutarlılık", metin: "Başlıktaki 'hatasız' iddiası şemadaki boyalı parçayla ya da tramer kaydıyla çelişiyor mu? Çelişiyorsa dürüst ifadeyi önerir." },
          { baslik: "Fotoğraf", metin: "Ön çapraz, yan, arka, konsol ve gösterge açıları var mı; ışık ve netlik yeterli mi? Kapak fotoğrafını ve sırayı önerir." },
          { baslik: "Fiyat konumu", metin: "Aynı aramadaki emsal ilanlara göre fiyatın nerede durduğunu ve hızlı satış ile dengeli fiyat bantlarını gösterir." },
          { baslik: "Başlık ve açıklama", metin: "Tramer, ekspertiz, bakım gibi alıcının soracağı bilgiler eksikse boşlukları doldurulacak hazır cümleler verir." },
        ],
      },
      adimlar: {
        baslik: "Nasıl çalışır?",
        metin: "",
        liste: [
          { baslik: "İlanını aç", metin: "Sahibinden'de ilan verirken ya da yayındaki ilanını açınca eklentinin Satıcı sekmesine geç." },
          { baslik: "Kontrol et", metin: "Jev ilanını sabit seçeneklerden karar vererek okur; rapor birkaç saniyede gelir." },
          { baslik: "Düzelt ve yayınla", metin: "Yapılacakları etkisine göre sırayla uygula; tutarlıysa rozetini al." },
        ],
      },
      fiyatlar: {
        baslik: "Fiyatlandırma",
        metin: "Tutarlılık kontrolü herkese ücretsiz. Koçluğun tamamı ilan başına ya da galeriler için aylık.",
        liste: [
          { ad: "Ücretsiz", fiyat: "0 TL", donem: "", aciklama: "Bireysel satıcı için ilk kontrol.", ozellikler: ["Tutarlılık kontrolü", "Fiyat özeti", "3 fotoğraf"], dugme: { etiket: "Başla", adres: "/koc" } },
          { ad: "İlan paketi", fiyat: "149 TL", donem: "/ilan", aciklama: "Tek ilan için tam koçluk, 30 gün.", ozellikler: ["20 fotoğraf ve kapak seçimi", "Başlık ve açıklama şablonları", "Liste sırası tahmini", "Tutarlı ilan rozeti"], one_cikan: true, dugme: { etiket: "İlanımı kontrol et", adres: "/koc" } },
          { ad: "Galeri", fiyat: "1.490 TL", donem: "/ay", aciklama: "50 ilana kadar toplu kontrol.", ozellikler: ["Toplu kontrol", "İlan listesi", "Satış kanıtı indirimi"], dugme: { etiket: "İletişime geç", adres: "/fiyatlandirma" } },
          { ad: "Galeri Pro", fiyat: "3.490 TL", donem: "/ay", aciklama: "200 ilan ve 5 kişilik ekip.", ozellikler: ["Galeri paketindeki her şey", "Ekip hesabı", "Öncelikli destek"], dugme: { etiket: "İletişime geç", adres: "/fiyatlandirma" } },
        ],
      },
      sss: {
        baslik: "Sık sorulanlar",
        liste: [
          { soru: "Hasarı gizlememe yardım eder mi?", cevap: "Hayır. Fotoğraflara filtre uygulanmaz; koç yalnızca doğruyu net yazmanı ve yeniden çekmeyi önerir." },
          { soru: "Sahibinden'e ek istek gönderiyor mu?", cevap: "Hayır. Eklenti yalnızca senin açtığın sayfayı okur." },
          { soru: "Liste sırası tahmini kesin mi?", cevap: "Hayır, bir tahmindir: başlığın netliği ve fiyatın emsallere göre yerine dayanır." },
        ],
      },
      cagri: {
        baslik: "İlanını yayınlamadan önce bir kez kontrol et",
        metin: "Tutarlılık kontrolü ücretsiz; anahtar ya da hesap gerekmez.",
        birincil: { etiket: "İlanımı kontrol et", adres: "/koc" },
        ikincil: { etiket: "Eklentiyi kur", adres: "https://github.com/HakanKoco/guven-katmani" },
      },
      alt: {
        metin: "© 2026 Güven Katmanı · MYAZ381 Deneyim Mühendisliği",
        baglantilar: [
          { etiket: "İlan Koçu", adres: "/koc" },
          { etiket: "Fiyatlandırma", adres: "/fiyatlandirma" },
          { etiket: "İş modeli", adres: "/is-modeli" },
          { etiket: "Kaynak kod", adres: "https://github.com/HakanKoco/guven-katmani" },
        ],
      },
    },
  },

  kamp: {
    ad: "Kamp kiralama (hayali)",
    icerik: {
      marka: "Yayla Kamp",
      renk: "#b45309",
      menu: [
        { etiket: "Paketler", adres: "#ozellikler" },
        { etiket: "Nasıl kiralanır", adres: "#adimlar" },
        { etiket: "İletişim", adres: "#alt" },
      ],
      dugme: { etiket: "Rezervasyon", adres: "#alt" },
      giris: {
        baslik: "Çadırını taşıma, kampta bul",
        vurgu: "",
        metin: "Çadır, uyku tulumu ve ocak setini kamp alanına biz getiriyoruz. Sen sadece yola çık.",
        birincil: { etiket: "Rezervasyon yap", adres: "#alt" },
        gorsel: "https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&q=80&w=1160",
        gorsel_aciklama: "Ağaçların arasında kurulmuş kamp çadırları",
      },
      ozellikler: {
        baslik: "Kiralayabileceklerin",
        metin: "",
        liste: [
          { baslik: "İki kişilik çadır seti", metin: "Çadır, iki mat ve iki uyku tulumu. Kurulumu teslimatta birlikte yapıyoruz; ilk kez kamp yapacaklar için ideal." },
          { baslik: "Mutfak seti", metin: "Tüplü ocak, tencere ve tava takımı, dört kişilik çatal bıçak. Tüp dolu teslim edilir, boşunu geri alırız." },
          { baslik: "Aile paketi", metin: "Dört kişilik çadır, katlanır masa ve sandalyeler, kamp lambası. Hafta sonu için en çok tercih edilen paket." },
        ],
      },
      adimlar: {
        baslik: "Nasıl kiralanır?",
        liste: [
          { baslik: "Tarih ve alanı seç", metin: "Kamp alanını ve gecelerini yaz; uygunluğu aynı gün bildiririz." },
          { baslik: "Teslim alma", metin: "Malzemeler kamp alanında, istediğin saatte kurulmuş olarak seni bekler." },
          { baslik: "İade", metin: "Dönüş günü toplamayı biz yaparız; temizlik ücrete dahildir." },
        ],
      },
      sss: {
        baslik: "Merak edilenler",
        liste: [
          { soru: "Hangi kamp alanlarına geliyorsunuz?", cevap: "Bolu ve Düzce çevresindeki resmi kamp alanlarına." },
          { soru: "Yağmurda iptal edebilir miyim?", cevap: "Evet, 24 saat öncesine kadar ücretsiz." },
          { soru: "Depozito alıyor musunuz?", cevap: "Hayır, kimlik bilgisi yeterli." },
        ],
      },
      cagri: {
        baslik: "Bu hafta sonu için yer var",
        metin: "Rezervasyon için bize yaz; aynı gün dönüyoruz.",
        birincil: { etiket: "Rezervasyon yap", adres: "mailto:merhaba@yaylakamp.example" },
      },
      alt: {
        metin: "© 2026 Yayla Kamp (örnek işletme)",
        baglantilar: [
          { etiket: "Paketler", adres: "#ozellikler" },
          { etiket: "Sık sorulanlar", adres: "#sss" },
        ],
        adres: "Gölcük Tabiat Parkı yolu, Bolu",
        saatler: "Her gün 09:00–20:00",
        eposta: "merhaba@yaylakamp.example",
      },
    },
  },

  fatura: {
    ad: "Fatura uygulaması (hayali)",
    icerik: {
      marka: "Defterim",
      renk: "#4338ca",
      menu: [
        { etiket: "Özellikler", adres: "#ozellikler" },
        { etiket: "Fiyatlar", adres: "#fiyatlar" },
        { etiket: "SSS", adres: "#sss" },
        { etiket: "Blog", adres: "#" },
        { etiket: "Giriş yap", adres: "#" },
      ],
      dugme: { etiket: "Ücretsiz dene", adres: "#" },
      giris: {
        baslik: "Faturanı 30 saniyede kes",
        vurgu: "30 saniyede",
        metin: "Küçük işletmeler için e-fatura, tahsilat takibi ve gelir-gider defteri tek uygulamada.",
        birincil: { etiket: "Ücretsiz dene", adres: "#" },
        ikincil: { etiket: "Fiyatları gör", adres: "#fiyatlar" },
      },
      ozellikler: {
        baslik: "Her şey tek ekranda",
        metin: "",
        liste: [
          { baslik: "E-fatura", metin: "GİB onaylı, tek tıkla" },
          { baslik: "E-arşiv", metin: "Otomatik saklama" },
          { baslik: "Tahsilat", metin: "Vadesi gelenleri hatırlatır" },
          { baslik: "Banka eşleme", metin: "Hareketleri otomatik eşler" },
          { baslik: "Stok", metin: "Satışla birlikte düşer" },
          { baslik: "Raporlar", metin: "Aylık gelir-gider özeti" },
          { baslik: "Mobil", metin: "Telefondan fatura kes" },
          { baslik: "Muhasebeci erişimi", metin: "Tek bağlantıyla paylaş" },
        ],
      },
      rakamlar: {
        baslik: "Rakamlarla Defterim",
        metin: "Örnek rakamlar.",
        liste: [
          { deger: "4.200", etiket: "işletme" },
          { deger: "1,1 milyon", etiket: "kesilen fatura" },
          { deger: "%99,9", etiket: "çalışma süresi" },
          { deger: "2 dk", etiket: "ortalama destek yanıtı" },
        ],
      },
      fiyatlar: {
        baslik: "Fiyatlar",
        metin: "",
        liste: [
          { ad: "Başlangıç", fiyat: "199 TL", donem: "/ay", ozellikler: ["Ayda 50 fatura", "1 kullanıcı", "E-posta destek"], dugme: { etiket: "Başla", adres: "#" } },
          { ad: "İşletme", fiyat: "449 TL", donem: "/ay", ozellikler: ["Sınırsız fatura", "5 kullanıcı", "Banka eşleme", "Telefon destek"], one_cikan: true, dugme: { etiket: "Ücretsiz dene", adres: "#" } },
        ],
      },
      sss: {
        baslik: "Sık sorulanlar",
        liste: [
          { soru: "Deneme süresi var mı?", cevap: "Evet, 14 gün; kart bilgisi istemiyoruz." },
          { soru: "Mevcut faturalarımı aktarabilir miyim?", cevap: "Excel ya da başka programlardan dışa aktardığın dosyayı yükleyebilirsin." },
          { soru: "Muhasebecim erişebilir mi?", cevap: "Evet, salt okunur bir bağlantıyla." },
          { soru: "Verilerim nerede saklanıyor?", cevap: "Türkiye'deki veri merkezlerinde, şifreli olarak." },
          { soru: "İptal edersem ne olur?", cevap: "Verilerini 90 gün boyunca dışa aktarabilirsin." },
          { soru: "Fatura başına ücret var mı?", cevap: "Hayır, paket ücreti dışında ücret yok." },
        ],
      },
      cagri: {
        baslik: "İlk faturanı bugün kes",
        metin: "14 gün ücretsiz; kart bilgisi gerekmez.",
        birincil: { etiket: "Ücretsiz dene", adres: "#" },
        ikincil: { etiket: "Demo iste", adres: "#" },
      },
      alt: {
        metin: "© 2026 Defterim (örnek yazılım)",
        baglantilar: [
          { etiket: "Özellikler", adres: "#ozellikler" },
          { etiket: "Fiyatlar", adres: "#fiyatlar" },
          { etiket: "Blog", adres: "#" },
          { etiket: "Kariyer", adres: "#" },
          { etiket: "Gizlilik", adres: "#" },
          { etiket: "Koşullar", adres: "#" },
        ],
      },
    },
  },
};
