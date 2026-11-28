# J.A.R.V.I.S. Mark III // Stark Voice HUD (Android APK & PWA)

Asisten suara pribadi bergaya **Stark Industries HUD** untuk Android — tersedia baik sebagai **APK Android Native (Capacitor)** dengan STT/TTS/Intent/Alarm/Notifikasi native maupun sebagai **Web HUD PWA** di Chrome Android, dilengkapi **9 Modul Skill Otonom** dan **Gemini 3 Function Calling**.

## 9 Modul Skill Aktif (Mark III)

1. **Long-Term Memory** — Menyimpan fakta, preferensi, dan alias perangkat Anda secara permanen di HP (`"Ingat saya developer dan lampu kamar adalah light.bedroom"`).
2. **Daily Assistant (Alarm, Timer, Pengingat, Catatan & Briefing)** — Pasang alarm jam sistem Android native (`"Pasang alarm jam 06:30 olahraga"`), timer live dengan notifikasi lokal, pengingat terjadwal, catatan suara, to-do list, dan briefing harian (`"Briefing hari ini"`).
3. **Conversational Calculator & Live FX** — Kalkulator percakapan bersambung yang mengingat hasil terakhir (`ANS`), diskon bertingkat (`"Diskon 50% + 20% dari 500 ribu"`), pajak & split bill (`"Split bill 400 ribu 4 orang"`), simulasi cicilan anuitas/flat, konversi satuan & Mbps/MB/s, zona waktu (`"Jam 20:00 WIB ke JST"`), hitung tanggal, dan kurs mata uang live (Frankfurter API gratis).
4. **Translator, Pelafalan & Dikte** — Penerjemah multi-bahasa lengkap dengan panduan pelafalan fonetik, tombol baca aksen suara target (`ja-JP`, `en-GB`, `ko-KR`, dll.), serta dikte pesan/email profesional.
5. **YouTube & Smart Android Control** — Buka & cari YouTube via Android Intent (`vnd.youtube://`), buka aplikasi Android langsung (`"Buka Spotify"`), navigasi Google Maps native (`google.navigation:`), serta draf WhatsApp/SMS/Telepon dengan **Gerbang Konfirmasi Keamanan 2-ketuk**.
6. **Routines, Webhooks & Smart Home** — Protokol multi-aksi 1-ketuk (`Mode Pagi`, `Mode Kerja`, `Mode Pulang`, `Mode Tidur`), webhook **n8n** & **MacroDroid**, serta kendali **Home Assistant REST API** (domain keamanan `lock`/`cover`/`alarm` otomatis meminta konfirmasi).
7. **Weather & GPS Telemetry** — Cuaca real-time kota mana saja atau lokasi GPS Android via Open-Meteo gratis.
8. **Research & Wikipedia Intel** — Ringkasan faktual siap-suara dari Wikipedia ID/EN gratis (+ opsi Google Search Grounding untuk Paid Tier).
9. **Optical Vision (Kamera Android)** — Foto dokumen, error kode, atau objek lewat kamera untuk dianalisis oleh Gemini multimodal.

## Cara Mendapatkan & Install APK Android

### Opsi A — Unduh APK Otomatis dari GitHub Actions (Tanpa Install Android Studio)
1. Buka tab **Actions** pada repositori ini di GitHub.
2. Pilih workflow **`Build J.A.R.V.I.S. HUD Android APK`** pada run terbaru (atau klik **Run workflow**).
3. Unduh artifact **`jarvis-hud-mark3-android-apk`**, ekstrak file `app-debug.apk`, lalu install di HP Android Anda.

### Opsi B — Build APK Lokal
Prasyarat: Node.js 22+, Java 21 (JDK), dan Android SDK (`ANDROID_HOME`).
```bash
npm install
npm run apk:debug
# Output APK: android/app/build/outputs/apk/debug/app-debug.apk
```

### Opsi C — Versi Web HUD PWA (Langsung di Chrome Android)
Buka URL GitHub Pages di **Google Chrome Android** → ketuk menu titik tiga → **Install app**.

## Aktivasi Gemini API & Integrasi Opsional

1. Ambil **Gemini API Key gratis** (tanpa kartu kredit) di [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Buka ikon **Pengaturan** di pojok kanan atas HUD → tempel API Key → **`TEST API`** → **`SIMPAN`**. *(Tanpa API Key pun, Mode Demo tetap menjalankan Rutinitas, Alarm, Timer, Kalkulator/Diskon/Split Bill/Cicilan, Cuaca, Kurs, YouTube, dan Maps secara lokal!)*
3. Untuk **Smart Home / Otomasi**, buka bagian **AUTOMATION, WEBHOOK & SMART HOME** di Pengaturan lalu isi URL/Token Home Assistant, n8n, atau MacroDroid Device ID (hanya disimpan lokal di perangkat).
