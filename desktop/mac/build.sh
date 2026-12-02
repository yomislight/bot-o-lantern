#!/usr/bin/env bash
# Builds build/Bot-o-Lantern.app: a universal (arm64 + x86_64) macOS 13 app from Sources/*.swift, with a copy of ../../public inside.
# Usage: ./build.sh [--run] [--zip]      (run `chmod +x build.sh` once, or call `bash build.sh`)
#   --run   build, stop a running copy, then open the new app
#   --zip   after the build, write build/Bot-o-Lantern-mac.zip (ditto keeps the signature and the bundle layout), the file for a GitHub release
# Works from any working directory. System frameworks only; no packages.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

NAME="Bot-o-Lantern"
OUT="build"
APP="$OUT/$NAME.app"
ZIP="$OUT/$NAME-mac.zip"
TMP="$OUT/.tmp"
RUN=0
MAKEZIP=0

for arg in "$@"; do
  case "$arg" in
    --run) RUN=1 ;;
    --zip) MAKEZIP=1 ;;
    -h|--help) sed -n '2,6p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) echo "build.sh: unknown argument '$arg' (use --run, --zip)" >&2; exit 2 ;;
  esac
done

if ! command -v xcrun >/dev/null 2>&1; then
  echo "build.sh: xcrun not found. Install the Xcode command line tools: xcode-select --install" >&2
  exit 1
fi

shopt -s nullglob
SOURCES=(Sources/*.swift)
shopt -u nullglob
if [ "${#SOURCES[@]}" -eq 0 ]; then
  echo "build.sh: no Swift sources in $(pwd)/Sources" >&2
  exit 1
fi
if [ ! -d "../../public" ]; then
  echo "build.sh: ../../public not found (run from a full checkout of the repository)" >&2
  exit 1
fi

rm -rf "$APP" "$TMP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" "$TMP"

for ARCH in arm64 x86_64; do
  echo "swiftc: $ARCH"
  xcrun swiftc -O -swift-version 5 -parse-as-library \
    -target "$ARCH-apple-macos13.0" \
    -framework AppKit -framework WebKit -framework ServiceManagement -framework Carbon \
    -o "$TMP/$NAME-$ARCH" "${SOURCES[@]}"
done

lipo -create -output "$APP/Contents/MacOS/$NAME" "$TMP/$NAME-arm64" "$TMP/$NAME-x86_64"
cp Info.plist "$APP/Contents/Info.plist"
printf 'APPL????' > "$APP/Contents/PkgInfo"

# the bundled copy of the web app, served as bol://app/
rsync -a --exclude '.DS_Store' ../../public/ "$APP/Contents/Resources/web/"

codesign --force --deep -s - "$APP"
rm -rf "$TMP"

APP_PATH="$(cd "$APP" && pwd)"
echo "Built: $APP_PATH"

if [ "$MAKEZIP" -eq 1 ]; then
  rm -f "$ZIP"
  ditto -c -k --keepParent "$APP" "$ZIP"
  echo "Zip: $(cd "$OUT" && pwd)/$NAME-mac.zip"
fi

if [ "$RUN" -eq 1 ]; then
  pkill -x "$NAME" >/dev/null 2>&1 || true
  sleep 0.3
  open "$APP_PATH"
fi
