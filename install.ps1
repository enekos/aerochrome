[CmdletBinding()]
param(
    [string]$Version = 'latest',
    [string]$BinDir = "$env:LOCALAPPDATA\Programs\aerochrome\bin",
    [switch]$NoLightroom
)

# Install the prebuilt Aerochrome CLI and Lightroom Classic plug-in.
$ErrorActionPreference = 'Stop'
$Repo = if ($env:AEROCHROME_REPO) { $env:AEROCHROME_REPO } else { 'enekos/aerochrome' }
$Platform = 'windows-x86_64'
$Asset = "aerochrome-$Platform.exe"
$ScriptPath = $MyInvocation.MyCommand.Path
$SourceDir = if ($ScriptPath) { Split-Path -Parent $ScriptPath } else { (Get-Location).Path }

if (-not [Environment]::Is64BitOperatingSystem) { throw 'Aerochrome requires 64-bit Windows.' }
$Base = if ($Version -eq 'latest') {
    "https://github.com/$Repo/releases/latest/download"
} else {
    "https://github.com/$Repo/releases/download/$Version"
}

$Temp = Join-Path ([IO.Path]::GetTempPath()) ("aerochrome-install-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $Temp -Force | Out-Null
try {
    $LocalEngine = Join-Path $SourceDir "bin\$Asset"
    if (Test-Path $LocalEngine) {
        $Engine = $LocalEngine
    } elseif (Test-Path (Join-Path $SourceDir 'aerochrome.exe')) {
        $Engine = Join-Path $SourceDir 'aerochrome.exe'
    } else {
        Write-Host "Downloading $Asset ($Version)"
        $Engine = Join-Path $Temp 'aerochrome.exe'
        Invoke-WebRequest -Uri "$Base/$Asset" -OutFile $Engine
    }

    New-Item -ItemType Directory -Path $BinDir -Force | Out-Null
    $Exe = Join-Path $BinDir 'aerochrome.exe'
    Copy-Item $Engine $Exe -Force
    Write-Host "Installed CLI: $Exe"

    $UserPath = [Environment]::GetEnvironmentVariable('Path', 'User')
    if (-not $UserPath) { $UserPath = '' }
    if (($UserPath -split ';') -notcontains $BinDir) {
        [Environment]::SetEnvironmentVariable('Path', "$BinDir;$UserPath", 'User')
    }
    $env:Path = "$BinDir;$env:Path"

    if (-not $NoLightroom) {
        $Modules = Join-Path $env:APPDATA 'Adobe\Lightroom\Modules'
        $Plugin = Join-Path $Modules 'Aerochrome.lrplugin'
        New-Item -ItemType Directory -Path "$Plugin\bin" -Force | Out-Null
        $LocalPlugin = Join-Path $SourceDir 'integrations\lightroom\Aerochrome.lrplugin'
        if (Test-Path $LocalPlugin) {
            Copy-Item "$LocalPlugin\*" $Plugin -Recurse -Force
        } else {
            $Zip = Join-Path $Temp 'lightroom.zip'
            Invoke-WebRequest -Uri "$Base/Aerochrome.lrplugin-$Platform.zip" -OutFile $Zip
            Expand-Archive -Path $Zip -DestinationPath $Modules -Force
        }
        Copy-Item $Exe "$Plugin\bin\$Asset" -Force
        Write-Host "Installed Lightroom plug-in: $Plugin"
    }

    Write-Host "`nAerochrome is ready. No Blood toolchain is required."
    Write-Host 'CLI:       aerochrome photo.jpg'
    Write-Host 'Lightroom: Library > Plug-in Extras > Apply Aerochrome to Selected Photos'
} finally {
    Remove-Item $Temp -Recurse -Force -ErrorAction SilentlyContinue
}
