#!/usr/bin/env bash
# Package the Linux host build and the Windows cross build. No download is needed on the target.
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ $(uname -sm) == 'Linux x86_64' ]] || { echo 'Build on Linux x86_64.' >&2; exit 1; }
dest="$PWD/dist/installers"
src="$PWD/scripts/dawgster"
temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
mkdir -p "$dest" "$temp/files"
[[ $(bun --version) == "$(cat .bun-version)" ]] || { echo "Match .bun-version before packaging." >&2; exit 1; }
bun run build:dashboard
bun run scripts/build-binary.ts --require-gateway
bun run scripts/dawgster/windows.ts
# A successful compile of the upstream backend alone would silently lose both desktop fixes.
for binary in dist/nouride dist/dawgster.exe; do
  for marker in 'idx_token_logs_pending' 'Expected a JSON object'; do
    LC_ALL=C grep -aFq "$marker" "$binary" || { echo "Missing gateway change in $binary: $marker" >&2; exit 1; }
  done
done
for asset in dashboard/index.html frontend/index.html dashboard/icons/icon-192.png; do test -s "dist/$asset"; done
cp -R dist/dashboard dist/frontend dist/skills LICENSE "$temp/files/"
cp internals/nougate/NOTICE "$temp/files/NOTICE-Nougate.txt"
version="$(bun -e 'console.log(require("./apps/engine/package.json").version)')-dawgster.2"
printf 'Dawgster %s\n' "$version" > "$temp/files/Dawgster-version.txt"
printf 'Dawgster Desktop\n' > "$temp/files/.dawgster-app"
cp "$src/dawgster" "$temp/files/"
sed '/^__DAWGSTER_PAYLOAD__$/,$d' "$src/linux.sh" > "$temp/files/remove.sh"
cp dist/nouride "$temp/files/dawgster-bin"
chmod 755 "$temp/files/dawgster" "$temp/files/dawgster-bin"
find "$temp/files" -type f -name '*.map' -delete
tar -C "$temp/files" -czf "$temp/archive.tgz" .
linux=Dawgster-Linux-x64.run
win=Dawgster-Windows-x64.exe
sha=$(sha256sum "$temp/archive.tgz" | cut -d' ' -f1)
sed "s/@SHA256@/$sha/" "$src/linux.sh" > "$temp/$linux"
cat "$temp/archive.tgz" >> "$temp/$linux"
chmod 755 "$temp/$linux"
"$temp/$linux" --check
rm "$temp/files/"{dawgster,dawgster-bin,remove.sh}
cp dist/dawgster.exe "$temp/files/"
for cmd in Dawgster open; do sed 's/$/\r/' "$src/$cmd.cmd" > "$temp/files/$cmd.cmd"; done
cp "$src/setup.nsi" "$temp"
cd "$temp"
# Wrap the existing PNG in an ICO container. Remove only files we actually shipped.
python3 - <<'PY'
from pathlib import Path
import struct
root = Path("files")
png = (root/"dashboard/icons/icon-192.png").read_bytes()
header = struct.pack("<HHHBBBBHHII", 0,1,1,192,192,0,0,1,32,len(png),22)
(root/"Dawgster.ico").write_bytes(header + png)
with open("remove.nsh", "w") as script:
    for p in sorted(root.rglob("*"),reverse=True):
        name = str(p.relative_to(root)).replace("/", "\\").replace("$","$$")
        if '"' in name or "\n" in name or '\r' in name:
            raise ValueError("Unexpected installer path")
        command = "RMDir" if p.is_dir() else "Delete"
        print(f'{command} "$INSTDIR\\{name}"',file=script)
PY
makensis -V2 -DVERSION="$version" setup.nsi
sha256sum "$linux" "$win" > SHA256SUMS.txt
mv "$linux" "$win" SHA256SUMS.txt "$dest/"
cd "$dest"
sha256sum -c SHA256SUMS.txt
