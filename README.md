# J.A.R.V.I.S. // Stark Voice HUD (Android PWA)

Aplikasi web progresif (PWA) bergaya Stark Industries HUD untuk mengakses asisten suara **J.A.R.V.I.S.** langsung dari **Chrome Android** — mendukung input suara dua arah, suara TTS bawaan Android, mode *Hands-Free Loop*, telemetri baterai/jam langsung, serta integrasi gratis **Gemini API Free Tier**.

## Fitur Utama

- **Voice Core Dua Arah**: Ketuk inti Arc Reactor untuk berbicara (Bahasa Indonesia `id-ID` atau Inggris UK `en-GB`), dengan pemecahan kalimat otomatis agar TTS Chrome Android tidak terpotong.
- **Hands-Free Loop + Tap-to-Interrupt**: Aktifkan `HANDS-FREE LOOP` agar mikrofon otomatis mendengarkan lagi setelah J.A.R.V.I.S. selesai berbicara, atau ketuk inti kapan saja untuk menyela.
- **3 Mode Operasi**: `WORKSHOP` (Cyan), `BRIEF` (Amber), dan `RED ALERT` (Crimson, nol humor untuk triase cepat). Bisa diganti lewat tombol atau perintah suara (`"Red Alert"`, `"Mode Workshop"`).
- **Zero Server Cost & Privasi Key**: Tanpa backend wajib — Gemini API Key Anda disimpan lokal hanya di `localStorage` perangkat Android Anda, tidak pernah di-hardcode di kode sumber.
- **Mode Demo Langsung**: Bisa dicoba langsung tanpa API key terlebih dahulu (termasuk cek waktu & baterai perangkat).

## Cara Instalasi di Android (3 Langkah)

### 1. Ambil Gemini API Key Gratis (Tanpa Kartu Kredit)
1. Buka [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Klik **Create API key** lalu salin key (`AIzaSy...`).
3. Rekomendasi model gratis tercepat: `gemini-3.5-flash-lite` atau `gemini-3.8-flash`.

### 2. Deploy ke Hosting HTTPS Gratis
Chrome Android mewajibkan HTTPS untuk izin mikrofon dan instalasi PWA.
- **GitHub Pages**: Push folder ini ke repositori GitHub, lalu aktifkan **Settings → Pages → Source: GitHub Actions**.
- **Cloudflare Pages / Netlify / Vercel**: Drag-and-drop folder ini untuk URL HTTPS instan.

### 3. Install ke Home Screen Android
1. Buka URL HTTPS aplikasi di **Google Chrome Android**.
2. Ketuk tombol **`INSTALL APP`** di HUD (atau menu titik tiga Chrome → **Add to Home screen / Install app**).
3. Buka ikon **J.A.R.V.I.S.** dari Home Screen, masuk ke ikon **Pengaturan** (pojok kanan atas), tempel Gemini API Key Anda, tekan **TEST API**, lalu **SIMPAN**.

## Catatan Keamanan
- Jangan pernah membagikan atau menaruh Gemini API Key Anda di repositori publik.
- Pada Gemini API Free Tier, Google dapat memakai prompt untuk peningkatan produk; hindari mengirim kata sandi atau data rahasia sensitif.
