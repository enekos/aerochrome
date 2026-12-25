#!/bin/sh
# Build release assets for the current Unix platform. CI runs this on Linux and
# macOS; Windows uses scripts/package.ps1.
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
BLOOD=${BLOOD:-blood}
OS=$(uname -s)
ARCH=$(uname -m)
case "$OS:$ARCH" in
    Linux:x86_64) PLATFORM=linux-x86_64 ;;
    Linux:aarch64|Linux:arm64) PLATFORM=linux-arm64 ;;
    Darwin:arm64) PLATFORM=macos-arm64 ;;
    Darwin:x86_64) PLATFORM=macos-x86_64 ;;
    *) echo "Unsupported packaging platform: $OS $ARCH" >&2; exit 1 ;;
esac

ENGINE_NAME="aerochrome-$PLATFORM"
DIST="$ROOT/dist"
STAGE="$DIST/stage-$PLATFORM"
rm -rf "$STAGE"
mkdir -p "$STAGE/bin" "$STAGE/luts" "$DIST"

cd "$ROOT"
"$BLOOD" pkg fetch
"$BLOOD" test
"$BLOOD" build --release -o "$STAGE/bin/$ENGINE_NAME"
"$STAGE/bin/$ENGINE_NAME" lut -f -o "$STAGE/luts/Aerochrome.cube"

cp README.md LICENSE install.sh install.ps1 "$STAGE/"
cp -R integrations "$STAGE/"

cp "$STAGE/bin/$ENGINE_NAME" "$DIST/$ENGINE_NAME"
cp "$STAGE/luts/Aerochrome.cube" "$DIST/Aerochrome.cube"

case "$PLATFORM" in
    macos-*)
        cp "$STAGE/bin/$ENGINE_NAME" "$STAGE/integrations/lightroom/Aerochrome.lrplugin/bin/$ENGINE_NAME"
        (cd "$STAGE/integrations/lightroom" && zip -qr "$DIST/Aerochrome.lrplugin-$PLATFORM.zip" Aerochrome.lrplugin)
        ;;
esac

tar -czf "$DIST/aerochrome-$PLATFORM.tar.gz" -C "$STAGE" .
echo "Release assets are in $DIST"
