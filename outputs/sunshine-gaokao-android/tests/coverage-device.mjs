// Real APK and real Java smoke. Run on a fresh disposable signed-out emulator.
import assert from 'node:assert/strict';
import {adb,find,tap,byText,lastText,edit,sleep} from './emulator-driver.mjs';
import {randomBytes} from 'node:crypto';
import {writeFile} from 'node:fs/promises';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base='http://127.0.0.1:8081',app='cn.liaoning.gaokao.android.debug';
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||undefined});
const page=await browser.newPage({baseURL:base,viewport:{width:1366,height:900}});
const username='coverageqa_'+randomBytes(5).toString('hex'),password=randomBytes(14).toString('hex');
let token='',registered=false;
async function api(url,method='GET',data){
  const r=await page.request.fetch('/api'+url,{method,data,timeout:60000,headers:{Origin:base,'X-CSRF-Token':token}});
  const body=await r.json();assert.equal(r.status(),200,url+' '+(body.error?.code||''));if(body.data?.csrfToken)token=body.data.csrfToken;return body.data;
}
try {
  adb('shell','am','start','-n',app+'/cn.liaoning.gaokao.android.MainActivity');
  await tap('登录账号',byText('登录账号'));
  await api('/auth/session');await api('/auth/register','POST',{username,password});registered=true;
  await api('/me/profile','PUT',{year:2026,version:0,displayName:'模拟器联测',score:600,rank:null,rankSource:'一分一段区间',first:'物理',seconds:['化学','生物'],majors:'',budget:null});
  const generated=await api('/me/plans/generate','POST',{year:2026,count:112,strategy:'BALANCED',majors:'',provinces:'',relatedMajors:false,nearbyRegions:false,aiAssisted:false,fillToCapacity:true});
  const route='/me/plans/'+generated.id,name='保档设备联测原案';
  const source=await api(route,'PUT',{version:generated.version,name,items:generated.items.map((it,i)=>({id:it.id,lockedContent:i===0,lockedPosition:i===0}))});
  const expectedName=name+' · 补保';
  assert.equal(source.items.length,112);
  await tap('账号',edit(0));adb('shell','input','text',username);
  await tap('密码',edit(1));adb('shell','input','text',password);adb('shell','input','keyevent','4');
  await tap('提交登录',lastText('登录'));
  await find('登录成功',byText('我的档案'));
  await tap('志愿方案',byText('志愿方案'));await tap('打开测试方案',byText(name));await tap('保档诊断',byText('保档诊断'));
  const summary=await find('诊断结果',list=>list.find(n=>/^保档\s+\d+\s*→\s*\d+\s*项$/.test(n.text)));
  const before=Number(summary.text.match(/\d+/)[0]),target=before+1;assert.ok(before<111);
  await tap('调整目标',edit(0));adb('shell','input','text',String(target));adb('shell','input','keyevent','4');
  await tap('重新检查',byText('重新检查'));
  await find('新目标预览',list=>list.find(n=>n.text?.includes('目标 '+target+' 项 · 替换 1 项 · 缺口 0 项')));
  if(process.env.DEVICE_SHOT)await writeFile(process.env.DEVICE_SHOT,adb('exec-out','screencap','-p'));
  assert.equal((await api('/me/plans')).length,1);
  await tap('确认另存',byText('另存补保方案'));
  let copy;for(let i=0;i<60&&!copy;i++){copy=(await api('/me/plans')).find(p=>p.name===expectedName);if(!copy)await sleep(350);}
  assert.ok(copy,'No new plan visible from independent web login');
  const after=await api('/me/plans/'+copy.id),original=await api(route);
  assert.equal(original.version,source.version);assert.deepEqual(original.items,source.items);
  const changed=after.items.map((x,i)=>x.id===source.items[i].id?0:i+1).filter(Boolean);
  assert.equal(after.items.length,112);assert.equal(new Set(after.items.map(i=>i.id)).size,112);assert.deepEqual(changed.length,1);
  assert.equal(after.generation.coverage.sourceId,source.id);assert.equal(after.generation.coverage.after.保,target);assert.equal(after.items[0].id,source.items[0].id);assert.ok(after.items[0].lockedPosition);
  await page.goto('/');await page.getByRole('button',{name:'我的方案',exact:true}).click();
  await page.getByRole('button',{name:new RegExp(expectedName)}).click();
  assert.equal(await page.getByLabel('方案名称',{exact:true}).inputValue(),expectedName);
  console.log(JSON.stringify({android:'0.1.6',items:112,safeBefore:before,safeAfter:target,slot:changed[0],unchangedSlots:111,protectedVersion:source.version,webOpenedCopy:true}));
}finally{
  try{if(registered)for(const p of await api('/me/plans'))await api('/me/plans/'+p.id+'?version='+p.version,'DELETE');}
  finally{await browser.close();}
}
