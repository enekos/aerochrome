Place the platform-specific Aerochrome engine here when packaging the plug-in:

- `aerochrome-macos-arm64` — Apple Silicon
- `aerochrome-macos-x86_64` — Intel Mac, when such a build is available
- `aerochrome-windows-x86_64.exe` — Windows x64

`scripts/package.sh` does this automatically. The plug-in falls back to an
`aerochrome` executable on PATH when no bundled engine is present.
