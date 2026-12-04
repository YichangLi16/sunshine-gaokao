param([ValidateSet('Start','Stop','Status','Credentials','Client')][string]$Action='Status')
$ErrorActionPreference='Stop'
$local='C:\dev\gaokao-local'
$base='C:\dev\mysql-8.4.13-winx64'
$private=Join-Path $local 'private'
if($Action -eq 'Credentials') {
  $app=Import-Clixml (Join-Path $private 'app.xml')
  Write-Output 'Host: 127.0.0.1    Port: 3306    Database: gaokao_dev'
  Write-Output ('Username: '+$app.UserName)
  Write-Output ('Password: '+$app.GetNetworkCredential().Password)
  Write-Output 'JDBC: jdbc:mysql://127.0.0.1:3306/gaokao_dev?connectionTimeZone=Asia/Shanghai'
  Write-Output 'For the root password: (Import-Clixml C:\dev\gaokao-local\private\root.xml).GetNetworkCredential().Password'
  exit
}
if($Action -eq 'Start') {
  $running=Get-CimInstance Win32_Process -Filter "Name='mysqld.exe'" | Where-Object {$_.CommandLine -like '*C:\dev\gaokao-local\my.ini*'}
  if(!$running){
    if(Get-NetTCPConnection -State Listen -LocalPort 3306 -ErrorAction SilentlyContinue){throw 'Port 3306 is occupied by another process'}
    Start-Process -FilePath "$base\bin\mysqld.exe" -ArgumentList "--defaults-file=$local\my.ini" -WindowStyle Hidden | Out-Null
  }
}
$credentialName=if($Action -eq 'Stop'){'root.xml'}else{'app.xml'}
$cred=Import-Clixml (Join-Path $private $credentialName)
$temp=Join-Path $private ([guid]::NewGuid().ToString()+'.cnf')
@"
[client]
host=127.0.0.1
port=3306
user=$($cred.UserName)
password=$($cred.GetNetworkCredential().Password)
"@ | Set-Content -LiteralPath $temp -Encoding ascii
try {
  if($Action -eq 'Stop'){
    $instances=Get-CimInstance Win32_Process -Filter "Name='mysqld.exe'" | Where-Object {$_.CommandLine -like '*C:\dev\gaokao-local\my.ini*'}
    & "$base\bin\mysqladmin.exe" "--defaults-extra-file=$temp" --connect-timeout=3 shutdown
    if($LASTEXITCODE -ne 0){throw 'Database shutdown failed'}
    foreach($instance in $instances){
      if(Get-Process -Id $instance.ProcessId -ErrorAction SilentlyContinue){Wait-Process -Id $instance.ProcessId -Timeout 30 -ErrorAction SilentlyContinue}
    }
    Write-Output 'MySQL stopped.'
  } elseif($Action -eq 'Client') {
    & "$base\bin\mysql.exe" "--defaults-extra-file=$temp" gaokao_dev
  } else {
    if($Action -eq 'Start'){
      for($i=0;$i -lt 30;$i++){
        if(Get-NetTCPConnection -State Listen -LocalPort 3306 -ErrorAction SilentlyContinue){break}; Start-Sleep -Seconds 1
      }
    }
    & "$base\bin\mysql.exe" "--defaults-extra-file=$temp" --connect-timeout=3 --table -e 'SELECT VERSION() AS version, CURRENT_USER() AS account, @@bind_address AS bind_address;' gaokao_dev
    if($LASTEXITCODE -ne 0){throw 'Database connection failed. Start it with Start-Database.cmd.'}
  }
} finally { Remove-Item -LiteralPath $temp -ErrorAction SilentlyContinue }
