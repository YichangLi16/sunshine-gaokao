import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base='http://127.0.0.1:8081';
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||undefined});
const page=await browser.newPage({baseURL:base});
let csrf='',route;
async function req(url,method='GET',body){const r=await page.request.fetch(base+'/api'+url,{method,data:body,headers:{Origin:base,'X-CSRF-Token':csrf}});const json=await r.json();assert.equal(r.status(),200,`${method} ${url}: ${json.error?.code??r.status()}`);const d=json.data;if(d?.csrfToken)csrf=d.csrfToken;return d;}
try{
 await req('/auth/session');await req('/auth/register','POST',{username:'ui_'+randomUUID().slice(0,8),password:randomUUID()});
 const p=await req('/me/plans','POST',{name:'历史联调',year:2026,subject:'物理类'});route='/me/plans/'+p.id;
 const opts=(await req('/catalog/options?year=2026&subject='+encodeURIComponent('物理类')+'&size=10')).items.filter(x=>['category','level','batch','round'].every(k=>x[k]===p.context[k])).slice(0,2);assert.equal(opts.length,2);
 await req(route,'PUT',{version:p.version,name:'历史联调',items:opts.map(x=>({id:x.id,lockedContent:false,lockedPosition:false}))});
 await page.goto('/');await page.getByRole('button',{name:'我的方案',exact:true}).click();await page.getByRole('button',{name:/历史联调/}).first().click();
 const lock=page.getByLabel('第1项锁定方式');await lock.selectOption('position');await page.getByLabel('上移第2项').click();assert.match(await page.getByRole('status').last().innerText(),/锁/);
 await Promise.all([page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().endsWith(route)),page.getByRole('button',{name:'保存方案',exact:true}).click()]);assert.equal((await req(route)).items[0].lockedPosition,true);
 await page.getByLabel('方案名称',{exact:true}).fill('尚未保存的名字');await page.getByRole('button',{name:'查看保存历史'}).click();await page.getByRole('button',{name:'查看第 2 版'}).click();const dialog=page.getByRole('dialog');await dialog.locator('.checklist-table tbody tr').first().waitFor();assert.equal(await dialog.locator('.checklist-table tbody tr').count(),2);
 const [file]=await Promise.all([page.waitForEvent('download'),dialog.getByRole('link',{name:'下载第 2 版 JSON'}).click()]);const saved=JSON.parse(await readFile(await file.path(),'utf8'));assert.equal(saved.plan.version,2);assert.deepEqual(saved.plan.items.map(x=>x.id),opts.map(x=>x.id));assert.equal(saved.plan.items[0].lockedPosition,false);
 await dialog.getByLabel('关闭窗口').click();assert.equal(await lock.inputValue(),'position');assert.equal(await page.getByLabel('方案名称',{exact:true}).inputValue(),'尚未保存的名字');console.log('PASS: position lock, save, historical preview/export, uncommitted edits preserved');
} finally{try{if(route){const live=await req(route);await req(route+'?version='+live.version,'DELETE');}}finally{await browser.close();}}
