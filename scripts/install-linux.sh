#!/usr/bin/env bash
# Build rilis lalu pasang ke ~/.local (binary, ikon, entri menu, autostart opsional).
set -euo pipefail
cd "$(dirname "$0")/.."
npm install
npm run tauri build -- --no-bundle
BIN=src-tauri/target/release/peg-dock
mkdir -p ~/.local/bin ~/.local/share/applications ~/.local/share/icons/hicolor/256x256/apps
install -m755 "$BIN" ~/.local/bin/peg-dock
install -m644 src-tauri/icons/128x128@2x.png ~/.local/share/icons/hicolor/256x256/apps/peg-dock.png
cat > ~/.local/share/applications/peg-dock.desktop <<D
[Desktop Entry]
Type=Application
Name=Peg-Dock
Comment=Papan desktop cozy: to-do, sticky, fokus, jurnal, pet
Exec=$HOME/.local/bin/peg-dock
Icon=peg-dock
Categories=Utility;
Terminal=false
D
echo "Terpasang. Cari 'Peg-Dock' di menu aplikasi."
