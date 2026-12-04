import assert from 'node:assert/strict';
import fs from 'node:fs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const baseURL=process.env.BASE_URL||'http://127.0.0.1:8081';
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||undefined});
const page=await browser.newPage({baseURL,viewport:{width:1440,height:960},reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
async function track(params){
  const response=await page.request.get('/api/explore/tracks',{params});
  assert.equal(response.status(),200);
  return (await response.json()).data;
}
try {
  const all=await track({track:'collection'});
  assert.equal(all.notices.length,10);
  const counts=await Promise.all(all.notices.map(n=>track({track:'collection',bulletin:n.id})));
  assert.equal(counts.reduce((n,r)=>n+r.total,0),2942);
  const art=await track({track:'art',phase:'collection',q:'河北科技大学',bulletin:'IMS_20260719_46223_Yg2s6oil7U'});
  assert.ok(art.items.some(r=>r.schoolCode==='0082' && r.majorCode==='TC' && r.major==='录音艺术(中外合作办学)' && r.subject==='历史类' && r.count===1));
  assert.equal((await page.request.get('/api/explore/tracks',{params:{track:'sport',phase:'collection',bulletin:art.noticeId}})).status(),422);
  const literalPercent=await track({track:'early',q:'%'});
  assert.ok(literalPercent.items.every(row=>(row.school+row.major).includes('%')));
  assert.equal((await track({track:'early',q:'北京航空航天大学'})).items[0].batch,'普通类本科提前批A段');
  await page.goto('/');
  await page.getByRole('button',{name:'院校专业',exact:true}).click();
  await page.getByRole('button',{name:'专项与征集',exact:true}).click();
  await page.getByText('共 1,041 条',{exact:true}).waitFor();
  await page.getByText('查看各批次志愿数量与兼报限制',{exact:true}).click();
  const selector=page.getByLabel('添加填报批次');
  await selector.selectOption('earlyB0');await selector.selectOption('art0');
  await page.getByText('以下组合不能兼报').waitFor();
  await page.getByRole('button',{name:'移除艺术类本科批',exact:true}).click();
  await selector.selectOption('art1');
  await page.getByText('当前组合未触发',{exact:false}).waitFor();
  await page.getByText('查看各批次志愿数量与兼报限制',{exact:true}).click();
  await page.getByRole('button',{name:'征集志愿',exact:true}).click();
  await page.getByLabel('公告日期与批次').selectOption('IMS_20260719_46223_Yg2s6oil7U');
  await page.getByPlaceholder('输入院校或专业名称').fill('河北科技大学');
  await page.getByRole('cell').filter({hasText:'录音艺术'}).first().waitFor();
  await page.getByRole('cell').filter({hasText:'录音艺术'}).first().getByText('专业备注').click();
  assert.match(await page.locator('.track-table details[open] p').first().innerText(),/流行吉他/);
  await page.getByPlaceholder('输入院校或专业名称').fill('');
  await page.getByRole('button',{name:'下一页',exact:true}).click();
  await page.getByText(/第 2 \/ /).first().waitFor();
  const directory=process.env.TRACK_SCREENSHOTS;
  if(directory)fs.mkdirSync(directory,{recursive:true});
  for(const width of [1440,810,390]){
    await page.setViewportSize({width,height:920});
    await page.locator('.track-directory').scrollIntoViewIfNeeded();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if(directory)await page.screenshot({path:directory+'/track-'+width+'.png'});
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: 10 independent bulletins, 2942 dated rows, source PDF fields, exact phase, batch conflict/removal, search, paging and three widths.');
}finally{await browser.close();}
