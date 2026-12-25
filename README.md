# aerochrome

Turn photos into the look of Kodak Aerochrome infrared film: living vegetation
becomes saturated pink and magenta, conifers turn dark crimson, skies deepen,
and clouds stay pale. Written in [Blood](https://github.com/anomalyco/blood).

**You do not need Blood to use it.** Use the web converter, install a prebuilt
binary, the Lightroom Classic plug-in, or the Photoshop-compatible LUT.

## Use in your browser

Open **[aerochrome.pages.dev](https://aerochrome.pages.dev/)**,
drop in JPEG, PNG, WebP, GIF or BMP photos, compare before and after, and
download full-resolution results. Batch conversion is supported. Photos never
leave the device and are never uploaded to any server: the app is static
SvelteKit + osagai, with conversion in a Web Worker. No account, backend or
toolchain is needed.

The source and deployment instructions live in [`web/`](web/README.md).

## Install

### macOS (Apple Silicon) or Linux

```sh
curl -fsSL https://raw.githubusercontent.com/enekos/aerochrome/main/install.sh | sh
```

Installs the CLI into `~/.local/bin`, generates `Aerochrome.cube`, copies it to
detected Photoshop/darktable LUT folders and, on macOS, installs the Lightroom
Classic plug-in.

### Windows x64

Run in PowerShell:

```powershell
irm https://raw.githubusercontent.com/enekos/aerochrome/main/install.ps1 | iex
```

Installs the CLI into `%LOCALAPPDATA%\Programs\aerochrome\bin`, adds it to the
user PATH, installs the LUT and the Lightroom Classic plug-in, and copies the
LUT to detected Photoshop installations.

### Manual installation

Download only what you need from the [latest release](https://github.com/enekos/aerochrome/releases/latest):

| Download | Use |
|---|---|
| `aerochrome-linux-x86_64`, `aerochrome-linux-arm64`, `aerochrome-macos-arm64`, `aerochrome-windows-x86_64.exe` | Standalone CLI; make it executable and put it on PATH |
| `Aerochrome.cube` | Photoshop, Affinity Photo, DaVinci Resolve, darktable and other LUT-aware editors |
| `Aerochrome.lrplugin-macos-arm64.zip`, `Aerochrome.lrplugin-windows-x86_64.zip` | Lightroom Classic, with the engine bundled |

No prebuilt Intel Mac binary is currently published; build from source there.
See [editor integrations](integrations/README.md) for exact import paths and
per-application instructions.

## Use the integrations

- **Lightroom Classic:** restart Lightroom, select photos, then choose
  **Library > Plug-in Extras > Apply Aerochrome to Selected Photos**. Results
  are written to an `aerochrome` folder beside the originals and imported into
  the catalog. The plug-in contains the engine, so no other install is needed.
- **Photoshop:** **Layer > New Adjustment Layer > Color Lookup > 3DLUT File**;
  choose **Aerochrome** or load `Aerochrome.cube`. Using an adjustment layer
  keeps the edit non-destructive.
- **Affinity Photo:** add a **LUT** adjustment and load `Aerochrome.cube`.
- **DaVinci Resolve:** copy the LUT into Resolve's LUT folder, update the list,
  and apply it in a Color page node.
- **darktable:** select `Aerochrome.cube` in the **lut3d** module.

The LUT is 65×65×65 and uses exactly the CLI's transform. For full-resolution
results without LUT interpolation, use the CLI or Lightroom plug-in.

## Use the CLI

```sh
aerochrome photo.jpg              # writes photo-aero.jpg
aerochrome -o infrared trip/*.JPG # writes to infrared/
aerochrome lut -o Aerochrome.cube # exports the editor LUT
```

| Option | |
|---|---|
| `-o DIR` | write the new photos to `DIR` |
| `-q QUALITY` | JPEG quality, 1 to 100 (default 95) |
| `-f` | replace derived files that already exist |
| `lut -o FILE` | write the transform as a 65×65×65 `.cube` LUT |

Your originals are never changed. If one photo fails, the rest still run, and
the exit status is 1.

## How the film simulation works

Aerochrome does not record ordinary RGB. Behind a yellow Wratten 12 filter its
three layers record **near infrared, visible red and visible green**, printed
as **red, green and blue** respectively. The transform simulates that mapping
rather than merely rotating green hues:

- Vegetation's strong infrared reflectance (the "red edge") prints as red;
  its visible green prints as blue, producing magenta and pink foliage.
  Yellow-green leaves become warmer scarlet, broadleaf foliage becomes pink,
  and blue-green conifers become darker crimson rather than one flat color.
  Olive and yellow-green vegetation is included instead of being left yellow.
- A camera's broader red channel overestimates a leaf's visible red, so that
  response is reduced in vegetation to retain the film's saturated color.
  An infrared shoulder retains texture in brightly lit leaves without clipping
  them to a flat neon red.
- Clear sky scatters little infrared. A separate blue-sky response preserves
  deep blue instead of the violet or cyan produced by a simple channel swap;
  bright, cool neutral areas get a subtle pink cloud-shadow tint.
- Skin, tan fur and brown wood use a pale, natural rendering instead of the green
  cast a channel swap gives them. The warm-tone mask excludes saturated reds so
  red clothing does not pick up orange patches.
- A shadow-lift curve recovers forest interiors, fog and backlit scenes, followed
  by gentler slide-film contrast. Deep neutrals keep detail and true black stays black.

A normal photograph contains no infrared measurement, so NIR is estimated from
visible color. This is a color effect, not recovered infrared: green paint and
green water can change just like leaves, and results vary with white balance
and lighting. Yellow or dry vegetation becomes paler; reds can become yellow.
The look was calibrated against real Aerochrome scans and Kodak's published
layer model. References: [Kodak AEROCHROME III 1443 data sheet](https://125px.com/docs/unsorted/kodak/EN_ti2562.pdf),
[Joshua Bird's spectral reconstruction](https://joshuabird.com/blog/post/recreating-aerochrome),
[David Kennard's digital EIR guide](https://www.davidkennardphotography.com/blog/976-creating-kodak-eir-aerochrome-style-digital-photos.xhtml),
and [Alexandra Shapiro's film examples](https://www.stevehuffphoto.com/2017/09/27/experimenting-with-kodak-aerochrome-color-infrared-film-by-alexandra-shapiro).

## Formats and metadata

- **Formats:** JPEG in, JPEG out. PNG, WebP, GIF (first frame), BMP, QOI and
  PPM become PNG. No RAW files.
- **Metadata:** JPEGs keep their EXIF, XMP and color profile, including
  rotation and any saved GPS location. The small EXIF preview retains the
  original colors.
- **Lightroom:** unsupported and missing files are skipped and reported.

## Build from source

Only development and packaging require Blood, version 0.0.23:

```sh
git clone https://github.com/enekos/aerochrome && cd aerochrome
blood pkg fetch
blood test
blood build -o ./aerochrome
./aerochrome photo.jpg
```

`./scripts/package.sh` (Linux/macOS) and `./scripts/package.ps1` (Windows)
build release assets into `dist/`. Pushing a `v*` tag runs the same tests and
builds on Linux x64/arm64, macOS arm64 and Windows x64, then uploads all assets
to the GitHub release.

## License

MIT
