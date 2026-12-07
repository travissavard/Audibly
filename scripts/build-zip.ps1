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
  "assisted-setup.js",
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

if (Test-Path $zipPath) { Remove-Item -Force $zipPath }
Compress-Archive -Path "$stage\*" -DestinationPath $zipPath -CompressionLevel Optimal
Remove-Item -Recurse -Force $stage

$info = Get-Item $zipPath
Write-Output "Built Chrome Web Store package: $($info.FullName) ($([math]::Round($info.Length / 1KB, 1)) KB)"
