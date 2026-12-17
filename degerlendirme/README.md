# KentBildir | Ege Atıcı · WP1 ve WP3

Bu ek paket 174e4e70a9cbb3dba09e450796b02da549422d48 sürümüyle sınandı. ZIP içindeki degerlendirme klasörünü sunucu.js yanına, testler/degerlendirme.test.js dosyasını mevcut testler klasörüne ekleyin. Mevcut testler klasörünü silmeyin. Komutları proje kökünde Node.js 24 ile çalıştırın. npm start gerekmez.

## 1. Bağımsız etiketleme

İki ekip üyesi yalnızca hakem.html dosyasını ayrı ayrı tarayıcıda açıp 30 seçimi tamamlar. Her biri JSON indir düğmesine basar. Sayfayı kapatınca seçimler silinir. İki dosyayı degerlendirme/hakem1.json ve degerlendirme/hakem2.json olarak kaydedin. Veriler değişirse node degerlendirme/hakem-olustur.js ile formu yenileyip etiketlemeyi tekrarlayın. Tüm koordinatlar karşılaştırmayı sabit tutmak için aynı sentetik Adana konumudur.

## 2. Yerel çalışma ve uzlaşma

    npm test
    node degerlendirme/degerlendir.js yerel

Paketin sonuclar klasöründe ilk çevrimdışı çalışmanın kayıtları var. Her mod aynı adlı sonuçlarını yeniler. tahminler.json son tamamlanan yerel veya canlı seriyi içerir. Önceki çalışmayı saklamak için sonuclar klasörünü kopyalayın. Hakem dosyaları sonradan eklenirse veya uyuşmazlık çözülürse şu komutu kullanın.

    node degerlendirme/degerlendir.js rapor

uyusmazliklar.json oluşursa uzlasma.json adıyla kopyalayın. Yalnızca farklı karar verilen ID’lerin boş değerlerini birlikte belirlenen Rutin, Orta veya Yüksek ile doldurun. Ardından rapor komutunu yineleyin. Bu komut API çağrısı yapmaz. Uzlaşma tamamlanmadan eski rapor dosyalarını kullanmayın.

## 3. Canlı kanıt

Mac terminalinde mevcut .env dosyasını koruyarak başlayın.

    test -f .env || cp ornek-ayarlar.env .env

.env içinde yalnızca OPENAI_API_KEY veya GEMINI_API_KEY alanlarından birini doldurun. Diğer anahtarı ve kullanılmayan sağlayıcının modelini boş bırakın. Gerekirse OPENAI_MODEL veya GEMINI_MODEL seçin. Anahtarı sohbet, Git ve ekran görüntülerinden uzak tutun. İstekler kota veya ücret tüketebilir.

    node --env-file=.env degerlendirme/degerlendir.js deneme

Bu isteğe bağlı tek canlı çağrı aynı başvuruyu anahtarsız da gönderir. sonuclar/wp1-deneme.json içinde online.source LLM olmalı. Yerel kaynağa dönüş olursa anahtarı, model erişimini ve kotayı kontrol edin.

    node --env-file=.env degerlendirme/degerlendir.js canli

Bu komut WP1 için bir canlı çağrı ve başarılı olursa WP3 için 30 çağrı yapar. İstekler arasında varsayılan 2000 ms bekler. Kota gerektirirse .env içine örneğin WP3_DELAY_MS=6500 ekleyin. WP1 iki ayrı geçici SQLite veritabanında POST /api/reports yapar ve kayıtları takip koduyla okur. Projenin kaydettiği model adı yapılandırılan modeldir. WP3 aynı girdiler için doğrudan projenin prioritize fonksiyonunu kullanır.

## 4. Rapor kanıtları

- sonuclar/wp1-canli.json aynı girdinin anahtarlı ve anahtarsız kayıtlarını içerir.
- sonuclar/canli.json her başvurunun iki sonucunu ve gerçek kaynaklarını içerir. llm alanı çağrı denemesidir. Yalnızca source değeri LLM ise model tahminidir.
- sonuclar/rapor.md hakemler tamamlanınca oluşur. sonuclar/etiketli.json ile birlikte kontrol edin. Kaynak kapsamı 30/30 altında ise sonuç kısmidir. Tam karşılaştırma için erişim sorununu giderip canlı seriyi yenileyin.
- Recall = doğru yüksek / gerçek yüksek. Precision = doğru yüksek / yüksek tahmini. Payda sıfırken oran tanımsızdır. Kısmi sonuçta iki yöntemi ortak örneklerde karşılaştırın.
