@echo off
setlocal
set "PORTFOLIO_NODE=node.exe"
where node.exe >nul 2>&1
if not errorlevel 1 goto launch

set "PORTFOLIO_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if exist "%PORTFOLIO_NODE%" goto launch
echo Node.js was not found. Install Node.js and try again.
pause
exit /b 1

:launch
"%PORTFOLIO_NODE%" "%~dp0serve.mjs" --open
set "PORTFOLIO_EXIT=%errorlevel%"
if not "%PORTFOLIO_EXIT%"=="0" pause
exit /b %PORTFOLIO_EXIT%
