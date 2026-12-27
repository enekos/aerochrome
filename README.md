# aerochrome

Turn photos into the look of Kodak Aerochrome infrared film: living vegetation
becomes saturated pink and magenta, conifers turn dark crimson, skies deepen,
and people keep luminous, natural skin. Written in [Blood](https://github.com/anomalyco/blood).

**You do not need Blood to use it.** Use the web converter, a prebuilt binary,
or the Lightroom Classic plug-in.

## Use in your browser

Open **[aerochrome.pages.dev](https://aerochrome.pages.dev/)**, drop in JPEG,
PNG, WebP, GIF or BMP photos, compare before and after, and download
full-resolution results. Batch conversion is supported. Photos never leave
the device and are never uploaded to any server: conversion runs in a Web
Worker. No account, backend or toolchain is needed.

Try **Classic**, **Scarlet**, **Magenta** or **Soft** on the sample or your own
photos. Move **Red to magenta** left for red foliage and right for magenta.
**Color pop** sets how vivid the print is.
**Foliage glow** changes the infrared response. **Film strength** blends with
the original. Open **Thresholds & sky** to include more yellow leaves, exclude
muted colors or darken blue skies. Click a value to reset just that control.
**Reset** restores Classic. Settings apply to every photo in a batch.

Source and deployment instructions: [`web/`](web/README.md).

## Install

### macOS (Apple Silicon) or Linux

```sh
curl -fsSL https://raw.githubusercontent.com/enekos/aerochrome/main/install.sh | sh
```

Installs the CLI into `~/.local/bin` and, on macOS, the Lightroom Classic
plug-in.

### Windows x64

```powershell
irm https://raw.githubusercontent.com/enekos/aerochrome/main/install.ps1 | iex
```

Installs the CLI into `%LOCALAPPDATA%\Programs\aerochrome\bin`, adds it to the
user PATH and installs the Lightroom Classic plug-in.

### Manual installation

| Download | Use |
|---|---|
| `aerochrome-linux-x86_64`, `aerochrome-linux-arm64`, `aerochrome-macos-arm64`, `aerochrome-windows-x86_64.exe` | Standalone CLI; make it executable and put it on PATH |
| `Aerochrome.lrplugin-macos-arm64.zip`, `Aerochrome.lrplugin-windows-x86_64.zip` | Lightroom Classic, with the engine bundled |

Get these from the [latest release](https://github.com/enekos/aerochrome/releases/latest).
No prebuilt Intel Mac binary is currently published; build from source there.

## Lightroom Classic

Restart Lightroom, select photos, then choose **Library > Plug-in Extras >
Apply Aerochrome to Selected Photos**. Results are written to an `aerochrome`
folder beside the originals and imported into the catalog. The plug-in
contains the engine, so no other install is needed. See
[the integration guide](integrations/README.md).

## Use the CLI

```sh
aerochrome photo.jpg              # writes photo-aero.jpg
aerochrome --hue -78 --glow 12 --sky 15 photo.jpg  # Scarlet
aerochrome --hue 72 --glow 20 --threshold 40 --sky 30 photo.jpg  # Magenta
aerochrome -o infrared trip/*.JPG # writes to infrared/
aerochrome -q 90 -f photo.jpg     # choose quality and replace derived file
```

| Option | |
|---|---|
| `--hue N` | red (−100) to magenta (100), default 0 |
| `--pop N` | color and local contrast, 0 to 100, default 60 |
| `--glow N` | foliage brightness, −100 to 100, default 0 |
| `--strength N` | film strength, 0 to 100%, default 100 |
| `--threshold N` | start of the green hue range, 20 to 100°, default 42 |
| `--saturation N` | minimum foliage saturation, 0 to 65%, default 6 |
| `--sky N` | blue sky depth, −100 to 100, default 0 |
| `-o DIR` | write the new photos to `DIR` |
| `-q QUALITY` | JPEG quality, 1 to 100 (default 95) |
| `-f` | replace derived files that already exist |

Your originals are never changed. If one photo fails, the rest still run, and
the exit status is 1.

## How the film simulation works

Aerochrome records **near infrared, visible red and visible green**, printed
as **red, green and blue** behind a yellow Wratten 12 filter. The transform
simulates those layers rather than merely rotating green hues:

- Infrared is extrapolated from each surface's spectral slope between blue and
  red. Haze, water and sky fall away into deep blue; warm surfaces never record
  less infrared than red, so sunsets, bark and shadows cannot turn green.
- Vegetation adds the strong leaf reflectance of real infrared. Deep green
  leaves print magenta, yellow-green leaves scarlet, autumn leaves salmon and
  gold. An exposure shoulder keeps leaf texture instead of clipping.
- Materials are classified by color ratio, so a surface and its shadow get the
  same treatment. An edge-aware filter removes compression blocks and noise
  from that classification without blurring the photo or leaving halos.
- Haze, sky and painted walls can share a leaf's hue. Local texture tells them
  apart, and green neighbors identify leaves browned by golden light.
- The print stage works in OKLab, a perceptual color space. **Color pop** raises
  chroma and edge-aware local contrast without shifting hue, and colors beyond
  the display lose chroma instead of clipping.
- Skin, wood, sand and fur keep natural color. Nearby skin supplies context for
  lips. Every material shares one tone curve, so no patch stands out. Neutral
  grays stay neutral.

A normal photograph contains no infrared measurement, so NIR is estimated
from visible color. Green paint and green water can change like leaves, and
results vary with white balance and lighting. References:
[Kodak AEROCHROME III 1443 data sheet](https://125px.com/docs/unsorted/kodak/EN_ti2562.pdf),
[Joshua Bird's spectral reconstruction](https://joshuabird.com/blog/post/recreating-aerochrome),
[David Kennard's digital EIR guide](https://www.davidkennardphotography.com/blog/976-creating-kodak-eir-aerochrome-style-digital-photos.xhtml),
and [Alexandra Shapiro's film examples](https://www.stevehuffphoto.com/2017/09/27/experimenting-with-kodak-aerochrome-color-infrared-film-by-alexandra-shapiro).

## Formats and metadata

- JPEG in, JPEG out. PNG, WebP, GIF (first frame), BMP, QOI and PPM become PNG.
  No RAW files.
- JPEGs keep EXIF, XMP and color profile, including rotation and saved GPS
  location. The small EXIF preview retains the original colors.
- Unsupported and missing files are skipped and reported.

## Build from source

Only development and packaging require Blood 0.0.23:

```sh
git clone https://github.com/enekos/aerochrome && cd aerochrome
blood pkg fetch
blood test
blood build -o ./aerochrome
./aerochrome photo.jpg
```

`./scripts/package.sh` (Linux/macOS) and `./scripts/package.ps1` (Windows)
build release assets into `dist/`. Pushing a `v*` tag tests and builds Linux
x64/arm64, macOS arm64 and Windows x64 packages.

## License

MIT
