#!/bin/sh
# Install the prebuilt Aerochrome CLI and, on macOS, Lightroom integration.
set -eu

REPO="${AEROCHROME_REPO:-enekos/aerochrome}"
VERSION="${AEROCHROME_VERSION:-latest}"
BIN_DIR="${AEROCHROME_BIN_DIR:-$HOME/.local/bin}"
SOURCE_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)

OS=$(uname -s)
ARCH=$(uname -m)
case "$OS:$ARCH" in
    Linux:x86_64) PLATFORM=linux-x86_64 ;;
    Linux:aarch64|Linux:arm64) PLATFORM=linux-arm64 ;;
    Darwin:arm64) PLATFORM=macos-arm64 ;;
    *) echo "No prebuilt Aerochrome binary for $OS $ARCH. Build from source with Blood 0.0.23." >&2; exit 1 ;;
esac
ASSET="aerochrome-$PLATFORM"
if [ "$VERSION" = latest ]; then
    BASE="https://github.com/$REPO/releases/latest/download"
else
    BASE="https://github.com/$REPO/releases/download/$VERSION"
fi

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT HUP INT TERM
fetch() {
    if command -v curl >/dev/null 2>&1; then curl -fL "$1" -o "$2"
    elif command -v wget >/dev/null 2>&1; then wget -O "$2" "$1"
    else echo "Install curl or wget, or download $ASSET manually." >&2; exit 1
    fi
}

if [ -f "$SOURCE_DIR/bin/$ASSET" ]; then
    ENGINE="$SOURCE_DIR/bin/$ASSET"
elif [ -f "$SOURCE_DIR/aerochrome" ]; then
    ENGINE="$SOURCE_DIR/aerochrome"
else
    ENGINE="$TMP/aerochrome"
    echo "Downloading $ASSET ($VERSION)"
    fetch "$BASE/$ASSET" "$ENGINE"
fi

mkdir -p "$BIN_DIR"
cp "$ENGINE" "$BIN_DIR/aerochrome"
chmod +x "$BIN_DIR/aerochrome"
echo "Installed CLI: $BIN_DIR/aerochrome"
case ":${PATH}:" in
    *":$BIN_DIR:"*) ;;
    *) echo "Add $BIN_DIR to PATH if aerochrome is not found." ;;
esac

if [ "$OS" = Darwin ] && [ -z "${AEROCHROME_NO_LIGHTROOM:-}" ]; then
    MODULES="$HOME/Library/Application Support/Adobe/Lightroom/Modules"
    PLUGIN="$MODULES/Aerochrome.lrplugin"
    mkdir -p "$PLUGIN/bin"
    if [ -d "$SOURCE_DIR/integrations/lightroom/Aerochrome.lrplugin" ]; then
        cp -R "$SOURCE_DIR/integrations/lightroom/Aerochrome.lrplugin/" "$PLUGIN/"
    else
        fetch "$BASE/Aerochrome.lrplugin-$PLATFORM.zip" "$TMP/lightroom.zip"
        unzip -q "$TMP/lightroom.zip" -d "$MODULES"
    fi
    cp "$BIN_DIR/aerochrome" "$PLUGIN/bin/$ASSET"
    chmod +x "$PLUGIN/bin/$ASSET"
    echo "Installed Lightroom plug-in: $PLUGIN"
fi

cat <<EOF

Aerochrome is ready. No Blood toolchain is required.
CLI:       aerochrome photo.jpg
Lightroom: Library > Plug-in Extras > Apply Aerochrome to Selected Photos
EOF
