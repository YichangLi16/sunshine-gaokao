$ErrorActionPreference = 'Stop'
$logPath = Join-Path $PSScriptRoot 'driver-install.log'
Start-Transcript -Path $logPath -Force | Out-Null
try {
    Set-Location -LiteralPath (Join-Path $PSScriptRoot 'aehd')
    & '.\silent_install_safe.bat'
    & 'C:\Users\ROG\AppData\Local\Android\Sdk\emulator\emulator.exe' -accel-check
    $checkCode = $LASTEXITCODE
    [IO.File]::WriteAllText((Join-Path $PSScriptRoot 'driver-install-result.txt'), [string]$checkCode)
} catch {
    $_ | Out-String | Add-Content -LiteralPath $logPath
    [IO.File]::WriteAllText((Join-Path $PSScriptRoot 'driver-install-result.txt'), 'failed')
} finally {
    Stop-Transcript | Out-Null
}
