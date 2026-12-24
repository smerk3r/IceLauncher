# IceLauncher 0.3.1

IceLauncher is a Windows desktop launcher/manager for Minecraft Java Edition, built with Electron and JavaScript. The Fabric client mod IceClient is compiled in Java 21 and bundled into the Windows installer.

## Included features
- Dark launcher UI: Overview, Mods, Game folders, IceClient and Settings.
- Local nickname and memory preferences.
- Import JAR mods; search, enable/disable, delete and open their folder.
- Minecraft directory picker and automatic creation of standard game folders.
- IceClient JAR is included inside the launcher installer. The IceClient page shows its status and installs/updates the mod into the selected Minecraft mods folder.
- Opens the official Minecraft Launcher with the minecraft:// protocol.

## How bundled IceClient works
1. The build pipeline compiles `iceclient/build/libs/iceclient-0.1.0.jar`.
2. Electron Builder places that JAR into the installed app's `resources/iceclient/` directory.
3. In IceLauncher, open **IceClient** and press **Install IceClient**.
4. The JAR is copied to `<selected Minecraft folder>/mods/`.
5. Restart Minecraft. Fabric Loader is required.

The installer updates the IceClient version managed by IceLauncher and removes older JARs named `iceclient[-version].jar` from that mods folder to avoid duplicate mod IDs. Other mods are left untouched. If the Minecraft game directory changes, use Install/Update again for that directory.

Target: Minecraft Java 1.21.11, Fabric, Java 21. IceClient opens its menu with Right Shift. Current menu categories are a GUI foundation; gameplay features are still in development.

## Minecraft directory
Default on Windows: `%APPDATA%\.minecraft`.

IceLauncher creates these directories if missing: `mods`, `config`, `resourcepacks`, `shaderpacks`, `saves`, `screenshots`, `logs`, `crash-reports`, and `versions`.

Use **Game folders → Change game folder** to choose another location. Changing the directory does not move or delete files in the previous location.

## Windows installer
- NSIS installer for the current Windows user or all users, depending on installer choice.
- Desktop and Start Menu shortcuts.
- Uninstall entry in Windows Apps & Features / Programs and Features.
- Uninstall removes the application but preserves Minecraft worlds, mods, resource packs, game files and launcher settings.


## Releases

GitHub Releases contain the Windows setup installer and standalone Fabric client JAR. The current winter release is **v0.3.2**.

Release assets are produced by the Windows CI job. The release workflow publishes v0.3.2 after a main-branch commit marked with `[release]` succeeds.

## Build the Windows installer
Requirements: Windows, Node.js 24, JDK 21, Gradle 9.2+.

```powershell
.scriptsuild.ps1
```

The script compiles IceClient first and then packages the JAR into `release/IceLauncher-Setup-0.3.1.exe`.

Manual build:

```powershell
gradle :iceclient:build
npm install
npm run dist
```

## Current limitations
- PLAY currently opens the official Minecraft Launcher; direct Microsoft sign-in and direct Minecraft process bootstrapping are not implemented.
- IceClient's Right Shift GUI currently contains category placeholders; real gameplay modules and settings still need implementation.
- IceLauncher does not request or store Microsoft passwords.

Launcher settings are saved per Windows account in `%APPDATA%\IceLauncher`.
