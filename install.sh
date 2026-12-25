#!/bin/sh
# Install Aerochrome without a Blood toolchain: prebuilt CLI, LUT and,
# on macOS, the Lightroom Classic plug-in.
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
    Darwin:x86_64)
        echo "No prebuilt Intel Mac binary is published yet; build from source with Blood 0.0.23." >&2
        exit 1
        ;;
    *) echo "Unsupported platform: $OS $ARCH" >&2; exit 1 ;;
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
    # fetch URL DESTINATION
    echo "Downloading $1"
    curl -fL --retry 2 --connect-timeout 15 "$1" -o "$2"
}

if [ -f "$SOURCE_DIR/bin/$ASSET" ]; then
    ENGINE="$SOURCE_DIR/bin/$ASSET"
elif [ -x "$SOURCE_DIR/aerochrome" ]; then
    ENGINE="$SOURCE_DIR/aerochrome"
else
    ENGINE="$TMP/$ASSET"
    fetch "$BASE/$ASSET" "$ENGINE"
fi

mkdir -p "$BIN_DIR"
cp "$ENGINE" "$BIN_DIR/aerochrome"
chmod +x "$BIN_DIR/aerochrome"
echo "Installed CLI: $BIN_DIR/aerochrome"
case ":${PATH}:" in
    *":$BIN_DIR:"*) ;;
    *) echo "Note: add $BIN_DIR to your PATH." ;;
esac

if [ "$OS" = Darwin ]; then
    DATA_DIR="$HOME/Library/Application Support/aerochrome"
else
    DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/aerochrome"
fi
mkdir -p "$DATA_DIR"
LUT="$DATA_DIR/Aerochrome.cube"
"$BIN_DIR/aerochrome" lut -f -o "$LUT"
echo "Installed LUT: $LUT"

if [ -z "${AEROCHROME_NO_PHOTOSHOP:-}" ]; then
    FOUND_PS=0
    for DIR in /Applications/Adobe\ Photoshop*/Presets/3DLUTs; do
        [ -d "$DIR" ] || continue
        FOUND_PS=1
        if cp "$LUT" "$DIR/Aerochrome.cube" 2>/dev/null; then
            echo "Installed Photoshop LUT: $DIR/Aerochrome.cube"
        else
            echo "Could not write $DIR; copy $LUT there manually." >&2
        fi
    done
    [ "$FOUND_PS" = 1 ] || echo "No Photoshop preset folder found; import $LUT as a Color Lookup adjustment."
fi

if [ "$OS" = Linux ] && [ -d "${XDG_CONFIG_HOME:-$HOME/.config}/darktable" ]; then
    DT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/darktable/luts"
    mkdir -p "$DT_DIR"
    cp "$LUT" "$DT_DIR/Aerochrome.cube"
    echo "Installed darktable LUT: $DT_DIR/Aerochrome.cube"
fi

if [ "$OS" = Darwin ] && [ -z "${AEROCHROME_NO_LIGHTROOM:-}" ]; then
    MODULES="$HOME/Library/Application Support/Adobe/Lightroom/Modules"
    PLUGIN_SRC="$SOURCE_DIR/integrations/lightroom/Aerochrome.lrplugin"
    if [ ! -d "$PLUGIN_SRC" ]; then
        PLUGIN_ZIP="$TMP/plugin.zip"
        fetch "$BASE/Aerochrome.lrplugin-$PLATFORM.zip" "$PLUGIN_ZIP"
        mkdir -p "$TMP/plugin"
        unzip -q "$PLUGIN_ZIP" -d "$TMP/plugin"
        PLUGIN_SRC="$TMP/plugin/Aerochrome.lrplugin"
    fi
    mkdir -p "$MODULES"
    TARGET="$MODULES/Aerochrome.lrplugin"
    rm -rf "$TARGET"
    cp -R "$PLUGIN_SRC" "$TARGET"
    cp "$BIN_DIR/aerochrome" "$TARGET/bin/$ASSET"
    chmod +x "$TARGET/bin/$ASSET"
    echo "Installed Lightroom plug-in: $TARGET"
    echo "Restart Lightroom Classic, then choose Library > Plug-in Extras > Apply Aerochrome to Selected Photos."
fi

cat <<EOF

Aerochrome is ready. No Blood toolchain is required.

CLI:       aerochrome photo.jpg
LUT:       $LUT
Photoshop: Layer > New Adjustment Layer > Color Lookup > 3DLUT File
Affinity:  Adjustment > LUT > Load LUT
Resolve:   apply $LUT in a Color page node
EOF
