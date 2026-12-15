; Loaded by electron-builder for both the installer and uninstaller.
; The pack script adds the exact list of files owned by this version.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

; Never force-terminate another program or a running reader.
!macro customCheckAppRunning
  WaitForReader:
  ${nsProcess::FindProcess} "${APP_EXECUTABLE_FILENAME}" $0
  ${If} $0 == 0
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "请先关闭 ${PRODUCT_NAME}，然后选择“重试”。" /SD IDCANCEL IDRETRY WaitForReader
    SetErrorLevel 2
    Quit
  ${EndIf}
!macroend

!macro customInit
  ${If} ${isForAllUsers}
  ${OrIf} ${isDeleteAppData}
    MessageBox MB_OK|MB_ICONSTOP "请使用当前用户安装。升级不会删除个人数据。" /SD IDOK
    SetErrorLevel 2
    Quit
  ${EndIf}
!macroend

!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "欢迎安装 ${PRODUCT_NAME}"
  !define MUI_WELCOMEPAGE_TEXT "本程序只为当前 Windows 用户安装。$\r$\n$\r$\n升级将替换旧版程序，保留登录状态和本地收藏分组。$\r$\n$\r$\n如需卸载，请在 Windows 设置的“已安装的应用”中选择 ${PRODUCT_NAME}。"
  !insertmacro MUI_PAGE_WELCOME
!macroend

; This application has no background updater. Never keep a copy of the installer.
!macro cleanInstallerCopy
  Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  RMDir "$LOCALAPPDATA\${APP_PACKAGE_NAME}-updater"
!macroend

!macro customInstall
  !insertmacro cleanInstallerCopy
!macroend

!macro customUnWelcomePage
  Var purgeGroups
  Var purgeControl
  UninstPage custom un.StoragePage un.StoreChoice
  Function un.StoragePage
    !insertmacro MUI_HEADER_TEXT "卸载 ${PRODUCT_NAME}" "请确认要从这台电脑中移除的内容。"
    nsDialogs::Create 1018
    Pop $0
    ${If} $0 == error
      Quit
    ${EndIf}
    ${NSD_CreateLabel} 0 2u 100% 28u "卸载会移除程序、快捷方式、登录状态和缓存，不影响微博账号中的收藏或关注。"
    Pop $0
    ${NSD_CreateLabel} 0 38u 100% 26u "默认保留本机收藏分组，重新安装后可继续使用。"
    Pop $0
    ${NSD_CreateCheckbox} 0 70u 100% 20u "同时删除本机所有账号的收藏分组（无法恢复）"
    Pop $purgeControl
    ${NSD_SetState} $purgeControl $purgeGroups
    ${NSD_CreateLabel} 0 102u 100% 28u "安装位置　$INSTDIR"
    Pop $0
    ; The current-user install mode skips the following mode page.
    GetDlgItem $0 $HWNDPARENT 1
    ${NSD_SetText} $0 "卸载"
    nsDialogs::Show
  FunctionEnd
  Function un.StoreChoice
    ${NSD_GetState} $purgeControl $purgeGroups
    ${If} $purgeGroups == 1
      MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "确认永久删除这台电脑上所有账号的本地收藏分组？此操作无法恢复。" /SD IDNO IDYES +2
      Abort
    ${EndIf}
  FunctionEnd
!macroend

!macro customUnInit
  StrCpy $purgeGroups 0
  !ifdef WEIBO_TEST_BUILD
  ${If} ${Silent}
    ${GetParameters} $R0
    ${GetOptions} $R0 "--purge-groups" $R1
    ${IfNot} ${Errors}
      StrCpy $purgeGroups 1
    ${EndIf}
  ${EndIf}
  !endif
!macroend

; The profile is separate from the program. Never run this during upgrades.
!macro cleanProfile
  StrCpy $R7 "$APPDATA\${APP_PACKAGE_NAME}"
  System::Call 'kernel32::GetFileAttributesW(w R7)i.r6'
  IntOp $6 $6 & 0x400
  ${If} $6 == 0
    FindFirst $R8 $R9 "$R7\*.*"
    ${While} $R9 != ""
      ${If} $R9 != "."
      ${AndIf} $R9 != ".."
        StrCpy $0 $R9 8
        StrCpy $1 $R9 5 -5
        ${If} $purgeGroups == "1"
        ${OrIf} $0 != "folders-"
        ${OrIf} $1 != ".json"
          ${If} ${FileExists} "$R7\$R9\*.*"
            RMDir /r "$R7\$R9"
          ${Else}
            Delete "$R7\$R9"
          ${EndIf}
          ${If} ${FileExists} "$R7\$R9"
            FindClose $R8
            MessageBox MB_OK|MB_ICONEXCLAMATION "本机数据被占用，请关闭程序后重新卸载。" /SD IDOK
            SetErrorLevel 2
            Quit
          ${EndIf}
        ${EndIf}
      ${EndIf}
      FindNext $R8 $R9
    ${EndWhile}
    FindClose $R8
    RMDir "$R7"
  ${EndIf}
!macroend

!macro customRemoveFiles
  SetOutPath "$TEMP"
  ReadRegStr $R7 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
  ${If} $R7 == ""
  ${OrIf} $R7 != $INSTDIR
    MessageBox MB_OK|MB_ICONSTOP "安装位置不匹配，已停止卸载。" /SD IDOK
    SetErrorLevel 2
    Quit
  ${EndIf}
  !insertmacro removeOwnedFiles
  !insertmacro cleanInstallerCopy
  ${IfNot} ${isUpdated}
    !insertmacro cleanProfile
  ${EndIf}
  Delete "$INSTDIR\${UNINSTALL_FILENAME}"
  RMDir "$INSTDIR"
!macroend
