@echo off
rem ============================================================
rem  Instala el certificado de confianza OXYMAT para QZ Tray.
rem  Clic derecho sobre este archivo - Ejecutar como administrador.
rem ============================================================

net session >nul 2>&1
if errorlevel 1 (
  echo.
  echo  ERROR: debes ejecutar este archivo como administrador.
  echo  Clic derecho sobre instalar-certificado-qz.bat y elige
  echo  "Ejecutar como administrador".
  echo.
  pause
  exit /b 1
)

if not exist "%~dp0override.crt" (
  echo.
  echo  ERROR: no se encontro override.crt junto a este instalador.
  echo  Descarga los dos archivos en la misma carpeta e intenta de nuevo.
  echo.
  pause
  exit /b 1
)

if not exist "C:\Program Files\QZ Tray" (
  echo.
  echo  ERROR: QZ Tray no esta instalado en esta PC.
  echo  Instalalo primero desde https://qz.io/download/ y vuelve aqui.
  echo.
  pause
  exit /b 1
)

copy /y "%~dp0override.crt" "C:\Program Files\QZ Tray\override.crt" >nul
if errorlevel 1 (
  echo.
  echo  ERROR: no se pudo copiar el certificado. Revisa los permisos.
  echo.
  pause
  exit /b 1
)

echo.
echo  Certificado instalado. Reiniciando QZ Tray...
taskkill /im qz-tray.exe /f >nul 2>&1
timeout /t 2 /nobreak >nul
start "" "C:\Program Files\QZ Tray\qz-tray.exe"

echo.
echo  LISTO. La primera vez que imprimas desde el POS saldra un aviso
echo  de seguridad a nombre de OXYMAT, SRL: marca "Remember this decision"
echo  y dale "Allow". Despues de eso imprimira solo, sin mas avisos.
echo.
pause
