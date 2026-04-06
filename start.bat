@echo off
setlocal EnableExtensions EnableDelayedExpansion

title Dynamic Booking Bootstrap

echo ===============================================
echo   Dynamic Booking - Bootstrap Script (Windows)
echo ===============================================
echo.

set "ROOT_DIR=%~dp0"
set "FRONTEND_DIR=%ROOT_DIR%frontend"

REM -----------------------------------------------
REM  [0/5] Auto-kill tien trinh dang chiem cong app
REM        Chi kill 8081 (Backend) va 3000 (Frontend)
REM        Docker (55433) tu quan ly, khong can kill
REM -----------------------------------------------
echo [0/5] Giai phong cong 8081 (Backend) va 3000 (Frontend)...

call :kill_port 8081
call :kill_port 3000

timeout /t 2 /nobreak >nul
echo.

REM -----------------------------------------------
REM  Kiem tra cong cu bat buoc
REM -----------------------------------------------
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

REM -----------------------------------------------
REM  [1/5] Kiem tra / tao file .env
REM -----------------------------------------------
echo [1/5] Kiem tra file .env...
if not exist "%ROOT_DIR%.env" (
    if exist "%ROOT_DIR%.env.example" (
        echo [WARN] Khong tim thay .env. Dang tao tu .env.example...
        copy /Y "%ROOT_DIR%.env.example" "%ROOT_DIR%.env" >nul
        echo [OK]   Da tao .env tu .env.example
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
        echo [OK]   Da tao .env mac dinh.
    )
) else (
    echo [OK]   Da tim thay .env
)

REM -----------------------------------------------
REM  [2/5] Khoi dong Docker Desktop neu chua chay
REM        Sau do chay docker compose up -d
REM -----------------------------------------------
echo.
echo [2/5] Kiem tra Docker Engine...

REM Thu ket noi voi Docker daemon, neu chua chay thi tu khoi dong
call :ensure_docker
if errorlevel 1 goto :END_FAIL

if exist "%ROOT_DIR%docker-compose.yml" (
    docker compose -f "%ROOT_DIR%docker-compose.yml" up -d 2>nul
    if errorlevel 1 (
        echo [ERROR] Khong the khoi dong docker compose.
        goto :END_FAIL
    )
    echo [OK]   Docker services dang chay.
) else (
    echo [WARN] Khong tim thay docker-compose.yml, bo qua.
)

REM -----------------------------------------------
REM  [3/5] Cai dat Frontend dependencies neu can
REM -----------------------------------------------
echo.
echo [3/5] Kiem tra frontend dependencies...
if not exist "%FRONTEND_DIR%\node_modules" (
    echo       node_modules chua co. Dang chay npm install...
    pushd "%FRONTEND_DIR%"
    call npm install
    if errorlevel 1 (
        echo [ERROR] npm install that bai.
        popd
        goto :END_FAIL
    )
    popd
    echo [OK]   Frontend dependencies da duoc cai dat.
) else (
    echo [OK]   node_modules da ton tai.
)

REM -----------------------------------------------
REM  [4/5] Mo cua so Backend (Spring Boot)
REM        Dung /d de set working dir - tranh loi nested quotes
REM -----------------------------------------------
echo.
echo [4/5] Mo cua so Backend (Spring Boot)...
start "Dynamic Booking - Backend" /d "%ROOT_DIR%" cmd /k "mvn spring-boot:run"
echo [OK]   Cua so Backend da mo - dang khoi dong...

REM Doi nho de Backend co thoi gian khoi dong truoc Frontend
timeout /t 3 /nobreak >nul

REM -----------------------------------------------
REM  [5/5] Mo cua so Frontend (React)
REM -----------------------------------------------
echo.
echo [5/5] Mo cua so Frontend (React)...
start "Dynamic Booking - Frontend" /d "%FRONTEND_DIR%" cmd /k "npm start"
echo [OK]   Cua so Frontend da mo.

echo.
echo =====================================================
echo   [DONE] He thong dang khoi dong!
echo   Backend  ^>^>  http://127.0.0.1:8081  (cho ~30-60s)
echo   Frontend ^>^>  http://127.0.0.1:3000  (cho ~10-15s)
echo =====================================================
goto :END_OK


REM =====================================================
REM  SUBROUTINE :ensure_docker
REM  Kiem tra Docker daemon; neu chua chay thi tu mo
REM  Docker Desktop va doi toi da 90 giay
REM =====================================================
:ensure_docker
    docker info >nul 2>&1
    if not errorlevel 1 (
        echo [OK]   Docker Engine dang chay.
        exit /b 0
    )

    echo       Docker Desktop chua chay. Dang khoi dong tu dong...
    set "DOCKER_EXE=C:\Program Files\Docker\Docker\Docker Desktop.exe"
    if not exist "%DOCKER_EXE%" (
        echo [ERROR] Khong tim thay Docker Desktop tai: %DOCKER_EXE%
        echo         Vui long khoi dong Docker Desktop thu cong roi thu lai.
        exit /b 1
    )
    start "" "%DOCKER_EXE%"

    echo       Dang cho Docker Engine san sang (toi da 90 giay)...
    set /a "_DWAIT=0"

:_DOCKER_WAIT_LOOP
    timeout /t 5 /nobreak >nul
    set /a "_DWAIT+=5"
    docker info >nul 2>&1
    if not errorlevel 1 (
        echo [OK]   Docker Engine da san sang sau !_DWAIT! giay.
        exit /b 0
    )
    if !_DWAIT! geq 90 (
        echo [ERROR] Docker Engine khong san sang sau 90 giay.
        echo         Vui long kiem tra Docker Desktop va thu lai.
        exit /b 1
    )
    echo       Dang cho... (!_DWAIT!s / 90s^)
    goto :_DOCKER_WAIT_LOOP


REM =====================================================
REM  SUBROUTINE :kill_port <port_number>
REM  Kill tat ca PID dang LISTEN tren cong chi dinh
REM =====================================================
:kill_port
    set "_PORT=%~1"
    set "_KILLED=0"
    for /f "tokens=5" %%A in ('netstat -aon 2^>nul ^| findstr ":%_PORT% " ^| findstr /I "LISTENING"') do (
        if not "%%A"=="0" if not "%%A"=="" (
            echo   [KILL] Cong %_PORT% chiem boi PID %%A - dang tat...
            taskkill /F /PID %%A >nul 2>&1
            if !errorlevel!==0 (
                echo   [OK]   PID %%A da bi tat
                set "_KILLED=1"
            ) else (
                echo   [WARN] Khong tat duoc PID %%A ^(co the da tu thoat^)
            )
        )
    )
    if "!_KILLED!"=="0" echo   [OK]   Cong %_PORT% trong san
    exit /b 0


:END_FAIL
echo.
echo [FAILED] Khoi dong that bai. Doc thong bao loi phia tren.
pause
exit /b 1

:END_OK
exit /b 0
