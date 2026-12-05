# FolioPro — Lightweight Document Suite

An offline-first document creator, reader, editor, and converter engineered for low-RAM (1 GB) and low-battery (1000 mAh) Android and web devices.

## Supported Formats

- **Documents:** DOCX (import & binary export), PDF (lazy canvas viewer, annotations, merge, rotate, extract text, export), Markdown (split preview & export), HTML, RTF, TXT, ODT, EPUB
- **Presentations:** PPTX (OOXML slide import & export, inline block editing, speaker notes, fullscreen gesture presentation)
- **Structured Data:** CSV (inline spreadsheet grid & raw CSV), JSON (formatter & validator)

## Efficiency & Mobile Features

- **Windowed PDF Canvas Pool:** Renders only the active page and disposes offscreen GPU buffers immediately.
- **OLED Pitch-Black & Ultra Saver Mode:** True `#000000` background, `1.0x` canvas DPR cap, disabled blur/motion effects, and debounced IndexedDB persistence.
- **Smooth Gesture Support:** Pinch-to-zoom, horizontal swipe page/slide turns, and double-tap smart zoom.

## Local Development

```bash
npm install
npm run dev
```

## Signed Android APK via GitHub Actions

Every push to `main` (or manual workflow dispatch) triggers `.github/workflows/build-signed-apk.yml`, which compiles the Vite bundle, generates the Capacitor Android project, builds the release APK, zipaligns and signs it with `apksigner`, and publishes `FolioPro-signed.apk` as both a workflow artifact and a GitHub Release asset.

To sign with your own persistent Play Store / distribution keystore, add these repository secrets in **Settings → Secrets and variables → Actions**:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`
