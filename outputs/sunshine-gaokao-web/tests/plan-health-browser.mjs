import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base='http://127.0.0.1:'+(process.env.GK_TEST_PORT||'8081');
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||undefined});
const page=await browser.newPage({baseURL:base,viewport:{width:1440,height:950}});
async function capture(name){
 if(!process.env.GK_EVIDENCE_DIR)return;
 await mkdir(process.env.GK_EVIDENCE_DIR,{recursive:true});
 await page.evaluate(async()=>{
   await Promise.allSettled(document.getAnimations().filter(a=>Number.isFinite(a.effect?.getComputedTiming().endTime)).map(a=>a.finished));
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
 });
 await page.screenshot({path:path.join(process.env.GK_EVIDENCE_DIR,name+'.png')});
}
let token='',registered=false;
async function api(path,method='GET',data,expected=200) {
 const reply=await page.request.fetch(base+'/api'+path,{method,data,timeout:60000,headers:{Origin:base,'X-CSRF-Token':token}});
 const body=await reply.json();
 assert.equal(reply.status(),expected,path+' '+(body.error?.message||''));if(body.data?.csrfToken)token=body.data.csrfToken;
 return body.data??body.error;
}
try {
 await api('/auth/session');await api('/auth/register','POST',{username:'audit_'+randomUUID().slice(0,8),password:randomUUID()});registered=true;
 const profile={year:2026,version:0,displayName:'选科与方案联调',score:600,rank:null,rankSource:'本人提供',first:'物理',seconds:['化学','生物'],majors:'计算机',budget:10000};
 const first=await api('/me/profile','PUT',profile);
 const input={year:2026,count:112,strategy:'BALANCED',majors:'计算机',provinces:'北京',budget:10000,fillToCapacity:true,aiAssisted:false,boundaries:{excludedRegions:'上海',excludedKeywords:'中外合作'}};
 if(process.env.GK_TEST_NO_AI==='1'){input.aiAssisted=true;input.relatedMajors=true;input.nearbyRegions=true;}
 const impossible=await api('/me/plans/generate','POST',{...input,boundaries:{requiredMajors:'不可能存在的名称'}},422);
 assert.equal(impossible.code,'BOUNDARIES_LIMIT');assert.equal((await api('/me/plans')).length,0);
 const plan=await api('/me/plans/generate','POST',input),path='/me/plans/'+plan.id;
 if(process.env.GK_TEST_NO_AI==='1'){
   assert.equal(plan.generation.expansion.status,'RULE_ONLY');assert.equal(plan.generation.ai.status,'RULE_ONLY');
   assert.ok(plan.generation.ai.reason.includes('直接按本地规则'));
 }
 assert.equal(plan.items.length,112);assert.equal(new Set(plan.items.map(i=>i.id)).size,112);
 for(const row of plan.items){assert.ok(!String(row.province).includes('上海'));assert.ok(!(row.major+row.note).includes('中外合作'));}
 const saved=await api(path,'PUT',{version:plan.version,name:'选科调整联调方案',items:plan.items.map((x,i)=>({id:x.id,lockedContent:i===0,lockedPosition:i===0}))});
 const snapshot=await api(path+'/versions/'+saved.version);
 const changes=await api(path+'/versions/'+saved.version+'/data-changes');
 assert.equal(changes.total,112);assert.deepEqual(changes.items,[]);
 await api('/me/profile','PUT',{...profile,version:first.version,seconds:['生物','地理']});
 const report=await api(path+'/checkup');assert.equal(report.total,112);assert.ok(report.counts.BLOCK>0);
 const locked=saved.items[0];
 assert.equal((await api(path+'/alternatives?optionId='+locked.id+'&version='+saved.version,'GET',undefined,422)).code,'LOCKED_ITEM');
 const issue=report.issues.find(x=>x.code==='SUBJECT_MISSING'&&!x.locked);assert.ok(issue);
 const alternatives=await api(path+'/alternatives?optionId='+issue.id+'&version='+saved.version);assert.ok(alternatives.items.length>0);
 const candidate=alternatives.items[0];assert.equal(candidate.riskLevel,saved.items[issue.position-1].riskLevel);
 assert.ok(!saved.items.some(i=>i.id===candidate.id));
 const req={optionId:issue.id,replacementId:candidate.id,version:saved.version,profileVersion:report.profileVersion};
 assert.equal((await api(path+'/replace','POST',{...req,profileVersion:0},409)).code,'PROFILE_CONFLICT');
 await page.goto('/');await page.getByRole('button',{name:'我的方案',exact:true}).click();
 await page.getByRole('button',{name:/选科调整联调方案/}).first().click();
 await page.getByRole('button',{name:'开始体检'}).click();
 const dialog=page.getByRole('dialog');await dialog.getByText(/共 112 项志愿/).waitFor();
 const frame=await dialog.boundingBox();
 assert.ok(frame.y>=0 && frame.y+frame.height<=950.5,'The dialog must fit the viewport after scrolling the plan');
 await capture('plan-checkup');
 await dialog.getByLabel('查看其他位置的同档候选').selectOption(String(issue.id));
 await dialog.getByRole('radio').first().check();
 await capture('single-replacement');
 const [response]=await Promise.all([page.waitForResponse(r=>r.url().endsWith('/replace')&&r.request().method()==='POST'),dialog.getByRole('button',{name:'确认替换并保存'}).click()]);
 assert.equal(response.status(),200);const after=(await response.json()).data;
 const expected=saved.items.map(i=>i.id);expected[issue.position-1]=candidate.id;
 assert.deepEqual(after.items.map(i=>i.id),expected);assert.equal(after.version,saved.version+1);
 assert.equal(after.items[0].lockedContent,true);assert.equal(after.items[0].lockedPosition,true);
 assert.equal((await api(path+'/replace','POST',req,409)).code,'PLAN_CONFLICT');
 assert.deepEqual(await api(path+'/versions/'+saved.version),snapshot);
 console.log(JSON.stringify({selected:112,hardConflicts:report.counts.BLOCK,alternatives:alternatives.items.length,slot:issue.position,untouched:111,priorVersion:saved.version,newVersion:after.version}));
}finally{
 try{if(registered)for(const p of await api('/me/plans'))await api('/me/plans/'+p.id+'?version='+p.version,'DELETE');}finally{await browser.close();}
}
