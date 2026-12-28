# Niskala — Simpul Arus

**[Main di browser Android atau iOS](https://blacmagister.github.io/shark/)** · Bahasa Indonesia · Satu pemain · Potret dan lanskap

Niskala adalah hiu muda berbintik cahaya. Kejar kawanan di Teluk Cahaya, lewati Gerbang Karang, lalu buru Sang Busur di Palung Nyala. Jejak renangmu bisa berubah menjadi perangkap.

## Cara bermain

1. Ketuk hiu di menu untuk melihat reaksinya. Pilih **Mulai Berburu**.
2. Tahan dan geser di mana saja untuk berenang. Arahkan mulut hiu ke ikan yang lebih kecil. Tangkapan beruntun menaikkan kombo hingga ×8.
3. Hindari ikan bertanda merah. Ketuk **Lesat** dengan jari kedua untuk menyergap atau menghindar. Posisi tombol bisa ditukar di Pengaturan.
4. Berenang melingkar dan potong jejak cahayamu untuk membentuk **Simpul Arus**. Mangsa di dalamnya memberi tambahan 50% XP. Tiga tangkapan dalam satu simpul memulihkan satu nyawa.
5. Pilih kemampuan di level 2, 4, 6, dan 8. Pada level 9, lingkari Sang Busur, lalu gigit sebelum lingkaran waktu di sekelilingnya habis.

Buka **Jurnal Laut** untuk memutar dan memiringkan model. Empat corak hiu bisa dibuka melalui perburuan, simpul, dan kemenangan.

## Di perangkat

Buka di Chrome Android atau Safari iOS/iPadOS. Di komputer, menu menyediakan kode QR dan tautan untuk ponsel.

- Profil, rekor, jurnal, corak, dan sesi yang terputus disimpan secara lokal jika browser mengizinkan. Menutup tab saat berburu akan menyimpan sesi. Memilih **Akhiri perburuan** menghapus sesi itu.
- Setelah instalasi cache pertama selesai, permainan bisa dibuka tanpa jaringan di browser yang mendukung service worker. Penyimpanan privat atau ruang terbatas dapat membatasi fungsi ini.
- Jika versi sebelumnya masih tampil, buka situs saat terhubung ke internet, tutup semua tab Niskala, lalu buka kembali. Data situs menyimpan progres pemain.

## Dari kode ke layar

Seluruh model, animasi, medan laut, material, musik, dan efek suara dibuat dari kode. Distribusi web berisi HTML, CSS, JavaScript, SVG, manifest, dan pemberitahuan lisensi. Game memakai font sistem. Tidak ada model 3D, atlas pose, tekstur gambar, font, atau rekaman audio yang perlu diunduh terpisah.

| Bagian | Implementasi |
| --- | --- |
| Geometri | [Penampang hewan](src/life/anatomy.js), [pembentuk mesh](src/life/shape.js), [ikan dan pari](src/life/fish.js), [ubur-ubur](src/life/jellies.js), dan [terumbu](src/life/reef.js) membangun posisi, indeks segitiga, normal, pigmen, serta penanda jaringan. |
| Gerak | [Kerangka](src/life/motion.js) menghitung 24 titik sepanjang tubuh. Riwayat arah memberi jeda antara kepala dan ekor. Kecepatan, belokan, napas, gigitan, dan serangan memengaruhi pose. [Pengatur adegan](src/stage.js) memakai pose yang sama di kedua mode grafis. |
| Air | [Gelombang](src/life/waves.js) membiaskan cahaya secara prosedural. [Tebing dan kipas laut](src/life/shore.js) tumbuh dari variasi relief dan percabangan. [Horizon](src/life/horizon.js) menyiapkan area berikutnya melalui Web Worker jika tersedia. |
| WebGL 2 | [Three.js](src/ocean.js) menangani kamera, material PBR, cahaya, bayangan, dan instancing. [Shader GLSL](src/water.js) menerapkan pose yang sama pada permukaan dan bayangan, menggerakkan sirip dan rahang, serta memproyeksikan cahaya permukaan. |
| Mode ringan | Jika WebGL 2 tidak tersedia, [perender segitiga JavaScript](src/life/raster.js) menghitung kedalaman tiap piksel dan pencahayaan sederhana. [Canvas](src/compat.js) menampilkan hasilnya tanpa bayangan dinamis. |
| Interaksi | [Simulasi](src/hunt.js) berjalan dalam langkah 1/60 detik dengan interpolasi posisi. [Efek](src/effects.js) mengikuti titik ekor, arah pusaran, dan waktu tertegun. |
| Suara | [Web Audio](src/audio.js) membangkitkan derau air, gelembung, efek serangan, dan musik generatif yang mengikuti kedalaman. Audio dimulai setelah sentuhan pertama. |

**Otomatis** menyesuaikan resolusi dan bayangan menurut laju bingkai. **Ultra** memprioritaskan ketajaman dan bayangan hingga 1536 × 1536 di WebGL 2. **Hemat** menggunakan mesh hiu yang lebih ringan saat berburu dan menonaktifkan bayangan dinamis.

## Pengembangan

Gunakan Node.js 24 dan npm.

```sh
npm ci
npm run dev -- --host 0.0.0.0
```

Untuk menguji paket produksi lokal, jalankan perintah berikut.

```sh
npm test
npm run build
npm run preview
```

Di terminal lain, jalankan Playwright. Setel `GAME_URL` untuk menguji URL tertentu. Tes luring membuka server sementara di jalur `/shark/`, menginstal cache, lalu mematikan server sebelum memuat ulang halaman.

```sh
npx playwright install chromium webkit
npm run test:browser
BROWSER=webkit npm run test:browser
COMPAT=1 npm run test:browser
COMPAT=1 BROWSER=webkit npm run test:browser
npm run test:graphics
BROWSER=webkit npm run test:graphics
npm run test:gesture
npm run test:offline
BROWSER=webkit npm run test:offline
COMPAT=1 npm run test:offline
COMPAT=1 BROWSER=webkit npm run test:offline
```

## Blender dan publikasi

Untuk meninjau model di Blender 4.3, jalankan `npm run models` dengan `blender` dan `node` di PATH. [Ekspor JavaScript](art/geometry.mjs) dan [skrip Blender](art/bestiary.py) membuat `art/Niskala.blend` yang dapat diedit, berisi 16 mesh dan siklus renang 60 bingkai pada hiu utama. Berkas lokal ini tidak disertakan dalam publikasi. Ubah generator JavaScript untuk memperbarui geometri di browser.

Saat `main` diperbarui, [GitHub Actions](.github/workflows/pages.yml) menjalankan tes, membuat paket produksi, dan menerbitkan `dist/` ke Pages. [Pemeriksaan build](scripts/offline.mjs) membatasi jenis berkas yang dapat masuk ke paket dan menyusun daftar integritas untuk cache luring.

[Lisensi pustaka](public/credits.txt)
