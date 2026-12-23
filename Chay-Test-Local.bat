@echo off
setlocal
title Pocket Space - Local Test
cd /d "%~dp0"
set "PORT=8787"
set "URL=http://127.0.0.1:%PORT%/"

echo Dang khoi dong Pocket Space local tai %URL% ...
echo (Dong cua so nay de dung server)
start "" "%URL%"

py -3 -m http.server %PORT% --bind 127.0.0.1
if errorlevel 1 (
  python -m http.server %PORT% --bind 127.0.0.1
)
if errorlevel 1 (
  echo Khong tim thay Python. Hay cai Python 3 hoac chay Mo-Pocket-Space.bat.
  pause
)
