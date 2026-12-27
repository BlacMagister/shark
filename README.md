# Niskala — Simpul Arus

[![Hiu Niskala di Teluk Cahaya](public/cover.jpg)](https://blacmagister.github.io/shark/)

**[Mainkan di browser Android atau iOS](https://blacmagister.github.io/shark/)** · Bahasa Indonesia · Satu pemain · Potret dan lanskap

Berenang sebagai hiu berbintik cahaya dari Teluk Cahaya menuju Gerbang Karang dan Palung Nyala. Di level 9, kamu harus menaklukkan Sang Busur, penjaga palung.

## Cara bermain

- Tahan dan geser layar untuk mengarahkan hiu. Sentuh ikan kecil untuk memakannya. Kejar tangkapan beruntun untuk kombo hingga ×8.
- Hindari ikan bertanda merah. Ketuk **Lesat** dengan jari kedua untuk menerobos kawanan atau melarikan diri. Posisi kedua kontrol bisa ditukar di pengaturan.
- Berenang melingkar dan potong jejak cahayamu untuk membuat **Simpul Arus**. Simpul menangkap mangsa dan membuat predator tertegun. Jerat tiga ikan sekaligus untuk memulihkan satu nyawa.
- Pilih kemampuan saat mencapai level 2, 4, 6, dan 8. Di level 9, lingkari Sang Busur, lalu gigit sebelum ia siuman.
- Buka **Jurnal Laut** untuk memutar model tiap jenis ikan. Kumpulkan empat corak lewat perburuan, simpul, dan kemenangan.

## Perangkat dan penyimpanan

Buka tautan di Chrome Android atau Safari iOS/iPadOS terbaru. Tidak perlu akun atau instalasi. Di desktop, menu menampilkan kode QR untuk membuka game di ponsel.

- Browser dengan WebGL 2 menampilkan model 3D secara langsung. Jika WebGL 2 dinonaktifkan, game memakai 312 pose yang dirender dari model Blender yang sama. Gerakan, kemampuan, aturan, dan kontrol tetap sama.
- Rekor, jurnal, corak, pengaturan, dan perburuan yang terputus tersimpan di browser jika diizinkan. Menghapus data situs akan menghapus progres.
- Setelah pemuatan pertama dan penyimpanan aset selesai, game bisa dibuka kembali tanpa jaringan pada browser yang mendukung service worker. Mode hemat data, penyimpanan terbatas, atau mode privat bisa membatasi penyimpanan luring.

## Grafis dan suara

- [Niskala.blend](art/Niskala.blend) berisi 15 mesh buatan khusus, termasuk dua tingkat detail hiu, ikan, pari, dan terumbu. [Skrip Blender](art/bestiary.py) membangun geometri, atribut warna, UV, dan material, lalu mengekspor GLB ke [public/models](public/models).
- Three.js merender material PBR, gerak ekor dan rahang, cahaya permukaan yang dibiaskan, dan bayangan dinamis. Kawanan menggunakan instancing. Latar laut jauh memakai ilustrasi yang dibuat untuk game ini dengan ImageGen. Musik dan suasana air dibuat dengan Sound. Efek interaksi memakai Web Audio.
- **Otomatis** menaikkan kualitas hingga Ultra ketika permainan stabil di 54 FPS atau lebih selama dua periode pengukuran berturut-turut, dan menurunkannya jika laju gambar merosot. **Ultra** memprioritaskan ketajaman dan bayangan. **Hemat** menggunakan model pemain yang lebih ringan saat berburu dan mematikan bayangan dinamis.
- Seluruh aset game dilayani oleh situs ini. [Lisensi pustaka dan fon](public/credits.txt).

## Pengembangan

Gunakan Node.js 24 dan npm. Aset siap pakai sudah ada di repositori. Blender hanya diperlukan untuk membuat ulang model.

```sh
npm ci
npm run dev -- --host 0.0.0.0
npm test
npm run build
npm run preview
```

Untuk menguji lewat browser lokal, jalankan server pratinjau di atas. Gunakan terminal terpisah untuk Playwright.

```sh
npx playwright install chromium webkit
npm run test:browser
BROWSER=webkit npm run test:browser
npm run test:graphics
npm run test:gesture
npm run test:offline
COMPAT=1 BROWSER=webkit npm run test:offline
```

Pengujian browser menggunakan `http://127.0.0.1:4173/` secara default. Variabel `GAME_URL` dapat diarahkan ke situs yang telah dipublikasikan. Pengujian luring memakai salinan `dist/` di server terpisah, lalu mematikan server sebelum membuka ulang game. Pengujian gerakan memakai peristiwa sentuhan Chromium di pengaturan grafis cadangan. Pengujian grafis memeriksa ukuran buffer gambar dan peta bayangan WebGL.

- `npm run models` membangun ulang berkas Blender dan GLB dengan Blender 4.3.2.
- `npm run poses` membuat ulang pose cadangan dari model dan shader menggunakan Chromium. Jalankan setelah memperbarui model.
- `npm run refraction` membuat peta pembiasan cahaya.
- `npm run qr` memperbarui kode QR untuk alamat GitHub Pages.

## Publikasi

Setiap push ke `main` menjalankan [GitHub Actions](.github/workflows/pages.yml). Pengujian dan build harus sukses sebelum isi `dist/` dipublikasikan ke GitHub Pages. Jalur aset relatif mendukung subdirektori `/shark/`.
