#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
echo 'Spool · Local setup for macOS 14+'
echo 'This installs missing Homebrew packages and downloads the multilingual Whisper base model. No account details are copied.'
command -v brew >/dev/null || { echo 'Install Homebrew first with IT approval. See https://brew.sh'; exit 1; }
xcrun --find swiftc >/dev/null || { echo 'Apple Command Line Tools required. Run xcode-select --install'; exit 1; }
for pkg in node ffmpeg whisper-cpp; do
  bin=$pkg
  [[ $pkg == whisper-cpp ]] && bin=whisper-cli
  command -v "$bin" >/dev/null || brew install "$pkg"
done
mkdir -p .local
hash=465707469ff3a37a2b9b8d8f89f2f99de7299dac
if ! echo "$hash  .local/base.bin" | shasum -c - >/dev/null 2>&1; then
  curl -fSL --retry 2 https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin -o .local/model.part
  echo "$hash  .local/model.part" | shasum -c -
  mv .local/model.part .local/base.bin
fi
swiftc -swift-version 6 Activity.swift -o .local/activity
swiftc sound.swift -o .local/sound
swiftc vision.swift -o .local/vision
node verify.mjs
echo 'Setup complete. For optional Codex access, run codex login on this Mac. Start with Start Live Agent.command.'
