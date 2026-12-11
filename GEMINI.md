# PROJE SPESİFİKASYONU: ASCII Motion Studio (Web Platformu)

## 1. Proje Özeti ve Kapsam
Kullanıcıların cihazlarından fotoğraf (PNG, JPG, WebP) veya video (MP4, WebM, MOV) yükleyerek bunları yüksek estetikli, post-processing efektli (Bayer dithering, renk paleti kuantizasyonu, soft haze ve additive bloom) ASCII sanatına dönüştürebildiği ve dışa aktarabildiği istemci taraflı (client-side) bir web uygulaması.

### Faz Planlaması
- **Faz 1 (MVP):** Fotoğraf ve video yükleme, WebGL2 tabanlı gerçek zamanlı önizleme, özelleştirilebilir kontrol paneli, hazır stil presetleri, yüksek kaliteli PNG ve ses korumalı MP4/WebM dışa aktarma.
- **Faz 2 (Sonraki Aşama):** WebRTC (`getUserMedia`) üzerinden gerçek zamanlı kamera/webcam ASCII dönüştürme modu.

---

## 2. Teknoloji Yığını (Tech Stack)
- **Framework:** Next.js (App Router) veya Vite + React + TypeScript
- **Stil & UI:** Tailwind CSS + Lucide Icons (Karanlık mod / stüdyo arayüzü odaklı)
- **Görüntü İşleme Motoru:** Özel **WebGL2 Fragment Shader Pipeline** (60 FPS donanım hızlandırmalı)
- **Video İşleme ve Dışa Aktarma:** 
  - Önizleme için gizli `<video>` elementi + `requestVideoFrameCallback`
  - Çıktı (Export) için **WebCodecs API** (`VideoEncoder` + `mp4-muxer`) veya fallback olarak **`@ffmpeg/ffmpeg` (FFmpeg.wasm)** (orijinal ses kanalını koruyarak H.264 MP4 üretimi için).

---

## 3. Çekirdek Görsel İşleme Boru Hattı (5 Geçişli WebGL2 Pipeline)

Her video karesi veya fotoğraf şu 5 aşamadan geçirilerek işlenmelidir:

### Pass 1: Örnekleme ve Kenar Analizi (Grid & Sobel)
- Girdi görüntüsü hedef ızgara boyutuna (`cols × rows`, örn. `80×140`) alt örneklenir (downsample).
- Hücre başına algısal parlaklık hesaplanır: `lum = dot(rgb, vec3(0.2126, 0.7152, 0.0722))`.
- Opsiyonel **Sobel Kenar Modu** aktifse `3×3` yatay (`Gx`) ve dikey (`Gy`) gradyanlar hesaplanır; eşik değerini aşan kenarlarda gradyan açısına (`atan(Gy, Gx)`) göre yönlü karakterler (`|`, `-`, `/`, `\`) seçilir.

### Pass 2: Sıralı Bayer Titreşimi (Ordered Bayer Dithering)
- `4×4` veya `8×8` Bayer eşik matrisi kullanılarak parlaklık ve renk kanallarına kontrollü noktalama dokusu eklenir:
  `ditheredLum = clamp(lum + (bayerValue - 0.5) * uDitherStrength, 0.0, 1.0)`

### Pass 3: Karakter Atlası Eşleme (Bitmap Font Atlas Lookup)
- Önceden oluşturulmuş (veya dinamik Canvas ile üretilmiş) keskin monospace font dokusu (Font Atlas Texture) kullanılır.
- Seçilen karakter seti (örn. ` .:-=+*#%@`, ` ·:;+=xX$&#@` veya blok/braille setleri) içinden `ditheredLum` değerine karşılık gelen karakterin UV koordinatı örneklenir.

### Pass 4: Renk Modları ve Palet Kuantizasyonu
- **True Color Mode:** Hücrenin orijinal RGB rengi kontrast/doygunluk ayarıyla çarpılır.
- **Palette Quantization Mode:** Hücre rengi, aktif temadaki 4–8 renkli palet dizisindeki en yakın Öklid mesafeli renge yuvarlanır.
- **Monochrome / Duotone Mode:** Arka plan ve ön plan tek/çift renk olarak boyanır.

### Pass 5: Optik Post-Processing (Soft Haze + Multi-Scale Bloom)
- **Soft Haze (Yumuşak Pus):** Karakter ızgarasının altındaki renk katmanı düşük çözünürlükte bulanıklaştırılır ve düşük opaklıkla (`uHazeAlpha`, ~0.15–0.35) karakter aralarındaki siyah boşluklara harmanlanır.
- **Additive Bloom:** Parlaklığı `0.75` eşiğini aşan pikseller izole edilir, iki farklı yarıçapta (dar ve geniş Gaussian blur) bulanıklaştırılır ve `ADDITIVE` (`gl.BLEND` / `ONE, ONE`) modunda son görüntüye eklenir.

---

## 4. Kullanıcı Arayüzü (UI) ve Kontrol Parametreleri

### Hazır Stil Presetleri (Tek Tıkla Uygulanabilir)
1. **Bioluminescent Jellyfish:** Siyah arka plan, yüksek kontrast, neon mavi/camgöbeği/magenta palet, aktif Sobel kenar karakterleri, yüksek Bloom.
2. **Lakeside CRT Haze:** Sıkı ızgara (`100+` sütun), belirgin `8×8` Bayer dithering, doğal pastel/mevsimsel palet, yüksek Soft Haze.
3. **Classic Phosphor Terminal:** Saf siyah zemin, fosfor yeşili (`#00FF66`) veya kehribar (`#FFB000`), orta seviye bloom.
4. **High-Contrast Editorial:** Beyaz/krem kağıt zemin, koyu mürekkep karakterler, sıfır bloom, keskin tipografi.

### Kontrol Paneli (Sağ Sidebar)
- **Izgara Yoğunluğu (Grid Columns):** `40` – `180` arası slider (Mobil/Instagram okunaklılığı için `65–90` arası önerilen işaretçi).
- **Karakter Seti Seçici:** Standart ASCII, Detaylı Yoğunluk, Minimal Nokta/Artı, İkili (`01`), Özel Metin Girişi.
- **Dithering Şiddeti:** `0.0` – `1.0`
- **Kenar Vurgusu (Sobel Edge):** Açık/Kapalı + Eşik değeri
- **Renk Modu & Palet:** Orijinal Renk, Neon, Retro, Tek Renk + Kontrast & Doygunluk sliderları
- **Optik Efektler:** Bloom Yoğunluğu (`0.0` – `2.0`), Soft Haze (`0.0` – `1.0`), Arka Plan Rengi

---

## 5. Video Dışa Aktarma (Export) Kuralları
- **Çözünürlük Seçenekleri:** Orijinal Boyut, Instagram Reels (`1080×1920` - 9:16), Instagram Post (`1080×1350` - 4:5), Kare (`1080×1080`).
- **Sıkıştırma & Format:** Sosyal medya platformlarında yeniden sıkıştırma bozulmasını önlemek için `30 FPS`, `.MP4` (H.264), `5-8 Mbps` ortalama bit hızı, orijinal videonun ses kanalını (AAC) koruyarak birleştirme.
- **İlerleme Durumu:** Video render edilirken kare bazlı ilerleme çubuğu (`%` ve tahmini kalan süre) ve iptal butonu.

---

## 6. Klasör Yapısı
```text
src/
├── components/
│   ├── StudioCanvas.tsx      # WebGL2 kanvası ve oynatma kontrolleri
│   ├── ControlPanel.tsx      # Sağ taraftaki ayar sürgüleri ve presetler
│   ├── MediaUploader.tsx     # Sürükle-bırak fotoğraf/video yükleyici
│   └── ExportModal.tsx       # Çözünürlük, format ve render ilerleme penceresi
├── engine/
│   ├── WebGLAsciiEngine.ts   # WebGL2 context, framebuffer ve multi-pass yöneticisi
│   ├── FontAtlasGenerator.ts # Seçilen font ve karakter setinden dinamik doku üretici
│   ├── VideoExporter.ts      # Kare kare render + WebCodecs / FFmpeg.wasm muxer
│   └── presets.ts            # Hazır görsel tema tanımları
└── shaders/
    ├── ascii.frag            # Luminance, Bayer dithering, Sobel ve Font Atlas shader'ı
    ├── blur.frag             # Ayrılabilir (separable) Gaussian blur shader'ı
    └── composite.frag        # Soft Haze ve Additive Bloom birleştirme shader'ı