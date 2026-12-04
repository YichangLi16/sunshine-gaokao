import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url)),local=path.join(root,'.local/share');
const {url}=JSON.parse(fs.readFileSync(path.join(local,'state.json'),'utf8'));
const ps=String.raw`[Console]::OutputEncoding=[Text.Encoding]::UTF8;$c=Import-Clixml -LiteralPath 'C:\dev\gaokao-local\private\share-access.xml';@{username=$c.UserName;password=$c.GetNetworkCredential().Password}|ConvertTo-Json -Compress`;
const result=spawnSync('C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe',['-NoProfile','-NonInteractive','-Command',ps],{encoding:'utf8',windowsHide:true});
if(result.status!==0)throw Error('Cannot load local sharing credentials');
const access=JSON.parse(result.stdout.trim()),authorization='Basic '+Buffer.from(access.username+':'+access.password).toString('base64');
const checks=[];let cookie='',csrf='',createdPlan;
function ok(name,detail){checks.push({name,passed:true,...detail});console.log('PASS '+name+(detail?' '+JSON.stringify(detail):''));}
async function request(route,{method='GET',body,headers={}}={}){
 const response=await fetch(url+route,{method,headers:{authorization,...(cookie?{cookie}:{}),...(!['GET','HEAD'].includes(method)?{origin:url,'x-csrf-token':csrf}:{}),...(body?{'content-type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(115000)});
 for(const value of response.headers.getSetCookie())if(value.startsWith('GKSESSION='))cookie=value.split(';')[0];
 const text=await response.text();let json;try{json=JSON.parse(text);}catch{}
 if(json?.data?.csrfToken)csrf=json.data.csrfToken;
 return {status:response.status,headers:response.headers,text,json,data:json?.data};
}
function success(r){assert.equal(r.status,200,r.text.slice(0,500));return r.data;}
try{
 assert.equal((await request('/',{headers:{authorization:''}})).status,401);ok('Shared access challenge');
 const home=await request('/');success(home);assert.match(home.text,/阳光高考/);ok('Public HTTPS homepage');
 const asset=home.text.match(/src="(\/assets\/[^\"]+\.js)"/)[1];success(await request(asset));ok('React bundle');
 assert.equal(success(await request('/api/health')).status,'UP');ok('Java and MySQL');
 const catalog=success(await request('/api/catalog/status?year=2026'));assert.ok(catalog.availableOptions>0);ok('2026 catalog',{options:catalog.availableOptions});
 const schools=success(await request('/api/explore/schools?page=1'));assert.ok(schools.items.length>0);ok('School search',{total:schools.total});
 assert.equal((await request('/api/admin/overview')).status,403);ok('Admin remains private');
 cookie='';const session=await request('/api/auth/session');success(session);assert.match(session.headers.getSetCookie().join(';'),/Secure/);ok('Secure session cookie');
 const username='shareqa_'+Date.now(),password=randomBytes(20).toString('base64url');
 const registration=success(await request('/api/auth/register',{method:'POST',body:{username,password}}));assert.equal(registration.user.username,username);ok('Registration');
 success(await request('/api/auth/logout',{method:'POST'}));cookie='';csrf='';success(await request('/api/auth/session'));
 const login=success(await request('/api/auth/login',{method:'POST',body:{username,password}}));assert.equal(login.user.username,username);ok('Login after logout');
 const profile={year:2026,version:0,displayName:'共享联调测试',score:600,rank:null,rankSource:'一分一段区间',first:'物理',seconds:['化学','生物'],majors:'计算机',budget:10000};
 assert.equal((await request('/api/me/profile',{method:'PUT',body:profile,headers:{origin:'https://other.example'}})).status,403);ok('Cross-origin writes rejected');
 assert.equal((await request('/api/me/profile',{method:'PUT',body:profile,headers:{'x-csrf-token':'invalid'}})).status,403);ok('Java CSRF protection retained');
 const saved=success(await request('/api/me/profile',{method:'PUT',body:profile}));assert.equal(saved.year,2026);assert.equal(success(await request('/api/me/profile?year=2026')).score,600);ok('Profile save and reload');
 const id=randomUUID();
 const generation=success(await request('/api/me/plans/generate?progressId='+id,{method:'POST',body:{count:112,strategy:'BALANCED',majors:'计算机',provinces:'北京',budget:10000,year:2026,relatedMajors:true,nearbyRegions:true,aiAssisted:false,fillToCapacity:true}}));
 createdPlan=generation;assert.equal(generation.items.length,112);ok('Generate and persist 112 choices',{count:generation.items.length,year:generation.year});
 const progress=success(await request('/api/me/plans/generation-progress/'+id));assert.equal(progress.percent,100);assert.equal(progress.status,'COMPLETED');ok('Real generation progress');
 const reload=success(await request('/api/me/plans/'+createdPlan.id));assert.equal(reload.items.length,112);ok('Saved plan reload');
 const exported=await request('/api/me/plans/'+createdPlan.id+'/export');assert.equal(exported.status,200);assert.equal(exported.json.plan.items.length,112);ok('Plan JSON export');
 success(await request('/api/me/plans/'+createdPlan.id+'?version='+reload.version,{method:'DELETE'}));createdPlan=null;ok('Delete test plan');
 success(await request('/api/auth/logout',{method:'POST'}));ok('Logout');
 fs.writeFileSync(path.join(local,'verification.json'),JSON.stringify({url,testedAt:new Date().toISOString(),testAccount:username,aiCallMade:false,checks},null,2));
 console.log('All '+checks.length+' public HTTPS checks passed. No paid AI call was made.');
}catch(e){fs.writeFileSync(path.join(local,'verification.json'),JSON.stringify({url,testedAt:new Date().toISOString(),checks,error:e.message},null,2));throw e;}
