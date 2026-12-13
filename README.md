# KawalJalur

> **Pernyataan Penting:** KawalJalur **bukan kanal peringatan resmi PVMBG** dan **tidak memprediksi bencana**. Seluruh label segmen dan rute adalah klasifikasi internal aplikasi untuk mendukung keputusan operasional dispatcher logistik dan BPBD. Rute belum memperhitungkan penutupan jalan. Sumber data bahaya geologi resmi tetap mengacu pada **MAGMA Indonesia, PVMBG** (`https://magma.esdm.go.id/`).

## Deskripsi

**KawalJalur** adalah aplikasi web pendukung keputusan pra-keberangkatan untuk dispatcher pengiriman barang penting (pangan, obat, bantuan bencana) dan tim BPBD. Aplikasi ini memetakan jalur koridor logistik utama beserta rute alternatifnya menjadi segmen per ±2 km, memadukannya dengan data zona kerawanan dan laporan kejadian terbaru dari API MAGMA Indonesia (PVMBG), lalu menyajikan profil paparan dari KM 0 hingga tujuan serta simulasi perjalanan terpandu.

## Tiga Koridor yang Didukung

1. **Jakarta-Bandung**
   - Utama: via Cipularang
   - Alternatif: via Puncak-Cianjur
2. **Yogyakarta-Semarang**
   - Utama: via Magelang
   - Alternatif: via Boyolali
3. **Padang-Bukittinggi**
   - Utama: via Padang Panjang (Lembah Anai)
   - Alternatif: via Malalak

## Fitur Utama

1. **Tab Peta Pantauan (Default)**
   - Peta layar penuh langsung terbuka tanpa landing page dan tanpa kewajiban login untuk melihat peta (menampilkan Sumatera Barat dan Jawa sekaligus pada tampilan awal).
   - Panel kiri daftar koridor (hover untuk menyorot rute, klik untuk `flyToBounds`) beserta jarak, estimasi waktu OSRM *(tanpa lalu lintas)*, dan rincian KM per label.
   - Panel bawah profil paparan per KM (hover segmen memunculkan penanda di peta, klik untuk zoom dan membuka detail), tombol **"Segmen berikutnya yang perlu ditinjau"**, dan tombol **"Telusuri rute"** (animasi truk dengan keterangan *"Animasi, bukan posisi asli"*).
   - Marker gunung api, gempa bumi, dan gerakan tanah (hover untuk ringkasan singkat, klik untuk detail lengkap beserta sumber, waktu terbit, waktu pengambilan, sanitasi HTML, dan foto/thumbnail berlabel bukan kondisi jalan saat ini).
   - Layer Kerawanan WMS opsional (`https://vsi.esdm.go.id/data/api/public/geohazard/map-layer/wms`), default mati, maksimal satu aktif, dilengkapi `GetLegendGraphic` dan `GetFeatureInfo`.
   - Pemutaran ulang kejadian gempa dan gerakan tanah lampau (**Data Lampau**).
2. **Tab Simulasi Perjalanan (4 Langkah Terpandu)**
   - Langkah 1: Pilih koridor dan rute.
   - Langkah 2: Pilih barang (Pangan, Obat, Bantuan).
   - Langkah 3: Jalankan simulasi (~30 detik pada 1x, tersedia 1x/2x, jeda, ulang, kamera mengikuti truk), berhenti otomatis sekali per rentetan segmen `Perlu Ditinjau` atau `Prioritas Eskalasi` dengan informasi alasan, sumber, waktu terbit data, waktu pengambilan, dan daftar **"Yang perlu dilakukan"**.
   - Langkah 4: Catat keputusan (`Berangkat`, `Ganti rute`, `Tunda`) dengan login dispatcher saat menyimpan, lalu salin catatan WhatsApp atau unduh CSV.
3. **Perbandingan Rute Utama dan Alternatif**
   - Menampilkan jarak, estimasi OSRM *(tanpa lalu lintas)*, KM per label, pemicu utama, serta **selisih alternatif terhadap utama**.

## Pemakaian API MAGMA Indonesia

Seluruh permintaan endpoint `/api/v2/*` dijalankan **hanya dari server** menggunakan token tersimpan di `token.json` (tidak pernah dikirim ke browser atau di-commit ke Git, serta tidak melakukan login otomatis berulang).

| Kebutuhan Data | Endpoint MAGMA (`https://vsi.esdm.go.id/data`) | Strategi Cache |
| --- | --- | --- |
| Status dan daftar gunung api aktif | `GET /api/v2/volcano/list` | Cache SQLite 10 menit |
| Laporan aktivitas dan rekomendasi gunung | `GET /api/v2/volcano/var` | Cache SQLite 15 menit |
| Kajian gempa bumi dan tsunami | `GET /api/v2/earthquake-tsunami` | Cache SQLite 30 menit |
| Tanggapan gerakan tanah | `GET /api/v2/ground-movement` | Cache SQLite 30 menit |
| Cek zona bahaya per titik sampel | `GET /api/public/geohazard/my-location` | Dihitung sekali tiap ±2 km, jeda ≥ 3 detik, disimpan |
| Layer peta WMS, legenda, info fitur | `GET /api/public/geohazard/map-layer/wms` | Publik tanpa token, hanya ubin terlihat (`updateWhenIdle`) |

Jika pengambilan langsung ke API MAGMA gagal atau token kedaluwarsa/ditolak (termasuk pada server baru atau deployment serverless), aplikasi tetap terbuka menggunakan cache SQLite/memori terakhir atau snapshot resmi pada `data/snapshot/` dan menandai status **"bukan data terkini"** beserta waktu pengambilan aslinya.

## Variabel Environment

Lihat [`.env.example`](./.env.example). Variabel yang digunakan:

- `MAGMA_APP_ID`: App ID kredensial API MAGMA.
- `MAGMA_SECRET_KEY`: Secret Key kredensial API MAGMA.
- `MAGMA_TOKEN`: Token Bearer MAGMA di environment variable server (opsional jika menggunakan file `token.json`).
- `DEMO_DISPATCHER_USER`: Nama pengguna dispatcher untuk menyimpan shipment dan keputusan.
- `DEMO_DISPATCHER_PASSWORD`: Kata sandi dispatcher.
- `SESSION_SECRET`: String acak penandatangan cookie sesi.
- `KAWALJALUR_DOMAIN` *(opsional)*: Domain HTTPS untuk reverse proxy Caddy pada server produksi.
- `SQLITE_DB_PATH` *(opsional)*: Lokasi file database SQLite.
- `MAGMA_TOKEN_PATH` *(opsional)*: Lokasi file `token.json`.
- `NEXT_PUBLIC_WMS_LAYER_KRB_GUNUNG`, `NEXT_PUBLIC_WMS_LAYER_GERAKAN_TANAH`, `NEXT_PUBLIC_WMS_LAYER_KRB_GEMPA`, `NEXT_PUBLIC_WMS_LAYER_TSUNAMI` *(opsional)*: Nama layer WMS resmi tambahan dari PVMBG jika tersedia.

## Cara Menjalankan

### Prasyarat
- Node.js **v22.x** (`node:sqlite` membutuhkan Node 22+)
- Berkas `.env` dan `token.json` yang valid di server (tidak di-commit ke Git).

### Lokal
```bash
npm ci
npm test
npm run build
npm run start
```
Buka `http://localhost:3000`. Untuk mode pengembangan: `npm run dev`.

Jika ingin memperbarui geometri atau titik sampel zona koridor:
```bash
npm run sample-corridors
```

### Demo Publik Cepat (Vercel)

Vercel dipakai agar demo cepat diakses publik; alternatif open source: Docker + Caddy di VPS.

- Atur environment variable di Vercel: `MAGMA_TOKEN`, `DEMO_DISPATCHER_USER`, `DEMO_DISPATCHER_PASSWORD`, dan `SESSION_SECRET`.
- Pada lingkungan serverless Vercel, SQLite tidak dimuat. Jika token ditolak/kedaluwarsa, aplikasi otomatis membaca snapshot pada `data/snapshot/` dan menandai data sebagai **"bukan data terkini"** beserta waktu pengambilannya.
- Shipment dan log keputusan pada Vercel disimpan di `localStorage` browser (*tersimpan di perangkat ini*), dengan fitur ekspor CSV dan salin catatan WhatsApp tetap berjalan penuh.

### Alternatif Open Source (Ubuntu VPS dengan Docker Compose dan Caddy HTTPS)

1. Siapkan `.env` (berisi variabel kredensial dan `KAWALJALUR_DOMAIN`) dan salin `token.json` ke folder `./secrets/token.json` di direktori proyek server (mis. `/opt/kawaljalur/secrets/token.json`). Pastikan file dapat dibaca oleh container (`chmod 644 secrets/token.json`).
2. Jalankan layanan aplikasi dan Caddy HTTPS:
```bash
docker compose up -d --build
```
- Database SQLite tersimpan di volume Docker persisten `kawaljalur_sqlite` (`/app/data/sqlite/kawaljalur.db`), sehingga tidak hilang saat container restart atau rebuild.
- File token dibaca dari bind volume `./secrets/token.json` (`/app/secrets/token.json` di dalam container) tanpa pernah masuk ke image Docker. Aplikasi tidak pernah melakukan login ulang otomatis ke MAGMA jika token masih tersedia.

## Teknologi dan Daftar Komponen

- **Next.js** `16.5.1` (MIT) — https://nextjs.org
- **React** `19.3.1` & **React DOM** `19.3.1` (MIT) — https://react.dev/
- **Leaflet** `1.9.4` (BSD-2-Clause) — https://leafletjs.com/
- **Turf.js** (`@turf/along`, `@turf/distance`, `@turf/helpers`, `@turf/length`, `@turf/line-slice-along`) `7.5.1` (MIT) — https://github.com/Turfjs/turf
- **sanitize-html** `2.18.2` (MIT) — https://github.com/apostrophecms/apostrophe/tree/main/packages/sanitize-html#readme
- **lucide-react** `1.91.0` (ISC) — https://lucide.dev
- **node:sqlite** (Node.js `v22.15.1` built-in, MIT) — https://nodejs.org
- **Plus Jakarta Sans** (`next/font/google`)
- **TypeScript** `7.0.2` (Apache-2.0), **Tailwind CSS** `4.3.5` (MIT), **@tailwindcss/postcss** `4.3.5` (MIT)
- **OpenStreetMap & OSRM** (ODbL) dan **MAGMA Indonesia, PVMBG**

## Hasil `npm audit`

`found 0 vulnerabilities`

## Asisten AI yang Dipakai

- **Antigravity** — implementasi kode aplikasi, pengambilan geometri koridor dan sampling zona 2 km, integrasi API MAGMA dan WMS, pengujian otomatis, serta verifikasi build/responsif.
- **Claude** — perancangan spesifikasi produk, alur pengguna dispatcher, dan penyusunan dokumentasi.
