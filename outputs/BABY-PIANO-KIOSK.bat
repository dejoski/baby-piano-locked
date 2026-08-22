@echo off
echo Starting Baby Piano in Kiosk Mode...
echo Press Ctrl+Alt+Del to exit, or type unlock in game then close.
start "" /MAX "msedge" --kiosk --edge-kiosk-type=fullscreen --kiosk-idle-timeout-minutes=1440 --no-first-run "file:///%~dp0index.html"
if %errorlevel% neq 0 (
  start "" /MAX "chrome" --kiosk --fullscreen --no-first-run "file:///%~dp0index.html"
)
if %errorlevel% neq 0 (
  start "" "outputs/index.html"
)