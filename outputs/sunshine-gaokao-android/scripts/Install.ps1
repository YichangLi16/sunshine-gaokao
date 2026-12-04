param([string]$Serial)
$ErrorActionPreference = 'Stop'
$projectDir = Split-Path -Parent $PSScriptRoot
$adb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
$apk = Join-Path $projectDir 'releases\sunshine-gaokao-0.1.11-debug.apk'
if (-not (Test-Path -LiteralPath $adb)) { throw 'Android SDK platform-tools are missing.' }
if (-not (Test-Path -LiteralPath $apk)) { throw 'APK is missing. Run Build.ps1 first.' }
$devices = @(& $adb devices | Where-Object { $_ -match '^\S+\s+device$' } | ForEach-Object { ($_ -split '\s+')[0] })
if ($Serial) {
    if ($Serial -notin $devices) { throw 'Selected device is not online or USB debugging is not authorized.' }
} elseif ($devices.Count -eq 1) { $Serial = $devices[0] }
else { throw 'Connect and authorize ONE Android device, or run Install.ps1 -Serial DEVICE_ID. See README.' }
$backendDir = Join-Path (Split-Path -Parent $projectDir) 'sunshine-gaokao-web'
$ready = $false
try { $ready = (Invoke-RestMethod 'http://127.0.0.1:8081/api/health' -TimeoutSec 3).data.status -eq 'UP' } catch {}
if (-not $ready) {
    $node = 'C:\dev\node-v24.22.2-win-x64\node.exe'
    if (-not (Test-Path -LiteralPath $node)) { $node = (Get-Command node -ErrorAction Stop).Source }
    $startScript = Join-Path $backendDir 'scripts\start.mjs'
    if (-not (Test-Path -LiteralPath $startScript)) { throw 'Keep sunshine-gaokao-web beside this Android project.' }
    $logDir = Join-Path $projectDir '.local'
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
    Start-Process -FilePath $node -ArgumentList @('scripts/start.mjs') -WorkingDirectory $backendDir -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDir 'backend.out.log') -RedirectStandardError (Join-Path $logDir 'backend.err.log') | Out-Null
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        Start-Sleep -Seconds 1
        try { $ready = (Invoke-RestMethod 'http://127.0.0.1:8081/api/health' -TimeoutSec 1).data.status -eq 'UP' } catch {}
        if ($ready) { break }
    }
    if (-not $ready) { throw 'Java backend did not start. See .local/backend.err.log and the Web README.' }
}
& $adb -s $Serial reverse tcp:8081 tcp:8081
if ($LASTEXITCODE -ne 0) { throw 'USB port forwarding failed.' }
& $adb -s $Serial install -r $apk
if ($LASTEXITCODE -ne 0) { throw 'APK installation failed. Check the phone prompt and Android version (8.0+).' }
& $adb -s $Serial shell am start -n 'cn.liaoning.gaokao.android.debug/cn.liaoning.gaokao.android.MainActivity'
if ($LASTEXITCODE -ne 0) { throw 'Installed but could not launch. Open Sunshine Gaokao on the phone.' }
Write-Host 'On a physical phone: open Settings (gear), set http://127.0.0.1:8081 and save.'
Write-Host 'Keep the USB cable connected and the Java service running. Emulator default: http://10.0.2.2:8081'
