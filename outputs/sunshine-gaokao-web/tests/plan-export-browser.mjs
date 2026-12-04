import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.BASE_URL||'http://127.0.0.1:8081';
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||undefined});
const page=await browser.newPage({viewport:{width:1440,height:950},reducedMotion:'reduce'});
page.setDefaultTimeout(12000);
let token,planPath;
async function api(url,method='GET',data){
  const result=await page.request.fetch(base+'/api'+url,{method,data,headers:{Origin:base,'X-CSRF-Token':token||''}});
  const body=await result.json();
  assert.equal(result.status(),200,body.error?.message||url);
  if(body.data?.csrfToken)token=body.data.csrfToken;
  return body.data;
}
async function artifact(name,buffer){
  if(!process.env.GK_EVIDENCE_DIR)return;
  await mkdir(process.env.GK_EVIDENCE_DIR,{recursive:true});
  await writeFile(path.join(process.env.GK_EVIDENCE_DIR,name),buffer);
}
try{
  await api('/auth/session');await api('/auth/register','POST',{username:'sheet_'+randomUUID().slice(0,8),password:randomUUID()});
  await api('/me/profile','PUT',{year:2026,version:0,displayName:'核对表联测',score:600,rank:null,rankSource:'本人提供',first:'物理',seconds:['化学','生物'],majors:'计算机',budget:10000});
  const plan=await api('/me/plans/generate','POST',{year:2026,count:112,strategy:'BALANCED',fillToCapacity:true,aiAssisted:false,majors:'计算机',provinces:'北京',budget:10000});
  planPath='/me/plans/'+plan.id;const v=plan.version;
  const frozen=await api(planPath+'/versions/'+v),options=frozen.plan.items;assert.equal(options.length,112);
  await page.goto(base);await page.getByRole('button',{name:'我的方案',exact:true}).click();
  await page.getByRole('button',{name:new RegExp(plan.name)}).first().click();
  const name=page.getByLabel('方案名称',{exact:true});await name.fill('尚未保存的修改');
  await page.getByRole('button',{name:'核对与导出',exact:true}).click();
  const dialog=page.getByRole('dialog'),table=dialog.getByRole('table');
  await dialog.getByText(/编辑页有未保存的修改/).waitFor();await table.waitFor();
  assert.equal(await table.locator('tbody tr').count(),112);assert.equal(await dialog.locator('h3').innerText(),frozen.plan.name);
  const codes=await table.locator('tbody tr').evaluateAll(rows=>rows.map(r=>[...r.querySelectorAll('small')].map(cell=>cell.innerText)));
  assert.deepEqual(codes,options.map(o=>[o.schoolCode,o.majorCode]));
  const reviews=frozen.review?.issues??[];
  if(reviews.length){
    await dialog.getByRole('button',{name:'展开明细'}).click();
    assert.equal(await dialog.locator('.checklist-review:not(.checklist-appendix) li p').count(),reviews.length);
    await dialog.getByRole('button',{name:'收起明细'}).click();
  }
  // A save in a second tab must not change the version already open in the dialog.
  await api(planPath,'PUT',{version:v,name:'另一会话修改',items:options.slice(0,3).map(o=>({id:o.id,lockedContent:false,lockedPosition:false}))});
  const jsonLink=dialog.getByRole('link',{name:'下载第 '+v+' 版 JSON'});
  const [jsonFile]=await Promise.all([page.waitForEvent('download'),jsonLink.click()]);
  const exact=JSON.parse(await readFile(await jsonFile.path(),'utf8'));assert.deepEqual(exact,frozen);
  const xlsx=dialog.getByRole('link',{name:'下载 Excel 核对表'}),xlsxUrl=new URL(await xlsx.getAttribute('href'),base).href;
  await page.route(xlsxUrl,route=>route.fulfill({status:503,json:{error:{message:'临时导出故障'}}}),{times:1});
  await xlsx.click();await dialog.getByRole('alert').getByText(/临时导出故障/).waitFor();
  const [excel]=await Promise.all([page.waitForEvent('download'),xlsx.click()]);
  const contents=await readFile(await excel.path());assert.equal(contents.subarray(0,2).toString(),'PK');
  for(const width of [1440,768,390]){
    await page.setViewportSize({width,height:950});await page.evaluate(()=>document.fonts.ready);
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await artifact('export-'+width+'.png',await page.screenshot());
  }
  await page.setViewportSize({width:1440,height:950});
  async function printAndCheck(expected,name){
    await page.emulateMedia({media:'print'});
    assert.equal(await page.locator('#root').isVisible(),false);assert.equal(await xlsx.isVisible(),false);
    const pdf=await page.pdf({preferCSSPageSize:true,format:'A4'});
    const pages=(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length;
    assert.ok(pages>=2&&pages<30,'unexpected print pagination '+pages);await artifact(name,pdf);
    assert.equal(await dialog.locator('.checklist-appendix').isVisible(),expected.length>0);
    const printed=await dialog.locator('.checklist-appendix li p').allInnerTexts();
    assert.equal(printed.length,expected.length);
    for(const issue of expected)assert.ok(printed.some(line=>line.endsWith(issue.message)));
    await page.emulateMedia({media:'screen'});return pages;
  }
  const required=reviews.filter(issue=>issue.severity!=='PREFERENCE');
  const printOption=dialog.getByLabel('打印时附上偏好提示');
  assert.equal(await printOption.isChecked(),false);
  const pages=await printAndCheck(required,'核对表.pdf');
  await printOption.check();
  const fullPages=await printAndCheck(reviews,'核对表-含偏好提示.pdf');
  assert.ok(fullPages>=pages);
  await dialog.getByRole('button',{name:'查看保存版本'}).click();
  await dialog.getByRole('button',{name:'查看第 1 版'}).click();await dialog.getByText('此版本尚未添加志愿。').waitFor();
  await dialog.getByRole('button',{name:'查看保存版本'}).click();
  const historicalUrl=base+'/api'+planPath+'/versions/'+v;
  const prefs=reviews.filter(issue=>issue.severity==='PREFERENCE');
  const preferencesOnly={...frozen,review:{...frozen.review,issues:prefs,counts:{PREFERENCE:new Set(prefs.map(x=>x.position)).size}}};
  await page.route(historicalUrl,r=>r.fulfill({json:{data:preferencesOnly}}),{times:1});
  await dialog.getByRole('button',{name:'查看第 '+v+' 版'}).click();await printOption.waitFor();assert.equal(await printOption.isChecked(),false);
  await page.emulateMedia({media:'print'});assert.equal(await dialog.locator('.checklist-appendix').count(),0);
  assert.ok((await dialog.locator('.checklist-print-summary').innerText()).includes('另有 '+prefs.length+' 条偏好提示'));
  await page.emulateMedia({media:'screen'});await dialog.getByRole('button',{name:'查看保存版本'}).click();
  const legacy={...frozen};delete legacy.review;
  await page.route(historicalUrl,r=>r.fulfill({json:{data:legacy}}),{times:1});
  await page.route(historicalUrl,r=>r.fulfill({status:503,json:{error:{message:'读取失败'}}}),{times:1});
  await dialog.getByRole('button',{name:'查看第 '+v+' 版'}).click();await dialog.getByRole('button',{name:'重新载入'}).click();
  await dialog.getByText('该版本保存时未记录核对结果。').waitFor();
  await page.keyboard.press('Escape');assert.equal(await name.inputValue(),'尚未保存的修改');
  console.log(JSON.stringify({rows:112,pages,fullPages,requiredIssues:required.length,allReviews:reviews.length,frozenVersion:v,codesPreserved:true,failedDownload:true,dirtyKept:true,widths:[1440,768,390],excel:true,legacyPreview:true}));
} finally{
  try{if(planPath){const latest=await api(planPath);await api(planPath+'?version='+latest.version,'DELETE');}}finally{await browser.close();}
}

