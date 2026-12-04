import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {extname,resolve} from 'node:path';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const url=process.env.BASE_URL||'http://127.0.0.1:8081';
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||undefined});
const page=await browser.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));

// Optionally test a separate front-end build against the same running Java API.
if(process.env.FRONTEND_DIST){
  const dist=resolve(process.env.FRONTEND_DIST);
  await page.route(url+'/**',async route=>{
    const pathname=new URL(route.request().url()).pathname;
    if(pathname!=='/'&&!pathname.startsWith('/assets/'))return route.continue();
    const file=pathname==='/'?'index.html':pathname.slice(1);
    const type={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'}[extname(file)];
    if(!type)return route.continue();
    return route.fulfill({body:await readFile(resolve(dist,file)),contentType:type});
  });
}
async function openSchool(name){
  await page.getByRole('textbox',{name:'搜索学校'}).fill(name);
  await page.locator('.university-open').filter({has:page.getByRole('heading',{name,exact:true})}).click();
  await page.locator('.major-row').first().waitFor();
}
try {
  await page.goto(url);
  const home=()=>page.getByRole('navigation',{name:'主导航'}).getByRole('button',{name:'我的空间'}).click();
  for(const [index,school] of ['大连医科大学','渤海大学','沈阳航空航天大学'].entries()){
    for(let turn=0;turn<index;turn++)await page.getByRole('button',{name:'下一张校园照片'}).click();
    const link=page.getByRole('button',{name:'查看'+school+'招生专业',exact:true});
    await link.click();
    await page.locator('.atlas-school-info').getByRole('heading',{name:school,exact:true}).waitFor();
    await page.locator('.major-row').first().waitFor();
    await page.getByRole('button',{name:'返回院校列表'}).click();
    assert.equal(await page.getByLabel('搜索学校').inputValue(),school);
    await home();
  }
  const shortcut=page.locator('.student-school-list button').first();
  const quickName=await shortcut.locator('strong').innerText();
  await shortcut.click();
  await page.locator('.atlas-school-info').getByRole('heading',{name:quickName,exact:true}).waitFor();
  await home();
  await page.getByRole('searchbox',{name:'首页院校搜索'}).fill('上海大学');
  await page.getByRole('button',{name:'搜索院校',exact:true}).click();
  await page.locator('.university-open').first().waitFor();
  assert.equal(await page.locator('.atlas-school-info').count(),0);
  await openSchool('上海大学');
  await page.locator('.major-row .mc-toggle').first().click();
  assert.equal(await page.getByRole('button',{name:'再选一个专业'}).isDisabled(),true);
  await page.getByRole('button',{name:'返回院校列表'}).click();
  await openSchool('辽宁大学');
  await page.locator('.major-row .mc-toggle').nth(0).click();
  await page.locator('.major-row .mc-toggle').nth(1).click();
  assert.equal(await page.locator('.major-row .mc-toggle').nth(2).isDisabled(),true);
  await page.getByRole('navigation',{name:'主导航'}).getByRole('button',{name:'我的空间'}).click();
  await page.getByRole('navigation',{name:'主导航'}).getByRole('button',{name:'院校专业'}).click();
  await page.locator('.mc-tray li').nth(2).waitFor();
  await page.getByRole('button',{name:'并排比较'}).click();
  const comparison=page.getByRole('dialog',{name:'专业对比'});
  assert.equal(await comparison.locator('thead th').count(),4);
  const headings=await comparison.locator('.mc-column-meta').allTextContents();
  assert.ok(headings.every(h=>h.includes('2026')));
  assert.ok(headings.some(h=>h.includes('历史类'))&&headings.some(h=>h.includes('物理类')));
  assert.match(await comparison.locator('tbody tr').filter({hasText:'专业分流'}).innerText(),/第一学年/);
  const rows=await comparison.locator('tbody tr').count();
  await comparison.getByLabel('只看不同项').check();
  assert.ok(await comparison.locator('tbody tr').count()<rows);
  await comparison.getByRole('button',{name:'查看选项原文'}).first().click();
  const detail=page.getByRole('dialog',{name:'专业与历史录取'});
  assert.equal(await detail.locator('.mc-original').evaluate(el=>el.open),true);
  assert.match(await detail.locator('.mc-original').innerText(),/按类招生/);
  assert.equal(await detail.getByRole('link',{name:'招生章程'}).count(),1);
  assert.ok(await detail.getByRole('img',{name:/专业历史录取位次/}).count());
  await detail.getByRole('button',{name:'返回专业对比'}).click();
  await comparison.waitFor();
  assert.equal(await comparison.getByLabel('只看不同项').isChecked(),true);
  await comparison.getByLabel('只看不同项').uncheck();
  if(process.env.SCREENSHOT_DIR){
    await mkdir(process.env.SCREENSHOT_DIR,{recursive:true});
    await page.screenshot({path:resolve(process.env.SCREENSHOT_DIR,'major-comparison-desktop.png')});
  }
  await page.setViewportSize({width:390,height:844});
  const dimensions=await comparison.locator('.mc-table-scroll').evaluate(el=>[el.clientWidth,el.scrollWidth,document.documentElement.scrollWidth,window.innerWidth]);
  assert.ok(dimensions[1]>dimensions[0]);
  assert.ok(dimensions[2]<=dimensions[3]);
  if(process.env.SCREENSHOT_DIR)await page.screenshot({path:resolve(process.env.SCREENSHOT_DIR,'major-comparison-narrow.png')});
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:/移除对比/}).first().click();
  assert.equal(await page.locator('.mc-tray li').count(),2);
  assert.deepEqual(errors,[]);
  console.log('PASS real API, cross-school selection, cap, differences, original/charter/history, narrow layout, keyboard close and remove.');
} finally {
  await browser.close();
}
