# Editor integrations

All integrations use the same transform as the `aerochrome` CLI. Installers put
prebuilt binaries and the LUT in place; the Blood compiler is not needed.

## Lightroom Classic

1. Run `install.sh` on macOS or `install.ps1` on Windows, or copy the matching
   `Aerochrome.lrplugin` release folder into:
   - macOS: `~/Library/Application Support/Adobe/Lightroom/Modules/`
   - Windows: `%APPDATA%\Adobe\Lightroom\Modules\`
2. Restart Lightroom Classic and enable **Aerochrome** in **File > Plug-in Manager**
   if it is not already enabled.
3. Select photos and choose **Library > Plug-in Extras > Apply Aerochrome to
   Selected Photos** (also available under **File > Plug-in Extras**).

The plug-in writes results to an `aerochrome` subfolder next to each original
and imports them into the catalog. Originals are never modified. Reapplying
replaces only derived `-aero` files. RAW files are skipped because the engine
accepts JPEG, PNG, WebP, GIF, BMP, QOI and PPM, not RAW.

## Photoshop

Use `Aerochrome.cube` in **Layer > New Adjustment Layer > Color Lookup >
3DLUT File > Load 3D LUT**. The installers also copy it into detected
`Presets/3DLUTs` folders so **Aerochrome** appears directly in the lookup list.

## Affinity Photo

Add a **LUT** adjustment, choose **Load LUT**, and select `Aerochrome.cube`.
The default installation paths are:

- macOS: `~/Library/Application Support/aerochrome/Aerochrome.cube`
- Linux: `~/.local/share/aerochrome/Aerochrome.cube`
- Windows: `%LOCALAPPDATA%\aerochrome\Aerochrome.cube`

## DaVinci Resolve

Open **Project Settings > Color Management > Lookup Tables**, copy
`Aerochrome.cube` into the LUT folder, click **Update Lists**, then apply it in
a Color page node.

## darktable

Copy `Aerochrome.cube` into darktable's `luts` configuration folder and select
it in the **lut3d** module. The Linux installer does this automatically when a
darktable configuration exists.

## Other editors

The LUT is a standard 65×65×65 Adobe `.cube`, sRGB in and sRGB out. Any editor
that can import a 3D LUT can apply the same look. For exact, full-resolution
results without interpolation, use the CLI or Lightroom plug-in instead.
