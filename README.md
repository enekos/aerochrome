# aerochrome

Turns photos into the look of Kodak Aerochrome, the infrared film that made green plants crimson. Written in [Blood](https://github.com/anomalyco/blood).

```sh
aerochrome photo.jpg              # writes photo-aero.jpg
aerochrome -o infrared trip/*.JPG # writes to infrared/
```

| Option | |
|---|---|
| `-o DIR` | write the new photos to `DIR` |
| `-q QUALITY` | JPEG quality, 1 to 100 (default 95) |
| `-f` | replace files that already exist |

Your originals are never changed. If one photo fails, the rest still run, and the exit status is 1.

## Build

You need [Blood](https://github.com/anomalyco/blood#get-started) 0.0.23.

```sh
git clone https://github.com/enekos/aerochrome && cd aerochrome
blood build -o ./aerochrome
./aerochrome photo.jpg
```

Run the tests with `blood test`.

## What to expect

- **It's a color effect, not infrared.** A normal camera doesn't record infrared light, so anything green turns red, including green paint and green water. Skin and blue sky keep their color.
- **Best in daylight with clearly green plants.** Yellow leaves, such as backlit ones at sunset, only partly change.
- **Formats:** JPEG in, JPEG out. PNG, WebP, GIF (first frame), BMP, QOI and PPM become PNG. No RAW files.
- **Metadata:** JPEGs keep their EXIF, XMP and color profile, so rotation is right. That includes the GPS location, if your camera saved one. The small preview inside the EXIF still shows the original colors.

## License

MIT
