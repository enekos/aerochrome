# Lightroom Classic integration

The plug-in bundles the same spatial film transform as the `aerochrome` CLI.
No Blood compiler or separate engine installation is needed.

## Install

1. Run `install.sh` on macOS or `install.ps1` on Windows, or copy the matching
   `Aerochrome.lrplugin` release folder into:
   - macOS: `~/Library/Application Support/Adobe/Lightroom/Modules/`
   - Windows: `%APPDATA%\Adobe\Lightroom\Modules\`
2. Restart Lightroom Classic and enable **Aerochrome** in
   **File > Plug-in Manager** if necessary.
3. Select photos and choose **Library > Plug-in Extras > Apply Aerochrome to
   Selected Photos** (also under **File > Plug-in Extras**).

The plug-in writes results to an `aerochrome` subfolder next to each original
and imports them into the catalog. Originals are never modified. Reapplying
replaces only derived `-aero` files. RAW files are skipped because the engine
accepts JPEG, PNG, WebP, GIF, BMP, QOI and PPM, not RAW.

## Film settings

Choose Classic for the original rendering or start from Scarlet, Magenta
or Soft. The seven sliders match the web editor. Lower the green threshold
to include more yellow leaves. Raise minimum saturation to protect muted
colors. Click Apply to use these settings on the selection. The plug-in
remembers them for next time. Use the engine bundled with this version.
