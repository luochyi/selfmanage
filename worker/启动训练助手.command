#!/bin/zsh
set -eu
cd -- "${0:A:h}"
export PATH="/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS:$PATH"
for binary in "$HOME"/.nvm/versions/node/v*/bin/node(NOn) /opt/homebrew/bin/node /usr/local/bin/node "${commands[node]-}"; do
  if [[ -x "$binary" ]] && "$binary" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)'; then
    exec "$binary" main.js "${1:-start}"
  fi
done
echo '请先安装 Node.js 22.15 或更新版本。'
exit 1
