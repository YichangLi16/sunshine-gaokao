// Windows local backup, isolated restore, and a drill using only synthetic student data.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFileSync, spawn} from 'node:child_process';
import {randomBytes, randomUUID, createCipheriv, createDecipheriv} from 'node:crypto';
import {createGzip, createGunzip} from 'node:zlib';
import {pipeline} from 'node:stream/promises';
import {Writable} from 'node:stream';
import {once} from 'node:events';
const root=fileURLToPath(new URL('../',import.meta.url));
const bin='C:/dev/mysql-8.4.13-winx64/bin';
const appDb='liaoning_gaokao_dev';
const mode=process.argv[2];
if(!['backup','restore','drill'].includes(mode)||(mode==='restore'&&!process.argv[3]))throw Error('Usage: node scripts/database-recovery.mjs backup | restore <file.gkb> | drill');
const shell=path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');
function powershell(code,extra={}){
 return execFileSync(shell,['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop';"+code],{encoding:'utf8',windowsHide:true,env:{...process.env,...extra}}).trim();
}
const cred=JSON.parse(powershell("$c=Import-Clixml -LiteralPath 'C:/dev/gaokao-local/private/root.xml';@{u=$c.UserName;p=$c.GetNetworkCredential().Password}|ConvertTo-Json -Compress"));
const env={...process.env,MYSQL_PWD:cred.p};
const common=['--protocol=tcp','-h','127.0.0.1','--default-character-set=utf8mb4','-u',cred.u];
function sql(statement,db){
 return execFileSync(path.join(bin,'mysql.exe'),[...common,'--batch','--skip-column-names',...(db?[db]:[])],{input:statement,env,encoding:'utf8',windowsHide:true}).trim();
}
function protect(op,data){
 const script="Add-Type -AssemblyName System.Security;$b=[Convert]::FromBase64String($env:GK_BACKUP_TEMP);[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::"+op+"($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))";
 return Buffer.from(powershell(script,{GK_BACKUP_TEMP:data.toString('base64')}),'base64');
}
const job=(tool,args,customEnv=env)=>spawn(path.join(bin,tool+'.exe'),args,{env:customEnv,windowsHide:true,stdio:['pipe','pipe','inherit']});
async function supervise(child,streams){
 const exited=once(child,'close').then(([code])=>{if(code!==0)throw Error('MySQL command failed ('+code+')');});
 try{await Promise.all([exited,streams]);}catch(error){child.kill();await exited.catch(()=>{});throw error;}
}
async function backup(db,directory){
 fs.mkdirSync(directory,{recursive:true});
 const file=path.join(directory,db+'-'+randomUUID()+'.gkb');
 const key=randomBytes(32),iv=randomBytes(12);
 const header=Buffer.from(JSON.stringify({format:'GK1',wrapped:protect('Protect',key).toString('base64'),iv:iv.toString('base64')})+'\n');
 const cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(header);
 const tmp=file+'.partial';
 fs.writeFileSync(tmp,header,{flag:'wx'});
 try{
  const dump=job('mysqldump',[...common,'--single-transaction','--quick','--hex-blob','--no-tablespaces','--set-gtid-purged=OFF',db]);dump.stdin.end();
  await supervise(dump,pipeline(dump.stdout,createGzip(),cipher,fs.createWriteStream(tmp,{flags:'a'})));
  fs.appendFileSync(tmp,cipher.getAuthTag());fs.renameSync(tmp,file);return file;
 }finally{fs.rmSync(tmp,{force:true});key.fill(0);}
}
function openArchive(file){
 const fd=fs.openSync(file,'r'); let header,tag,size;
 try{
  size=fs.fstatSync(fd).size;const buffer=Buffer.alloc(4096),read=fs.readSync(fd,buffer,0,buffer.length,0);
  const end=buffer.subarray(0,read).indexOf(10);if(end<1||end+17>=size)throw Error('Incomplete backup header');
  header=buffer.subarray(0,end+1);tag=Buffer.alloc(16);fs.readSync(fd,tag,0,16,size-16);
 }finally{fs.closeSync(fd);}
 const meta=JSON.parse(header);if(meta.format!=='GK1')throw Error('Unknown backup format');
 const key=protect('Unprotect',Buffer.from(meta.wrapped,'base64')),iv=Buffer.from(meta.iv,'base64');
 return {clear(){key.fill(0);},read(out){
  const cipher=createDecipheriv('aes-256-gcm',key,iv);cipher.setAAD(header);cipher.setAuthTag(tag);
  return pipeline(fs.createReadStream(file,{start:header.length,end:size-17}),cipher,createGunzip(),out);
 }};
}
const suffix=()=>randomBytes(9).toString('hex');
async function restore(file){
 const archive=openArchive(file),db='gk_restore_'+suffix(),user='gkr_'+suffix(),pw=randomBytes(28).toString('hex');
 let created=false,hasUser=false;
 try{
  // Authenticate the complete file before creating anything in MySQL.
  await archive.read(new Writable({write(_chunk,_encoding,done){done();}}));
  sql('CREATE DATABASE '+db+' CHARACTER SET utf8mb4');created=true;
  sql("CREATE USER '"+user+"'@'127.0.0.1' IDENTIFIED BY '"+pw+"'");hasUser=true;
  sql("GRANT ALL PRIVILEGES ON "+db+".* TO '"+user+"'@'127.0.0.1'");
  const load=job('mysql',[...common.slice(0,-1),user,'--binary-mode',db],{...env,MYSQL_PWD:pw});load.stdout.resume();
  await supervise(load,archive.read(load.stdin));return db;
 }catch(error){if(created)sql('DROP DATABASE '+db);throw error;}
 finally{archive.clear();if(hasUser)sql("DROP USER '"+user+"'@'127.0.0.1'");}
}
if(mode==='backup') console.log(await backup(appDb,path.join(root,'.local/backups')));
if(mode==='restore') console.log('Restored to isolated database '+await restore(path.resolve(process.argv[3])));
if(mode==='drill'){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gaokao-restore-')),source='gk_drill_'+suffix();
 let restored;
 sql('CREATE DATABASE '+source+' CHARACTER SET utf8mb4');
 try{
  const migrations=path.join(root,'backend/src/main/resources/db/migration');
  for(const name of fs.readdirSync(migrations).filter(n=>n.endsWith('.sql')).sort())sql(fs.readFileSync(path.join(migrations,name),'utf8'),source);
  sql("INSERT INTO sys_user(id,username,password_hash) VALUES (1,'restore_fixture','synthetic'); INSERT INTO applicant_profile(id,user_id,target_year,version,display_name,first_subject,secondary_subjects,rank_source,preferences) VALUES(1,1,2026,1,'演练','物理',JSON_ARRAY('化学','生物'),'手填',JSON_OBJECT()); INSERT INTO volunteer_plan(id,user_id,target_year,name,context_json,version) VALUES('fixture',1,2026,'演练方案',JSON_OBJECT(),2); INSERT INTO recommendation_snapshot(plan_id,plan_version,profile_id,payload_json) VALUES('fixture',1,1,JSON_OBJECT('items',JSON_ARRAY(3,2))),('fixture',2,1,JSON_OBJECT('items',JSON_ARRAY(2,3)))",source);
  const trackEntries=[
   {optionRef:'fixture-b',facts:{first:'物理',englishScore:100},qualification:{
    option:{schoolCode:'Z002',majorCode:'02'},status:'REVIEW',ruleVersion:'LN2026-1',
    checks:[{key:'note',status:'REVIEW',evidence:'演练院校附注'}]}},
   {optionRef:'fixture-a',facts:{first:'物理'},qualification:{
    option:{schoolCode:'A001',majorCode:'01'},status:'NEEDS_INFO',ruleVersion:'LN2026-1',
    checks:[{key:'english',status:'MISSING',evidence:'演练英语要求'}]}}
  ];
  const trackPayload={entries:trackEntries,adjustments:{Z002:false,A001:true}};
  const trackHex=Buffer.from(JSON.stringify(trackPayload),'utf8').toString('hex');
  sql(`INSERT INTO track_draft(id,user_id,target_year,track,phase,notice_id,batch,subject,version,entry_count,payload_json)
    VALUES ('track-fixture',1,2026,'early','collection','fixture-bulletin','普通类本科提前批A段','物理类',3,2,
     CONVERT(UNHEX('${trackHex}') USING utf8mb4))`,source);
  const file=await backup(source,tmp);restored=await restore(file);
  const verify="SELECT u.username,p.display_name,v.version,s.plan_version,CAST(s.payload_json AS CHAR) FROM sys_user u JOIN applicant_profile p ON p.user_id=u.id JOIN volunteer_plan v ON v.user_id=u.id JOIN recommendation_snapshot s ON s.plan_id=v.id AND s.profile_id=p.id ORDER BY s.plan_version";
  const original=sql(verify,source);if(original.split('\n').length!==2||sql(verify,restored)!==original)throw Error('Snapshot or profile mismatch');
  const verifyTrack=`SELECT u.username,d.id,d.user_id,d.target_year,d.track,d.phase,d.notice_id,d.batch,d.subject,
    d.version,d.entry_count,d.updated_at,CAST(d.payload_json AS CHAR) FROM track_draft d JOIN sys_user u ON u.id=d.user_id
    WHERE d.id='track-fixture'`;
  const beforeTrack=sql(verifyTrack,source),afterTrack=sql(verifyTrack,restored);
  if(!beforeTrack||afterTrack!==beforeTrack)throw Error('Specialized draft owner, scope, version or payload mismatch');
  const roundTripped=JSON.parse(afterTrack.split('\t').at(-1));
  if(roundTripped.entries.map(e=>e.optionRef).join(',')!=='fixture-b,fixture-a'||
    roundTripped.adjustments.Z002!==false||roundTripped.adjustments.A001!==true)throw Error('Specialized draft order or adjustment mismatch');
  const broken=path.join(tmp,'tampered.gkb'),bytes=fs.readFileSync(file);bytes[bytes.length-1]^=1;fs.writeFileSync(broken,bytes);
  let rejected=false;try{const unexpected=await restore(broken);sql('DROP DATABASE '+unexpected);}catch{rejected=true;}
  if(!rejected)throw Error('Corrupt archive accepted');
  console.log('PASS: restored linked profile, two ordinary snapshots, and a specialized draft with ordered entries, qualification evidence and per-school adjustments. Damaged archive rejected.');
 }finally{
  if(restored)sql('DROP DATABASE '+restored);sql('DROP DATABASE '+source);
  for(const name of fs.readdirSync(tmp))fs.unlinkSync(path.join(tmp,name));fs.rmdirSync(tmp);
 }
}
