#!/bin/zsh
# Installs a launchd job that turns topics picked on GitHub into NotebookLM videos on this Mac
# (decision 14): every 15 minutes while the Mac is awake, and once at login/wake.
# Remove with: launchctl bootout gui/$(id -u)/com.loveathome.video-studio.picked && rm ~/Library/LaunchAgents/com.loveathome.video-studio.picked.plist
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)"
need() { command -v "$1" || { echo "$1 not found: $2" >&2; exit 1; }; }
NPM="$(need npm 'install Node.js')"
CLAUDE="$(need claude 'install Claude Code and run claude auth login')"
GH="$(need gh 'install GitHub CLI and run gh auth login')"
FFMPEG="$(need ffmpeg 'brew install ffmpeg')"
LABEL=com.loveathome.video-studio.picked
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
PATHS=$(printf '%s\n' "$NPM" "$CLAUDE" "$GH" "$FFMPEG" | xargs -n1 dirname | sort -u | paste -sd: -)
mkdir -p "$DIR/data"
cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>WorkingDirectory</key><string>$DIR</string>
  <key>ProgramArguments</key><array><string>$NPM</string><string>run</string><string>picked</string></array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$PATHS:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin</string></dict>
  <key>StartInterval</key><integer>900</integer>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>$DIR/data/picked.log</string>
  <key>StandardErrorPath</key><string>$DIR/data/picked.log</string>
</dict>
</plist>
PL
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "Installed: new topic picks are checked every 15 minutes while the Mac is awake. Log: $DIR/data/picked.log"
