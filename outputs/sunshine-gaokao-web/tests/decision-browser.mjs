import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath} from 'node:url';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH || undefined});
const page=await browser.newPage({viewport:{width:1440,height:920},reducedMotion:'reduce'});
const dist=resolve(dirname(fileURLToPath(import.meta.url)),'../frontend/dist');
const profile={year:2026,version:3,first:'物理',seconds:['化学','生物'],score:610,rank:13000,preferences:{}};
const item={id:10,school:'辽宁甲校',major:'计算机科学与技术',subject:'物理类',batch:'本科批',majorCode:'01',riskLevel:'稳'};
const candidate={...item,id:11,school:'辽宁乙校',major:'软件工程',province:'辽宁',city:'沈阳',tuition:5800,reason:'同档候选'};
let plan={id:7,year:2026,name:'辽宁本科方案',version:2,items:[item],context:{subject:'物理类'}};
let generation,stale=false,confirmed=0;
const errors=[];
page.on('pageerror',err=>errors.push(err.message));
await page.route('http://127.0.0.1:15872/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(!path.startsWith('/api/')){
    const file=path==='/'?'index.html':path.slice(1);
    const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
    try {return await route.fulfill({body:await readFile(resolve(dist,file)),contentType:mime[extname(file)]||'application/octet-stream'});}
    catch{return await route.fulfill({status:404});}
  }
  let data;
  if(path==='/api/auth/session') data={user:{username:'体验考生'},csrfToken:'fixture'};
  else if(path==='/api/explore/schools') data={items:[],total:0};
  else if(path==='/api/me/profile') data=profile;
  else if(path==='/api/me/plans') data=[{...plan,itemCount:plan.items.length}];
  else if(path==='/api/planning/availability') data={canGenerate:true};
  else if(path.endsWith('/generate')) {generation=route.request().postDataJSON();data=plan;}
  else if(path==='/api/me/plans/7') data=plan;
  else if(path.endsWith('/data-changes')) data={items:[]};
  else if(path.endsWith('/checkup')) data={total:1,profileAvailable:true,profileVersion:3,version:plan.version,counts:{BLOCK:0,REVIEW:1,PREFERENCE:0},issues:[{id:item.id,position:1,school:item.school,major:item.major,severity:'REVIEW',code:'REMARK',message:'请阅读专业备注',locked:false}]};
  else if(path.endsWith('/alternatives')) data={version:plan.version,profileVersion:3,items:[candidate],notice:'按同档条件筛选。'};
  else if(path.endsWith('/replace')) {
    const input=route.request().postDataJSON();
    assert.deepEqual(input,{version:2,profileVersion:3,optionId:10,replacementId:11});
    if(stale)return await route.fulfill({status:409,json:{error:{message:'档案有更新'}}});
    confirmed++;plan={...plan,version:3,items:[candidate]};data=plan;
  } else throw Error('Unrecognized API '+path);
  await route.fulfill({json:{data}});
});
try {
  await page.goto('http://127.0.0.1:15872/');
  await page.getByRole('button',{name:'生成我的方案'}).click();
  await page.getByLabel('必须就读的地区').fill('北京、天津');
  await page.getByLabel('必须包含的专业方向').fill('计算机、软件');
  await page.getByLabel('排除培养条件').fill('中外合作');
  await page.getByLabel('生成方案地域偏好').fill('北京');
  await page.getByRole('button',{name:/稳妥一些/}).click();
  await page.evaluate(()=>scrollTo(0,0));
  if(process.env.DECISION_SCREENSHOT)await page.screenshot({path:process.env.DECISION_SCREENSHOT});
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'narrow layout');
  await page.setViewportSize({width:1440,height:920});
  await page.getByRole('button',{name:'一键生成冲稳保方案'}).click();
  await page.getByRole('button',{name:'开始体检'}).waitFor();
  assert.deepEqual(generation.boundaries,{requiredRegions:'北京、天津',requiredMajors:'计算机、软件',excludedKeywords:'中外合作'});
  assert.equal(generation.strategy,'SAFE');
  assert.equal(generation.provinces,'北京');
  const audit=page.getByRole('button',{name:'开始体检'});
  await audit.click();
  await page.getByRole('button',{name:'定位志愿'}).click();
  await page.locator('#plan-option-10:focus').waitFor();
  async function selectReplacement(){
    await audit.click();
    await page.getByRole('button',{name:'查看同档候选'}).click();
    await page.getByRole('radio',{name:/辽宁乙校/}).check();
    if(process.env.AUDIT_SCREENSHOT)await page.screenshot({path:process.env.AUDIT_SCREENSHOT});
    await page.getByRole('button',{name:'确认替换并保存'}).click();
  }
  stale=true;
  await selectReplacement();
  await page.getByRole('alert').filter({hasText:'档案或方案已有更新'}).waitFor();
  assert.equal(confirmed,0);
  await page.getByLabel('关闭窗口').click();
  assert.equal(await page.locator('#plan-option-10').count(),1);
  stale=false;
  await selectReplacement();
  await page.locator('#plan-option-11').waitFor();
  assert.equal(confirmed,1);
  await page.getByLabel('方案名称',{exact:true}).fill('尚未保存');
  assert.equal(await audit.isDisabled(),true);
  const full = Array.from({length:112},(_,i)=>({
    ...item, id:200+i, school:'测试大学'+(i+1), major:i===111?'软件工程':'普通专业',
    riskLevel:['冲','稳','保'][i%3], majorCode:'T'+String(i+1).padStart(3,'0'),
    reason:'测试推荐理由', history:[{year:2025,rank:15000,score:602}]
  }));
  plan={...plan,items:full};
  await page.getByRole('button',{name:'载入最新版本'}).click();
  const rows=page.locator('.draft-roster .product-plan-row');
  await rows.nth(111).waitFor({state:'attached'});
  assert.equal(await rows.count(),112);
  assert.equal(await page.locator('.draft-roster .rank-trend').count(),0);
  const openFinder=page.getByRole('button',{name:'查找志愿'});
  await openFinder.click();
  const finder=page.getByRole('dialog',{name:'定位志愿'});
  await finder.getByRole('button',{name:'显示更多志愿'}).click();
  assert.equal(await finder.locator('.roster-results button').count(),24);
  await finder.getByRole('button',{name:'保',exact:true}).click();
  await finder.getByLabel('搜索本方案').fill('t112');
  await finder.getByText('没有匹配的志愿，请更换关键词或分档。').waitFor();
  await finder.getByRole('button',{name:'全部',exact:true}).click();
  await finder.getByRole('button',{name:/测试大学112/}).click();
  const lastRow=page.locator('#plan-option-311');
  await page.locator('#plan-option-311:focus').waitFor();
  await lastRow.locator('summary').click();
  await lastRow.locator('.rank-trend').waitFor();
  assert.equal(await page.locator('.draft-roster .rank-trend').count(),1);
  await lastRow.locator('summary').click();
  await lastRow.locator('.rank-trend').waitFor({state:'detached'});
  await lastRow.getByLabel('上移第112项').click();
  await lastRow.getByLabel('上移第111项').waitFor();
  assert.equal(await page.getByRole('button',{name:'保存修改'}).isVisible(),true);
  await openFinder.click();
  await finder.getByLabel('搜索本方案').fill('111');
  assert.ok((await finder.locator('.roster-results').innerText()).includes('软件工程'));
  await page.keyboard.press('Escape');
  assert.equal(await openFinder.evaluate(el=>el===document.activeElement),true);
  assert.deepEqual(errors,[]);
  console.log('PASS: boundary payload, responsive layout, issue location, conflict, replacement, 112-choice search, absolute positions, keyboard focus, lazy charts and edit protection');
} finally {await browser.close();}
