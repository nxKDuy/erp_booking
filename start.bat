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
            echo MAIL_USERNAME=leduchuynhdai11a1@gmail.com
            echo MAIL_PASSWORD=ykyy giab fbwn cscd
            echo.
            echo VNPAY_TMN_CODE=THRO4I1T
            echo VNPAY_HASH_SECRET=L33Q0N0QNCYT9L25PNA5P8XMGMQMF6ZB
            echo VNPAY_PAY_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html
            echo VNPAY_RETURN_URL=http://localhost:8081/api/payments/vnpay/return
            echo VNPAY_IPN_URL=http://localhost:8081/api/payments/vnpay/ipn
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
    echo       Dang khoi dong docker compose ^(lan dau co the mat 1-5 phut do pull image^)...

    docker compose --ansi never -f "%ROOT_DIR%docker-compose.yml" config -q
    if errorlevel 1 (
        echo [ERROR] docker-compose.yml khong hop le.
        goto :END_FAIL
    )

    echo       Pull image bat buoc: postgres
    call :compose_pull_retry "%ROOT_DIR%docker-compose.yml" postgres 3
    if errorlevel 1 (
        echo [ERROR] Khong the pull image postgres sau nhieu lan thu.
        echo         Kiem tra mang/VPN/firewall va thu lai.
        goto :END_FAIL
    )

    docker compose --ansi never -f "%ROOT_DIR%docker-compose.yml" up -d postgres
    if errorlevel 1 (
        echo [ERROR] Khong the khoi dong service postgres.
        goto :END_FAIL
    )

    call :wait_postgres_healthy booking_postgres 90
    if errorlevel 1 (
        echo [ERROR] PostgreSQL khong healthy sau thoi gian cho.
        goto :END_FAIL
    )

    echo       Pull image tuy chon: pgadmin
    call :compose_pull_retry "%ROOT_DIR%docker-compose.yml" pgadmin 2
    if errorlevel 1 (
        echo [WARN] Khong the pull pgadmin luc nay. He thong van tiep tuc voi postgres.
        echo [WARN] Ban co the mo lai sau bang lenh: docker compose -f "%ROOT_DIR%docker-compose.yml" up -d pgadmin
    ) else (
        echo       Dang khoi dong pgadmin nen ^(khong chan tien trinh bootstrap^)...
        start "" /b cmd /c "docker compose --ansi never -f ""%ROOT_DIR%docker-compose.yml"" up -d --no-deps pgadmin >nul 2>&1"
        echo       [OK] Da gui lenh khoi dong pgadmin nen.
    )

    echo [OK]   Docker services da duoc khoi dong ^(postgres bat buoc, pgadmin tuy chon^).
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


REM =====================================================
REM  SUBROUTINE :compose_pull_retry <compose_file> <service> <max_retry>
REM  Retry pull image cho service trong docker compose
REM =====================================================
:compose_pull_retry
    set "_CFILE=%~1"
    set "_SERVICE=%~2"
    set "_MAX=%~3"
    if "%_MAX%"=="" set "_MAX=3"
    set /a "_TRY=1"

:_PULL_RETRY_LOOP
    echo       - Pull !_SERVICE! lan !_TRY!/!_MAX!...
    docker compose --ansi never -f "%_CFILE%" pull !_SERVICE!
    if not errorlevel 1 exit /b 0

    if !_TRY! geq !_MAX! exit /b 1
    echo         [WARN] Pull !_SERVICE! that bai, doi 5s roi thu lai...
    timeout /t 5 /nobreak >nul
    set /a "_TRY+=1"
    goto :_PULL_RETRY_LOOP


REM =====================================================
REM  SUBROUTINE :wait_postgres_healthy <container_name> <timeout_seconds>
REM  Doi healthcheck PostgreSQL san sang de tranh "treo" cam giac
REM =====================================================
:wait_postgres_healthy
    set "_CNAME=%~1"
    set "_MAXWAIT=%~2"
    if "%_MAXWAIT%"=="" set "_MAXWAIT=90"
    set /a "_ELAPSED=0"

:_WAIT_PG_LOOP
    set "_H="
    for /f %%H in ('docker inspect -f "{{.State.Health.Status}}" "%_CNAME%" 2^>nul') do set "_H=%%H"

    if /I "!_H!"=="healthy" (
        echo       [OK] PostgreSQL healthy sau !_ELAPSED! giay.
        exit /b 0
    )
    if /I "!_H!"=="unhealthy" (
        echo       [ERROR] PostgreSQL unhealthy.
        exit /b 1
    )

    if !_ELAPSED! geq !_MAXWAIT! (
        echo       [ERROR] Het !_MAXWAIT! giay nhung PostgreSQL chua healthy.
        exit /b 1
    )

    timeout /t 3 /nobreak >nul
    set /a "_ELAPSED+=3"
    echo       Dang doi PostgreSQL san sang... (!_ELAPSED!s / !_MAXWAIT!s^)
    goto :_WAIT_PG_LOOP


:END_FAIL
echo.
echo [FAILED] Khoi dong that bai. Doc thong bao loi phia tren.
pause
exit /b 1

:END_OK
exit /b 0
