# OGG Fetcher

Web app lokal untuk mengonversi URL YouTube atau SoundCloud menjadi OGG. Jika URL adalah playlist, tiap lagu disimpan sebagai OGG terpisah dan dikirim sebagai ZIP. Pilihan kecepatan: **Normal** atau **2.5×**. Setiap hasil diberi preset reverb: decay 1.2 s, density 0.65, diffusion 0.75, dry 0 dB, wet -12 dB, high -4 dB, dan low -2 dB (dipetakan ke filter native FFmpeg).

## Prasyarat

- Node.js 20 atau lebih baru
- [yt-dlp](https://github.com/yt-dlp/yt-dlp) tersedia di `PATH`
- [FFmpeg](https://ffmpeg.org/download.html) tersedia di `PATH`

Salin `.env.example` menjadi `.env` jika lokasi `yt-dlp` atau FFmpeg perlu diatur secara manual.

## Menjalankan

```bash
npm install
npm run dev
```

Buka `http://127.0.0.1:3000`.

## Aplikasi Desktop Windows

```bash
npm run desktop
```

Untuk membuat satu file aplikasi Windows portabel, jalankan `npm run package:win`. Installer/portable executable akan berada di folder `release/`. Aplikasi desktop tetap membutuhkan `yt-dlp` dan FFmpeg pada `PATH`.

## Vercel

Deployment Vercel yang disertakan adalah versi **frontend/pratinjau statis**. Vercel tidak menyediakan executable `yt-dlp` dan FFmpeg untuk server lokal ini, sehingga tombol unduh sengaja dinonaktifkan di deployment web. Jalankan aplikasi secara lokal untuk memproses audio.

Untuk mengaktifkannya dengan backend Render, deploy dari `Dockerfile`, atur `ALLOWED_ORIGIN` ke URL Vercel, lalu isi URL layanan Render pada `public/api-config.js` dan deploy ulang frontend.

## Batasan penggunaan

Gunakan hanya untuk media yang Anda miliki, berlisensi, atau memiliki izin untuk diunduh. Ketersediaan unduhan tergantung pada dukungan sumber dan pembatasan masing-masing platform.
