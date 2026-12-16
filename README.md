<div align="center">
  <img src="public/icon.png" alt="Peg-Dock" width="112" />
  <h1>Peg-Dock</h1>
  <p>Papan pegboard dan dock aplikasi mengambang untuk desktop Windows dan Linux.<br/>Mulai dari papan kosong, lalu tempel widget, catatan, folder, dan teman kecil animasi sesuai cara kerjamu.</p>

  <p>
    <img src="https://img.shields.io/badge/Tauri_2-Rust-2B2118?style=flat-square&logo=tauri&logoColor=FFC131" alt="Tauri 2" />
    <img src="https://img.shields.io/badge/React_19-TypeScript-B8361F?style=flat-square&logo=react&logoColor=FFF4DC" alt="React 19" />
    <img src="https://img.shields.io/badge/Windows-10%2F11-D2452B?style=flat-square" alt="Windows 10/11" />
    <img src="https://img.shields.io/badge/Linux-X11_%2F_Wayland-4F7F2E?style=flat-square" alt="Linux" />
  </p>

  <p>
    <a href="#unduh--instalasi">Unduh</a> ·
    <a href="#cara-kerja-peg-dock">Cara Kerja</a> ·
    <a href="#fitur-utama">Fitur</a> ·
    <a href="#pet--wardrobe">Pet & Aset</a> ·
    <a href="#29-widget">Widget</a> ·
    <a href="#8-tema--warna-kustom">Tema</a> ·
    <a href="#pintasan-keyboard">Pintasan</a> ·
    <a href="#pengembangan-lokal">Pengembangan</a>
  </p>
</div>

<br />

<div align="center">
  <img src="docs/assets/pets/calico.gif" alt="Kucing Calico" width="64" />
  <img src="docs/assets/pets/owl.gif" alt="Burung Hantu Mini" width="64" />
  <img src="docs/assets/pets/capy.gif" alt="Capybara Mini" width="64" />
  <img src="docs/assets/pets/axo.gif" alt="Axolotl" width="64" />
  <img src="docs/assets/pets/shiba.gif" alt="Shiba Inu" width="64" />
  <img src="docs/assets/pets/fox.gif" alt="Rubah Kecil" width="64" />
  <img src="docs/assets/pets/origami.gif" alt="Burung Origami" width="64" />
  <img src="docs/assets/pets/crtbot.gif" alt="Mini CRT-Bot" width="64" />
</div>

---

## Cara Kerja Peg-Dock

Peg-Dock terdiri dari tiga permukaan yang berjalan dalam satu aplikasi ringan:

1. **Papan Pegboard Desktop** (`always-on-bottom`): papan latar di desktop yang mulai dalam keadaan kosong. Kamu bisa memakai template awal (**Fokus**, **Kerja**, atau **Santai**) atau menyusun sendiri dari laci berisi **29 widget**, sticky note, dan pin file.
2. **Peg-Dock Bar**: bar mengambang di bagian bawah layar berisi aplikasi yang disematkan dan jendela yang sedang terbuka, lengkap dengan tag status baterai, volume (geser atau klik untuk bisu), serta Wi-Fi.
3. **Catat Cepat (Quick Capture)**: jendela ringkas yang muncul lewat pintasan global untuk langsung menyimpan teks ke Sticky Note, To-Do, atau Jurnal tanpa membuka papan penuh.

> **Alur mulai cepat:** Jalankan Peg-Dock -> pilih template awal atau klik tombol **`＋`** untuk menempel widget -> klik kanan ikon di dock bar untuk menyematkan aplikasi favoritmu.

---

## Fitur Utama

- **Dock pintar untuk manajemen jendela**: pin/unpin aplikasi lewat klik kanan langsung di ikon bar dengan efek pembesaran saat hover. Klik ikon saat jendela sedang fokus untuk me-minimize jendela tersebut, atau klik dari jendela lain untuk mengangkatnya ke depan. Dilengkapi tag status baterai, volume, dan pemilih jaringan Wi-Fi langsung dari bar.
- **Tata letak bebas & multi-papan**: aktifkan mode atur untuk menggeser widget dengan snap ke grid, ubah ukuran dari sudut kanan bawah, kunci posisi, duplikasi, atau ganti warna dan judul tiap kartu. Papan mendukung undo/redo dan banyak halaman papan.
- **Ramah screen share & taskbar**: jendela Peg-Dock memakai flag `WS_EX_TOOLWINDOW` agar tidak ikut memenuhi tab *Applications* saat screen share (misalnya di Discord) maupun `Alt+Tab`. Taskbar Windows bisa disembunyikan otomatis selama aplikasi aktif, dijaga oleh proses `--taskbar-watchdog` terpisah serta tombol keluar bersih di Pengaturan agar taskbar kembali normal walau aplikasi berhenti mendadak.
- **Backup & berbagi papan**: ekspor dan impor seluruh data maupun susunan papan dalam format **ZIP** atau **JSON** lewat Pengaturan.

---

## Pet & Wardrobe

Setiap tema punya pet 48x48 piksel pasangan dengan 7 animasi (`idle`, `focus`, `rest`, `sleep`, `happy`, `click`, `walk`) yang berjalan di dasar papan. Kamu juga bisa mengunci pilihan pet di Wardrobe agar tidak berubah saat mengganti tema.

<table>
  <tr>
    <td align="center" width="25%">
      <img src="docs/assets/pets/calico.gif" alt="Kucing Calico" width="76" /><br />
      <b>Kucing Calico</b><br />
      <sub>Sunny Retro Pegboard</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/assets/pets/owl.gif" alt="Burung Hantu Mini" width="76" /><br />
      <b>Burung Hantu Mini</b><br />
      <sub>Midnight Lo-Fi Desk</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/assets/pets/capy.gif" alt="Capybara Mini" width="76" /><br />
      <b>Capybara Mini</b><br />
      <sub>Matcha &amp; Corkboard</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/assets/pets/axo.gif" alt="Axolotl" width="76" /><br />
      <b>Axolotl</b><br />
      <sub>Y2K Pastel OS</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="25%">
      <img src="docs/assets/pets/shiba.gif" alt="Shiba Inu" width="76" /><br />
      <b>Shiba Inu</b><br />
      <sub>Japanese Stationery</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/assets/pets/fox.gif" alt="Rubah Kecil" width="76" /><br />
      <b>Rubah Kecil</b><br />
      <sub>Warm Library</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/assets/pets/origami.gif" alt="Burung Origami" width="76" /><br />
      <b>Burung Origami</b><br />
      <sub>Architect Blueprint</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/assets/pets/crtbot.gif" alt="Mini CRT-Bot" width="76" /><br />
      <b>Mini CRT-Bot</b><br />
      <sub>Retro CRT / Cyber</sub>
    </td>
  </tr>
</table>

### Koin Fokus & Aksesori Wardrobe

Aktivitas harian di papan memberi **Koin Fokus** untuk membuka 9 aksesori pet, 5 dekorasi rak, dan 3 gaya klip/pin (selain **Bunga** yang terbuka gratis dari awal):

- **Sesi Pomodoro selesai**: +10 koin (maksimal 4x per hari)
- **Jurnal harian**: +5 koin (maksimal 1x per hari)
- **Semua kebiasaan hari ini selesai**: +3 koin (maksimal 1x per hari)
- **To-Do selesai**: +2 koin (maksimal 5x per hari, minimal 3 huruf & 30 detik setelah dibuat)

<div align="center">
  <table>
    <tr>
      <td align="center"><img src="docs/assets/acc/acc-flower.png" alt="Bunga" width="42" /><br /><sub>Bunga (0)</sub></td>
      <td align="center"><img src="docs/assets/acc/acc-beanie.png" alt="Kupluk" width="42" /><br /><sub>Kupluk (15)</sub></td>
      <td align="center"><img src="docs/assets/acc/acc-party.png" alt="Topi pesta" width="42" /><br /><sub>Topi pesta (20)</sub></td>
      <td align="center"><img src="docs/assets/acc/acc-bowtie.png" alt="Dasi kupu-kupu" width="42" /><br /><sub>Dasi kupu-kupu (20)</sub></td>
      <td align="center"><img src="docs/assets/acc/acc-glasses.png" alt="Kacamata bulat" width="42" /><br /><sub>Kacamata bulat (25)</sub></td>
      <td align="center"><img src="docs/assets/acc/acc-scarf.png" alt="Syal" width="42" /><br /><sub>Syal (25)</sub></td>
      <td align="center"><img src="docs/assets/acc/acc-sunglasses.png" alt="Kacamata hitam" width="42" /><br /><sub>Kacamata hitam (30)</sub></td>
      <td align="center"><img src="docs/assets/acc/acc-headphones.png" alt="Headphone" width="42" /><br /><sub>Headphone (35)</sub></td>
      <td align="center"><img src="docs/assets/acc/acc-crown.png" alt="Mahkota" width="42" /><br /><sub>Mahkota (60)</sub></td>
    </tr>
  </table>
</div>

---

## 29 Widget

Laci widget mendukung pencarian dan dibagi ke 5 kategori (ditambah sticky note & pin file bebas di papan):

| Kategori | Daftar Widget |
| --- | --- |
| **Kerja** | **To-do** (carry-over otomatis), **Kanban** (3 kolom), **Kebiasaan** (stempel + streak), **Tautan cepat**, **Pin folder** (6 pilihan model folder, klik untuk buka di Explorer), **GitHub** (grafik kontribusi 3B/6B/1T, streak, 3 repo & 3 commit terbaru), **Progres**, **Jurnal** |
| **Waktu** | **Fokus FM** (Pomodoro + 3 suara ambient & impor audio lokal), **Kalender** (sinkronisasi iCal Google Calendar + agenda lokal), **Hitung mundur**, **Stopwatch**, **Jam dunia**, **Tanggal**, **Jam** |
| **Sistem** | **Status sistem** (tag baterai, volume, Wi-Fi), **Monitor sistem** (jarum analog CPU & RAM), **Tombol cepat** (mode gelap, senyap notifikasi, tangkap layar, kunci), **Riwayat clipboard** (tersimpan di memori) |
| **Fun** | **Sedang diputar** (kaset media SMTC Windows / `playerctl` Linux), **Playlist Spotify** (pin playlist atau album publik dengan cover lokal, daftar lagu, kontrol transport SMTC, gelombang stereo, auto-play ke Spotify Desktop beserta auto-minimize jendela), **Papan coret**, **Kalkulator**, **Pet** |
| **Dekor** | **Jendela** (langit & cuaca dinamis), **Cuaca & suhu** (°C/°F + prakiraan 4 hari via Open-Meteo), **Bingkai foto** (1 bingkai tunggal dengan 7 gaya frame & drag-and-drop gambar), **Rak**, **Kartu nama** |

---

## 8 Tema & Warna Kustom

Setiap tema mengubah warna papan, kertas kartu, pola latar belakang, tipografi display, dan pet bawaan. Di Pengaturan kamu juga bisa mengaktifkan mode gelap otomatis berdasarkan jam, atau membuat palet warna sendiri (manual maupun diekstrak langsung dari gambar pilihanmu).

| Tema | Palet | Pola Latar | Nuansa | Pet Bawaan |
| --- | --- | --- | --- | --- |
| **Sunny Retro Pegboard** | ![#E8A317](https://img.shields.io/badge/-%20-E8A317?style=flat-square) ![#D2452B](https://img.shields.io/badge/-%20-D2452B?style=flat-square) | Pegboard | Pegboard mustard, radio terakota | Kucing Calico |
| **Midnight Lo-Fi Desk** | ![#222842](https://img.shields.io/badge/-%20-222842?style=flat-square) ![#FFC24B](https://img.shields.io/badge/-%20-FFC24B?style=flat-square) | Pegboard | Navy-charcoal, cahaya lampu hangat | Burung Hantu Mini |
| **Matcha & Corkboard** | ![#C99B66](https://img.shields.io/badge/-%20-C99B66?style=flat-square) ![#4F7F2E](https://img.shields.io/badge/-%20-4F7F2E?style=flat-square) | Cork | Papan gabus, kertas kraft, hijau matcha | Capybara Mini |
| **Y2K Pastel OS** | ![#DCD0F7](https://img.shields.io/badge/-%20-DCD0F7?style=flat-square) ![#D42A80](https://img.shields.io/badge/-%20-D42A80?style=flat-square) | Grid | Grid lavender, jendela piksel retro | Axolotl |
| **Japanese Stationery** | ![#F4ECDA](https://img.shields.io/badge/-%20-F4ECDA?style=flat-square) ![#C8372D](https://img.shields.io/badge/-%20-C8372D?style=flat-square) | Dots | Kertas jurnal titik, merah hanko | Shiba Inu |
| **Warm Library** | ![#2F4A3A](https://img.shields.io/badge/-%20-2F4A3A?style=flat-square) ![#B8893A](https://img.shields.io/badge/-%20-B8893A?style=flat-square) | Felt | Flanel hijau tua, aksen kuningan & walnut | Rubah Kecil |
| **Architect Blueprint** | ![#1D4B99](https://img.shields.io/badge/-%20-1D4B99?style=flat-square) ![#FFE14D](https://img.shields.io/badge/-%20-FFE14D?style=flat-square) | Blueprint | Grid kobalt, kertas kalkir, kuning teknis | Burung Origami |
| **Retro CRT / Cyber** | ![#0B120D](https://img.shields.io/badge/-%20-0B120D?style=flat-square) ![#FFB000](https://img.shields.io/badge/-%20-FFB000?style=flat-square) | CRT | Dot-matrix hitam, fosfor hijau & amber | Mini CRT-Bot |

---

## Pintasan Keyboard

| Pintasan | Fungsi | Catatan |
| --- | --- | --- |
| `Alt + D` | Tampilkan / sembunyikan papan ke dasar desktop | Bisa diubah di Pengaturan |
| `Alt + Shift + D` | Buka jendela Catat Cepat | Bisa diubah di Pengaturan |
| `Ctrl + Alt + ←` / `→` | Pindah antar papan | Berlaku saat papan aktif |
| `Ctrl + Z` | Undo perubahan tata letak papan | Berlaku saat papan aktif |
| `Ctrl + Shift + Z` / `Ctrl + Y` | Redo perubahan tata letak papan | Berlaku saat papan aktif |

---

## Unduh & Instalasi

### Windows (Rilis Jadi)

Ambil build Windows 64-bit dari halaman [GitHub Releases](https://github.com/avoocreator/peggy/releases):

- **`Peg-Dock_*_x64-setup.exe`** (disarankan): installer NSIS yang membuat shortcut Start Menu/Desktop dan mengecek WebView2 Runtime.
- **`Peg-Dock-Portable-x64.exe`**: versi portabel tanpa instalasi, tinggal klik dua kali untuk menjalankan.

> Karena aplikasi ini belum memakai sertifikat *code signing* berbayar, jika Windows SmartScreen memunculkan *"Windows protected your PC"*, klik **More info** lalu pilih **Run anyway**.

### Linux (Arch / CachyOS)

```bash
bash scripts/setup-arch.sh      # pasang dependensi sistem & Rust
npm install && npm run tauri dev
bash scripts/install-linux.sh   # build rilis + pasang ke ~/.local + entri menu
```

Catatan untuk pengguna Linux:
- **X11**: mode `always-on-bottom` dan pintasan global (`Alt+D`) berjalan normal.
- **Wayland**: compositor Wayland membatasi aplikasi menaruh jendela selalu di dasar desktop dan mendaftarkan pintasan global, sehingga papan berjalan sebagai jendela tanpa bingkai (bisa diatur lewat Window Rules DE masing-masing dan ikon tray).
- **Audio & Render**: `gst-plugins-base` dan `gst-plugins-good` diperlukan untuk memutar file `.ogg`; variabel `WEBKIT_DISABLE_DMABUF_RENDERER=1` sudah diatur otomatis. Dukungan Linux belum diuji langsung di mesin Linux nyata.

---

## Pengembangan Lokal

### Prasyarat (Windows)

- **Node.js** LTS
- **Rust** toolchain (`msvc`) + Visual Studio C++ Build Tools
- **WebView2 Runtime** (sudah terpasang di Windows 11)

### Perintah

```bash
npm install
npm run tauri dev            # jalankan mode pengembangan desktop
npm run release:win          # build installer NSIS Windows (.exe) di src-tauri/target/release/bundle/nsis/
npx tauri build --no-bundle  # build binary standalone di src-tauri/target/release/peg-dock.exe
npm test                     # jalankan tes Vitest (ICS parser & kontras tema)
npm run typecheck            # cek TypeScript (tsc --noEmit)
npm run build                # build frontend produksi (dist/)
npm run assets               # generate ulang sprite pet & audio (butuh Python, Pillow, numpy)
npm run fonts                # opsional: unduh font Fontsource lokal
```

Saat menjalankan `npm run dev` tanpa Tauri, aplikasi tetap terbuka di browser memakai penyimpanan `localStorage` untuk UI.

---

## Stack & Aset Internal

- **Stack**: Tauri 2 (Rust) + React 19 + TypeScript + Vite. State manajemen dibangun ringan tanpa library eksternal (tanpa Zustand, Tailwind, atau Framer Motion).
- **Aset**:
  - 8 sprite sheet pet 48x48 + 9 aksesori per pet di `src/assets/sprites/` (dibuat lewat `tools/gen_pets.py`).
  - 38 file SFX + 3 suara ambient (`brown.ogg`, `cafe.ogg`, `rain.ogg`) di `src/assets/sfx/` dan `src/assets/ambient/` (disintesis lewat `tools/gen_audio.py`).
  - Preview GIF animasi dan ikon aksesori README berada di `docs/assets/`.
  - Rincian aset & lisensi font tersedia di [ASSETS.md](ASSETS.md).
