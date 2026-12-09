# KentBildir · Adana Şikâyet ve Öneri Sistemi

CEN317 Engineering Design · Proje 22 · Complaint/Suggestion System

Vatandaşların belediyeye **şikâyet ve öneri** iletip, **takip numarasıyla (`KB-...`)** durumlarını sorgulayabildiği Türkçe web platformu. Başvurular **etkileşimli Adana haritası (Leaflet + OpenStreetMap / Uydu / Sade katmanlar ve ilçe sınırları)** üzerinden coğrafi konum işaretlenerek eklenir, kategorilerine göre **6 belediye birimine otomatik yönlendirilir** ve **LLM API (OpenAI / Google Gemini)** veya **olumsuzlama duyarlı yerel kural** ile `0–100` arası öncelik skoru hesaplanarak personel kuyruğunda sıralanır.

---

## Proje Dosya Yapısı

```text
├── sunucu.js                       # Node.js 24 HTTP sunucusu, SQLite (data/kent.db) ve API uçları
├── basvuru-kurallari.js            # Kategori-departman eşlemesi, veri doğrulama ve LLM önceliklendirme
├── complaint_ordering.js           # Google Gemini entegrasyonu, toplu sıralama ve olumsuzlama duyarlı yerel kural
├── arayuz/
│   ├── ana-sayfa.html              # Vatandaş başvuru, takip ve personel paneli ekranları
│   ├── basvuru-ekranlari.js        # Gelişmiş Adana haritası, katmanlar, hızlı bölge seçimi ve API akışı
│   ├── sayfa-tasarimi.css          # Masaüstü ve mobil uyumlu tasarım
│   └── kutuphaneler/leaflet/       # Yerel Leaflet kütüphanesi
├── testler/
│   └── basvuru-sureci.test.js      # Otomatik Node.js test paketi
├── package.json                    # npm start ve npm test betikleri
└── ornek-ayarlar.env               # Ortam değişkenleri şablonu
```

---

## Yerel Kurulum ve Çalıştırma

Node.js 24 veya üzeri gerekir. Harici `npm install` bağımlılığı yoktur; Node.js'in yerleşik `node:http` ve `node:sqlite` modülleri kullanılır.

1. Ayar dosyasını oluşturun:
   ```powershell
   Copy-Item ornek-ayarlar.env .env
   ```
   *(İsteğe bağlı olarak `.env` içine `OPENAI_API_KEY` veya `GEMINI_API_KEY` ile `ADMIN_PASSWORD` ekleyebilirsiniz.)*
2. Testleri çalıştırın:
   ```bash
   npm test
   ```
3. Sunucuyu başlatın:
   ```bash
   npm start
   ```
4. Tarayıcıda açın: **[http://127.0.0.1:3000](http://127.0.0.1:3000)** (veya **[http://localhost:3000](http://localhost:3000)**)

---

## Öne Çıkan Özellikler

* **Gelişmiş Etkileşimli Adana Haritası:**
  * Gerçek **Sokak (OpenStreetMap)**, **Uydu (Esri)** ve **Sade (CARTO)** harita katmanları arasında tek tıkla geçiş.
  * Tıklanabilir **Seyhan, Çukurova, Yüreğir, Sarıçam** ilçe sınırları katmanı.
  * 16 Adana mahalle/bölgesine hızlı erişim, GPS ile **"Konumum"**, haritayı büyütme (`⤢ Büyüt`) ve manuel koordinat girişi desteği.
  * Tıklanan noktadan otomatik Adana ilçe/mahalle tespiti (çevrimdışı yakın bölge hesabı + çevrimiçi sokak adı zenginleştirme).
* **Personel Paneli Adana Başvuru Haritası:**
  * Başvuruları öncelik bandına göre renklendirilmiş (**Yüksek: Kırmızı**, **Orta: Turuncu**, **Rutin: Yeşil**) işaretçilerle harita üzerinde canlı görüntüler.
* **Olumsuzlama Duyarlı Önceliklendirme:**
  * Canlı API anahtarı varken **OpenAI** veya **Google Gemini** model adını, puanını ve Türkçe gerekçesini kaydeder (koordinat ve takip kodunu API'ye göndermez).
  * Çevrimdışı / yedek modda `"açık rögar yok"` gibi olumsuz cümlelerde yanlış alarm vermeyen yerel kural motoru çalışır.
