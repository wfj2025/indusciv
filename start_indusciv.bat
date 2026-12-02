@echo off
chcp 65001 >nul
title IndusCiv - Global Industrial Migration Atlas (Port 5188)

setlocal enabledelayedexpansion

REM === 1. Auto-locate indusciv repository directory ===
set "REPO_DIR="

if exist "%~dp0web\package.json" (
    set "REPO_DIR=%~dp0"
) else if exist "%USERPROFILE%\Documents\GitHub\indusciv\web\package.json" (
    set "REPO_DIR=%USERPROFILE%\Documents\GitHub\indusciv"
) else if exist "%USERPROFILE%\Desktop\indusciv\web\package.json" (
    set "REPO_DIR=%USERPROFILE%\Desktop\indusciv"
) else if exist "%USERPROFILE%\indusciv\web\package.json" (
    set "REPO_DIR=%USERPROFILE%\indusciv"
)

if "%REPO_DIR%"=="" (
    echo [ERROR] Could not find the indusciv repository automatically.
    echo Please edit REPO_DIR in this .bat file, or move this file into your indusciv folder.
    echo.
    set /p "REPO_DIR=Or paste your local indusciv folder path and press Enter: "
)

if not exist "%REPO_DIR%\web\package.json" (
    echo [ERROR] Invalid path: %REPO_DIR%
    pause
    exit /b 1
)

cd /d "%REPO_DIR%"
echo ============================================================
echo   IndusCiv Launcher  ^|  Directory: %REPO_DIR%
echo ============================================================
echo.

REM === 2. Sync latest updates from GitHub (if git is available) ===
where git >nul 2>nul
if %errorlevel%==0 (
    echo [1/3] Pulling latest updates from GitHub (origin/main)...
    git pull origin main
    echo.
)

REM === 3. Install frontend dependencies if missing ===
cd /d "%REPO_DIR%\web"
if not exist "node_modules" (
    echo [2/3] Installing frontend dependencies (npm install)...
    call npm install
    echo.
) else (
    echo [2/3] Frontend dependencies ready.
)

REM === 4. Open browser & start Vite dev server on port 5188 ===
echo [3/3] Starting IndusCiv on http://localhost:5188 ...
echo       (Keep this window open while using IndusCiv. Press Ctrl+C to stop.)
echo.
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:5188"
call npm run dev -- --port 5188

pause
