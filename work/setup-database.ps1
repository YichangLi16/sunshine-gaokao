$ErrorActionPreference = 'Stop'
$base = 'C:\dev\mysql-8.4.13-winx64'
$local = 'C:\dev\gaokao-local'
$private = Join-Path $local 'private'
if (Test-Path -LiteralPath (Join-Path $base 'data\mysql')) { throw 'Database already initialized; refusing to replace data.' }
if (Get-NetTCPConnection -State Listen -LocalPort 3306 -ErrorAction SilentlyContinue) { throw 'Port 3306 already occupied.' }
New-Item -ItemType Directory -Force -Path $local,$private | Out-Null
$identity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
& icacls.exe $private /inheritance:r /grant:r "${identity}:(OI)(CI)F" 'SYSTEM:(OI)(CI)F' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not protect credential directory' }
function New-Password { 'Gk9!' + [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(24)) }
$rootPass = New-Password
$appPass = New-Password
[pscredential]::new('root',(ConvertTo-SecureString $rootPass -AsPlainText -Force)) | Export-Clixml (Join-Path $private 'root.xml')
[pscredential]::new('gaokao_app',(ConvertTo-SecureString $appPass -AsPlainText -Force)) | Export-Clixml (Join-Path $private 'app.xml')
@"
[mysqld]
basedir=C:/dev/mysql-8.4.13-winx64
datadir=C:/dev/mysql-8.4.13-winx64/data
bind-address=127.0.0.1
port=3306
mysqlx=OFF
character-set-server=utf8mb4
collation-server=utf8mb4_0900_ai_ci
log-error=C:/dev/gaokao-local/mysql-error.log
pid-file=C:/dev/gaokao-local/mysql.pid
[client]
host=127.0.0.1
port=3306
default-character-set=utf8mb4
"@ | Set-Content -LiteralPath (Join-Path $local 'my.ini') -Encoding ascii
$config = Join-Path $local 'my.ini'
& "$base\bin\mysqld.exe" "--defaults-file=$config" --initialize-insecure --console
if ($LASTEXITCODE -ne 0) { throw 'MySQL initialization failed' }
$init = Join-Path $private 'bootstrap.sql'
@"
ALTER USER 'root'@'localhost' IDENTIFIED BY '$rootPass';
CREATE DATABASE gaokao_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'gaokao_app'@'127.0.0.1' IDENTIFIED BY '$appPass';
GRANT ALL PRIVILEGES ON gaokao_dev.* TO 'gaokao_app'@'127.0.0.1';
"@ | Set-Content -LiteralPath $init -Encoding ascii
$proc = Start-Process -FilePath "$base\bin\mysqld.exe" -ArgumentList "--defaults-file=$config","--init-file=$init" -WindowStyle Hidden -PassThru
$client = Join-Path $private 'bootstrap-client.cnf'
@"
[client]
host=127.0.0.1
port=3306
user=gaokao_app
password=$appPass
"@ | Set-Content -LiteralPath $client -Encoding ascii
try {
  $ready = $false
  for($i=0;$i -lt 40;$i++) {
    Start-Sleep -Seconds 1
    $proc.Refresh()
    if($proc.HasExited){throw 'MySQL exited during startup. Check mysql-error.log'}
    $answer = & "$base\bin\mysql.exe" "--defaults-extra-file=$client" --connect-timeout=2 --batch --skip-column-names -e 'SELECT VERSION(), CURRENT_USER(), @@bind_address; SHOW DATABASES;' 2>$null
    if($LASTEXITCODE -eq 0){$ready=$true; $answer; break}
  }
  if(!$ready){throw 'MySQL readiness check timed out'}
} finally {
  Remove-Item -LiteralPath $client -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $init -ErrorAction SilentlyContinue
}
Write-Output 'Database initialized; credentials protected with Windows DPAPI for current user.'
