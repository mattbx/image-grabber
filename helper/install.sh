#!/usr/bin/env bash
# Image Grabber gallery helper: one-time setup (macOS and Linux).
#
# - Finds gallery-dl, or offers to install it (Homebrew, else pip --user)
# - Installs the small helper that lets the extension run gallery-dl
# - Registers it with every Chromium-based browser found (Chrome, Brave, Edge, Arc, ...)
#
# Usage:
#   bash install.sh                        # extension loaded unpacked from this repository
#   bash install.sh --extension-id ID      # any install (the popup shows this command with your ID)
#   bash install.sh --uninstall
#   options: --yes (don't ask before installing gallery-dl)
#
# Nothing here needs admin rights; everything goes into your own home folder.
set -euo pipefail

HOST_NAME="io.github.mattbx.image_grabber"
TTY="${IMAGE_GRABBER_TTY:-/dev/tty}" # where questions are answered (tests point this at a file)
RAW_BASE="${IMAGE_GRABBER_RAW_BASE:-https://raw.githubusercontent.com/mattbx/image-grabber/main}"

say() { printf '%s\n' "$*"; }
step() { printf '\n\033[1m%s\033[0m\n' "$*"; }
fail() { printf '\n\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

IDS=()
UNINSTALL=0
YES=0
while [ $# -gt 0 ]; do
  case "$1" in
    --extension-id) IDS+=("${2:?--extension-id needs a value}"); shift 2 ;;
    --uninstall) UNINSTALL=1; shift ;;
    --yes|-y) YES=1; shift ;;
    *) fail "Unknown option: $1" ;;
  esac
done
for id in "${IDS[@]+"${IDS[@]}"}"; do
  [[ "$id" =~ ^[a-p]{32}$ ]] || fail "That doesn't look like an extension ID: $id"
done

# Where the helper lives, and the browsers' user data folders.
if [ "$(uname)" = "Darwin" ]; then
  DATA_DIR="${IMAGE_GRABBER_DATA_DIR:-$HOME/Library/Application Support/Image Grabber}"
  AS="$HOME/Library/Application Support"
  DEFAULT_BROWSERS=("$AS/Google/Chrome" "$AS/Google/Chrome Beta" "$AS/Google/Chrome Canary" "$AS/Chromium"
    "$AS/BraveSoftware/Brave-Browser" "$AS/Microsoft Edge" "$AS/Vivaldi" "$AS/Arc/User Data")
else
  DATA_DIR="${IMAGE_GRABBER_DATA_DIR:-${XDG_DATA_HOME:-$HOME/.local/share}/image-grabber}"
  CFG="${XDG_CONFIG_HOME:-$HOME/.config}"
  DEFAULT_BROWSERS=("$CFG/google-chrome" "$CFG/google-chrome-beta" "$CFG/chromium"
    "$CFG/BraveSoftware/Brave-Browser" "$CFG/microsoft-edge" "$CFG/vivaldi")
fi
BROWSERS=()
if [ -n "${IMAGE_GRABBER_BROWSER_DIRS:-}" ]; then
  IFS=':' read -r -a BROWSERS <<< "$IMAGE_GRABBER_BROWSER_DIRS"
else
  for d in "${DEFAULT_BROWSERS[@]}"; do [ -d "$d" ] && BROWSERS+=("$d"); done
fi

if [ "$UNINSTALL" = 1 ]; then
  step "Removing the Image Grabber gallery helper"
  for b in "${BROWSERS[@]+"${BROWSERS[@]}"}"; do rm -f "$b/NativeMessagingHosts/$HOST_NAME.json"; done
  rm -rf "$DATA_DIR"
  say "Done. gallery-dl itself was left installed."
  exit 0
fi

[ ${#BROWSERS[@]} -gt 0 ] || fail "No Chrome, Brave, Edge, Arc, Vivaldi or Chromium profile folder found."

# --- 1. gallery-dl ---------------------------------------------------------------------

find_gallery_dl() {
  if [ -n "${GALLERY_DL:-}" ]; then printf '%s\n' "$GALLERY_DL"; return; fi
  local c
  c="$(command -v gallery-dl 2>/dev/null || true)"
  if [ -n "$c" ]; then printf '%s\n' "$c"; return; fi
  for c in /opt/homebrew/bin/gallery-dl /usr/local/bin/gallery-dl "$HOME/.local/bin/gallery-dl" \
           "$HOME"/Library/Python/*/bin/gallery-dl; do
    if [ -x "$c" ]; then printf '%s\n' "$c"; return; fi
  done
}

# A python3 that really works (on macOS /usr/bin/python3 is only a stub until
# the Command Line Tools are installed).
find_python() {
  local c
  for c in "${IMAGE_GRABBER_PYTHON:-}" "$(command -v python3 2>/dev/null || true)" /opt/homebrew/bin/python3 /usr/local/bin/python3; do
    [ -n "$c" ] && [ -x "$c" ] || continue
    if [ "$c" = /usr/bin/python3 ] && [ "$(uname)" = "Darwin" ] && ! xcode-select -p >/dev/null 2>&1; then continue; fi
    "$c" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 6) else 1)' 2>/dev/null && { printf '%s\n' "$c"; return; }
  done
}

ask() {
  [ "$YES" = 1 ] && return 0
  local answer
  if [ -r "$TTY" ]; then read -r -p "$1 [Y/n] " answer < "$TTY" || answer=n; else answer=n; fi
  [[ -z "$answer" || "$answer" =~ ^[Yy] ]]
}

step "1. gallery-dl"
GDL="$(find_gallery_dl)"
if [ -z "$GDL" ]; then
  say "gallery-dl isn't installed."
  if command -v brew >/dev/null 2>&1; then
    ask "Install it with Homebrew now?" || fail "Stopped. Install gallery-dl (brew install gallery-dl), then run this again."
    brew install gallery-dl
  elif PY="$(find_python)" && [ -n "$PY" ]; then
    ask "Install it with pip (for your user only)?" || fail "Stopped. Install gallery-dl, then run this again."
    "$PY" -m pip install --user -U gallery-dl
  else
    fail "To install gallery-dl, first install Homebrew (https://brew.sh), then run this again."
  fi
  GDL="$(find_gallery_dl)"
  [ -n "$GDL" ] || fail "gallery-dl was installed but can't be found. Open a new Terminal window and run this again."
fi
"$GDL" --version >/dev/null 2>&1 || fail "Found gallery-dl at $GDL, but it doesn't run."
say "Using gallery-dl $("$GDL" --version) at $GDL"

# --- 2. The helper ------------------------------------------------------------------------

step "2. Helper"
PY="$(find_python)"
[ -n "$PY" ] || fail "The helper needs Python 3. Install it with Homebrew (brew install python) and run this again."
mkdir -p "$DATA_DIR"
SCRIPT_DIR=""
# Run from a file (not piped from curl): the helper and the extension are next to it.
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi
if [ -n "$SCRIPT_DIR" ] && [ -f "$SCRIPT_DIR/helper.py" ]; then
  cp "$SCRIPT_DIR/helper.py" "$DATA_DIR/helper.py"
else
  curl -fsSL "$RAW_BASE/helper/helper.py" -o "$DATA_DIR/helper.py" || fail "Couldn't download the helper."
fi
WRAPPER="$DATA_DIR/image-grabber-helper"
{
  printf '#!/bin/sh\n# Started by Chrome for the Image Grabber extension. Re-run install.sh to change.\n'
  printf 'exec "%s" "%s" --gallery-dl "%s"\n' "$PY" "$DATA_DIR/helper.py" "$GDL"
} > "$WRAPPER"
chmod 755 "$WRAPPER"
say "Installed in $DATA_DIR"

# --- 3. Register with the browsers -------------------------------------------------------

step "3. Browsers"
# Without --extension-id, find the extension that was loaded unpacked from this folder.
EXT_DIR=""
if [ -n "$SCRIPT_DIR" ] && [ -f "$SCRIPT_DIR/../manifest.json" ]; then EXT_DIR="$(cd "$SCRIPT_DIR/.." && pwd -P)"; fi

register() {
  local b
  for b in "${BROWSERS[@]}"; do
    mkdir -p "$b/NativeMessagingHosts"
    "$PY" - "$b" "$HOST_NAME" "$WRAPPER" "$EXT_DIR" "${IDS[@]+"${IDS[@]}"}" <<'PYEOF'
import glob, json, os, sys
browser, name, wrapper, ext_dir, *ids = sys.argv[1:]
ids = set(ids)

def same_dir(a, b):
    a, b = os.path.realpath(a), os.path.realpath(b)
    return a == b or (sys.platform == "darwin" and a.lower() == b.lower())  # macOS ignores case

def is_image_grabber(path):
    try:
        with open(os.path.join(path, "manifest.json"), encoding="utf-8") as f:
            m = json.load(f)
        return m.get("name") == "Image Grabber" and os.path.isfile(os.path.join(path, "helper", "helper.py"))
    except (OSError, ValueError):
        return False

if ext_dir:
    # Unpacked extensions are listed in each profile's (Secure) Preferences with their folder.
    # Match this folder, or any other copy of Image Grabber loaded unpacked.
    for pref in glob.glob(os.path.join(browser, "*", "Preferences")) + glob.glob(os.path.join(browser, "*", "Secure Preferences")):
        try:
            with open(pref, encoding="utf-8") as f:
                settings = json.load(f).get("extensions", {}).get("settings", {})
        except (OSError, ValueError):
            continue
        for ext_id, info in settings.items():
            path = info.get("path") if isinstance(info, dict) else None
            if path and os.path.isabs(path) and (same_dir(path, ext_dir) or is_image_grabber(path)):
                ids.add(ext_id)
target = os.path.join(browser, "NativeMessagingHosts", name + ".json")
try:  # keep extensions registered earlier
    with open(target) as f:
        for origin in json.load(f).get("allowed_origins", []):
            ids.add(origin.split("://", 1)[-1].strip("/"))
except (OSError, ValueError):
    pass
if not ids:
    sys.exit(0)
manifest = {
    "name": name,
    "description": "Image Grabber gallery helper (runs gallery-dl)",
    "path": wrapper,
    "type": "stdio",
    "allowed_origins": sorted(f"chrome-extension://{i}/" for i in ids),
}
with open(target, "w") as f:
    json.dump(manifest, f, indent=2)
print(f"  {os.path.basename(browser.rstrip('/'))}: {', '.join(sorted(ids))}")
PYEOF
  done
  REGISTERED=0
  for b in "${BROWSERS[@]}"; do
    if [ -f "$b/NativeMessagingHosts/$HOST_NAME.json" ]; then REGISTERED=1; fi
  done
}

register
if [ "$REGISTERED" = 0 ] && [ "$YES" = 0 ] && [ -r "$TTY" ]; then
  # Couldn't find it by itself: ask for the ID the popup shows.
  say "Couldn't find Image Grabber in your browser by itself."
  say "Open the Image Grabber popup, open \"Whole galleries\", and click \"Copy ID\"."
  say "Then paste the ID here (Cmd+V) and press Return."
  exec 3< "$TTY"
  for _ in 1 2 3; do
    printf 'ID: '
    read -r id <&3 2>/dev/null || break
    id="$(printf '%s' "$id" | tr -d '[:space:]')"
    if [[ "$id" =~ ^[a-p]{32}$ ]]; then IDS+=("$id"); register; break; fi
    say "That doesn't look like an extension ID (32 letters, a to p)."
  done
  exec 3<&-
fi
if [ "$REGISTERED" = 0 ]; then
  fail "Couldn't find Image Grabber in your browser. Run this again and paste the ID from the Image Grabber popup when asked."
fi

step "Done"
say "Open the Image Grabber popup and click \"Check again\". Then right-click any gallery page or album link"
say "and choose \"Download gallery with gallery-dl\"."
