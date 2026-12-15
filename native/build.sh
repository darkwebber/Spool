#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
app="${SPOOL_BUILD_DIR:-.local}/Spool.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources/.local"
cp native/Info.plist "$app/Contents/"
mkdir -p .local/Spool.iconset
swift native/Icon.swift .local/Spool.iconset
iconutil -c icns .local/Spool.iconset -o "$app/Contents/Resources/Spool.icns"
cp native/notes.mjs processing.mjs local.mjs clip.mjs "$app/Contents/Resources/"
cp .local/base.bin .local/sound "$app/Contents/Resources/.local/"
swiftc -target "$(uname -m)-apple-macos15.0" -swift-version 5 -parse-as-library native/Audio.swift native/Grain.swift native/Interface.swift native/Spool.swift -o "$app/Contents/MacOS/Spool" -O
codesign --force --sign - "$app/Contents/Resources/.local/sound"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
echo "Built $app"
