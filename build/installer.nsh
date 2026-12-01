; Puts Qmail in the Windows list of apps that can open mailto: links (Settings > Default apps). It only adds Qmail to
; the list; which app is the default stays the person's choice. Runs on every install and update, so paths stay right.
!macro customInstall
  WriteRegStr SHCTX "Software\Classes\Qmail.Url.mailto" "" "Qmail mail link"
  WriteRegStr SHCTX "Software\Classes\Qmail.Url.mailto" "URL Protocol" ""
  WriteRegStr SHCTX "Software\Classes\Qmail.Url.mailto\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  ; "--" ends the options, so nothing inside a link can be read as a switch
  WriteRegStr SHCTX "Software\Classes\Qmail.Url.mailto\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" -- "%1"'
  WriteRegStr SHCTX "Software\Clients\Mail\Qmail" "" "Qmail"
  WriteRegStr SHCTX "Software\Clients\Mail\Qmail\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "Software\Clients\Mail\Qmail\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
  WriteRegStr SHCTX "Software\Clients\Mail\Qmail\Capabilities" "ApplicationName" "Qmail"
  WriteRegStr SHCTX "Software\Clients\Mail\Qmail\Capabilities" "ApplicationDescription" "A fast, Gmail-style mail client"
  WriteRegStr SHCTX "Software\Clients\Mail\Qmail\Capabilities" "ApplicationIcon" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "Software\Clients\Mail\Qmail\Capabilities\URLAssociations" "mailto" "Qmail.Url.mailto"
  WriteRegStr SHCTX "Software\RegisteredApplications" "Qmail" "Software\Clients\Mail\Qmail\Capabilities"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)' ; associations changed
!macroend

; The app writes its command-line launchers here on first start; take them away again on uninstall.
!macro customUnInstall
  Delete "$LOCALAPPDATA\Microsoft\WindowsApps\qmail.cmd"
  Delete "$LOCALAPPDATA\Microsoft\WindowsApps\quickmail.cmd"
  ${ifNot} ${isUpdated} ; an update writes them again straight after; removing them could cost Qmail its place as the default
    DeleteRegValue SHCTX "Software\RegisteredApplications" "Qmail"
    DeleteRegKey SHCTX "Software\Clients\Mail\Qmail"
    DeleteRegKey SHCTX "Software\Classes\Qmail.Url.mailto"
    System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
  ${endIf}
!macroend
