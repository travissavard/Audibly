# Builds a clean Chrome Web Store release ZIP containing only runtime extension files
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$manifest = Get-Content -Raw "$root\manifest.json" | ConvertFrom-Json
$version = $manifest.version
$zipPath = "$root\audibly-chrome-v$version.zip"

$stage = Join-Path $env:TEMP "audibly-cws-stage-$PID"
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force -Path $stage | Out-Null

$includeFiles = @(
  "manifest.json",
  "background.js",
  "settings-store.js",
  "aws-polly.js",
  "offscreen.html",
  "audio-player.js",
  "player-overlay.js",
  "voices.js",
  "popup.html",
  "popup.css",
  "popup.js",
  "setup.html",
  "setup.css",
  "setup.js"
)

foreach ($f in $includeFiles) {
  Copy-Item "$root\$f" "$stage\$f" -Force
}

foreach ($dir in @("icons", "guide", "assets")) {
  if (Test-Path "$root\$dir") {
    Copy-Item -Recurse "$root\$dir" "$stage\$dir" -Force
  }
}

# Zips of other versions are kept; only the zip of this same version is replaced.
# Entries are written one by one because Compress-Archive in Windows PowerShell can store "\" in paths.
if (Test-Path $zipPath) { Remove-Item -Force $zipPath }
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open($zipPath, "Create")
try {
  $stageFull = (Get-Item $stage).FullName
  $files = Get-ChildItem -Recurse -File $stageFull | Sort-Object FullName
  foreach ($file in $files) {
    $entry = $file.FullName.Substring($stageFull.Length + 1).Replace("\", "/")
    [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $file.FullName, $entry, "Optimal")
  }
} finally {
  $zip.Dispose()
}
Remove-Item -Recurse -Force $stage

$info = Get-Item $zipPath
Write-Output "Built Chrome Web Store package: $($info.FullName) ($([math]::Round($info.Length / 1KB, 1)) KB)"
Write-Output "Files: $($files.Count)"
Write-Output "SHA-256: $((Get-FileHash $zipPath -Algorithm SHA256).Hash.ToLower())"
