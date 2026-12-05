# Peg-Dock

Papan pegboard cozy sekaligus dock untuk desktop. Papan mulai **kosong**; kamu menempel widget sendiri lewat tombol ＋ (atau pilih template Fokus/Kerja/Santai): To-Do (carry-over), Sticky Notes, Pin File/Folder, Fokus FM (pomodoro + ambient), Google Calendar (iCal), Jurnal, Progress Card, Quick Capture, Window Room, Polaroid, Pet animasi + Koin Fokus + Wardrobe, 8 tema, SFX di setiap aksi.

Stack: Tauri 2 (Rust) + React 19 + TypeScript + Vite. State lewat store kecil sendiri (tanpa Zustand/Tailwind/Framer Motion).

## Peg-Dock
- **Dock aplikasi**: aplikasi favorit (pin) dan yang sedang terbuka tergantung di peg; klik untuk membuka/mengaktifkan, ✕ untuk menutup jendela.
- **Status sistem**: baterai, volume (knob: geser atau klik untuk bisu), wifi, sebagai tag kertas.
- **Taskbar Windows** otomatis di-autohide saat app berjalan (bisa dimatikan di Pengaturan) dan dikembalikan saat keluar. Jika app crash, taskbar bisa tetap tersembunyi: matikan autohide di Pengaturan Windows.
- Mode atur (ikon kotak-kotak): geser (menempel ke grid peg), ubah ukuran lewat sudut kanan-bawah, lepas dengan ✕.
- Pengguna Pelan-Pelan lama: tata letak dan data dimigrasi otomatis (folder data lama disalin sekali).

## Widget
Kerja: To-do, Kanban, Kebiasaan (stempel + streak, semua beres = +3 koin/hari), Tautan cepat, Progres, Jurnal. Waktu: Fokus FM, Kalender, Hitung mundur, Stopwatch, Jam dunia, Tanggal, Jam. Sistem: Dock aplikasi, Status sistem, Monitor CPU/RAM, Tombol cepat (mode gelap, senyap, tangkap layar, kunci), Riwayat clipboard (hanya di memori). Fun: Sedang diputar (SMTC di Windows, `playerctl` di Linux), Papan coret, Kalkulator, Pet. Dekor: Jendela, Polaroid, Rak, Kartu nama. Plus sticky note.

Papan: banyak papan (Ctrl+Alt+←/→), undo/redo (Ctrl+Z / Ctrl+Shift+Z), ⚙ per widget (warna kertas, judul, kunci posisi, gandakan, urutan), bagikan susunan lewat kode teks, laci dengan kategori dan pencarian.

## Prasyarat (Windows)
- Node.js LTS
- Rust (toolchain MSVC) + Visual Studio C++ Build Tools
- WebView2 (sudah ada di Windows 11)

## Perintah
```
npm install
npm run tauri dev      # jalankan app
npm run tauri build    # installer NSIS/MSI di src-tauri/target/release/bundle
npm test               # tes ICS parser dan kontras tema
npm run typecheck
npm run assets         # buat ulang sprite pet + audio (butuh Python, Pillow, numpy)
npm run fonts          # opsional: unduh font Fontsource
```
Saat `npm run dev` saja (tanpa Tauri) app tetap jalan di browser dengan penyimpanan localStorage.

## Linux (Arch / CachyOS)
```
bash scripts/setup-arch.sh      # paket sistem + Rust
npm install && npm run tauri dev
bash scripts/install-linux.sh   # build rilis + pasang ke ~/.local + entri menu
```
Catatan:
- **X11**: always-on-bottom dan hotkey global (Alt+D) berfungsi.
- **Wayland (default KDE/GNOME di CachyOS)**: compositor tidak mengizinkan jendela "selalu di dasar" maupun hotkey global dari aplikasi. Papan jadi jendela biasa tanpa bingkai; buka lewat ikon tray/menu. Untuk pengalaman penuh, login ke sesi X11, atau pakai aturan jendela KDE (Window Rules → Keep below, skip taskbar).
- Audio butuh `gst-plugins-base/good` (ada di setup-arch.sh) agar file .ogg terdecode.
- Jendela kosong? `WEBKIT_DISABLE_DMABUF_RENDERER=1` sudah diatur otomatis.
- Semua ini belum diuji di Linux sungguhan.

## Hotkey
Alt+D: bawa papan ke depan / kembalikan ke dasar. Alt+Shift+D: catat cepat (bisa diubah di Pengaturan).

## Status verifikasi — baca ini
- Frontend: typecheck bersih (dengan stub tipe), bundle esbuild berjalan, dicek lewat screenshot Playwright di 8 tema, dan tes ICS lulus.
- **Backend Rust belum pernah dikompilasi atau dijalankan** (lingkungan pembuatan tanpa internet/Rust). Kemungkinan ada error kompilasi kecil (versi API plugin Tauri); perbaiki sesuai pesan `cargo`.
- Perilaku khusus Windows (Win+D, multi-monitor, DPI, always-on-bottom) harus diuji di perangkat nyata. Jika gagal, mulai dari `src-tauri/src/window.rs`.
- Dock/status Windows (`src-tauri/src/desk.rs`: daftar jendela, ikon, volume, baterai, wifi via `netsh`, autohide taskbar) **belum dikompilasi/diuji**; hanya tampilannya yang dicek di browser dengan data tiruan.
- Widget baru ditambah lewat klik di laci (belum drag dari laci ke papan).
- Tahap 2 (`src-tauri/src/extra.rs`: media, CPU/RAM, mode gelap/senyap via registry, plugin clipboard) belum dikompilasi/diuji; UI-nya dicek di browser dengan data tiruan. Tombol "senyap" memakai pengaturan notifikasi Windows (ToastEnabled).
- Belum ada: ikon asli file/aplikasi untuk Pin (memakai ikon generik).
- Parser iCal buatan sendiri (`src/widgets/calendar/ics.ts`), bukan library.
- Font bawaan di `public/fonts` adalah fallback; `npm run fonts` untuk font yang diinginkan.

Aset (sprite, audio, ilustrasi) dibuat sendiri lewat skrip di `tools/`; lihat ASSETS.md.
