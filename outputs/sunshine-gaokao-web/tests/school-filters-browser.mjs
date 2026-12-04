import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:8081';
const browser = await chromium.launch({executablePath:process.env.EDGE_PATH || undefined});
const page = await browser.newPage({baseURL, viewport:{width:1440,height:900}, reducedMotion:'reduce'});
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const province = page.getByLabel('院校所在省份', {exact:true});
const city = page.getByLabel('院校所在城市', {exact:true});
const ownership = page.getByLabel('办学性质', {exact:true});
const subject = page.getByLabel('招生科类', {exact:true});
const keyword = page.getByLabel('搜索学校', {exact:true});
const path = '/api/explore/schools';

async function schools(params) {
  const response = await page.request.get(path, {params});
  assert.equal(response.status(), 200);
  return (await response.json()).data;
}

async function resultsAfter(action, expected) {
  const keys = ['q','subject','province','city','ownership','page'];
  const response = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === path && keys.every(key => {
      const fallback = key === 'page' ? '1' : '';
      return (url.searchParams.get(key) || fallback) === String(expected[key] ?? fallback);
    });
  });
  await action();
  const result = await response;
  assert.equal(result.status(), 200);
  const data = (await result.json()).data;
  const codes = data.items.map(item => item.code);
  await page.waitForFunction(({codes,total}) => {
    const count = document.querySelector('.atlas-indexbar b');
    const rows = [...document.querySelectorAll('.university-open')].map(el => el.dataset.schoolCode);
    return count && Number(count.textContent.replaceAll(',','')) === total &&
      rows.length === codes.length && rows.every((code,index) => code === codes[index]);
  }, {codes,total:data.total});
  return data;
}

try {
  // A separate, unfiltered-by-location query supplies expected codes from all pages.
  const sample = {q:'大连',subject:'物理类'};
  const unfiltered = await schools(sample);
  const records = [...unfiltered.items];
  for(let number=2; number<=Math.ceil(unfiltered.total / unfiltered.size); number++) {
    records.push(...(await schools({...sample,page:number})).items);
  }
  const expected = records.filter(row => row.province==='辽宁' && row.city==='大连' && row.ownership==='民办');
  assert.ok(expected.some(school => !unfiltered.items.some(first => first.code===school.code)),
    'fixture includes matching schools outside the first page');
  const combined = {...sample,province:'辽宁',city:'大连',ownership:'民办'};
  const combinedData = await schools(combined);
  assert.equal(combinedData.total, expected.length);
  assert.deepEqual(combinedData.items.map(row => row.code).sort(),
    expected.slice(0,combinedData.size).map(row => row.code).sort());

  await page.goto('/');
  const all = await resultsAfter(() => page.getByRole('button',{name:'院校专业',exact:true}).click(), {});
  assert.ok(await city.isDisabled(),'selecting a province unlocks the local cities');
  const liaoning = await resultsAfter(() => province.selectOption('辽宁'), {province:'辽宁'});
  assert.ok(liaoning.total < all.total && liaoning.total > liaoning.size);
  assert.ok(liaoning.items.every(row => row.province==='辽宁'));
  await page.getByRole('button',{name:'紧凑列表'}).click();
  const second = await resultsAfter(() => page.getByRole('button',{name:'下一页'}).click(), {province:'辽宁',page:2});
  assert.ok(second.items.every(row => row.province==='辽宁'));
  const school = page.locator('.university-open').first();
  await school.click();
  await page.getByRole('heading',{name:second.items[0].school,level:1,exact:true}).waitFor();
  await page.getByRole('button',{name:'返回院校列表'}).click();
  await page.waitForFunction(() => document.activeElement?.matches('.university-open'));
  assert.equal(await province.inputValue(),'辽宁');
  assert.equal(await school.getAttribute('data-school-code'),second.items[0].code);
  assert.equal(await page.locator('.atlas-pages b').first().innerText(),'2');
  assert.equal(await page.getByRole('button',{name:'紧凑列表'}).getAttribute('aria-pressed'),'true');

  await resultsAfter(() => city.selectOption('大连'), {province:'辽宁',city:'大连'});
  assert.equal(await page.locator('.atlas-pages b').first().innerText(),'1');
  await resultsAfter(() => ownership.selectOption('民办'), {province:'辽宁',city:'大连',ownership:'民办'});
  await resultsAfter(() => subject.selectOption('物理类'), {...combined,q:''});
  const matched = await resultsAfter(() => keyword.fill('大连'), combined);
  assert.equal(matched.total,expected.length);
  assert.deepEqual(matched.items.map(row => row.code),combinedData.items.map(row => row.code));
  assert.ok(matched.items.some(row => row.school==='大连科技学院'));

  const evidence = process.env.GK_EVIDENCE_DIR;
  if(evidence) {
    await mkdir(evidence,{recursive:true});
    await page.getByRole('button',{name:'校园图录'}).click();
    await page.evaluate(() => window.scrollTo({top:0,behavior:'instant'}));
    await page.waitForFunction(() => [...document.querySelectorAll('.atlas-card-media')].slice(0,3)
      .every(card => card.querySelector('img')?.naturalWidth>0));
    await page.locator('.atlas-card-media img').nth(2).evaluate(img=>img.decode());
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.screenshot({path:join(evidence,'school-filters-desktop.png')});
  }
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth+1));
  if(evidence) await page.screenshot({path:join(evidence,'school-filters-narrow.png')});
  await resultsAfter(() => province.selectOption('北京'), {...combined,province:'北京',city:''});
  assert.equal(await city.inputValue(),'');
  assert.equal(await city.locator('option[value="大连"]').count(),0);
  await resultsAfter(() => keyword.fill('没有该校样本'), {...combined,province:'北京',city:'',q:'没有该校样本'});
  const empty = page.locator('.atlas-empty');
  await empty.waitFor();
  const reset = await resultsAfter(() => empty.getByRole('button').click(), {});
  for(const input of [province,city,ownership,subject,keyword]) assert.equal(await input.inputValue(),'');
  assert.equal(reset.total,all.total);

  // A failed lookup for filter choices must leave the school directory usable.
  await page.getByRole('navigation',{name:'主导航'}).getByRole('button',{name:'我的空间'}).click();
  await page.route('**/api/explore/schools/filters',route=>route.fulfill({
    status:503,json:{error:{message:'临时故障'}}
  }),{times:1});
  await resultsAfter(() => page.getByRole('button',{name:'院校专业',exact:true}).click(), {});
  assert.ok(await province.isDisabled());
  await resultsAfter(() => keyword.fill('大连'), {q:'大连'});
  await page.getByRole('group',{name:'院校筛选'}).getByRole('button',{name:'重试'}).click();
  await resultsAfter(() => province.selectOption('辽宁'), {q:'大连',province:'辽宁'});
  assert.equal(await keyword.inputValue(),'大连');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({all:all.total,liaoning:liaoning.total,dalianPrivate:matched.total,
    secondPageRestored:true,narrowReset:true,filterRetry:true}));
} finally {
  await browser.close();
}
