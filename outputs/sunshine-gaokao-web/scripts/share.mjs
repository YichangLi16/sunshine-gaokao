import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn,spawnSync} from 'node:child_process';
import {createShareGateway} from './share-gateway.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),local=path.join(root,'.local/share');
fs.mkdirSync(local,{recursive:true});
const statePath=path.join(local,'state.json'),script=fileURLToPath(import.meta.url);
const powershell='C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe';
const tunnelExe='C:/dev/cloudflared-2026.11.0/cloudflared.exe';
function credentials(){
 const result=spawnSync(powershell,['-NoProfile','-NonInteractive','-Command',String.raw`$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; $p='C:\dev\gaokao-local\private\share-access.xml'; $c=$null; if(Test-Path -LiteralPath $p){$c=Import-Clixml -LiteralPath $p}; if($null -eq $c){$bytes=New-Object byte[] 12; $rng=[Security.Cryptography.RandomNumberGenerator]::Create();$rng.GetBytes($bytes);$rng.Dispose();$text=[Convert]::ToBase64String($bytes).Replace('+','-').Replace('/','_');$s=[System.Net.NetworkCredential]::new('',$text).SecurePassword;$c=[System.Management.Automation.PSCredential]::new('group',$s);$c|Export-Clixml -LiteralPath $p}; @{username=$c.UserName;password=$c.GetNetworkCredential().Password}|ConvertTo-Json -Compress`],{encoding:'utf8',windowsHide:true});
 if(result.status!==0)throw Error('无法读取本机加密的共享口令。');return JSON.parse(result.stdout.trim());
}
function state(){try{return JSON.parse(fs.readFileSync(statePath,'utf8'));}catch{return {};}}
function writeState(value){const tmp=statePath+'.tmp';fs.writeFileSync(tmp,JSON.stringify(value,null,2));fs.renameSync(tmp,statePath);}
function matching(pid,needle){
 if(!Number.isSafeInteger(pid)||pid<1)return false;
 const r=spawnSync(powershell,['-NoProfile','-NonInteractive','-Command',`$p=Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}'; if($p){$p.CommandLine}`],{encoding:'utf8',windowsHide:true});
 return r.status===0&&r.stdout.includes(needle);
}
function controllerAlive(s){return matching(s.pid,script)&&matching(s.pid,'serve');}
function tunnelAlive(s){return matching(s.tunnelPid,tunnelExe)||matching(s.tunnelPid,tunnelExe.replaceAll('/','\\'));}
async function status(){const s=state();if(controllerAlive(s)&&tunnelAlive(s)&&s.url&&!s.error)return s;return null;}
function print(s){const c=credentials();console.log('\n组员访问链接：'+s.url+'\n共享用户名：'+c.username+'\n共享口令：'+c.password+'\n\n进入网页后，请组员注册自己的项目账号。保持本机联网及 Web 服务运行。\n停止共享：双击 停止组员演示.cmd\n');}
const mode=process.argv[2]||'start';
if(mode==='stop'){
 const s=state();
 if(controllerAlive(s))process.kill(s.pid);
 if(tunnelAlive(s))process.kill(s.tunnelPid);
 writeState({stoppedAt:new Date().toISOString()});console.log('组员共享已停止。本机 Web 和数据库继续运行。');
}else if(mode==='status'){
 const s=await status();if(!s){console.log('组员共享未运行。');process.exitCode=1;}else print(s);
}else if(mode==='start'){
 const s=await status();if(s){print(s);process.exit(0);}
 try{const health=await fetch('http://127.0.0.1:8081/api/health',{signal:AbortSignal.timeout(5000)});if(!health.ok)throw Error();}catch{throw Error('请先双击“启动Web.cmd”，待本机页面可访问后再启动组员演示。');}
 if(!fs.existsSync(tunnelExe))throw Error('缺少已验证的 cloudflared，请参阅共享说明。');
 credentials();
 const pending=state();let controllerPid=pending.pid;
 if(!controllerAlive(pending)){
  const log=fs.openSync(path.join(local,'controller.log'),'a');
  const child=spawn(process.execPath,[script,'serve'],{cwd:root,detached:true,stdio:['ignore',log,log],windowsHide:true});child.unref();fs.closeSync(log);controllerPid=child.pid;
 }
 console.log('正在申请临时 HTTPS 链接，请稍候……');
 for(let i=0;i<50;i++){await new Promise(r=>setTimeout(r,1000));const ready=state();if(ready.pid===controllerPid&&ready.error)throw Error(ready.error);if(ready.pid===controllerPid&&ready.url){print(ready);process.exit(0);}}
 console.log('隧道仍在连接，稍后重新运行本脚本查看状态。日志：.local/share/controller.log');
}else if(mode==='serve'){
 let origin='',tunnel,closing=false;const c=credentials();
 const server=createShareGateway({...c,getOrigin:()=>origin});
 server.on('error',e=>{writeState({pid:process.pid,error:'共享端口启动失败：'+e.code});process.exit(1);});
 await new Promise(resolve=>server.listen(18081,'127.0.0.1',resolve));
 writeState({pid:process.pid,startedAt:new Date().toISOString()});
 tunnel=spawn(tunnelExe,['tunnel','--no-autoupdate','--url','http://127.0.0.1:18081','--protocol','http2'],{cwd:local,stdio:['ignore','pipe','pipe'],windowsHide:true});
 writeState({pid:process.pid,tunnelPid:tunnel.pid,startedAt:new Date().toISOString()});
 const log=fs.createWriteStream(path.join(local,'tunnel.log'),{flags:'a'});
 let buffer='';
 function output(chunk){log.write(chunk);buffer=(buffer+chunk.toString()).slice(-12000);const url=buffer.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);if(url&&!origin){origin=url[0];writeState({pid:process.pid,tunnelPid:tunnel.pid,url:origin,startedAt:new Date().toISOString()});console.log('Temporary HTTPS tunnel ready: '+origin);}}
 tunnel.stdout.on('data',output);tunnel.stderr.on('data',output);
 tunnel.on('error',e=>{writeState({pid:process.pid,error:'隧道启动失败：'+e.message});server.close();});
 tunnel.on('exit',code=>{if(!closing){writeState({pid:process.pid,error:'隧道已退出（'+code+'），请检查 .local/share/tunnel.log。'});server.close();}});
 const stop=()=>{closing=true;tunnel?.kill();server.close();log.end();setTimeout(()=>process.exit(0),500).unref();};
 process.on('SIGINT',stop);process.on('SIGTERM',stop);
}else throw Error('用法：node scripts/share.mjs start|status|stop');
