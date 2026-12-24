$ErrorActionPreference = "Stop"
Write-Host "Building IceLauncher..." -ForegroundColor Cyan
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js 20+ is required." }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw "npm is required." }
npm install
npm run dist
Write-Host "Installer output: .\release" -ForegroundColor Green
