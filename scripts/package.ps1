[CmdletBinding()]
param([string]$Blood = $(if ($env:BLOOD) { $env:BLOOD } else { 'blood' }))

# Build release assets for Windows x64. Unix platforms use scripts/package.sh.
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$Platform = 'windows-x86_64'
$EngineName = "aerochrome-$Platform.exe"
$Dist = Join-Path $Root 'dist'
$Stage = Join-Path $Dist "stage-$Platform"

if (Test-Path $Stage) { Remove-Item $Stage -Recurse -Force }
New-Item -ItemType Directory -Path "$Stage\bin", "$Stage\luts", $Dist -Force | Out-Null

Push-Location $Root
try {
    & $Blood pkg fetch
    if ($LASTEXITCODE -ne 0) { throw 'blood pkg fetch failed' }
    & $Blood test
    if ($LASTEXITCODE -ne 0) { throw 'blood test failed' }
    & $Blood build --release -o "$Stage\bin\$EngineName"
    if ($LASTEXITCODE -ne 0) { throw 'blood build failed' }

    $Engine = "$Stage\bin\$EngineName"
    & $Engine lut -f -o "$Stage\luts\Aerochrome.cube"
    if ($LASTEXITCODE -ne 0) { throw 'LUT generation failed' }

    Copy-Item README.md, LICENSE, install.sh, install.ps1 $Stage
    Copy-Item integrations $Stage -Recurse
    New-Item -ItemType Directory -Path "$Stage\integrations\lightroom\Aerochrome.lrplugin\bin" -Force | Out-Null
    Copy-Item $Engine "$Stage\integrations\lightroom\Aerochrome.lrplugin\bin\$EngineName" -Force

    Copy-Item $Engine "$Dist\$EngineName" -Force
    Copy-Item "$Stage\luts\Aerochrome.cube" "$Dist\Aerochrome.cube" -Force
    Compress-Archive -Path "$Stage\integrations\lightroom\Aerochrome.lrplugin" -DestinationPath "$Dist\Aerochrome.lrplugin-$Platform.zip" -Force
    Compress-Archive -Path "$Stage\*" -DestinationPath "$Dist\aerochrome-$Platform.zip" -Force
    Write-Host "Release assets are in $Dist"
} finally {
    Pop-Location
}
