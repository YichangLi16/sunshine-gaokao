param([string]$Avd = 'Medium_Phone_API_37.0')
$ErrorActionPreference = 'Stop'
$projectDir = Split-Path -Parent $PSScriptRoot
$sdkDir = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$emulator = Join-Path $sdkDir 'emulator\emulator.exe'
$adb = Join-Path $sdkDir 'platform-tools\adb.exe'
if (-not (Test-Path -LiteralPath $emulator) -or -not (Test-Path -LiteralPath $adb)) {
    throw 'Install Android Emulator and SDK Platform-Tools in Android Studio.'
}
$available = @(& $emulator -list-avds)
if ($Avd -notin $available) { throw "AVD '$Avd' was not found. Available: $($available -join ', ')" }
function Find-Emulator {
    $devices = @(& $adb devices | Where-Object { $_ -match '^emulator-\d+\s+device$' } | ForEach-Object { ($_ -split '\s+')[0] })
    foreach ($device in $devices) {
        $name = @(& $adb -s $device emu avd name 2>$null)[0]
        if ($name -eq $Avd) { return $device }
    }
    return $null
}
$serial = Find-Emulator
if (-not $serial) {
    & $emulator -accel-check
    if ($LASTEXITCODE -ne 0) { throw 'Emulator acceleration is unavailable. Configure it in Android Studio before continuing.' }
    $logDir = Join-Path $projectDir '.local'
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
    Start-Process -FilePath $emulator -ArgumentList @('-avd', $Avd, '-no-boot-anim', '-gpu', 'auto') -WindowStyle Normal -RedirectStandardOutput (Join-Path $logDir 'emulator.out.log') -RedirectStandardError (Join-Path $logDir 'emulator.err.log') | Out-Null
}
Write-Host 'Waiting for Android Emulator to finish booting...'
$deadline = (Get-Date).AddMinutes(4)
$booted = $false
do {
    if (-not $serial) { $serial = Find-Emulator }
    if ($serial) {
        $booted = ((& $adb -s $serial shell getprop sys.boot_completed 2>$null) -join '').Trim() -eq '1'
    }
    if (-not $booted) { Start-Sleep -Seconds 2 }
} until ($booted -or (Get-Date) -ge $deadline)
if (-not $booted) { throw 'Emulator did not finish booting. Check the emulator window or .local/emulator.err.log.' }
& (Join-Path $PSScriptRoot 'Install.ps1') -Serial $serial
Write-Host 'Sunshine Gaokao is running. Emulator backend address: http://10.0.2.2:8081'
