param([ValidateSet('Setup','Import','Serve','AdminCredentials','RepairEmptyMigration')][string]$Action='Serve')
$ErrorActionPreference='Stop'
$taskRoot=Split-Path $PSScriptRoot -Parent
$taskPrivate='C:\dev\gaokao-local\private'
$taskDbCredential=Join-Path $taskPrivate 'web-db.xml'
$taskAdminCredential=Join-Path $taskPrivate 'web-admin.xml'
function New-LocalPassword {
 $taskBytes=New-Object byte[] 24
 $taskRng=[Security.Cryptography.RandomNumberGenerator]::Create()
 try{$taskRng.GetBytes($taskBytes)}finally{$taskRng.Dispose()}
 return 'Gk9!'+[BitConverter]::ToString($taskBytes).Replace('-','')
}
if($Action -ne 'AdminCredentials' -and !(Test-NetConnection -ComputerName 127.0.0.1 -Port 3306 -InformationLevel Quiet -WarningAction SilentlyContinue)){
 Start-Process -FilePath 'C:\dev\mysql-8.4.13-winx64\bin\mysqld.exe' -ArgumentList '--defaults-file=C:\dev\gaokao-local\my.ini' -WindowStyle Hidden | Out-Null
}
if($Action -eq 'Setup'){
 if(!(Test-Path -LiteralPath $taskDbCredential)){
  $taskPassword=New-LocalPassword
  $taskRootCredential=Import-Clixml -LiteralPath (Join-Path $taskPrivate 'root.xml')
  $taskConfig=Join-Path $taskPrivate ([guid]::NewGuid().ToString()+'.cnf')
  try{
   @"
[client]
host=127.0.0.1
port=3306
user=root
password=$($taskRootCredential.GetNetworkCredential().Password)
default-character-set=utf8mb4
"@ | Set-Content -LiteralPath $taskConfig -Encoding ascii
   $taskSql="CREATE DATABASE IF NOT EXISTS liaoning_gaokao_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci; CREATE USER 'gaokao_web_app'@'127.0.0.1' IDENTIFIED BY '$taskPassword'; GRANT ALL PRIVILEGES ON liaoning_gaokao_dev.* TO 'gaokao_web_app'@'127.0.0.1';"
   $taskSql | & 'C:\dev\mysql-8.4.13-winx64\bin\mysql.exe' "--defaults-extra-file=$taskConfig"
   if($LASTEXITCODE -ne 0){throw 'Database setup failed; existing accounts were not overwritten'}
   [pscredential]::new('gaokao_web_app',(ConvertTo-SecureString $taskPassword -AsPlainText -Force)) | Export-Clixml -LiteralPath $taskDbCredential
  }finally{Remove-Item -LiteralPath $taskConfig -ErrorAction SilentlyContinue}
 }
 if(!(Test-Path -LiteralPath $taskAdminCredential)){
  $taskAdminPassword=New-LocalPassword
  [pscredential]::new('liaoning_admin',(ConvertTo-SecureString $taskAdminPassword -AsPlainText -Force)) | Export-Clixml -LiteralPath $taskAdminCredential
 }
 Write-Output 'Isolated database ready: liaoning_gaokao_dev. Credentials are protected for this Windows user.'
 exit
}
if($Action -eq 'AdminCredentials'){
 $taskCredential=Import-Clixml -LiteralPath $taskAdminCredential
 Write-Output ('Username: '+$taskCredential.UserName)
 Write-Output ('Password: '+$taskCredential.GetNetworkCredential().Password)
 exit
}
$taskDb=Import-Clixml -LiteralPath $taskDbCredential
$taskAdmin=Import-Clixml -LiteralPath $taskAdminCredential
$env:GK_DB_USER=$taskDb.UserName
$env:GK_DB_PASSWORD=$taskDb.GetNetworkCredential().Password
$env:GK_DB_URL='jdbc:mysql://127.0.0.1:3306/liaoning_gaokao_dev?connectionTimeZone=Asia/Shanghai&useUnicode=true&characterEncoding=UTF-8&rewriteBatchedStatements=true'
$env:GK_ADMIN_NAME=$taskAdmin.UserName
$env:GK_ADMIN_PASSWORD=$taskAdmin.GetNetworkCredential().Password
$env:GK_FRONTEND=Join-Path $taskRoot 'frontend\dist'
Push-Location $taskRoot
try{
 $taskJar=Join-Path $taskRoot 'backend\target\gaokao-server.jar'
 if(!(Test-Path -LiteralPath $taskJar)){throw 'Run mvn package in backend first'}
 if($Action -eq 'Import'){& java '-Dfile.encoding=UTF-8' -jar $taskJar --import (Join-Path $taskRoot '.local\import')}
 elseif($Action -eq 'RepairEmptyMigration'){& java '-Dfile.encoding=UTF-8' -jar $taskJar --repair-empty}
 else{& java '-Dfile.encoding=UTF-8' -jar $taskJar}
 if($LASTEXITCODE -ne 0){throw 'Java task failed; see the preceding error'}
}finally{Pop-Location;foreach($taskVariable in @('GK_DB_PASSWORD','GK_ADMIN_PASSWORD')){Remove-Item -LiteralPath "Env:$taskVariable" -ErrorAction SilentlyContinue}}
