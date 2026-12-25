[CmdletBinding()]
param(
    [string]$Version = 'latest',
    [string]$BinDir = "$env:LOCALAPPDATA\Programs\aerochrome\bin",
    [switch]$NoLightroom,
    [switch]$NoPhotoshop
)

# Install Aerochrome without a Blood toolchain: prebuilt CLI, LUT and the
# Lightroom Classic plug-in.
$ErrorActionPreference = 'Stop'
$Repo = if ($env:AEROCHROME_REPO) { $env:AEROCHROME_REPO } else { 'enekos/aerochrome' }
$Platform = 'windows-x86_64'
$Asset = "aerochrome-$Platform.exe"
$ScriptPath = $MyInvocation.MyCommand.Path
$SourceDir = if ($ScriptPath) { Split-Path -Parent $ScriptPath } else { (Get-Location).Path }

if (-not [Environment]::Is64BitOperatingSystem) {
    throw 'Aerochrome requires 64-bit Windows.'
}
if ($Version -eq 'latest') {
    $Base = "https://github.com/$Repo/releases/latest/download"
} else {
    $Base = "https://github.com/$Repo/releases/download/$Version"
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
        $Engine = Join-Path $Temp $Asset
        Write-Host "Downloading $Base/$Asset"
        Invoke-WebRequest -Uri "$Base/$Asset" -OutFile $Engine
    }

    New-Item -ItemType Directory -Path $BinDir -Force | Out-Null
    $Exe = Join-Path $BinDir 'aerochrome.exe'
    Copy-Item $Engine $Exe -Force
    Write-Host "Installed CLI: $Exe"

    $UserPath = [Environment]::GetEnvironmentVariable('Path', 'User')
    if (-not $UserPath) { $UserPath = '' }
    if (($UserPath -split ';') -notcontains $BinDir) {
        [Environment]::SetEnvironmentVariable('Path', (($UserPath.TrimEnd(';') + ';' + $BinDir).Trim(';')), 'User')
        Write-Host 'Added the Aerochrome bin directory to your user PATH; open a new terminal to use it.'
    }
    $env:Path = "$BinDir;$env:Path"

    $DataDir = Join-Path $env:LOCALAPPDATA 'aerochrome'
    New-Item -ItemType Directory -Path $DataDir -Force | Out-Null
    $Lut = Join-Path $DataDir 'Aerochrome.cube'
    & $Exe lut -f -o $Lut
    if ($LASTEXITCODE -ne 0) { throw 'Could not generate the Aerochrome LUT.' }
    Write-Host "Installed LUT: $Lut"

    if (-not $NoPhotoshop) {
        $PresetDirs = Get-ChildItem -Path "$env:ProgramFiles\Adobe\Adobe Photoshop*\Presets\3DLUTs" -Directory -ErrorAction SilentlyContinue
        foreach ($Dir in $PresetDirs) {
            try {
                Copy-Item $Lut (Join-Path $Dir.FullName 'Aerochrome.cube') -Force
                Write-Host "Installed Photoshop LUT: $($Dir.FullName)\Aerochrome.cube"
            } catch {
                Write-Warning "Could not write $($Dir.FullName); copy $Lut there manually."
            }
        }
        if (-not $PresetDirs) {
            Write-Host "No Photoshop preset folder found; import $Lut as a Color Lookup adjustment."
        }
    }

    if (-not $NoLightroom) {
        $PluginSource = Join-Path $SourceDir 'integrations\lightroom\Aerochrome.lrplugin'
        if (-not (Test-Path $PluginSource)) {
            $PluginZip = Join-Path $Temp 'plugin.zip'
            $PluginAsset = "Aerochrome.lrplugin-$Platform.zip"
            Write-Host "Downloading $Base/$PluginAsset"
            Invoke-WebRequest -Uri "$Base/$PluginAsset" -OutFile $PluginZip
            $PluginSource = Join-Path $Temp 'plugin\Aerochrome.lrplugin'
            Expand-Archive -Path $PluginZip -DestinationPath (Join-Path $Temp 'plugin') -Force
        }
        $Modules = Join-Path $env:APPDATA 'Adobe\Lightroom\Modules'
        New-Item -ItemType Directory -Path $Modules -Force | Out-Null
        $Target = Join-Path $Modules 'Aerochrome.lrplugin'
        if (Test-Path $Target) { Remove-Item $Target -Recurse -Force }
        Copy-Item $PluginSource $Target -Recurse
        New-Item -ItemType Directory -Path (Join-Path $Target 'bin') -Force | Out-Null
        Copy-Item $Exe (Join-Path $Target "bin\$Asset") -Force
        Write-Host "Installed Lightroom plug-in: $Target"
        Write-Host 'Restart Lightroom Classic, then choose Library > Plug-in Extras > Apply Aerochrome to Selected Photos.'
    }

    Write-Host "`nAerochrome is ready. No Blood toolchain is required."
    Write-Host 'CLI:       aerochrome photo.jpg'
    Write-Host "LUT:       $Lut"
    Write-Host 'Photoshop: Layer > New Adjustment Layer > Color Lookup > 3DLUT File'
    Write-Host 'Affinity:  Adjustment > LUT > Load LUT'
    Write-Host "Resolve:   apply $Lut in a Color page node"
} finally {
    Remove-Item $Temp -Recurse -Force -ErrorAction SilentlyContinue
}
