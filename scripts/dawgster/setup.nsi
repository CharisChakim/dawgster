Unicode True
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 32
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!define RegPath "Software\Microsoft\Windows\CurrentVersion\Uninstall\Dawgster"
Name "Dawgster"
OutFile "Dawgster-Windows-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\Dawgster"
BrandingText "Dawgster   |   Local workspace"
!define MUI_ICON "files\Dawgster.ico"
!define MUI_UNICON "files\Dawgster.ico"
!define MUI_WELCOMEPAGE_TITLE "Welcome to Dawgster"
!define MUI_WELCOMEPAGE_TEXT "Install Dawgster for your Windows account. Close Dawgster before upgrading.$\r$\n$\r$\nNougate runs locally on new installations. You choose which accounts to connect. Your agents and chats stay in your data folder when you uninstall."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION StartDawgster
!define MUI_FINISHPAGE_RUN_TEXT "Open Dawgster"
!define MUI_FINISHPAGE_TEXT "Keep the Dawgster window open. It shows the first login details. Your dashboard opens at http://127.0.0.1:18254/dashboard/.$\r$\n$\r$\nUse the Start menu to reopen Dawgster."
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "Dawgster requires Windows 10 or newer on a 64 bit computer." /SD IDOK
    Abort
  ${EndIf}
  IfFileExists "$INSTDIR\.dawgster-app" ready
  IfFileExists "$INSTDIR\*.*" 0 ready
    MessageBox MB_ICONSTOP|MB_OK "Another folder already uses the Dawgster installation path." /SD IDOK
    Abort
  ready:
FunctionEnd

Function StartDawgster
  SetOutPath "$INSTDIR"
  ExecShell "open" "$INSTDIR\Dawgster.cmd"
FunctionEnd

Section "Dawgster"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  SetOverwrite on
  File /r "files\*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Dawgster.lnk" "$INSTDIR\Dawgster.cmd" "" "$INSTDIR\Dawgster.ico"
  WriteRegStr HKCU "${RegPath}" "DisplayName" "Dawgster"
  WriteRegStr HKCU "${RegPath}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${RegPath}" "DisplayIcon" "$INSTDIR\Dawgster.ico"
  WriteRegStr HKCU "${RegPath}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${RegPath}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${RegPath}" "NoModify" 1
  WriteRegDWORD HKCU "${RegPath}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  IfFileExists "$INSTDIR\.dawgster-app" +2
  Abort
  Delete "$INSTDIR\dawgster.exe"
  IfFileExists "$INSTDIR\dawgster.exe" 0 closed
    MessageBox MB_ICONSTOP|MB_OK "Close Dawgster before uninstalling." /SD IDOK
    Abort
  closed:
  !include "remove.nsh"
  Delete "$SMPROGRAMS\Dawgster.lnk"
  DeleteRegKey HKCU "${RegPath}"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
