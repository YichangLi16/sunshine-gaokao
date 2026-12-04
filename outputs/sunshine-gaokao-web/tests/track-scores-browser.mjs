import assert from 'node:assert/strict';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const baseURL=process.env.BASE_URL||'http://127.0.0.1:8081';
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||undefined});
const page=await browser.newPage({baseURL,viewport:{width:1366,height:900},reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
async function query(track,subject,score,status=200){
  const res=await page.request.get('/api/explore/track-scores',{params:{track,subject,score}});
  assert.equal(res.status(),status);
  return (await res.json()).data;
}
try{
  // Independently transcribed from the four 2026 Liaoning culture-score tables.
  for(const [track,subject,score,low,high] of [
    ['art','历史类',500,973,991],['art','物理类',500,141,143],
    ['sport','物理类',500,49,52],['sport','物理类',150,3624,3625],
    ['art','历史类',150,11454,11455]
  ]){
    const r=await query(track,subject,score);
    assert.equal(r.status,'MATCH');
    assert.deepEqual([r.rankLow,r.rankHigh,r.count,r.cumulative],[low,high,high-low+1,high]);
    assert.equal(new URL(r.sourceUrl).hostname,'www.lnzsks.com');
  }
  for(const [track,subject,score,status] of [
    ['sport','历史类',500,'NO_SAME_SCORE'],['art','物理类',150,'OUTSIDE_RANGE'],
    ['sport','历史类',750,'OUTSIDE_RANGE']
  ]){
    const r=await query(track,subject,score);
    assert.equal(r.status,status);assert.ok(!('rankLow'in r));
  }
  for(const args of [['early','物理类',500],['sport','不限',500],['art','历史类',751],['art','物理类',300.5]]){
    await query(...args,422);
  }
  await page.goto('/');
  await page.getByRole('button',{name:'院校专业',exact:true}).click();
  await page.getByRole('button',{name:'专项与征集',exact:true}).click();
  await page.getByRole('group',{name:'填报场景'}).getByRole('button',{name:'艺术类',exact:true}).click();
  const field=page.getByLabel('文化课含政策加分成绩',{exact:true});
  const submit=page.getByRole('button',{name:'查询文化分位次',exact:true});
  await page.getByLabel('文化分查询科类',{exact:true}).selectOption('历史类');
  await field.fill('500');await submit.click();
  await page.getByText('973–991',{exact:false}).waitFor();
  await page.getByRole('link',{name:'成绩统计表原文'}).waitFor();
  await page.getByText('平行志愿综合分测算',{exact:true}).click();
  await page.getByLabel('综合分专业方向').selectOption('directing');
  assert.equal(await page.getByLabel('综合分科类').inputValue(),'历史类');
  assert.equal(await page.getByLabel('测算文化分').inputValue(),'500');
  await page.getByLabel('测算文化分').fill('333');
  await page.getByLabel('测算专业分').fill('180.7');
  const calculate=page.getByRole('button',{name:'计算综合分',exact:true});
  await calculate.click();
  await page.getByText('49.2',{exact:true}).waitFor();
  await page.getByLabel('测算文化分').fill('330');
  await calculate.click();
  await page.getByText('未达到本批次省级分数要求',{exact:true}).waitFor();
  assert.equal(await page.locator('.track-calc-result b').count(),0);
  await page.getByRole('group',{name:'填报场景'}).getByRole('button',{name:'体育类',exact:true}).click();
  assert.equal(await field.inputValue(),'');
  await field.fill('500');await submit.click();
  await page.getByText('49–52',{exact:false}).waitFor();
  await page.getByText('平行志愿综合分测算',{exact:true}).click();
  await page.getByLabel('测算文化分').fill('450');await page.getByLabel('测算专业分').fill('44.5');
  await calculate.click();await page.getByText('104.5',{exact:true}).waitFor();
  await page.getByLabel('综合分批次').selectOption('vocational');
  await calculate.click();await page.getByText('134.5',{exact:true}).waitFor();
  await page.getByLabel('文化分查询科类',{exact:true}).selectOption('历史类');
  await submit.click();
  await page.getByText('统计表内没有这个分数的同分考生记录。',{exact:false}).waitFor();
  await field.fill('751');await submit.click();
  await page.getByText('请填写 0–750 之间的整数分数。',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log('专项文化分查询通过：四份原表、同分、缺分、表外、校验、切换科类与入口。');
}finally{await browser.close();}
