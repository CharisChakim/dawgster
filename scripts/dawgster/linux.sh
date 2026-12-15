#!/bin/sh
# The packager appends a compressed archive after the marker.
set -e
[ "$#" -le 1 ] || exit 2
set -- "${1:-}"
set -u
umask 077
digest='@SHA256@'
case "$1" in
  --help) echo "Usage: sh Dawgster-Linux-x64.run [--check | --uninstall]"; exit 0 ;;
  --check|--uninstall|'') ;;
  *) echo "Use --help for options" >&2; exit 2 ;;
esac
fail() { echo "Dawgster: $*" >&2; exit 1; }
[ "$(uname -sm)" = 'Linux x86_64' ] || fail "This package needs Linux x86_64."
case "$HOME" in /*) ;; *) fail "An absolute home directory is required." ;; esac
base="$HOME/.local/opt/dawgster"
link="$HOME/.local/bin/dawgster"
desktop="$HOME/.local/share/applications/dawgster.desktop"
data="$HOME/.local/share/dawgster"
target="$base/app/dawgster"
managed() { [ -f "$1/.dawgster-app" ] && [ "$(cat "$1/.dawgster-app")" = "Dawgster Desktop" ]; }
if [ "$1" = --uninstall ]; then
  managed "$base/app" || fail "No managed installation found."
  if [ "$(readlink "$link" || true)" = "$target" ]; then rm -f -- "$link"; fi
  if grep -q '^X-Dawgster-Managed=true$' "$desktop" 2>/dev/null; then rm -f -- "$desktop"; fi
  rm -rf -- "$base/app"
  rmdir "$base" 2>/dev/null || true
  echo "Dawgster removed. Your data remains at $data"
  exit 0
fi
for tool in sha256sum tail tar gzip awk sed cut; do command -v "$tool" >/dev/null || fail "Missing $tool"; done
start=$(awk '/^__DAWGSTER_PAYLOAD__$/ { print NR+1; exit }' "$0")
[ -n "$start" ] || fail "Incomplete installer."
payload() { tail -n "+$start" -- "$0"; }
[ "$(payload | sha256sum | cut -d' ' -f1)" = "$digest" ] || fail "Damaged installer. Download a fresh copy."
if [ "$1" = --check ]; then echo "Dawgster payload verified."; exit 0; fi
if [ -e "$link" ] || [ -L "$link" ]; then
  [ "$(readlink "$link" || true)" = "$target" ] || fail "$link is already in use."
fi
if [ -e "$desktop" ]; then grep -q '^X-Dawgster-Managed=true$' "$desktop" || fail "$desktop already exists."; fi
if [ -e "$base/app" ]; then managed "$base/app" || fail "$base/app already exists."; fi
mkdir -p "$base" "$(dirname "$link")" "$(dirname "$desktop")"
staging=$(mktemp -d "$base/install.XXXXXXXX")
cleanup() {
  if [ -d "$staging/old" ] && [ ! -e "$base/app" ]; then mv "$staging/old" "$base/app" || return; fi
  rm -rf -- "$staging"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
mkdir "$staging/new"
payload | tar xzf - -C "$staging/new"
managed "$staging/new" || fail "Invalid package."
"$staging/new/dawgster-bin" --version >/dev/null || fail "The runtime cannot start on this machine."
if [ -e "$base/app" ]; then mv "$base/app" "$staging/old"; fi
mv "$staging/new" "$base/app"
ln -sfn "$target" "$link"
launcher=$(printf '%s' "$link" | sed 's/%/%%/g; s/["$`]/\\\\\\&/g')
cat >"$desktop" <<ENTRY
[Desktop Entry]
Type=Application
Name=Dawgster
Comment=Open your local agent workspace
Exec="$launcher"
Icon=$base/app/dashboard/icons/icon-192.png
Terminal=true
Categories=Utility;
X-Dawgster-Managed=true
ENTRY
echo "Installed Dawgster. Open it from Applications or run:"
echo "  \"$link\""
echo "Keep the terminal open. The first login is printed there."
exit 0
__DAWGSTER_PAYLOAD__
