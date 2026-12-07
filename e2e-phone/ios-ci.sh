#!/usr/bin/env bash
# Runs the phone journeys on an iOS simulator (M3 Task 16; EAS Workflows
# journeys-ios.yml, or a Mac). Each group gets a freshly erased simulator, so
# its photo library holds the photos run.ts seeds for it, plus the samples
# every simulator comes with (run.ts passes their count to the flows as EXTRA).
#   e2e-phone/ios-ci.sh path/to/CloudBox.app [smoke|j2|j3|j4|j5]
set -euo pipefail

APP="${1:?usage: ios-ci.sh path/to/App.app [group]}"
ONLY="${2:-}"
case "$ONLY" in
  "" | smoke | j2 | j3 | j4 | j5) ;;
  *)
    echo "unknown group '$ONLY' (smoke, j2, j3, j4, j5, or none for all)" >&2
    exit 2
    ;;
esac
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE"

if [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 24 ]; then
  echo "run.ts needs Node 24 or newer; this is $(node -v)" >&2
  exit 1
fi

# The newest iPhone on the newest iOS runtime the image has.
UDID="$(xcrun simctl list devices available -j | node -e '
  const d = JSON.parse(require("fs").readFileSync(0, "utf8")).devices;
  const ios = Object.keys(d).filter((r) => r.includes("iOS")).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }));
  for (const r of ios.reverse()) {
    const phones = d[r].filter((x) => x.name.startsWith("iPhone"));
    if (phones.length) { console.log(phones[phones.length - 1].udid); process.exit(0); }
  }
  process.exit(1);
')"
echo "simulator $UDID; groups: ${ONLY:-all}"

fresh() {
  xcrun simctl shutdown "$UDID" >/dev/null 2>&1 || true
  xcrun simctl erase "$UDID"
  xcrun simctl boot "$UDID"
  xcrun simctl bootstatus "$UDID" -b >/dev/null
  xcrun simctl install "$UDID" "$APP"
}

# Maestro's screenshots and logs, and a screenshot of each failed group,
# for the workflow to upload.
OUT="$HERE/maestro-out"
rm -rf "$OUT" "$HOME/.maestro/tests"
mkdir -p "$OUT"

failed=()
ran=0
group() {
  local key="$1" name="$2"
  shift 2
  if [ -n "$ONLY" ] && [ "$ONLY" != "$key" ]; then return; fi
  echo "=== $name"
  ran=$((ran + 1))
  fresh
  if node run.ts --platform ios "$@"; then
    echo "=== $name: passed"
  else
    echo "=== $name: FAILED"
    failed+=("$name")
    echo "--- what was on screen:"
    maestro --device "$UDID" hierarchy 2>/dev/null | grep -o '"accessibilityText" *: *"[^"]\+"' | grep -v "scroll bar" | head -40 || true
    echo "--- the Backup page:"
    maestro --device "$UDID" test flows/_diag.yaml >/dev/null 2>&1 || true
    maestro --device "$UDID" hierarchy 2>/dev/null | grep -o '"\(accessibilityText\|title\|value\|text\)" *: *"[^"]\+"' | head -60 || true
    xcrun simctl io "$UDID" screenshot "$OUT/${name//[^a-z0-9]/-}.png" >/dev/null 2>&1 || true
  fi
}

group smoke "smoke, pair, pinning" --flows flows/smoke.yaml flows/pair.yaml flows/pinning.yaml
group j2 "journey 2" --seed 500 --flows flows/journey-2.yaml
group j3 "journey 3" --seed 3 --flows flows/journey-3.yaml
group j4 "journey 4" --seed 3 --flows flows/journey-4.yaml
group j5 "journey 5" --seed 12 --recent 2 --flows flows/journey-5.yaml

xcrun simctl shutdown "$UDID" >/dev/null 2>&1 || true
cp -R "$HOME/.maestro/tests" "$OUT/maestro" 2>/dev/null || true
if [ "$ran" -eq 0 ]; then
  echo "no group ran" >&2
  exit 1
fi
if [ ${#failed[@]} -gt 0 ]; then
  echo "failed: ${failed[*]}" >&2
  exit 1
fi
echo "$ran group(s) passed"
