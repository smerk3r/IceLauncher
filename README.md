# IceLauncher 0.3.0

IceLauncher is a Windows desktop companion for Minecraft Java Edition, built with Electron + JavaScript. IceClient is a separate Fabric mod written in Java 21.

## Launcher features
- Overview, Mods, Game folders, IceClient and Settings pages.
- Local nickname and memory preferences.
- Import JAR mods; search, enable/disable, delete and open their folder.
- Open the official Minecraft Launcher with the minecraft:// protocol.

## Minecraft directory
Default on Windows: %APPDATA%\\.minecraft.

IceLauncher creates these directories if missing:

    .minecraft/
      mods/
      config/
      resourcepacks/
      shaderpacks/
      saves/
      screenshots/
      logs/
      crash-reports/
      versions/

Game folders → Change game folder lets you select another location. Changing the path does not move or delete files in the previous directory.

## Windows installer
- The NSIS wizard lets you choose installation for the current Windows user or all users.
- Current-user mode installs without admin privileges into that account's LocalAppData Programs directory.
- All-users mode requests Windows administrator approval and installs for the computer.
- Creates Desktop and Start Menu shortcuts for the selected install scope.
- Adds a normal uninstall entry in Windows Apps & Features / Programs and Features.
- Uninstall removes the application but preserves Minecraft worlds, mods, resource packs, game files and launcher settings.
- Launcher settings remain separated in each Windows user's AppData profile.

If you want the app only in one Windows account, choose the current-user option in the installer. To make it available to everyone on the PC, choose all users and approve the Windows prompt.

## Build the Windows installer
Requirements: Windows, Node.js 24.24.0 or a compatible Node 24 release, npm.

    npm install
    npm start
    npm run dist

Installer output: release/IceLauncher-Setup-0.3.0.exe.

## Build IceClient
Requirements: JDK 21 and Gradle 9.2+.

    gradle :iceclient:build

Fabric JAR output: iceclient/build/libs/. Target: Minecraft 1.21.11, Fabric.

## Current limitations
- PLAY currently opens the official Minecraft Launcher; direct Microsoft sign-in and direct game bootstrapping are not implemented.
- The IceClient Right Shift screen is a category shell; gameplay modules and their settings still need implementation.
- IceLauncher does not request or store Microsoft passwords.

## Data locations
- Launcher settings: %APPDATA%\\IceLauncher, separated per Windows user.
- Game files: the selected Minecraft directory, default %APPDATA%\\.minecraft.