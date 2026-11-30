#!/bin/zsh
# Installs a launchd job that suggests topics every Monday at 08:00 (local time).
# Remove with: launchctl bootout gui/$(id -u)/com.loveathome.video-studio.weekly && rm ~/Library/LaunchAgents/com.loveathome.video-studio.weekly.plist
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)"
NPM="$(command -v npm)"
CLAUDE="$(command -v claude)" || { echo "claude CLI not found: install Claude Code and run 'claude auth login' first" >&2; exit 1; }
LABEL=com.loveathome.video-studio.weekly
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
mkdir -p "$DIR/data"
cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>WorkingDirectory</key><string>$DIR</string>
  <key>ProgramArguments</key><array><string>$NPM</string><string>run</string><string>weekly</string></array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$(dirname "$NPM"):$(dirname "$CLAUDE"):/usr/local/bin:/usr/bin:/bin</string></dict>
  <key>StartCalendarInterval</key><dict><key>Weekday</key><integer>1</integer><key>Hour</key><integer>8</integer><key>Minute</key><integer>0</integer></dict>
  <key>StandardOutPath</key><string>$DIR/data/weekly.log</string>
  <key>StandardErrorPath</key><string>$DIR/data/weekly.log</string>
</dict>
</plist>
PL
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "Installed: topics will be suggested every Monday 08:00. Log: $DIR/data/weekly.log"
