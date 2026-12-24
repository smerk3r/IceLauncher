$ErrorActionPreference = "Stop"
Write-Host "Building IceClient and IceLauncher..." -ForegroundColor Cyan

if (-not (Get-Command java -ErrorAction SilentlyContinue)) { throw "JDK 21 is required to build IceClient." }
if (-not (Get-Command gradle -ErrorAction SilentlyContinue)) { throw "Gradle 9.2+ is required. Install Gradle and add it to PATH." }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js 24+ is required." }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw "npm is required." }

Write-Host "1/3 Building Fabric IceClient..." -ForegroundColor Cyan
gradle :iceclient:build
if ($LASTEXITCODE -ne 0) { throw "IceClient build failed." }

$clientJar = "iceclient/build/libs/iceclient-0.1.0.jar"
if (-not (Test-Path $clientJar)) { throw "Expected bundled client JAR was not created: $clientJar" }

Write-Host "2/3 Installing launcher dependencies..." -ForegroundColor Cyan
npm install
if ($LASTEXITCODE -ne 0) { throw "npm install failed." }

Write-Host "3/3 Creating Windows installer..." -ForegroundColor Cyan
npm run dist
if ($LASTEXITCODE -ne 0) { throw "Electron installer build failed." }

Write-Host "Installer output: .\release" -ForegroundColor Green
