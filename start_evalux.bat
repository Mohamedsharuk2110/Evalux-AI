@echo off
title EVALUX AI - Full-Stack Platform Launcher
echo ========================================================
echo        EVALUX AI | Autonomous Evaluation Engine
echo ========================================================
echo.
echo [1/3] Starting Node.js Auth & Provisioning Backend (Port 5000)...
start "EVALUX Node.js Backend (Port 5000)" cmd /k "node server.js"

echo [2/3] Starting Python FastAPI & AI Evaluation Backend (Port 8000)...
start "EVALUX Python FastAPI (Port 8000)" cmd /k "python -m uvicorn app:app --host 127.0.0.1 --port 8000 --reload"

echo [3/3] Starting Frontend Vite Dev Server (Port 5173)...
start "EVALUX Frontend (Port 5173)" cmd /k "npm run dev"

echo.
echo Initializing all 3 instances, opening browser in 4 seconds...
timeout /t 4 /nobreak >nul

start http://localhost:5173

echo.
echo ========================================================
echo All services launched without port collisions:
echo - Frontend UI:        http://localhost:5173
echo - Node.js Backend:    http://localhost:5000 (Auth & HOD Provisioning)
echo - Python AI Backend:  http://localhost:8000 (AI Evaluation & Grading)
echo ========================================================
