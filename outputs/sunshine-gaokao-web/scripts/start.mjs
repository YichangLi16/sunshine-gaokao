import {spawn,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import net from 'node:net';
import fs from 'node:fs';
const root=fileURLToPath(new URL('../',import.meta.url));
const powershell=path.join(process.env.SystemRoot||'C:/Windows','System32/WindowsPowerShell/v1.0/powershell.exe');
const command="$db=Import-Clixml -LiteralPath 'C:\\dev\\gaokao-local\\private\\web-db.xml';$admin=Import-Clixml -LiteralPath 'C:\\dev\\gaokao-local\\private\\web-admin.xml';@{dbUser=$db.UserName;dbPassword=$db.GetNetworkCredential().Password;adminName=$admin.UserName;adminPassword=$admin.GetNetworkCredential().Password}|ConvertTo-Json -Compress";
const result=spawnSync(powershell,['-NoProfile','-NonInteractive','-Command',command],{encoding:'utf8',windowsHide:true});
if(result.status!==0)throw new Error('Cannot read this Windows user\'s encrypted local credentials. See README setup instructions.');
const credentials=JSON.parse(result.stdout.trim());
const aiRead=spawnSync(powershell,['-NoProfile','-NonInteractive','-Command',"$p='C:\\dev\\gaokao-local\\private\\deepseek.xml';if(Test-Path -LiteralPath $p){$k=Import-Clixml -LiteralPath $p;[System.Net.NetworkCredential]::new('', $k).Password}"],{encoding:'utf8',windowsHide:true});
if(aiRead.status===0&&aiRead.stdout.trim())process.env.DEEPSEEK_API_KEY=aiRead.stdout.trim();
if(process.argv.includes('--admin-credentials')){console.log('Username: '+credentials.adminName);console.log('Password: '+credentials.adminPassword);process.exit(0);}
if(process.argv.includes('--db-credentials')){console.log('Host: 127.0.0.1:3306\nDatabase: liaoning_gaokao_dev\nUsername: '+credentials.dbUser+'\nPassword: '+credentials.dbPassword);process.exit(0);}
const jar=path.join(root,'backend/target/gaokao-server.jar');if(!fs.existsSync(jar))throw new Error('Build backend with mvn package first.');
const listening=()=>new Promise(resolve=>{const socket=net.createConnection({host:'127.0.0.1',port:3306});socket.setTimeout(1000);socket.on('connect',()=>{socket.destroy();resolve(true);});socket.on('error',()=>resolve(false));socket.on('timeout',()=>{socket.destroy();resolve(false);});});
if(!await listening()){
 const db=spawn('C:/dev/mysql-8.4.13-winx64/bin/mysqld.exe',['--defaults-file=C:/dev/gaokao-local/my.ini'],{detached:true,stdio:'ignore',windowsHide:true});db.unref();
 let ready=false;for(let i=0;i<40;i++){if(await listening()){ready=true;break;}await new Promise(r=>setTimeout(r,250));}if(!ready)throw new Error('MySQL did not become ready. Check C:/dev/gaokao-local/mysql-error.log.');
}
const yearsMode=process.argv.includes('--prepare-years');
const planningMode=process.argv.includes('--prepare-planning');
const importDirIndex=process.argv.indexOf('--import-dir');
const importMode=process.argv.includes('--import')||importDirIndex!==-1;
const importDirectory=importDirIndex===-1?path.join(root,'.local/import'):path.resolve(process.argv[importDirIndex+1]||'');
if(importDirIndex!==-1&&(!process.argv[importDirIndex+1]||process.argv[importDirIndex+1].startsWith('--')))throw new Error('--import-dir requires a directory.');
if(importMode)for(const name of ['manifest.json','coverage.json','rows.jsonl'])if(!fs.existsSync(path.join(importDirectory,name)))throw new Error('Import package missing '+name);
const referenceMode=process.argv.includes('--prepare-reference');
const confirmSource=process.argv.includes('--confirm-plan-source');
const child=spawn('java',['-Dfile.encoding=UTF-8','-jar',jar,...(process.argv.includes('--rank-replay')?['--rank-replay']:yearsMode?['--prepare-years']:importMode?['--import',importDirectory]:referenceMode?['--prepare-reference']:confirmSource?['--confirm-plan-source']:planningMode?['--prepare-planning']:[])],{cwd:root,windowsHide:true,stdio:'inherit',env:{...process.env,GK_DB_USER:credentials.dbUser,GK_DB_PASSWORD:credentials.dbPassword,GK_DB_URL:'jdbc:mysql://127.0.0.1:3306/liaoning_gaokao_dev?connectionTimeZone=Asia/Shanghai&useUnicode=true&characterEncoding=UTF-8&rewriteBatchedStatements=true',GK_ADMIN_NAME:credentials.adminName,GK_ADMIN_PASSWORD:credentials.adminPassword,GK_FRONTEND:path.join(root,'frontend/dist')}});
child.on('error',()=>{console.error('Java could not start. Check JDK 17 and PATH.');process.exitCode=1;});child.on('exit',code=>{process.exitCode=code||0;});
process.on('SIGINT',()=>child.kill());process.on('SIGTERM',()=>child.kill());
