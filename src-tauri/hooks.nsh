; ==============================================================================
; hooks.nsh - Custom NSIS hooks for YUKI Installer & Uninstaller
; Memastikan proses yuki.exe dan bloom.exe dimatikan sebelum installer/uninstaller berjalan
; ==============================================================================

; Matikan proses Yuki & Bloom di installer GUI init (sebelum halaman apapun dirender)
Function KillYukiProcesses
  DetailPrint "Menutup aplikasi Yuki/Bloom yang sedang berjalan..."
  nsExec::Exec '$SYSDIR\taskkill.exe /F /IM yuki.exe /T'
  nsExec::Exec '$SYSDIR\taskkill.exe /F /IM bloom.exe /T'
  nsExec::Exec 'cmd.exe /c taskkill /F /IM yuki.exe /T'
  nsExec::Exec 'cmd.exe /c taskkill /F /IM bloom.exe /T'
  Sleep 1000
FunctionEnd

; Matikan proses Yuki & Bloom di uninstaller GUI init
Function un.KillYukiProcesses
  DetailPrint "Menutup aplikasi Yuki/Bloom yang sedang berjalan..."
  nsExec::Exec '$SYSDIR\taskkill.exe /F /IM yuki.exe /T'
  nsExec::Exec '$SYSDIR\taskkill.exe /F /IM bloom.exe /T'
  nsExec::Exec 'cmd.exe /c taskkill /F /IM yuki.exe /T'
  nsExec::Exec 'cmd.exe /c taskkill /F /IM bloom.exe /T'
  Sleep 1000
FunctionEnd

; Integrasi ke Modern UI 2 lifecycle
!define MUI_CUSTOMFUNCTION_GUIINIT KillYukiProcesses
!define MUI_CUSTOMFUNCTION_UNGUIINIT un.KillYukiProcesses

; Hook resmi Tauri v2 sebelum file disalin (reinstall / update / fresh install)
!macro NSIS_HOOK_PREINSTALL
  Call KillYukiProcesses
!macroend

; Hook resmi Tauri v2 sebelum file dihapus (uninstall)
!macro NSIS_HOOK_PREUNINSTALL
  Call un.KillYukiProcesses
!macroend
