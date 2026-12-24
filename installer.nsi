; IceLauncher NSIS installer configuration (electron-builder uses equivalent settings)
Unicode true
Name "IceLauncher"
OutFile "IceLauncher-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\IceLauncher"
RequestExecutionLevel user
Page directory
Page instfiles
Section "Install"
  SetOutPath "$INSTDIR"
  File /r "release\win-unpacked\*"
  CreateDirectory "$SMPROGRAMS\IceLauncher"
  CreateShortcut "$SMPROGRAMS\IceLauncher\IceLauncher.lnk" "$INSTDIR\IceLauncher.exe"
  CreateShortcut "$DESKTOP\IceLauncher.lnk" "$INSTDIR\IceLauncher.exe"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
SectionEnd
Section "Uninstall"
  Delete "$DESKTOP\IceLauncher.lnk"
  Delete "$SMPROGRAMS\IceLauncher\IceLauncher.lnk"
  RMDir "$SMPROGRAMS\IceLauncher"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir /r "$INSTDIR"
SectionEnd
