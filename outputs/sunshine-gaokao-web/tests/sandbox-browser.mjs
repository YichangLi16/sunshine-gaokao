import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {compareScenario} from '../frontend/src/scenario-diff.js';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const localPort=process.env.GK_TEST_PORT||'8081';
if(!/^\d{1,5}$/.test(localPort))throw new Error('Expected local port');
const base='http://127.0.0.1:'+localPort;
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||undefined});
const page=await browser.newPage({baseURL:base,viewport:{width:1440,height:950}});
page.setDefaultTimeout(45000);
let csrf='',registered=false;
async function api(url,method='GET',body,expected=200){
  const r=await page.request.fetch(base+'/api'+url,{method,data:body,headers:{Origin:base,'X-CSRF-Token':csrf},timeout:60000});
  const json=await r.json();assert.equal(r.status(),expected,url+': '+(json.error?.message??''));if(json.data?.csrfToken)csrf=json.data.csrfToken;return json.data??json.error;
}
const prefs={count:112,year:2026,strategy:'BALANCED',majors:'信息安全',provinces:'北京',budget:10000,relatedMajors:false,nearbyRegions:false,fillToCapacity:true,aiAssisted:false};
try{
 await api('/auth/session');await api('/auth/register','POST',{username:'scenario_'+randomUUID().slice(0,8),password:randomUUID()});registered=true;
 await api('/me/profile','PUT',{year:2026,version:0,displayName:'沙盘联调',score:600,rank:null,rankSource:'本人提供',first:'物理',seconds:['化学','生物'],majors:prefs.majors,budget:10000});
 const origin=await api('/me/plans/generate','POST',prefs);const route='/me/plans/'+origin.id;assert.equal(origin.items.length,112);
 const source=await api(route,'PUT',{version:origin.version,name:'沙盘联调原案',items:origin.items.map(({id},i)=>({id,lockedContent:i===0,lockedPosition:i===0}))});
 const snapshot=await api(route+'/versions/'+source.version);
 await page.goto('/');await page.getByRole('button',{name:'我的方案',exact:true}).click();await page.getByRole('button',{name:/沙盘联调原案/}).first().click();
 const title=page.getByLabel('方案名称',{exact:true});await title.fill('未保存编辑');
 async function trial(){
   await page.getByRole('button',{name:'方案沙盘',exact:true}).click();const dialog=page.getByRole('dialog');
   await dialog.getByRole('radio',{name:/专业优先/}).check();
   const [r]=await Promise.all([page.waitForResponse(r=>r.url().endsWith('/sandbox/preview')&&r.request().method()==='POST'),dialog.getByRole('button',{name:/开始试算/}).click()]);
   assert.equal(r.status(),200,await r.text().then(s=>s.slice(0,180)));const res=(await r.json()).data;
   await dialog.getByText('志愿变化',{exact:true}).waitFor();
   assert.equal(res.items.length,112);assert.equal(new Set(res.items.map(x=>x.id)).size,112);assert.equal(res.items[0].id,source.items[0].id);assert.ok(res.items[0].lockedPosition);
   const diff=compareScenario(source.items,res.items);
   for(const [type,label] of [['added','新增'],['removed','退出'],['moved','换位'],['unchanged','原位保留']]){
      const tab=dialog.getByRole('button',{name:new RegExp('^'+label+'\\s*'+diff[type].length+'$')});await tab.click();
   }
   return {dialog,res,diff};
 }
 const first=await trial();assert.equal((await api('/me/plans')).length,1);
 await first.dialog.getByRole('button',{name:'放弃试算'}).click();assert.equal(await title.inputValue(),'未保存编辑');assert.equal((await api('/me/plans')).length,1);
 const {dialog,res,diff}=await trial();assert.ok(diff.added.length+diff.moved.length>0,'排序侧重在该组真实数据上应产生差异');
 if(process.env.SANDBOX_SCREENSHOT){await dialog.getByRole('button',{name:/^换位/}).click();await dialog.locator('.sb-comparison').screenshot({path:process.env.SANDBOX_SCREENSHOT});}
 await dialog.getByLabel('沙盘新方案名称').fill('专业优先分支');
 const [r]=await Promise.all([page.waitForResponse(r=>r.url().endsWith('/sandbox/save')),dialog.getByRole('button',{name:'另存为新方案'}).click()]);
 assert.equal(r.status(),200);const copy=(await r.json()).data;assert.notEqual(copy.id,source.id);assert.deepEqual(copy.items.map(x=>x.id),res.items.map(x=>x.id));assert.equal(copy.name,'专业优先分支');
 await page.getByRole('button',{name:/专业优先分支/}).first().waitFor();assert.equal(await title.inputValue(),'未保存编辑');
 const original=await api(route);assert.equal(original.version,source.version);assert.deepEqual(await api(route+'/versions/'+source.version),snapshot);assert.equal((await api('/me/plans')).length,2);
 const retry=await api(route+'/sandbox/save','POST',{token:res.token,name:'专业优先分支'});assert.equal(retry.id,copy.id);
 const constrained=await api(route+'/sandbox/preview','POST',{sourceVersion:source.version,priority:'MAJOR_FIRST',preferences:{...prefs,budget:0}},422);
 assert.equal(constrained.code,'SANDBOX_LOCK_CONFLICT');
 const different=await api(route+'/sandbox/preview','POST',{sourceVersion:source.version,priority:'MAJOR_FIRST',preferences:{...prefs,majors:'自动化',provinces:'辽宁'}});
 const switched=compareScenario(source.items,different.items);assert.ok(switched.added.length>0&&switched.removed.length>0);assert.equal(different.items[0].id,source.items[0].id);
 const stale=await api(route+'/sandbox/preview','POST',{sourceVersion:source.version,priority:'MAJOR_FIRST',preferences:prefs});
 await api(route,'PUT',{version:source.version,name:'模拟另一端更新',items:source.items.map(({id,lockedContent,lockedPosition})=>({id,lockedContent,lockedPosition}))});
 await api(route+'/sandbox/save','POST',{token:stale.token,name:'过期试算'},409);assert.equal((await api('/me/plans')).length,2);
 console.log(JSON.stringify({passed:true,source:source.items.length,preview:res.items.length,added:diff.added.length,removed:diff.removed.length,moved:diff.moved.length,unchanged:diff.unchanged.length,changedPreferences:{added:switched.added.length,removed:switched.removed.length,moved:switched.moved.length,unchanged:switched.unchanged.length}}));
}finally{
 try{if(registered)for(const p of await api('/me/plans'))await api('/me/plans/'+p.id+'?version='+p.version,'DELETE');}finally{await browser.close();}
}
