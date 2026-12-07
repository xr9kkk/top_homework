@echo off
setlocal
set "omniInstall=%LOCALAPPDATA%\OmniHomeworkFiles"
if not exist "%omniInstall%" mkdir "%omniInstall%"
if errorlevel 1 goto failed
"%SystemRoot%\Microsoft.NET\Framework\v4.0.30319\csc.exe" /nologo /target:exe /codepage:65001 /reference:System.Web.Extensions.dll /out:"%omniInstall%\OmniFiles.exe" "%~dp0native\OmniFiles.cs"
if errorlevel 1 goto failed
"%omniInstall%\OmniFiles.exe" --register "%~dp0."
if errorlevel 1 goto failed
echo OMNI file transfer installed for Chrome and Edge.
exit /b 0
:failed
echo OMNI file transfer installation failed.
pause
exit /b 1
