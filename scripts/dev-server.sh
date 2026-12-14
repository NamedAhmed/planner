#!/bin/sh
# A session-only macOS job lets the preview outlive the terminal that requested it.
set -eu
cd "$(dirname "$0")/.."
label=ca.ahmedzia.planner.dev
url=http://localhost:3017
log="$HOME/Library/Logs/$label.log"

registered() { launchctl list "$label" >/dev/null 2>&1; }
listening() { lsof -nP -t -iTCP:3017 -sTCP:LISTEN 2>/dev/null; }
ready() {
  pid=$(listening) || return 1
  lsof -a -p "$pid" -d cwd -Fn | grep -Fxq "n$PWD" &&
    curl -fsS --max-time 2 "$url/" | grep -q '/src/main.jsx'
}

case "$1" in
  stop)
    if registered; then launchctl remove "$label"; fi
    exit 0 ;;
  start) ;;
  *) exit 2 ;;
esac

if ready; then
  echo "Already running at $url"
  exit 0
fi
if listening >/dev/null; then
  echo "Port 3017 is busy. Leaving the existing process alone." >&2
  exit 1
fi

if registered; then launchctl remove "$label"; fi
mkdir -p "$HOME/Library/Logs"
launchctl submit -l "$label" -o "$log" -e "$log" -- /usr/bin/env \
  "PATH=$(dirname "$(command -v node)"):/usr/bin:/bin:/usr/sbin:/sbin" \
  "$(command -v npm)" --prefix "$PWD" run dev

for attempt in 1 2 3 4 5 6 7 8 9 10; do
  sleep 1
  if ready; then echo "Running at $url"; exit 0; fi
done
launchctl remove "$label" || true
echo "Preview failed to start. See $log" >&2
exit 1
