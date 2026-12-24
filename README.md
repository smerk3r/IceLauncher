# IceLauncher

Windows-first JavaFX launcher and Fabric client mod for Minecraft Java 1.21.11, Java 21.

## Features
- Dark graphite UI with ice-blue accents, inspired by the supplied reference.
- Local profile UI and launcher navigation.
- Installed-mod browser: search, enable/disable, delete and open folder.
- IceClient Fabric mod with a Right Shift settings screen.
- GitHub Actions build artifacts.

## Build
Install JDK 21 and Gradle 8.10+.

```bash
gradle :launcher:run
gradle :iceclient:build
```

The initial version manages local mod files and provides the in-game client settings shell. Full Microsoft authentication and Mojang asset/library downloading are not implemented yet.

Mods folder: `~/.ice/instances/default/mods`.
