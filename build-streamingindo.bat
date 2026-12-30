@echo off
setlocal
set "APP_VERSION=1.0.3"
set "PUBLISHER_NAME=Aruvu"
rem Isi dengan thumbprint sertifikat resmi (tanpa spasi). Kosong = self-signed.
set "CA_THUMBPRINT="
set "TS_URL=http://timestamp.digicert.com"
set "CERT_PATH=%TEMP%\aruvu_pake_cert.cer"
set "ROOT=C:\Users\Aruvu\streamingindo-si-src"
set "SRC=%ROOT%\si-src"
set "CARGO_TARGET_DIR=C:\t"
set "LOCK=%CARGO_TARGET_DIR%\.pake-build.lock"
set "EXE_OUT=%CARGO_TARGET_DIR%\x86_64-pc-windows-msvc\release\pake-streamingindo.exe"
set "MSI_OUT=%ROOT%\StreamingIndo.msi"
set "EXE_DEST=D:\StreamingIndo\StreamingIndo.exe"

del /f /q "%LOCK%" 2>nul
cd /d "%ROOT%" || exit /b 1

if not exist "%ROOT%\icon.png" goto icon_siap
echo Membuat icon.ico dari icon.png...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Drawing; " ^
  "$src = [System.Drawing.Image]::FromFile('%ROOT%\icon.png'); " ^
  "$sizes = 256,128,64,48,32,16; " ^
  "$pngs = @(foreach ($s in $sizes) { $bmp = New-Object System.Drawing.Bitmap $src, $s, $s; $ms = New-Object System.IO.MemoryStream; $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose(); ,$ms.ToArray() }); " ^
  "$w = New-Object System.IO.BinaryWriter([System.IO.File]::Create('%ROOT%\icon.ico')); " ^
  "$w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$sizes.Count); " ^
  "$offset = 6 + 16 * $sizes.Count; " ^
  "for ($i = 0; $i -lt $sizes.Count; $i++) { " ^
  "$d = [byte]($sizes[$i] -band 255); $w.Write($d); $w.Write($d); $w.Write([uint16]0); " ^
  "$w.Write([uint16]1); $w.Write([uint16]32); " ^
  "$w.Write([uint32]$pngs[$i].Length); $w.Write([uint32]$offset); $offset += $pngs[$i].Length }; " ^
  "foreach ($p in $pngs) { $w.Write([byte[]]$p) }; " ^
  "$w.Close(); $src.Dispose()"
if errorlevel 1 goto gagal

:icon_siap
set "ICON_OPT="
if exist "%ROOT%\icon.ico" set "ICON_OPT=--icon ./icon.ico"

echo [1/6] Menyiapkan sertifikat...
set "THUMBPRINT=%CA_THUMBPRINT%"
if defined THUMBPRINT goto cert_siap

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference='Stop'; " ^
  "$cert = Get-ChildItem Cert:\CurrentUser\My | Where-Object { $_.Subject -eq 'CN=%PUBLISHER_NAME%' } | Select-Object -First 1; " ^
  "if (-not $cert) { $cert = New-SelfSignedCertificate -Type Custom -Subject 'CN=%PUBLISHER_NAME%' -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}') -KeyUsage DigitalSignature -FriendlyName '%PUBLISHER_NAME%' -CertStoreLocation 'Cert:\CurrentUser\My' }; " ^
  "Export-Certificate -Cert $cert -FilePath '%CERT_PATH%' -Force | Out-Null; " ^
  "$cert.Thumbprint" > "%TEMP%\thumb.txt"
if errorlevel 1 goto gagal
set /p THUMBPRINT=<"%TEMP%\thumb.txt"
if not defined THUMBPRINT goto gagal
certutil -addstore -user "Root" "%CERT_PATH%" >nul 2>&1
certutil -addstore -user "TrustedPublisher" "%CERT_PATH%" >nul 2>&1
echo     PERINGATAN: self-signed, di komputer orang lain tetap Unknown Publisher.

:cert_siap
echo [2/6] Mengatur tauri.conf.json...
set "TAURI_CONF="
for /f "delims=" %%i in ('npm root -g 2^>nul') do (
    if exist "%%i\pake-cli\src-tauri\tauri.conf.json" set "TAURI_CONF=%%i\pake-cli\src-tauri\tauri.conf.json"
)
if not defined TAURI_CONF (
    for /f "delims=" %%i in ('pnpm root -g 2^>nul') do (
        if exist "%%i\pake-cli\src-tauri\tauri.conf.json" set "TAURI_CONF=%%i\pake-cli\src-tauri\tauri.conf.json"
    )
)

if defined TAURI_CONF (
    powershell -NoProfile -ExecutionPolicy Bypass -Command ^
      "$json = Get-Content '%TAURI_CONF%' -Raw | ConvertFrom-Json; " ^
      "if (-not $json.bundle) { $json | Add-Member -NotePropertyName 'bundle' -NotePropertyValue ([pscustomobject]@{}) }; " ^
      "$json.bundle | Add-Member -NotePropertyName 'publisher' -NotePropertyValue '%PUBLISHER_NAME%' -Force; " ^
      "if (-not $json.bundle.windows) { $json.bundle | Add-Member -NotePropertyName 'windows' -NotePropertyValue ([pscustomobject]@{}) -Force }; " ^
      "$json.bundle.windows | Add-Member -NotePropertyName 'certificateThumbprint' -NotePropertyValue '%THUMBPRINT%' -Force; " ^
      "$json.bundle.windows | Add-Member -NotePropertyName 'digestAlgorithm' -NotePropertyValue 'sha256' -Force; " ^
      "$json.bundle.windows | Add-Member -NotePropertyName 'timestampUrl' -NotePropertyValue '%TS_URL%' -Force; " ^
      "$json | ConvertTo-Json -Depth 10 | Set-Content '%TAURI_CONF%' -Encoding UTF8"
)

echo [3/6] Menggabungkan file CSS dan JS...
powershell -NoProfile -Command "$enc=New-Object Text.UTF8Encoding $false; function Merge($out,$dir,$ext,$sep){ $items=@(Get-ChildItem -LiteralPath $dir -Filter $ext -File | Sort-Object Name); if(-not $items.Count){ throw ('Tidak ada file ' + $ext + ' di ' + $dir) }; $body=($items | ForEach-Object { ('/* ' + $_.Name + ' */' + [Environment]::NewLine + [IO.File]::ReadAllText($_.FullName,[Text.Encoding]::UTF8)) }) -join $sep; [IO.File]::WriteAllText($out,$body,$enc) }; Merge '%ROOT%\adblock.css' '%SRC%\css' '*.css' ([Environment]::NewLine + [Environment]::NewLine); Merge '%ROOT%\adblock.js' '%SRC%\js' '*.js' ([Environment]::NewLine + ';' + [Environment]::NewLine)"
if errorlevel 1 goto gagal
powershell -NoProfile -Command "$f='%ROOT%\adblock.js'; $t=[IO.File]::ReadAllText($f,[Text.Encoding]::UTF8); $pat='VERSI_APP = .*?;'; if($t -notmatch $pat){ throw 'VERSI_APP tidak ditemukan di adblock.js' }; $n=$t -replace $pat, 'VERSI_APP = ''%APP_VERSION%'';'; [IO.File]::WriteAllText($f,$n,(New-Object Text.UTF8Encoding $false))"
if errorlevel 1 goto gagal
rem Jangan jalankan script di dalam frame player beralamat IP (bikin video hitam)
powershell -NoProfile -Command "$f='%ROOT%\adblock.js'; $t=[IO.File]::ReadAllText($f,[Text.Encoding]::UTF8); $n='if (window === window.top || !/^\d+(\.\d+){3}$/.test(location.hostname)) {' + [char]10 + $t + [char]10 + '}'; [IO.File]::WriteAllText($f,$n,(New-Object Text.UTF8Encoding $false))"
if errorlevel 1 goto gagal

echo [4/6] Build Pake StreamingIndo %APP_VERSION%...
del /f /q "%MSI_OUT%" 2>nul
call pake https://z4.idlixku.com/ --name StreamingIndo --app-version %APP_VERSION% %ICON_OPT% --width 1280 --height 800 --inject ./adblock.css,./adblock.js --multi-instance --force-internal-navigation
if errorlevel 1 goto gagal

echo [5/6] Menandatangani exe dan msi...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$cert = Get-Item 'Cert:\CurrentUser\My\%THUMBPRINT%' -ErrorAction Stop; $ok = $true; " ^
  "foreach ($f in '%EXE_OUT%','%MSI_OUT%') { " ^
  "if (-not (Test-Path $f)) { Write-Host 'Tidak ada:' $f; continue }; " ^
  "$r = Set-AuthenticodeSignature -FilePath $f -Certificate $cert -HashAlgorithm SHA256 -IncludeChain NotRoot -TimestampServer '%TS_URL%'; " ^
  "Write-Host $f $r.Status $r.StatusMessage; if ($r.Status -ne 'Valid') { $ok = $false } }; " ^
  "if (-not $ok) { exit 1 }"
if errorlevel 1 echo     PERINGATAN: tanda tangan belum valid, baca pesan di atas.

echo [6/6] Menyalin dan menjalankan StreamingIndo...
taskkill /F /IM StreamingIndo.exe >nul 2>&1
if not exist "D:\StreamingIndo" mkdir "D:\StreamingIndo"
copy /Y "%EXE_OUT%" "%EXE_DEST%"
if errorlevel 1 goto gagal
start "" "%EXE_DEST%"
endlocal
exit /b 0

:gagal
echo Proses gagal, baca pesan di atas.
pause
exit /b 1
