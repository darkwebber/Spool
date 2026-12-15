#!/bin/sh
set -eu
cd "$(dirname "$0")"
staging=$(mktemp -d)
trap 'rm -rf "$staging"' EXIT
mkdir "$staging/Spool"
mkdir "$staging/Spool/native"
cp native/Icon.swift native/README.md native/Audio.swift native/Grain.swift native/Interface.swift native/Spool.swift native/Verify.swift native/Info.plist native/build.sh native/notes.mjs "$staging/Spool/native/"
mkdir "$staging/Spool/web" "$staging/Spool/docs" "$staging/Spool/tools"
cp web/office.js web/app.js web/boot.js web/demo.js web/desk.css web/interactions.js web/player.js web/recorder.css web/spool.svg "$staging/Spool/web/"
cp docs/pocket.jpg docs/studio.jpg docs/rewind.gif "$staging/Spool/docs/"
cp tools/office.mjs tools/demo.mjs "$staging/Spool/tools/"
cp package.json package-lock.json package.sh .prettierrc.json .gitignore "$staging/Spool/"
cp processing.mjs Activity.swift activity.mjs OFFICE.md LICENSE README.md CONTRIBUTING.md archive.mjs index.html server.mjs clip.mjs local.mjs sound.swift vision.swift verify.mjs 'Office Mac.md' 'Start Live Agent.command' 'Set Up Spool.command' "$staging/Spool/"
out="$PWD/Spool-Mac.zip"
(cd "$staging" && zip -q -X -r Spool-Mac.zip Spool)
mv "$staging/Spool-Mac.zip" "$out"
unzip -t "$out"
