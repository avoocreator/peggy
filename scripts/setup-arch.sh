#!/usr/bin/env bash
# Pasang semua kebutuhan build di Arch / CachyOS.
set -euo pipefail
sudo pacman -S --needed --noconfirm \
  webkit2gtk-4.1 base-devel curl wget file openssl appmenu-gtk-module \
  libappindicator-gtk3 librsvg xdotool \
  gst-plugins-base gst-plugins-good gst-libav \
  nodejs npm rustup
rustup default stable
echo "Siap. Lanjut: npm install && npm run tauri dev"
