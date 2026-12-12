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

A client-side **WebGL2** studio that transforms photos, videos, and live webcam feeds into stylized ASCII motion art in real time — featuring ordered Bayer dithering, Sobel edge detection, palette quantization, soft haze, and two-scale additive bloom, with high-quality PNG, MP4, and WebM export.

---

## Features

- **Multi-Source Input:** Drag-and-drop images (`PNG`, `JPG`, `WebP`), videos (`MP4`, `WebM`, `MOV`), live `getUserMedia` webcam with device selection & horizontal mirror, or the built-in animated WebGL2 test scene.
- **5-Pass WebGL2 Pipeline:**
  1. **Grid Sampling & Sobel Edges:** `2×2` sub-cell downsampling, optional cell-space detail sharpening, perceptual luminance, and optional `3×3` Sobel edge-angle character mapping (`|`, `-`, `/`, `\`).
  2. **Ordered Bayer Dithering:** Switchable `4×4` and `8×8` Bayer matrices with adjustable strength.
  3. **Dynamic Font Atlas:** Runtime glyph texture generation (`FontAtlasGenerator`) with Square (`1:1`), Compact, and Classic cell proportions across photo matrix, dot matrix, standard, detailed, minimal, binary (`01`), Unicode blocks, Braille, and custom character ramps.
  4. **Color Modes & Grading:** True Color, Palette Quantization (up to 8 colors), Monochrome, and Duotone with per-cell color fill, brightness, contrast, saturation, and luminance inversion controls.
  5. **Optical Post-Processing:** Low-resolution Soft Haze glow and two-scale (narrow + wide) Additive Bloom (`gl.ONE, gl.ONE`).
- **One-Click Presets:** *Photo Matrix*, *Bioluminescent Jellyfish*, *Lakeside CRT Haze*, *Classic Phosphor Terminal*, and *High-Contrast Editorial*.
- **Client-Side Export:** Export as **PNG**, **MP4 (H.264)**, or **WebM** at Original, Instagram Reels (`1080×1920`), Instagram Post (`1080×1350`), or Square (`1080×1080`) resolutions via **WebCodecs API** (`mp4-muxer` / `webm-muxer`) with automatic **FFmpeg.wasm** fallback and original audio preservation.

---

## Project Structure

```text
src/
├── components/
│   ├── ControlPanel.tsx       # Typography, dithering, color, and optical effect controls
│   ├── ExportModal.tsx        # Resolution, format, bitrate, and progress modal
│   ├── MediaUploader.tsx      # File picker, drag-and-drop zone, and webcam controls
│   └── StudioCanvas.tsx       # WebGL2 viewport, video/webcam frame loop, transport bar
├── engine/
│   ├── FontAtlasGenerator.ts  # Dynamic 2D canvas -> WebGL2 font atlas generator
│   ├── MediaExporter.ts       # PNG, WebCodecs MP4/WebM, and FFmpeg.wasm exporter
│   ├── WebGLAsciiEngine.ts    # Multi-pass WebGL2 rendering pipeline
│   ├── presets.ts             # Style presets, charsets, palettes, and export resolutions
│   └── types.ts               # Core TypeScript domain types
├── shaders/
│   ├── quad.vert              # Fullscreen triangle vertex shader
│   ├── ascii.frag             # Sampling, Sobel, Bayer dithering, font lookup, color modes
│   ├── blur.frag              # Separable Gaussian blur & bloom threshold filter
│   ├── composite.frag         # Soft haze and additive bloom compositing
│   └── testpattern.frag       # Built-in animated WebGL2 calibration scene
└── utils/
    └── media.ts               # Media file validation, metadata loading, blob downloads
```

---

## Getting Started

```bash
git clone https://github.com/furkan-ylmz/Ascii-Studio.git
cd Ascii-Studio
npm install
npm run dev
```

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Vite development server |
| `npm run typecheck` | Run TypeScript type checking (`tsc -b --noEmit`) |
| `npm run build` | Type-check and build production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |

---

<a name="türkçe"></a>
# ASCII Motion Studio

Fotoğrafları, videoları ve canlı kamera (`webcam`) akışlarını tarayıcı üzerinde gerçek zamanlı olarak stilize ASCII sanatına dönüştüren istemci taraflı **WebGL2** stüdyosu. Ordered Bayer dithering, Sobel kenar algılama, palet kuantizasyonu, Soft Haze ve çift ölçekli Additive Bloom efektleriyle PNG, MP4 ve WebM dışa aktarma desteği sunar.

---

## Özellikler

- **Çoklu Medya Desteği:** Sürükle-bırak fotoğraf (`PNG`, `JPG`, `WebP`), video (`MP4`, `WebM`, `MOV`), cihaz seçimi ve ayna moduna sahip canlı `getUserMedia` kamera desteği veya dahili animasyonlu WebGL2 test sahnesi.
- **5 Geçişli WebGL2 İşleme Hattı:**
  1. **Izgara Örnekleme & Sobel Kenarlar:** `2×2` alt-hücre örneklemesi, opsiyonel detay keskinleştirme, algısal parlaklık hesabı ve opsiyonel `3×3` Sobel gradyan açısına göre yönlü kenar karakterleri (`|`, `-`, `/`, `\`).
  2. **Sıralı Bayer Dithering:** Ayarlanabilir şiddetle `4×4` ve `8×8` Bayer eşik matrisleri.
  3. **Dinamik Font Atlası:** Fotoğraf matrisi, nokta matrisi, standart, detaylı, minimal, ikili (`01`), blok gölgelendirme, Braille ve özel karakter dizileri için Kare (`1:1`), Kompakt ve Klasik hücre oranlarıyla çalışma zamanında font dokusu üretimi (`FontAtlasGenerator`).
  4. **Renk Modları & Tonlama:** Orijinal Renk, Palet Kuantizasyonu (8 renge kadar), Tek Renk ve Çift Renk modları; hücre dolgusu, parlaklık, kontrast, doygunluk ve parlaklık ters çevirme ayarları.
  5. **Optik Post-Processing:** Düşük çözünürlüklü Soft Haze ve dar/geniş yarıçaplı Additive Bloom (`gl.ONE, gl.ONE`).
- **Hazır Presetler:** *Photo Matrix*, *Bioluminescent Jellyfish*, *Lakeside CRT Haze*, *Classic Phosphor Terminal* ve *High-Contrast Editorial*.
- **İstemci Taraflı Dışa Aktarma:** Orijinal Boyut, Instagram Reels (`1080×1920`), Instagram Post (`1080×1350`) ve Kare (`1080×1080`) çözünürlüklerinde **PNG**, **MP4 (H.264)** ve **WebM** çıktısı (**WebCodecs API** + `mp4-muxer` / `webm-muxer`, tarayıcı desteğine göre otomatik **FFmpeg.wasm** fallback ve orijinal ses kanalı koruma).

---

## Kurulum ve Çalıştırma

```bash
git clone https://github.com/furkan-ylmz/Ascii-Studio.git
cd Ascii-Studio
npm install
npm run dev
```

### Komutlar

| Komut | Açıklama |
| :--- | :--- |
| `npm run dev` | Vite geliştirme sunucusunu başlatır |
| `npm run typecheck` | TypeScript tip denetimini çalıştırır (`tsc -b --noEmit`) |
| `npm run build` | Tip denetimi yapar ve `dist/` üretim paketini oluşturur |
| `npm run preview` | Üretim derlemesini yerel olarak önizler |
