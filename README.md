# IceLauncher 0.4.0 — Winter Edition

IceLauncher is a Windows desktop launcher for Minecraft Java Edition. It installs game files into isolated instances, launches Minecraft directly with Java, manages Fabric mods, and provides a 3D skin preview.

## Main features

- **Direct launch:** IceLauncher starts the Minecraft Java process itself. It does not hand off to another launcher or use the `minecraft://` protocol.
- **Separate builds:** each build has its own game directory, version, loader, mods, worlds, settings and screenshots.
- **Official version list:** version selection uses Mojang's version manifest, including releases, snapshots and legacy versions.
- **Vanilla and Fabric:** install a standard Minecraft version or generate/install a Fabric profile.
- **Microsoft account:** Device Code sign-in, Minecraft Java entitlement check, encrypted per-user token cache and session refresh.
- **Skin studio:** import a 64×64 or legacy 64×32 PNG, rotate/zoom the 3D player preview, choose Classic/Slim, and apply the skin to the signed-in Minecraft profile.
- **Mod manager:** import, search, enable/disable, remove and open mods for the currently selected build.
- **Java detection:** checks the Java major version required by the selected Minecraft version; a custom `java.exe` can be selected in Settings.
- **IceClient:** the IceClient 0.1.1 JAR is bundled into the Windows installer and automatically placed in the mods directory for Fabric 1.21.11 builds.

## First-time setup

### 1. Configure Microsoft sign-in

Microsoft requires a registered public-client application ID for a standalone launcher. IceLauncher does not use or imitate the official Minecraft Launcher's private application credentials.

1. Create your own app registration in the Microsoft Entra/Azure portal.
2. Select personal Microsoft accounts as a supported account type.
3. Enable public-client/device-code flow for the app.
4. Copy its Application (client) ID into **Settings → Microsoft Client ID**.
5. Press **Sign in with Microsoft**, then enter the displayed device code on Microsoft's official login page.

The app never asks for or reads your Microsoft password. The Minecraft access token and MSAL cache are encrypted using Windows secure storage. An account must own Minecraft Java Edition; the launcher checks the official Minecraft entitlement before it will start the game.

### 2. Create and install a build

1. Open **Builds**.
2. Enter a build name, select a Minecraft version, and choose Vanilla or Fabric.
3. Press **Create build**.
4. Press **Install** to download the version JSON, client JAR, libraries and assets into that build's own directory.
5. Select the build and press **Play**.

The first install can take time because game libraries and assets have to be downloaded. Later starts reuse the valid installed files.

### 3. Java

IceLauncher searches for an installed Java runtime compatible with the selected version. If it cannot find one, open **Settings → Choose Java.exe** and select the Java executable for that version. Modern releases and legacy releases can require different Java major versions.

### 4. Skins

Open **Skins → Choose PNG skin**. The image is saved locally for preview, and the 3D model can be rotated with the mouse and zoomed with the wheel. Choose Classic or Slim, then press **Apply to account** to upload it through the official Minecraft profile API. This action requires Microsoft sign-in and a Minecraft Java profile.

## IceClient

IceClient is currently compatible with Minecraft Java 1.21.11 + Fabric + Java 21. It opens its menu using Right Shift. The winter profile badge is a visual client-side decoration; it is not an official Minecraft, Microsoft or Telegram verification mark. The remaining GUI categories are still a foundation and do not yet contain all promised gameplay modules.

## Storage

- Launcher settings and encrypted account cache: `%APPDATA%\IceLauncher`.
- Build instances: `%APPDATA%\IceLauncher\instances\<build-id>`.
- Uploaded local skin: `%APPDATA%\IceLauncher\skins\selected.png`.

Each build has a separate `mods`, `config`, `resourcepacks`, `shaderpacks`, `saves`, `screenshots`, `logs` and `versions` folder. Removing a build from the list does not erase its files.

Uninstalling IceLauncher does not delete build directories, worlds, mods or account data.

## Build the Windows installer

Requirements: Windows, Node.js 24, JDK 21, Gradle 9.2+, Git and pnpm 11.10.

```powershell
.\scripts\build.ps1
```

The build script compiles IceClient, checks out a pinned XMCL source revision into `vendor/xmcl`, prepares the local pnpm workspace, builds XMCL's CommonJS runtime packages, bundles the renderer, and creates `release/IceLauncher-Setup-0.4.0.exe`. The external source checkout is not committed to this repository.

Manual build:

```powershell
gradle :iceclient:build
git init vendor/xmcl
git -C vendor/xmcl remote add origin https://github.com/Voxelum/x-minecraft-launcher.git
git -C vendor/xmcl fetch --depth 1 origin 5432175703c7e2c583c10f4e1fd1a71aca7e657d
git -C vendor/xmcl checkout --detach FETCH_HEAD
node scripts/prepare-xmcl.cjs
pnpm install --filter "icelauncher..." --no-frozen-lockfile
pnpm --filter "icelauncher..." -r --if-present run build:cjs
pnpm run dist
```

XMCL is built from a pinned source workspace because the matching published packages contain unresolved `workspace:` dependency references for npm consumers. Keeping the package graph local avoids relying on those broken published dependency manifests.

GitHub Actions follows the same steps, checks the JavaScript syntax and runtime exports, then uploads the Windows installer and standalone Fabric JAR. A main-branch commit marked with `[release]` publishes the GitHub Release.

## Known requirements and limitations

- An app registration Client ID from the user is required for Microsoft Device Code sign-in.
- Microsoft account must own Minecraft Java Edition. No offline/pirated account bypass is provided.
- A compatible Java runtime must be installed locally; choose its `java.exe` in Settings if auto-detection does not find it.
- IceClient is only bundled for Fabric 1.21.11; other Minecraft versions can be launched with Vanilla or their selected Fabric profile, but do not receive this bundled client mod.
- 3D skin preview is local. Applying a skin updates the authenticated Minecraft profile through Mojang/Minecraft Services.

## Release

Current release: **v0.4.0 — Winter Edition**. The Windows installer and standalone IceClient JAR are published on the [GitHub Releases page](https://github.com/smerk3r/IceLauncher/releases/tag/v0.4.0).
