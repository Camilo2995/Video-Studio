$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

$env:API_PORT = if ($env:API_PORT) { $env:API_PORT } else { "4174" }
$env:VITE_API_TARGET = "http://127.0.0.1:$env:API_PORT"

Write-Host ""
Write-Host "============================================================" -ForegroundColor DarkCyan
Write-Host "  AI Video Workspace" -ForegroundColor Cyan
Write-Host "  Upload API: $env:VITE_API_TARGET" -ForegroundColor Black -BackgroundColor Cyan
Write-Host "  Vite will print the browser URL below." -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor DarkCyan
Write-Host ""

if (-not (Test-Path (Join-Path $projectRoot "node_modules"))) {
  npm install
}

npm run dev
