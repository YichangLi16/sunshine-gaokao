import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.BASE_URL || 'http://127.0.0.1:8081';
const browser = await chromium.launch({ executablePath: process.env.EDGE_PATH || undefined });
const evidence = process.env.GK_EVIDENCE_DIR;
if (evidence) await mkdir(evidence, { recursive: true });
const errors = [];
const resourceErrors = new Set();
const layout = [];
const navigation = page => page.getByRole('navigation', {name:'主导航'});
const schoolButton = (page, school) => page.locator('.university-open').filter({
  has:page.getByRole('heading', {name:school, exact:true})
});

function watch(page) {
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() !== 'error') return;
    const source = message.location().url || '';
    if (message.text().startsWith('Failed to load resource') && source && !source.startsWith(base)) {
      resourceErrors.add(new URL(source).host);
    } else {
      errors.push(message.text() + (source ? ' ' + new URL(source).pathname : ''));
    }
  });
}

async function checkLayout(page, width, name, searchLabel, photoSelector) {
  const geometry = await page.getByLabel(searchLabel, {exact:true}).boundingBox();
  assert.ok(geometry && geometry.y >= 0 && geometry.y + geometry.height < page.viewportSize().height, name+' search above fold');
  await page.waitForFunction(selector => {
    const img = document.querySelector(selector);
    return img?.complete && img.naturalWidth > 0;
  },photoSelector);
  await page.locator(photoSelector).first().evaluate(async img=>{
    await img.decode();
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  });
  const photo = await page.locator(photoSelector).first().boundingBox();
  assert.ok(photo.height > 0 && photo.y < page.viewportSize().height, name+' school photo above fold');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), name+' page overflow');
  layout.push({width,screen:name,searchTop:Math.round(geometry.y),photoTop:Math.round(photo.y)});
  if(evidence) await page.screenshot({path:path.join(evidence,name+'-'+width+'.png')});
}

async function visit(width, reducedMotion) {
  const page=await browser.newPage({baseURL:base,viewport:{width,height:width===390?844:900},reducedMotion});
  watch(page);
  try {
    await page.goto('/');
    const search=page.getByLabel('首页院校搜索',{exact:true});
    const homePhoto='.student-landscape img';
    await search.waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const wordmarkLines = await page.locator('.site-wordmark').evaluate(el=>{
      const text = document.createRange();
      text.selectNodeContents(el);
      return text.getClientRects().length;
    });
    assert.equal(wordmarkLines,1,'brand remains on one line');
    await checkLayout(page,width,'home','首页院校搜索',homePhoto);
    const hero = page.locator('.student-campus-hero');
    await hero.hover({position:{x:30,y:30}});
    const responsiveToPointer = await hero.evaluate(el => Boolean(el.style.getPropertyValue('--home-pan-x')));
    assert.equal(responsiveToPointer,reducedMotion==='no-preference','pointer motion respects OS preference');
    const initialPhoto=await page.locator(homePhoto).getAttribute('src');
    await page.getByRole('button',{name:'下一张校园照片'}).click();
    await page.waitForFunction(({selector,previous})=>{
      const img=document.querySelector(selector); return img?.complete && img.naturalWidth>0 && img.getAttribute('src')!==previous;
    },{selector:homePhoto,previous:initialPhoto});
    await page.getByRole('button',{name:'维护报考档案'}).click();
    const auth=page.getByRole('dialog');
    await auth.waitFor();
    await page.keyboard.press('Escape');
    await auth.waitFor({state:'hidden'});
    await search.fill('辽宁大学');
    await search.press('Enter');
    assert.equal(await page.getByLabel('搜索学校',{exact:true}).inputValue(),'辽宁大学');
    const chosen=schoolButton(page,'辽宁大学');
    await chosen.focus();
    await page.keyboard.press('Enter');
    const heading=page.getByRole('heading',{name:'辽宁大学',exact:true,level:1});
    await heading.waitFor();
    assert.ok(await heading.evaluate(el=>el===document.activeElement),'school heading takes keyboard focus');
    await page.locator('.major-row').first().waitFor();
    await page.getByRole('button',{name:'返回院校列表'}).click();
    await chosen.waitFor();
    await page.waitForFunction(()=>document.activeElement?.matches('.university-open'));
    assert.equal(await page.getByLabel('搜索学校',{exact:true}).inputValue(),'辽宁大学');
    await page.getByRole('button',{name:'清空',exact:true}).click();
    await page.locator('.university-open').nth(6).waitFor();
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    await checkLayout(page,width,'catalog','搜索学校','.atlas-card-media img');
    await page.getByRole('button',{name:'紧凑列表'}).click();
    assert.equal(await page.getByRole('button',{name:'紧凑列表'}).getAttribute('aria-pressed'),'true');
    const lateChoice=page.locator('.university-open').nth(6);
    await lateChoice.scrollIntoViewIfNeeded();await lateChoice.focus();
    const scroll=await page.evaluate(()=>window.scrollY);
    await lateChoice.press('Enter');await page.locator('.major-row').first().waitFor();
    await page.getByRole('button',{name:'返回院校列表'}).click();
    await page.waitForFunction(()=>document.activeElement?.matches('.university-open'));
    assert.ok(await lateChoice.evaluate(el=>el===document.activeElement),'same row focused');
    assert.ok(Math.abs(await page.evaluate(()=>window.scrollY)-scroll)<=2,'list scroll restored');
  } finally {await page.close();}
}

async function localHeroPhotos() {
  const page=await browser.newPage({baseURL:base,reducedMotion:'reduce'});
  try {
    await page.route('**/*',route=>{
      const source = new URL(route.request().url());
      if (route.request().resourceType()==='image' && (source.origin!==new URL(base).origin || source.pathname==='/api/campus-image')) return route.abort();
      return route.continue();
    });
    await page.goto('/');
    const sources=new Set();
    for(let index=0; index<3; index++) {
      const link = page.getByRole('button',{name:/^查看.+招生专业$/});
      await link.waitFor();
      const school = await link.getAttribute('aria-label');
      await page.waitForFunction(()=>{
        const img=document.querySelector('.student-landscape img');
        return img?.complete && img.naturalWidth>0;
      });
      const src=await page.locator('.student-landscape img').getAttribute('src');
      assert.ok(src.startsWith('/campus/'),school+' local campus image');
      sources.add(src);
      await page.getByRole('button',{name:'下一张校园照片'}).click();
    }
    assert.equal(sources.size,3);
  } finally { await page.close(); }
}

async function recoverCatalog() {
  const page=await browser.newPage({baseURL:base,reducedMotion:'reduce'});
  try {
    await page.goto('/');
    await page.getByRole('button',{name:'院校专业',exact:true}).click();
    const search=page.getByLabel('搜索学校',{exact:true});
    const firstSchool=page.locator('.university-open').first();
    await firstSchool.waitFor();
    await search.fill('没有这所大学_零结果测试');
    await page.getByRole('heading',{name:'没有找到匹配的学校'}).waitFor();
    await page.getByRole('button',{name:'清除筛选'}).click();
    await firstSchool.waitFor();
    assert.equal(await search.inputValue(),'');
    await page.route('**/api/explore/schools?*',route=>route.fulfill({
      status:503,contentType:'application/json',body:JSON.stringify({error:{message:'暂时无法连接'}})
    }),{times:1});
    await search.fill('辽宁大学');
    await page.getByRole('heading',{name:'暂时没能读取资料'}).waitFor();
    await page.getByRole('button',{name:'重新载入'}).click();
    await schoolButton(page,'辽宁大学').waitFor();
    assert.equal(await search.inputValue(),'辽宁大学');
  } finally { await page.close(); }
}

async function member() {
  const page=await browser.newPage({baseURL:base,reducedMotion:'reduce'});
  watch(page);
  let csrf='',plan;
  async function api(route,method='GET',data){
    const res=await page.request.fetch('/api'+route,{method,data,headers:{Origin:base,'X-CSRF-Token':csrf}});
    const body=await res.json();assert.equal(res.status(),200,route+' '+(body.error?.message||''));
    if(body.data?.csrfToken)csrf=body.data.csrfToken;
    return body.data;
  }
  try{
    await api('/auth/session');
    await api('/auth/register','POST',{username:'visual_'+randomUUID().slice(0,8),password:randomUUID()});
    await api('/me/profile','PUT',{year:2026,version:0,displayName:'校园测试',score:600,rank:null,rankSource:'本人提供',first:'物理',seconds:['化学','生物'],majors:'',budget:null});
    plan=await api('/me/plans','POST',{year:2026,subject:'物理类',name:'志愿工作台回归'});
    await page.goto('/');
    await page.getByRole('button',{name:'继续编辑'}).waitFor();
    assert.match(await page.locator('main').innerText(),/600/);
    await page.getByRole('button',{name:'维护报考档案'}).click();
    assert.equal(await page.getByLabel('考生称呼',{exact:true}).inputValue(),'校园测试');
    await navigation(page).getByRole('button',{name:'我的空间'}).click();
    await page.getByRole('button',{name:'继续编辑'}).click();
    assert.equal(await page.getByLabel('方案名称',{exact:true}).inputValue(),plan.name);
  }finally{
    try{if(plan)await api('/me/plans/'+plan.id+'?version='+plan.version,'DELETE');}finally{await page.close();}
  }
}

try{
  await visit(1440,'no-preference');
  await visit(768,'reduce');
  await visit(390,'reduce');
  await localHeroPhotos();
  await recoverCatalog();
  await member();
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({layout,memberFlow:true,keyboardReturn:true,reducedMotion:true,localHeroPhotos:3,catalogRecovery:true,errors,thirdPartyResourceErrors:[...resourceErrors]}));
}finally{await browser.close();}
