#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ ! -x .local/vision || ! -x .local/sound || ! -f .local/base.bin ]]; then
  echo 'Run Set Up Spool.command first.'
  exit 1
fi
url=http://127.0.0.1:4873
open_spool_preview() {
  open -a 'Google Chrome' "$url/" || open "$url/"
}
if curl -fsS "$url/status" >/dev/null 2>&1; then
  open_spool_preview
else
  (sleep 1; open_spool_preview) &
  node server.mjs
fi
