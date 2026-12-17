# Mini Game PBL MSP — Jaga Buncis, Panen Kilat, Ulat Buncis & Susun Buncis

Empat mini game untuk stand PBL, plus satu layar menu untuk memilih. Semuanya
berjalan **offline**: cukup klik dua kali file HTML, tanpa server, internet,
atau instalasi. Seluruh visual memakai emoji, CSS, dan canvas, dan musiknya
disintesis langsung di browser (Web Audio) — tidak ada aset gambar atau audio
eksternal, jadi folder ini bisa disalin ke flashdisk.

Folder ini juga sudah berupa **PWA**: setelah di-hosting ke GitHub Pages
(https), game bisa dipasang ke layar utama tablet/HP (**Add to Home Screen**)
dan tetap bisa dibuka walau internet di lokasi mati setelah kunjungan pertama.

| Game | Gaya | Durasi | Inti |
|---|---|---|---|
| 🌿 **Jaga Buncis** | refleks, klik | ±45 detik | tangkal panas, kekeringan, hama di 12 bedengan |
| 🫛 **Panen Kilat** | tebas ala Fruit Ninja | 60 detik | tebas polong, jangan kena bunga & batu |
| 🐛 **Ulat Buncis** | ular-ularan ala HP jadul | 60 detik | makan polong, makin panjang & cepat, jangan nabrak |
| 🧩 **Susun Buncis** | puzzle balok ala Block Blast | tanpa timer | susun potongan di papan 8×8, panen baris/kolom penuh |

## Cara menjalankan

1. Buka `game/index.html` (klik dua kali) → muncul layar menu **dan musik latar**.
2. Pilih kartu game, atau tekan tombol **1** / **2** / **3** / **4**.
3. Tekan **F11** untuk layar penuh saat stand.
4. Di dalam game, tekan **Mulai** → muncul aba-aba **3 · 2 · 1 · Mulai!** →
   baru ronde berjalan (musik tetap mengalun sampai layar hasil).

Kalau ingin memakai server lokal (opsional):

```
cd web_buncis_magelang
python -m http.server 8000
# lalu buka http://localhost:8000/game/
```

## Musik & aba-aba 3-2-1

- **Musik latar chiptune** (ceria, tempo 138 BPM) diputar di menu, layar mulai,
  aba-aba, sepanjang permainan, sampai layar hasil. Tidak ada file audio: semua
  nada, bass, dan drum dibuat lewat Web Audio di `music.js`.
- **Aturan browser:** bunyi baru boleh keluar setelah ada klik/tombol. Selama
  musik belum berbunyi, muncul chip kecil di atas layar
  **"♪ Klik di mana saja untuk menyalakan musik"**. Satu klik di mana saja
  (atau tekanan tombol) langsung menyalakannya. Di menu, klik area kosong atau
  tombol 🔊 di kanan atas kalau ingin musik jalan sambil menunggu tanpa pindah
  halaman. Kalau browser mengizinkan autoplay, musik langsung jalan sendiri.
- **Tombol 🔊 / 🔇** di pojok kanan atas menu dan di HUD tiap game mematikan /
  menyalakan musik **dan** efek suara sekaligus. Statusnya disimpan di satu
  kunci bersama `buncis.muted`, jadi berlaku untuk menu dan keempat game.
- **Aba-aba 3-2-1:** setelah menekan Mulai, layar menampilkan angka **3 → 2 → 1**
  (masing-masing 0,76 detik) lalu tulisan **Mulai!** (0,62 detik) dengan bunyi
  ting pendek; total ±2,9 detik. Timer, gerak ulat/objek, gelombang baru, dan
  papan Susun Buncis baru aktif setelah "Mulai!" selesai. Mode uji `?dev=...`
  melewati aba-aba ini (kecuali `?dev=count`).

## Pasang ke layar utama & offline (PWA)

- **Online lewat GitHub Pages:** unggah folder ini ke repo, aktifkan Settings →
  Pages. Buka `https://<username>.github.io/<repo>/game/` di browser tablet.
- **Pasang ke layar utama:** kalau browser mendukung (Chrome/Edge di Android
  atau komputer), tombol **📲 Pasang ke layar utama** muncul di bawah menu dan
  membuka dialog pasang bawaan browser. Di iPhone/iPad (Safari), ketuk tombol
  **Bagikan** → **Tambah ke Layar Utama**; tombol pasang di menu menampilkan
  petunjuknya. Setelah dipasang, game terbuka layar penuh tanpa bilah alamat.
- **Offline setelah kunjungan pertama:** `sw.js` menyimpan semua halaman, gaya,
  skrip, musik, dan ikon ke cache browser. Jadi walau wifi lokasi mati, game
  tetap bisa dibuka dari ikon layar utama. Cache hanya aktif di `https`
  (GitHub Pages) atau `localhost`; saat file dibuka lewat `file://` game tetap
  jalan offline seperti biasa tanpa service worker.
- **Nama & skor tetap per perangkat** (`localStorage`), tidak ikut ke GitHub
  dan tidak tersinkron antar-laptop/tablet.
- **Setelah mengubah file game:** service worker memperbarui cache di belakang
  layar (berlaku pada muat ulang berikutnya). Untuk memaksa bersih sekaligus,
  ganti angka versi `CACHE` di `sw.js` (saat ini `buncis-pwa-v3`, sudah memuat
  keempat game beserta tampilan HP portrait).

## Struktur folder

```
game/
├── index.html          layar menu pemilih game (4 kartu + rekor)
├── menu.css            gaya menu
├── menu.js             skala panggung, rekor, pintasan 1/2/3/4, tombol musik
├── music.js            musik latar chiptune Web Audio (dipakai menu & game)
├── fx.js               aba-aba 3-2-1 sebelum ronde
├── fx.css              gaya aba-aba 3-2-1
├── manifest.webmanifest  identitas PWA (nama, ikon, layar penuh, orientasi bebas)
├── sw.js               service worker: cache offline folder game/
├── pwa.js              pendaftar service worker + tombol pasang ke layar utama
├── icons/
│   ├── icon-180.png    ikon apple-touch-icon (iPhone/iPad)
│   ├── icon-192.png    ikon PWA 192×192
│   └── icon-512.png    ikon PWA 512×512 (juga maskable)
├── jaga-buncis/
│   ├── index.html      layar mulai / papan / hasil / papan skor
│   ├── style.css       tampilan
│   └── game.js         logika game 1
├── panen-kilat/
│   ├── index.html      layar mulai / hasil / papan skor
│   ├── style.css       tampilan
│   └── game.js         logika game 2 (canvas)
├── ulat-buncis/
│   ├── index.html      layar mulai / jeda / hasil / papan skor
│   ├── style.css       tampilan
│   └── game.js         logika game 3 (canvas)
├── susun-buncis/
│   ├── index.html      layar mulai / hasil / papan skor
│   ├── style.css       tampilan
│   └── game.js         logika game 4 (canvas)
└── README.md
```

Di **laptop / desktop / tablet mendatar**, panggung keempat game berukuran tetap
**1280×720** dan diskalakan otomatis (`transform: scale(...)`), jadi aman di
1280×720, 1366×768, maupun 1920×1080 tanpa scroll. Di **HP / tablet tegak
(portrait, lebar ≤ 900 px)**, panggung tidak diperkecil: menu mengalir satu
kolom, Jaga Buncis memakai papan 3×4, dan ketiga game kanvas (Panen, Ulat,
Susun) memakai kanvas penuh layar dengan tata letak yang disesuaikan — jadi
tidak ada lagi area hitam letterbox di sisi layar.

---

# 🌿 Game 1 — Jaga Buncis

Pemain menjaga 12 tanaman buncis dari gangguan iklim sepanjang tiga gelombang:
**Baseline 2024 → 2050-an → 2080-an**. Skor akhir berupa hasil panen (t/ha),
dibandingkan acuan BPS 7,00 t/ha.

## Kontrol

| Aksi | Cara |
|---|---|
| Menangkal gangguan | Klik/tap bulatan ☀️ 💧 🐛 (atau area bedengannya) |
| Mulai / main lagi | Tombol di layar, atau tombol **spasi** |
| Suara on/off | Tombol 🔊 di kanan atas |
| Kembali ke menu | Tautan **‹ Menu** di kiri atas |

## Aturan dan skor

- Panen mulai **5,50 t/ha**; batas 2,00–7,00 t/ha.
- Gangguan tertangkal **+0,03 t/ha**, gangguan lolos **−0,10 t/ha**.
- Tanaman mati **−0,15 t/ha** tambahan, lalu tumbuh lagi sebagai bibit setelah
  3,2 detik supaya papan tidak kosong.
- 5 tangkisan beruntun memunculkan **PANEN EMAS** (semangat, bukan bonus angka).
- Badge: Juara 2080 (≥6,80) · Ahli Iklim (≥6,30) · Petani Adaptif (≥5,80) ·
  Petani Tangguh (≥5,20) · Petani Pemula.

---

# 🫛 Game 2 — Panen Kilat

Polong beterbangan dari bawah layar, melengkung karena gravitasi, dan berputar.
Pemain **menahan klik lalu menggeser** untuk menebas — jejak tebasan mengikuti
kursor. Skor akhir juga dinyatakan sebagai hasil panen (t/ha).

## Kontrol

| Aksi | Cara |
|---|---|
| Menebas | Tahan klik kiri, lalu geser melewati polong |
| Mulai / main lagi | Tombol di layar, atau tombol **spasi** |
| Suara on/off | Tombol 🔊 di kanan atas |
| Kembali ke menu | Tautan **‹ Menu** di kiri atas |

## Aturan dan skor

- Panen mulai **4,60 t/ha**; batas 2,00–7,00 t/ha.
- 🫛 Polong ditebas: **+0,04 t/ha**.
- 🌸 Bunga buncis tertebas: **−0,15 t/ha** dan kombo hangus (bunga = calon polong).
- 🪨 Batu tertebas: **−0,10 t/ha** dan kombo hangus.
- Satu geseran mengenai 3+ polong = **TEBASAN EMAS** (bonus semangat).
- Polong yang jatuh tanpa ditebas tidak mengurangi nilai — hanya kehilangan
  kesempatan.
- Badge: Juara Panen (≥6,80) · Ahli Iklim (≥6,30) · Petani Adaptif (≥5,80) ·
  Petani Tangguh (≥5,20) · Petani Pemula.

Fase perubahan langit: 0–20 detik **2024**, 20–40 detik **2050-an**, 40–60 detik
**2080-an**. Makin siang, polong makin cepat, bunga dan batu makin sering — jadi
pemain merasakan sendiri cekaman panas yang meningkat.

---

# 🐛 Game 3 — Ulat Buncis

Ular-ularan klasik ala HP Nokia, tapi yang berjalan di ladang adalah **ulat**
dan yang dimakan adalah **polong buncis**. Ulat berjalan di petak 28×14; tiap
polong yang dimakan menambah skor, memperpanjang badan 2 ruas, dan mempercepat
gerak. Nabrak dinding atau badan sendiri = selesai.

## Kontrol

| Aksi | Cara |
|---|---|
| Berbelok | Tombol **panah** ⬆️⬇️⬅️➡️ atau **W A S D**; bisa juga **geser mouse / jari** di ladang, atau **tombol panah di layar** (sisi kanan ladang, untuk tablet) |
| Jeda / lanjut | Tombol **P** (atau **Esc** / **Spasi** saat jeda) |
| Mulai / main lagi | Tombol di layar, atau **Spasi / Enter** |
| Suara on/off | Tombol 🔊 di kanan atas |
| Kembali ke menu | Tautan **‹ Menu** di kiri atas |

## Aturan dan skor

- Durasi **60 detik**; ulat mulai 4 ruas di tengah ladang, kecepatan awal
  6,4 petak/detik.
- 🫛 Makan polong: **+1 polong**, badan bertambah **2 ruas**, kecepatan naik
  **+0,3 petak/detik** per polong (maksimal 12 petak/detik), lalu polong baru
  muncul di petak kosong.
- Fase iklim naik mengikuti jumlah polong:
  **0 polong → 2024**, **4 polong → 2050-an**, **9 polong → 2080-an**.
  Tiap fase langit berubah dan ulat makin cepat.
- Nabrak dinding, nabrak badan sendiri, atau waktu habis → permainan selesai.
- Skor = **jumlah polong**. Layar hasil juga menampilkan ilustrasi
  **≈ 0,05 t/ha panen hilang per polong** (total polong × 0,05 t/ha).
- Badge: Ulat Raksasa (≥20) · Ulat Rakus (≥12) · Ulat Lapar (≥7) ·
  Ulat Cerdik (≥3) · Ulat Pemula.
- Saat pindah tab/aplikasi, permainan otomatis dijeda.

---

# 🧩 Game 4 — Susun Buncis

Puzzle balok ala Block Blast di papan **8×8**, tanpa timer. Tiap giliran pemain
mendapat **3 potongan** bentuk acak; letakkan semuanya di papan. Baris atau
kolom yang penuh langsung dipanen, dan baki diisi ulang setelah ketiga potongan
terpakai. Permainan selesai kalau tidak ada lagi potongan tersisa yang muat.
Skor dalam **polong**.

## Kontrol

| Aksi | Cara |
|---|---|
| Menarik potongan | **Tahan lalu tarik** potongan dari baki ke papan, lepas di petak tujuan. Saat ditarik dengan jari, potongan diangkat 36 px di atas ujung jari (lebih tinggi lagi di HP tegak) agar tidak tertutup |
| Menaruh dengan ketukan | **Ketuk potongan** di baki (bingkai biru + terangkat), lalu **ketuk petak** di papan. Potongan diletakkan dengan sudut kiri-atasnya di petak itu, lalu digeser masuk bila melewati tepi papan |
| Pratinjau | Saat potongan ditarik atau sudah terpilih, papan menampilkan bayangan: **hijau** = muat, **merah bertanda ×** = tidak muat |
| Membatalkan pilihan | Ketuk potongan yang sama lagi, tekan **Esc**, atau ketuk area lain di luar papan |
| Mulai / main lagi | Tombol di layar, atau **Spasi / Enter** |
| Suara on/off | Tombol 🔊 di kanan atas |
| Kembali ke menu | Tautan **‹ Menu** di kiri atas |

Kalau tempat yang dipilih tidak muat, potongan kembali ke baki, muncul pesan
**"Tidak muat di sini"** + getar singkat, dan pilihan tetap bertahan supaya bisa
langsung mencoba petak lain.

## Aturan dan skor

- Papan **8×8 petak**; 5 warna ubin (hijau, kuning, biru, merah, ungu) hanya
  hiasan — semua warna bernilai sama.
- 3 potongan per giliran, dipilih acak berbobot dari:
  - garis mendatar/tegak 2–5 petak (bobot 8/7/5/3),
  - kotak 2×2 (9) dan 3×3 (1,5), persegi panjang 3×2 / 2×3 (2,5),
  - sudut kecil 3 petak (4 arah, 4), sudut besar 5 petak (4 arah, 2,2),
  - huruf L/J 4 petak (8 arah, 2,4), huruf T 4 petak (4 arah, 2,4),
    huruf S/Z 4 petak (4 arah, 2).
- **Panen baris/kolom:** baris dan/atau kolom yang penuh sekaligus dibersihkan.
  **Skor = jumlah petak unik yang dibersihkan × jumlah garis yang penuh
  sekaligus** (dalam polong).
  - 1 garis penuh = 8 petak × 1 = **8 polong**.
  - 2 garis bersamaan (mis. baris + kolom berpotongan) = 15 petak × 2 =
    **30 polong**, plus tulisan **"Combo ×2!"**.
  - 3 garis bersamaan = 22 petak × 3 = **66 polong**, dan seterusnya.
  - Total garis yang pernah dipanen dan combo terbaik (garis sekaligus)
    ditampilkan di layar hasil.
- Baki diisi ulang 3 potongan baru setelah ketiga slot kosong.
- Setelah potongan diletakkan, bila tidak ada satu pun potongan tersisa yang
  muat di papan, permainan berakhir (jeda singkat ±0,5 detik) dan layar hasil
  tampil. Potongan yang tidak muat tetap tersimpan di baki sampai permainan
  berakhir.
- **Fase iklim** mengikuti total polong: **0 → Baseline 2024**,
  **≥30 → 2050-an**, **≥80 → 2080-an**. Fase hanya mengubah langit dan banner
  (tidak mengubah skor atau kecepatan).
- Badge: Raja Panen (≥180) · Ahli Bedeng (≥100) · Petani Rapi (≥50) ·
  Penata Ladang (≥20) · Bibit Baru.

---

## Papan skor

Disimpan di `localStorage` browser (per laptop), 5 skor terbaik. Menu utama
menampilkan rekor tiap game. Keempat game punya papan yang terpisah.

| Kunci | Isi |
|---|---|
| `jagabuncis.lb.v1` | papan skor Jaga Buncis (diurutkan dari `yield` t/ha) |
| `panenkilat.lb.v1` | papan skor Panen Kilat (diurutkan dari `yield` t/ha) |
| `ulatbuncis.lb.v1` | papan skor Ulat Buncis (diurutkan dari `pods`, lalu `len`) |
| `susunbuncis.lb.v1` | papan skor Susun Buncis (`{name, pods, lines, ts}`, diurutkan dari `pods`, lalu `lines`, lalu waktu simpan) |
| `jagabuncis.name` | nama terakhir (game 1) |
| `panenkilat.name` | nama terakhir (game 2) |
| `ulatbuncis.name` | nama terakhir (game 3) |
| `susunbuncis.name` | nama terakhir (game 4) |
| `buncis.muted` | mute bersama: musik + efek suara di menu dan keempat game (`1` = mati) |

**Reset antar sesi stand:** buka DevTools (F12) → Console →

```js
localStorage.removeItem('jagabuncis.lb.v1');
localStorage.removeItem('panenkilat.lb.v1');
localStorage.removeItem('ulatbuncis.lb.v1');
localStorage.removeItem('susunbuncis.lb.v1');
```

## Angka yang dipakai

Semua angka acuan diambil dari laporan, bukan komputasi ulang:

| Sumber | Nilai |
|---|---|
| Baseline M0 2024 | 5,68 t/ha |
| M3 (2070-an) | 6,19 t/ha (puncak, +9,0%) |
| M4 (2080-an) | 5,44 t/ha (−4,2%) |
| Acuan BPS | 7,00 t/ha |
| Cekaman panas M0 | 13 hari (Tmax > 30 °C) |

Keempat game **tidak memanggil `sim_engine.js`** dan tidak mengubah file
simulator maupun laporan. Kalau angka laporan berubah, cukup sesuaikan
konstanta di bagian atas `game.js` masing-masing.

## Menyesuaikan kesulitan

**Jaga Buncis** (`jaga-buncis/game.js`, objek `CFG`):

- `threatLife` — umur gangguan sebelum lolos (default 1600 ms).
- `waves[i].spawnEvery` / `waves[i].maxAlive` — kerapatan gangguan.
- `yieldSave` / `yieldMiss` — besar perubahan panen per kejadian.

**Panen Kilat** (`panen-kilat/game.js`, objek `CFG`):

- `phases[i].spawnEvery` — jeda kemunculan objek.
- `phases[i].burst` — jumlah objek per kemunculan.
- `phases[i].mix` — proporsi polong / bunga / batu.
- `gravity` dan `phases[i].speed` — tinggi lompatan dan kecepatan.
- `podGain` / `flowerPenalty` / `rockPenalty` — besar perubahan panen.

**Ulat Buncis** (`ulat-buncis/game.js`, objek `CFG`):

- `duration` — lama satu ronde (ms).
- `baseSpeed` / `speedPerPod` / `maxSpeed` — kecepatan awal, tambahan per
  polong, dan batas atas (petak per detik).
- `grow` — tambahan ruas per polong.
- `phases[i].at` — jumlah polong yang memicu pergantian fase.
- `lossPerPod` — ilustrasi t/ha panen hilang per polong di layar hasil.

**Susun Buncis** (`susun-buncis/game.js`):

- `CFG.phases[i].at` — jumlah polong yang memicu pergantian fase langit
  (default 0 / 30 / 80).
- `SHAPES` — daftar bentuk potongan; `weight` makin besar makin sering muncul,
  `rows` (string `"X."`) menentukan sel-selnya. Tambah atau ubah bobot di sini
  kalau ingin lebih mudah/sulit.
- `BADGES` — ambang minimal dan nama badge layar hasil.
- `PALETTE` — warna 5 jenis ubin (hanya tampilan).
- Rumus skor ada di `placePiece()`: `gain = petak unik dibersihkan × jumlah
  garis sekaligus`.

**Musik & aba-aba** (`music.js`, `fx.js`):

- `BPM` (138), `BARS` (pola melodi/bass/akor 8 bar), `MASTER_VOL` (0,9) di
  `music.js` — ubah kalau ingin tempo lain atau musik lebih pelan.
- `STEP_MS` (760 ms per angka) dan `GO_MS` (620 ms untuk "Mulai!") di `fx.js`.
- `CACHE` (nama cache) di `sw.js` — naikkan versinya kalau ingin memaksa
  semua perangkat mengambil cache baru setelah file diubah (saat ini
  `buncis-pwa-v3`).

## Mode uji (untuk pengembang)

Tambahkan parameter `?dev=...` pada URL game. Semua mode uji melewati aba-aba
3-2-1 (langsung mulai) kecuali `?dev=count`.

**Jaga Buncis** (`jaga-buncis/index.html`):

| URL | Kegunaan |
|---|---|
| `?dev=on` | langsung mulai, banner dipersingkat |
| `?dev=count` | alur mulai normal: tampilkan aba-aba 3-2-1 dulu (cek tampilan) |
| `?dev=auto` | bot menangkal semua gangguan (uji alur penuh) |
| `?dev=end` | lompat ke layar hasil dengan skor contoh |
| `?dev=threat` | tiga gangguan diam untuk cek tampilan |
| `?dev=board` | papan skor dengan data contoh |

**Panen Kilat** (`panen-kilat/index.html`):

| URL | Kegunaan |
|---|---|
| `?dev=on` | langsung mulai |
| `?dev=count` | alur mulai normal: tampilkan aba-aba 3-2-1 dulu (cek tampilan) |
| `?dev=auto` | bot menebas polong (uji alur penuh + simpan skor) |
| `?dev=end` | lompat ke layar hasil dengan skor contoh |
| `?dev=scene` | empat objek diam untuk cek tampilan |
| `?dev=trail` | jejak tebasan, kilat, dan teks skor diam untuk cek tampilan |
| `?dev=board` | papan skor dengan data contoh |

**Ulat Buncis** (`ulat-buncis/index.html`):

| URL | Kegunaan |
|---|---|
| `?dev=on` | langsung mulai (tanpa bot, ulat jalan lurus) |
| `?dev=count` | alur mulai normal: tampilkan aba-aba 3-2-1 dulu (cek tampilan) |
| `?dev=auto` | bot mencari polong lewat flood fill (uji alur penuh + simpan skor) |
| `?dev=end` | lompat ke layar hasil dengan skor contoh |
| `?dev=pause` | langsung mulai lalu jeda untuk cek layar jeda |
| `?dev=scene` | ulat dan polong diam untuk cek tampilan |
| `?dev=board` | papan skor dengan data contoh |

**Susun Buncis** (`susun-buncis/index.html`):

| URL | Kegunaan |
|---|---|
| `?dev=on` | langsung mulai (papan kosong, 3 potongan acak, tanpa bot) |
| `?dev=count` | alur mulai normal: tampilkan aba-aba 3-2-1 dulu (cek tampilan) |
| `?dev=auto` | bot menempatkan potongan tiap 70 ms (uji alur penuh + simpan skor) |
| `?dev=end` | lompat ke layar hasil dengan skor contoh (124 polong) |
| `?dev=scene` | papan contoh + potongan terpilih + ghost hijau untuk cek tampilan |
| `?dev=board` | papan skor dengan data contoh (Rani, Bagas, Nadia) |

## Catatan untuk hari-H

- Gunakan layar penuh (F11) agar tidak ada kolom alamat browser.
- Sebelum pengunjung datang, klik sekali area kosong di menu (atau tombol 🔊)
  supaya musik langsung menyala — browser butuh satu klik/interaksi sebelum
  boleh membunyikan audio. Setelah itu musik terus mengalun.
- Tes dulu volume laptop di ruangan; atur volume sistem kalau terlalu keras.
- Tes dulu di laptop yang akan dipakai; resolusi 1280×720 ke atas aman.
- Untuk HP/tablet: bisa dibuka **tegak (portrait) maupun mendatar
  (landscape)** — tampilan HP tegak sudah responsif penuh tanpa panggung
  diperkecil. Buka link GitHub Pages, lalu pasang ke layar utama lewat tombol
  **📲 Pasang ke layar utama** (Android/desktop) atau **Bagikan → Tambah ke
  Layar Utama** (iPhone/iPad). Musik menyala setelah sentuhan pertama.
- Di Ulat Buncis, HP/tablet bisa memakai tombol panah di kanan bawah ladang
  atau menggeser jari di ladang. Jaga Buncis cukup tap; Panen Kilat geser
  jari. Susun Buncis bisa **drag** potongan dari baki, atau **ketuk potongan
  lalu ketuk petak** di papan (lebih nyaman di layar sentuh kecil).
- Reset papan skor sebelum acara (lihat perintah di atas). Ingat: skor & nama
  tersimpan per perangkat, jadi laptop dan tablet punya papan terpisah.
- Cadangan: siapkan kartu cetak berisi 5 skenario dan kunci jawabannya kalau
  laptop bermasalah.
