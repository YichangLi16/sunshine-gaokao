import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const base=path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/,'$1'));
const root=path.resolve(base,'../..');
const out=path.join(root,'outputs/gaokao-database-design-20261113');
const cmd="$c=Import-Clixml -LiteralPath 'C:\\dev\\gaokao-local\\private\\root.xml';@{user=$c.UserName;password=$c.GetNetworkCredential().Password}|ConvertTo-Json -Compress";
const result=spawnSync('C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe',['-NoProfile','-NonInteractive','-Command',cmd],{encoding:'utf8',windowsHide:true});
if(result.status!==0)throw Error('Could not read local database credential');
const credentials=JSON.parse(result.stdout.trim());
const db='sunshine_design_verify_20261113_'+Date.now().toString().slice(-7);
export function query(sql){const r=spawnSync('C:/dev/mysql-8.4.13-winx64/bin/mysql.exe',['--host=127.0.0.1','--port=3306','--user='+credentials.user,'--batch','--raw','--default-character-set=utf8mb4'],{input:sql,encoding:'utf8',env:{...process.env,MYSQL_PWD:credentials.password},windowsHide:true,maxBuffer:10*1024*1024});return {status:r.status,stdout:r.stdout,stderr:r.stderr};}
const before=query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='liaoning_gaokao_dev'; SELECT MAX(installed_rank) FROM liaoning_gaokao_dev.flyway_schema_history;");
const sql=fs.readFileSync(path.join(out,'阳光高考志愿智能填报系统_数据库.sql'),'utf8').replaceAll('`sunshine_gaokao_design`','`'+db+'`');
const built=query(sql);
if(built.status!==0){console.log(built.stderr);process.exit(1);}
const audit=query(`SELECT COUNT(*) AS tables_count FROM information_schema.tables WHERE table_schema='${db}'; SELECT COUNT(*) AS columns_count FROM information_schema.columns WHERE table_schema='${db}'; SELECT COUNT(*) AS foreign_keys FROM information_schema.referential_constraints WHERE constraint_schema='${db}'; SELECT COUNT(*) AS check_constraints FROM information_schema.table_constraints WHERE constraint_schema='${db}' AND constraint_type='CHECK';`);
const after=query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='liaoning_gaokao_dev'; SELECT MAX(installed_rank) FROM liaoning_gaokao_dev.flyway_schema_history;");
if(before.stdout!==after.stdout)throw Error('Development schema changed during validation');
fs.writeFileSync(path.join(base,'validation-db.txt'),db);
fs.writeFileSync(path.join(base,'schema-verification.json'),JSON.stringify({database:db,created:true,summary:audit.stdout,developmentSchemaUnchanged:true},null,2));
console.log(JSON.stringify({database:db,created:true,summary:audit.stdout,developmentSchemaUnchanged:true}));
