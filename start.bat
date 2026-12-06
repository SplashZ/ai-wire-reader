@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo.
echo  ========================================
echo   ai-wire-reader  One-Click Launcher
echo  ========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js 20+ is required but was not found in PATH.
    echo Download from: https://nodejs.org/
    echo.
    pause
    exit /b 1
)

if not exist "node_modules\" (
    echo [1/3] Installing dependencies ^(first launch only^)...
    call npm install
    if errorlevel 1 (
        echo [ERROR] npm install failed.
        pause
        exit /b 1
    )
)

set "NEED_BUILD=0"
if not exist "dist\index.html" set "NEED_BUILD=1"
for %%A in (%*) do if /I "%%~A"=="--rebuild" set "NEED_BUILD=1"

if "%NEED_BUILD%"=="1" (
    echo [2/3] Building production bundle...
    call npm run build
    if errorlevel 1 (
        echo [ERROR] Build failed.
        pause
        exit /b 1
    )
)

echo [3/3] Starting ai-wire-reader and opening browser...
call ".\node_modules\.bin\tsx.cmd" server\prodServer.ts --open %*
if errorlevel 1 (
    echo.
    echo [ERROR] Server exited with an error.
    pause
    exit /b 1
)
