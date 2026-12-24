$ErrorActionPreference = "Stop"
$XmclCommit = "5432175703c7e2c583c10f4e1fd1a71aca7e657d"

Write-Host "Building IceClient and IceLauncher..." -ForegroundColor Cyan

foreach ($tool in @("java", "gradle", "node", "git", "pnpm")) {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
        throw "$tool is required. Install JDK 21, Gradle 9.2+, Node.js 24, Git and pnpm 11.10."
    }
}

Write-Host "1/4 Building Fabric IceClient..." -ForegroundColor Cyan
gradle :iceclient:build
if ($LASTEXITCODE -ne 0) { throw "IceClient build failed." }

$clientJar = "iceclient/build/libs/iceclient-0.1.1.jar"
if (-not (Test-Path $clientJar)) { throw "Expected bundled client JAR was not created: $clientJar" }

Write-Host "2/4 Fetching pinned XMCL source packages..." -ForegroundColor Cyan
if (Test-Path "vendor/xmcl/.git") {
    git -C vendor/xmcl fetch --depth 1 origin $XmclCommit
} else {
    New-Item -ItemType Directory -Force vendor | Out-Null
    git init vendor/xmcl
    if ($LASTEXITCODE -ne 0) { throw "Unable to initialize the XMCL source directory." }
    git -C vendor/xmcl remote add origin https://github.com/Voxelum/x-minecraft-launcher.git
    if ($LASTEXITCODE -ne 0) { throw "Unable to configure the XMCL source repository." }
    git -C vendor/xmcl fetch --depth 1 origin $XmclCommit
}
if ($LASTEXITCODE -ne 0) { throw "Unable to fetch the pinned XMCL source revision." }
git -C vendor/xmcl checkout --detach FETCH_HEAD
if ($LASTEXITCODE -ne 0) { throw "Unable to checkout the pinned XMCL source revision." }

node scripts/prepare-xmcl.cjs
if ($LASTEXITCODE -ne 0) { throw "Unable to prepare XMCL package entry points." }

Write-Host "3/4 Installing and building XMCL workspace dependencies..." -ForegroundColor Cyan
pnpm install --filter "icelauncher..." --no-frozen-lockfile
if ($LASTEXITCODE -ne 0) { throw "pnpm install failed." }

pnpm --filter "icelauncher..." -r --if-present run build:cjs
if ($LASTEXITCODE -ne 0) { throw "XMCL runtime package build failed." }

Write-Host "4/4 Creating Windows installer..." -ForegroundColor Cyan
pnpm run dist
if ($LASTEXITCODE -ne 0) { throw "Electron installer build failed." }

Write-Host "Installer output: .\release" -ForegroundColor Green
