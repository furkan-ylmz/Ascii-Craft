<div align="center">

[English](#english) | [Türkçe](#türkçe)

</div>

---

<a name="english"></a>
# ASCII Motion Studio

![React](https://img.shields.io/badge/React-19-20232a?logo=react&logoColor=61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)
![WebGL2](https://img.shields.io/badge/WebGL2-GLSL%20300%20es-990000?logo=webgl&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-06b6d4?logo=tailwindcss&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)
![Export](https://img.shields.io/badge/Export-WebCodecs%20%7C%20FFmpeg.wasm-10b981)

ASCII Motion Studio is a browser-based creative tool that turns photos, videos, and live webcam feeds into ASCII art in real time. Everything runs locally on your device with **WebGL2**, so no files are ever uploaded to a server and every visual tweak updates smoothly at interactive frame rates.

You can start with one of the built-in style presets or customize the character set, grid density, color palette, dithering, edge lines, and optical glow effects to match the look you want. When your result is ready, you can export it directly as a sharp **PNG**, **MP4 (H.264)**, or **WebM** file up to **4K / 5K** resolution so individual characters stay crisp even when zoomed in.

---

## Preview

<p align="center">
  <img src="docs/aang.png" alt="ASCII Motion Studio — Bioluminescent Binary Style" width="100%" />
</p>
<p align="center">
  <em>Bioluminescent palette with Binary (01) charset — 180×100 grid, additive bloom, and 4-tab minimal studio inspector</em>
</p>

<p align="center">
  <img src="docs/ww.png" alt="ASCII Motion Studio — Photo Matrix Preset" width="100%" />
</p>
<p align="center">
  <em>Photo Matrix preset — True Color mode, 240×160 square cell grid, 8×8 Bayer dithering, and Sobel edge analysis</em>
</p>

---

## System Architecture & Core Components

The architecture consists of three primary subsystems:

1. **Multi-Source Media Ingestion & Webcam Pipeline (`useWebcam`, `media.ts`):**
   - Drag-and-drop and file picker support for images (`PNG`, `JPG`, `WebP`) and videos (`MP4`, `WebM`, `MOV`).
   - WebRTC `getUserMedia` live camera acquisition with multi-device selection, horizontal mirror toggle, and automatic stream cleanup.
   - Built-in animated WebGL2 calibration test scene (`testpattern.frag`) for instant real-time tuning without external media.

2. **5-Pass WebGL2 Rendering Engine & Font Atlas (`WebGLAsciiEngine`, `FontAtlasGenerator`):**
   - **Pass 1 — Grid Sampling & Sobel Edges:** `2×2` sub-cell downsampling, optional cell-space sharpening, perceptual luminance, and optional `3×3` Sobel gradient-angle glyph substitution (`|`, `-`, `/`, `\`).
   - **Pass 2 — Ordered Bayer Dithering:** Switchable `4×4` and `8×8` Bayer threshold matrices with adjustable dither strength.
   - **Pass 3 — Dynamic Font Atlas Lookup:** Runtime 2D-canvas glyph rasterization supporting Square (`1:1`), Compact, and Classic cell aspects across 8 built-in ramps plus custom character strings.
   - **Pass 4 — Color Modes & Grading:** True Color, Palette Quantization (up to 8 colors), Monochrome, and Duotone modes with cell fill, contrast, saturation, brightness, and luminance inversion.
   - **Pass 5 — Optical Post-Processing:** Low-resolution Soft Haze blur and two-scale (narrow + wide) Additive Bloom (`gl.ONE, gl.ONE`) compositing.

3. **High-Resolution Client-Side Export Engine (`MediaExporter`):**
   - Resolution-independent scaling up to **4K** (`3840 px` long edge) for **MP4 / WebM** and **5K / 16 MP** (`5120 px` long edge) for **PNG**.
   - Oversampled export font atlas (`64–144 px` per glyph) ensuring crisp character edges even when zooming into exported files.
   - Hardware-accelerated **WebCodecs API** encoding (`avc1` High/Main Profile up to Level 5.2 and `vp09` up to Level 5.1) via `mp4-muxer` / `webm-muxer`, with automatic **FFmpeg.wasm** fallback and AAC/Opus audio preservation.

---

## Technical Stack

- **Frontend & UI:** React 19, TypeScript 7 (Strict Mode), Tailwind CSS v4, Lucide Icons
- **Graphics & Shaders:** WebGL2, GLSL ES 3.00 (`quad.vert`, `ascii.frag`, `blur.frag`, `composite.frag`, `testpattern.frag`)
- **Media Encoding & Export:** WebCodecs API (`VideoEncoder` / `AudioEncoder`), `mp4-muxer`, `webm-muxer`, `@ffmpeg/ffmpeg` (`FFmpeg.wasm`)
- **Tooling & Build:** Vite 6, `tsc -b`

---

## Presets & Export Specifications

### Style Presets

| Preset | Color Mode | Key Characteristics |
| :--- | :--- | :--- |
| **Photo Matrix** | True Color | `140` cols, Square `1:1` cells, `8×8` Bayer, subtle Sobel edges |
| **Bioluminescent Jellyfish** | Palette | `110` cols, neon bioluminescent palette, Sobel edge glyphs, strong bloom |
| **Lakeside CRT Haze** | Palette | `160` cols, lakeside pastel palette, `8×8` Bayer, atmospheric haze |
| **Classic Phosphor Terminal** | Monochrome | `100` cols, classic CRT cells, `#00ff66` phosphor glow, zero dither |
| **High-Contrast Editorial** | Monochrome | `90` cols, `#141413` ink on `#f4f1ea` paper, clean print contrast |

### Export Quality Tiers

| Quality Tier | Supported Formats | Target Long Edge | Pixel Area Cap | Auto Video Bitrate |
| :--- | :--- | :--- | :--- | :--- |
| **Standard** | PNG, MP4, WebM | Source / Preset (`1080 px`) | Source / Preset | `8–18 Mbps` |
| **2K** | PNG, MP4, WebM | `2560 px` | `8.85 MP` (Video) | `12–28 Mbps` |
| **4K** | PNG, MP4, WebM | `3840 px` | `8.85 MP` (Video) | `30–38 Mbps` |
| **5K Max** | PNG | `5120 px` | `16.78 MP` (PNG) | — |

---

## Project Structure

```text
├── docs/                          # Showcase screenshots used in README
├── src/
│   ├── components/
│   │   ├── ui/
│   │   │   └── StudioControls.tsx # Custom slider, segmented control, toggle, and swatch primitives
│   │   ├── ControlPanel.tsx       # 4-tab studio inspector (Style, Grid, Color, Effects)
│   │   ├── ExportModal.tsx        # High-res export dialog with framing & sharpness preview
│   │   ├── MediaUploader.tsx      # Compact top-bar file upload and webcam trigger
│   │   └── StudioCanvas.tsx       # WebGL2 viewport, original media overlay, and transport bar
│   ├── engine/
│   │   ├── FontAtlasGenerator.ts  # Dynamic 2D canvas -> WebGL2 mipmapped font atlas generator
│   │   ├── MediaExporter.ts       # High-res PNG, WebCodecs MP4/WebM, and FFmpeg.wasm exporter
│   │   ├── WebGLAsciiEngine.ts    # 5-pass WebGL2 rendering pipeline
│   │   ├── presets.ts             # Built-in presets, charsets, palettes, and export resolutions
│   │   └── types.ts               # Core TypeScript domain types
│   ├── hooks/
│   │   ├── useRecipeHistory.ts    # Preset state and coalesced 40-step undo/redo history
│   │   └── useWebcam.ts           # WebRTC camera stream, device enumeration, and error handling
│   ├── shaders/
│   │   ├── quad.vert              # Fullscreen triangle vertex shader
│   │   ├── ascii.frag             # Sampling, Sobel, Bayer dithering, atlas lookup, color grading
│   │   ├── blur.frag              # Separable Gaussian blur & bloom threshold filter
│   │   ├── composite.frag         # Soft haze and additive bloom compositing
│   │   └── testpattern.frag       # Built-in animated WebGL2 calibration scene
│   ├── utils/
│   │   └── media.ts               # Media file validation, metadata loading, blob downloads
│   ├── App.tsx                    # Centered single-page studio shell and keyboard shortcuts
│   ├── index.css                  # Tailwind v4 theme tokens and custom slider/scrollbar styles
│   └── main.tsx                   # Application entry point
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Installation & Usage

```bash
git clone https://github.com/furkan-ylmz/Ascii-Studio.git
cd Ascii-Studio
npm install
npm run dev
```

---

<a name="türkçe"></a>
# ASCII Motion Studio

![React](https://img.shields.io/badge/React-19-20232a?logo=react&logoColor=61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)
![WebGL2](https://img.shields.io/badge/WebGL2-GLSL%20300%20es-990000?logo=webgl&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-06b6d4?logo=tailwindcss&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)
![Export](https://img.shields.io/badge/Export-WebCodecs%20%7C%20FFmpeg.wasm-10b981)

ASCII Motion Studio; fotoğrafları, videoları ve canlı kamera (`webcam`) akışlarını gerçek zamanlı olarak ASCII sanatına dönüştüren tarayıcı tabanlı bir araçtır. Tüm işlemler **WebGL2** ile doğrudan kendi cihazınızda çalışır; dosyalarınız hiçbir sunucuya yüklenmez ve yaptığınız her ayar ekranda anında akıcı şekilde güncellenir.

Hazır stillerden biriyle hızlıca başlayabilir ya da karakter seti, ızgara yoğunluğu, renk paleti, dithering, kenar çizgileri ve parlama efektlerini istediğiniz görünüme göre özelleştirebilirsiniz. Sonuç hazır olduğunda çalışmanızı **4K / 5K** çözünürlüğe kadar **PNG**, **MP4 (H.264)** veya **WebM** olarak dışa aktarabilir, yakınlaştırdığınızda bile karakterlerin net kalmasını sağlayabilirsiniz.

---

## Önizleme

<p align="center">
  <img src="docs/aang.png" alt="ASCII Motion Studio — Bioluminescent İkili Karakter Stili" width="100%" />
</p>
<p align="center">
  <em>Bioluminescent palet ve İkili (01) karakter seti — 180×100 ızgara, parlama (bloom) ve 4 sekmeli minimal stüdyo paneli</em>
</p>

<p align="center">
  <img src="docs/ww.png" alt="ASCII Motion Studio — Photo Matrix Stili" width="100%" />
</p>
<p align="center">
  <em>Photo Matrix stili — Orijinal renk modu, 240×160 kare hücre ızgarası, 8×8 Bayer dithering ve Sobel kenar analizi</em>
</p>

---

## Sistem Mimarisi ve Temel Bileşenler

Mimari üç temel alt sistemden oluşur:

1. **Çoklu Medya Alımı ve Kamera Hattı (`useWebcam`, `media.ts`):**
   - Fotoğraf (`PNG`, `JPG`, `WebP`) ve video (`MP4`, `WebM`, `MOV`) dosyaları için sürükle-bırak ve dosya seçici desteği.
   - Çoklu cihaz seçimi, yatay ayna modu ve otomatik akış temizliği sunan WebRTC `getUserMedia` canlı kamera bağlantısı.
   - Harici medya yüklemeden anlık ayar yapabilmek için dahili animasyonlu WebGL2 kalibrasyon sahnesi (`testpattern.frag`).

2. **5 Geçişli WebGL2 İşleme Motoru ve Font Atlası (`WebGLAsciiEngine`, `FontAtlasGenerator`):**
   - **Geçiş 1 — Izgara Örnekleme ve Sobel Kenarlar:** `2×2` alt-hücre örneklemesi, opsiyonel detay keskinleştirme, algısal parlaklık hesabı ve opsiyonel `3×3` Sobel gradyan açısına göre yönlü kenar karakteri (`|`, `-`, `/`, `\`) seçimi.
   - **Geçiş 2 — Sıralı Bayer Dithering:** Ayarlanabilir şiddetle `4×4` ve `8×8` Bayer eşik matrisleri.
   - **Geçiş 3 — Dinamik Font Atlası:** 8 hazır karakter dizisi ve özel metin girişi için Kare (`1:1`), Kompakt ve Klasik hücre oranlarında çalışma zamanında 2D canvas karakter dokusu üretimi.
   - **Geçiş 4 — Renk Modları ve Tonlama:** Orijinal Renk, Palet Kuantizasyonu (8 renge kadar), Tek Renk ve Çift Renk modları; hücre dolgusu, kontrast, doygunluk, parlaklık ve parlaklık ters çevirme kontrolleri.
   - **Geçiş 5 — Optik Post-Processing:** Düşük çözünürlüklü Soft Haze bulanıklaştırma ve dar/geniş yarıçaplı Additive Bloom (`gl.ONE, gl.ONE`) birleştirme.

3. **Yüksek Çözünürlüklü İstemci Taraflı Dışa Aktarma Motoru (`MediaExporter`):**
   - Girdi çözünürlüğünden bağımsız olarak **MP4 / WebM** için **4K** (`3840 px` uzun kenar), **PNG** için **5K / 16 MP** (`5120 px` uzun kenar) seviyesine kadar ölçekleme.
   - Dışa aktarılan dosyalar yakınlaştırıldığında bile karakterlerin keskin kalması için aşırı örneklemeli (`64–144 px`) dışa aktarma font atlası.
   - `mp4-muxer` / `webm-muxer` üzerinden donanım hızlandırmalı **WebCodecs API** kodlaması (`avc1` Level 5.2 ve `vp09` Level 5.1'e kadar), otomatik **FFmpeg.wasm** yedeği ve AAC/Opus ses kanalı koruma.

---

## Teknolojik Altyapı

- **Arayüz ve Ön Yüz:** React 19, TypeScript 7 (Strict Mode), Tailwind CSS v4, Lucide Icons
- **Grafik ve Gölgelendiriciler:** WebGL2, GLSL ES 3.00 (`quad.vert`, `ascii.frag`, `blur.frag`, `composite.frag`, `testpattern.frag`)
- **Medya Kodlama ve Dışa Aktarma:** WebCodecs API (`VideoEncoder` / `AudioEncoder`), `mp4-muxer`, `webm-muxer`, `@ffmpeg/ffmpeg` (`FFmpeg.wasm`)
- **Araçlar ve Derleme:** Vite 6, `tsc -b`

---

## Hazır Stiller ve Dışa Aktarma Özellikleri

### Hazır Stiller (Presetler)

| Stil | Renk Modu | Temel Özellikler |
| :--- | :--- | :--- |
| **Photo Matrix** | Orijinal | `140` sütun, Kare `1:1` hücre, `8×8` Bayer, hafif Sobel kenarlar |
| **Bioluminescent Jellyfish** | Palet | `110` sütun, neon bioluminescent palet, Sobel kenar karakterleri, güçlü bloom |
| **Lakeside CRT Haze** | Palet | `160` sütun, göl kenarı pastel paleti, `8×8` Bayer, atmosferik pus (haze) |
| **Classic Phosphor Terminal** | Tek Renk | `100` sütun, klasik CRT hücreleri, `#00ff66` fosfor parlaması, sıfır dither |
| **High-Contrast Editorial** | Tek Renk | `90` sütun, `#f4f1ea` kağıt üzerinde `#141413` mürekkep, yüksek baskı kontrastı |

### Dışa Aktarma Kalite Seviyeleri

| Kalite Seviyesi | Desteklenen Formatlar | Hedef Uzun Kenar | Piksel Alan Sınırı | Önerilen Video Bit Hızı |
| :--- | :--- | :--- | :--- | :--- |
| **Standart** | PNG, MP4, WebM | Kaynak / Preset (`1080 px`) | Kaynak / Preset | `8–18 Mbps` |
| **2K** | PNG, MP4, WebM | `2560 px` | `8.85 MP` (Video) | `12–28 Mbps` |
| **4K** | PNG, MP4, WebM | `3840 px` | `8.85 MP` (Video) | `30–38 Mbps` |
| **5K Maks** | PNG | `5120 px` | `16.78 MP` (PNG) | — |

---

## Proje Dizin Yapısı

```text
├── docs/                          # README önizlemelerinde kullanılan ekran görüntüleri
├── src/
│   ├── components/
│   │   ├── ui/
│   │   │   └── StudioControls.tsx # Özel slider, parçalı seçici, anahtar ve renk örneği bileşenleri
│   │   ├── ControlPanel.tsx       # 4 sekmeli kontrol paneli (Stil, Izgara, Renk, Efekt)
│   │   ├── ExportModal.tsx        # Kadraj ve netlik önizlemeli yüksek çözünürlüklü dışa aktarma penceresi
│   │   ├── MediaUploader.tsx      # Üst çubuk dosya yükleme ve kamera başlatma kontrolleri
│   │   └── StudioCanvas.tsx       # WebGL2 önizleme tuvali, orijinal görünüm katmanı ve alt çubuk
│   ├── engine/
│   │   ├── FontAtlasGenerator.ts  # Çalışma zamanında 2D canvas -> WebGL2 mipmap font atlası üretici
│   │   ├── MediaExporter.ts       # Yüksek çözünürlüklü PNG, WebCodecs MP4/WebM ve FFmpeg.wasm aktarıcı
│   │   ├── WebGLAsciiEngine.ts    # 5 geçişli WebGL2 görüntü işleme hattı
│   │   ├── presets.ts             # Hazır stiller, karakter setleri, paletler ve çözünürlükler
│   │   └── types.ts               # Temel TypeScript tip tanımları
│   ├── hooks/
│   │   ├── useRecipeHistory.ts    # Stil durumu ve 40 adımlı birleştirmeli geri/ileri alma geçmişi
│   │   └── useWebcam.ts           # WebRTC kamera akışı, cihaz listeleme ve hata yönetimi
│   ├── shaders/
│   │   ├── quad.vert              # Tam ekran üçgen vertex gölgelendiricisi
│   │   ├── ascii.frag             # Örnekleme, Sobel, Bayer dithering, atlas okuma ve renk tonlama
│   │   ├── blur.frag              # Ayrılabilir Gaussian bulanıklaştırma ve bloom eşik filtresi
│   │   ├── composite.frag         # Soft haze ve additive bloom birleştirme
│   │   └── testpattern.frag       # Dahili animasyonlu WebGL2 kalibrasyon sahnesi
│   ├── utils/
│   │   └── media.ts               # Medya doğrulama, meta veri okuma ve dosya indirme yardımcıları
│   ├── App.tsx                    # Merkezi tek sayfa stüdyo çerçevesi ve klavye kısayolları
│   ├── index.css                  # Tailwind v4 tema tanımları ve özel slider/kaydırma çubuğu stilleri
│   └── main.tsx                   # Uygulama giriş noktası
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Kurulum ve Kullanım

```bash
git clone https://github.com/furkan-ylmz/Ascii-Studio.git
cd Ascii-Studio
npm install
npm run dev
```
