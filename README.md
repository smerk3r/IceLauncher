# IceLauncher

Electron desktop launcher + Java Fabric client mod. Target: Windows, Minecraft Java 1.21.11, Java 21.

## Implemented
- Dark Ice-blue UI: Overview, Mods, IceClient and Settings.
- Local nickname/version/RAM preferences.
- Mod manager: import JARs, search, enable/disable, delete and open folder.
- Opens the installed Minecraft Launcher through the registered `minecraft://` protocol.
- IceClient opens its in-game category screen with Right Shift.
- Windows NSIS installer through electron-builder; PowerShell build helper.

## Build desktop app
Requirements: Node.js 20+.

```powershell
npm install
npm start
npm run dist
```
Installer output: `release/IceLauncher Setup.exe`.

## Build IceClient
Requirements: JDK 21 and Gradle 8.14+.

```powershell
gradle :iceclient:build
```
JAR output: `iceclient/build/libs/`.

## Notes
Play opens the official Minecraft Launcher; direct Microsoft authentication and direct game bootstrapping are not implemented yet. The in-game client currently provides its category screen; functional gameplay modules are future work. Never enter Microsoft passwords into IceLauncher.

User data is stored in Electron's per-user app data folder.
