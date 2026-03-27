@echo off
setlocal EnableExtensions EnableDelayedExpansion

title Dynamic Booking Bootstrap

echo ===============================================
echo   Dynamic Booking - Bootstrap Script (Windows)
echo ===============================================
echo.

set "ROOT_DIR=%~dp0"
set "FRONTEND_DIR=%ROOT_DIR%frontend"

where docker >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Docker CLI chua duoc cai dat hoac chua co trong PATH.
  echo         Vui long cai Docker Desktop: https://www.docker.com/products/docker-desktop
  goto :END_FAIL
)

where mvn >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Maven chua duoc cai dat hoac chua co trong PATH.
  echo         Vui long cai Maven va cau hinh JAVA_HOME + PATH.
  goto :END_FAIL
)

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js chua duoc cai dat hoac chua co trong PATH.
  echo         Vui long cai Node.js LTS: https://nodejs.org/
  goto :END_FAIL
)

where npm >nul 2>&1
if errorlevel 1 (
  echo [ERROR] npm khong tim thay. Vui long cai lai Node.js.
  goto :END_FAIL
)

echo [1/5] Kiem tra file .env...
if not exist "%ROOT_DIR%.env" (
  if exist "%ROOT_DIR%.env.example" (
    echo [WARN] Khong tim thay .env. Dang tao tu .env.example...
    copy /Y "%ROOT_DIR%.env.example" "%ROOT_DIR%.env" >nul
    echo [OK] Da tao .env tu .env.example
  ) else (
    echo [WARN] Khong tim thay .env.example. Dang tao file .env mac dinh...
    (
      echo BOOKING_DB_HOST=127.0.0.1
      echo BOOKING_DB_PORT=55433
      echo BOOKING_DB_NAME=booking_db
      echo BOOKING_DB_USER=postgres
      echo BOOKING_DB_PASSWORD=admin
      echo.
      echo APP_REGISTRATION_PUBLIC_ENABLED=false
      echo APP_REGISTRATION_INVITE_CODE=
      echo APP_BOOKING_CLEANUP_BUFFER_MINUTES=1
      echo.
      echo MAIL_USERNAME=your-email@gmail.com
      echo MAIL_PASSWORD=your-app-password
      echo.
      echo REACT_APP_API_BASE_URL=http://127.0.0.1:8081
      echo REACT_APP_API_TIMEOUT_MS=20000
    ) > "%ROOT_DIR%.env"
    echo [OK] Da tao .env mac dinh.
  )
) else (
  echo [OK] Da tim thay .env
)

echo.
echo [2/5] Khoi dong Docker services...
if exist "%ROOT_DIR%docker-compose.yml" (
  docker compose -f "%ROOT_DIR%docker-compose.yml" up -d
  if errorlevel 1 (
    echo [ERROR] Khong the khoi dong docker compose.
    goto :END_FAIL
  )
  echo [OK] Docker services dang chay.
) else (
  echo [WARN] Khong tim thay docker-compose.yml, bo qua buoc nay.
)

echo.
echo [3/5] Cai dat frontend dependencies (neu can)...
if not exist "%FRONTEND_DIR%\node_modules" (
  pushd "%FRONTEND_DIR%"
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install that bai.
    popd
    goto :END_FAIL
  )
  popd
  echo [OK] Frontend dependencies da duoc cai dat.
) else (
  echo [OK] node_modules da ton tai, bo qua npm install.
)

echo.
echo [4/5] Khoi dong Backend trong cua so moi...
start "Dynamic Booking - Backend" cmd /k "cd /d "%ROOT_DIR%" && mvn spring-boot:run"

echo.
echo [5/5] Khoi dong Frontend trong cua so moi...
start "Dynamic Booking - Frontend" cmd /k "cd /d "%FRONTEND_DIR%" && npm start"

echo.
echo [DONE] Da khoi dong he thong.
echo - Backend:  http://127.0.0.1:8081
echo - Frontend: http://127.0.0.1:3000
goto :END_OK

:END_FAIL
echo.
echo [FAILED] Bootstrap that bai. Vui long doc thong bao loi o tren.
exit /b 1

:END_OK
exit /b 0
