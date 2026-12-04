import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const baseURL=process.env.BASE_URL||'http://127.0.0.1:8081';
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||undefined});
const page=await browser.newPage({baseURL,viewport:{width:1440,height:900},reducedMotion:'reduce'});
const failures=[];
page.on('pageerror',e=>failures.push(e.message));
const path='/api/explore/majors';
function params(filter){
  const q=new URLSearchParams();
  for(const [key,value] of Object.entries(filter)){
    for(const v of Array.isArray(value)?value:[value])q.append(key,v);
  }
  return q;
}
async function find(filter){
  const response=await page.request.get(path+'?'+params(filter));
  assert.equal(response.status(),200);
  return (await response.json()).data;
}
async function every(filter){
  const first=await find(filter);
  const all=[...first.items];
  for(let i=2;i<=Math.ceil(first.total/first.size);i++)all.push(...(await find({...filter,page:i})).items);
  assert.equal(new Set(all.map(r=>r.id)).size,first.total);
  return all;
}
async function show(data){
  await page.waitForFunction(ids=>{
    const actual=[...document.querySelectorAll('.mf-row')].map(row=>row.dataset.optionId);
    return JSON.stringify(ids)===JSON.stringify(actual);
  },data.items.map(r=>String(r.id)));
}
const title=r=>r.major.split(/[（(]/)[0];
try{
  const initial=await find({});
  assert.ok(initial.total>1000);
  const page2=await find({page:2});
  assert.equal(new Set([...initial.items,...page2.items].map(r=>r.id)).size,initial.size*2);
  const filter={subject:'物理类',term:['软件工程','信息安全'],province:['北京','天津']};
  const budget={...filter,minFee:4000,maxFee:8000};
  const beforeFee=await every(filter);
  const wanted=beforeFee.filter(r=>/^\d+(?:\.\d+)?$/.test(r.tuition)&&+r.tuition>=4000&&+r.tuition<=8000);
  assert.ok(wanted.length>=2&&new Set(wanted.map(r=>r.schoolCode)).size>=2);
  assert.deepEqual((await every(budget)).map(r=>r.id),wanted.map(r=>r.id));
  const combined={...budget,second:['化学','生物']};
  const matches=await every(combined);
  assert.ok(matches.length>=2);
  assert.ok(matches.every(r=>filter.term.some(term=>title(r).includes(term))&&filter.province.includes(r.province)&&r.subject==='物理类'&&Array.isArray(r.history)));
  const withNotes=await find({term:'软件工程',notes:true,province:'北京'});
  const titleOnly=await find({term:'软件工程',province:'北京'});
  assert.ok(withNotes.total>=titleOnly.total);
  for(const bad of [{second:'化学',subject:'物理类'},{minFee:8000,maxFee:6000},{page:0}]){
    assert.equal((await page.request.get(path+'?'+params(bad))).status(),422);
  }
  await page.goto('/');
  await page.getByRole('button',{name:'院校专业',exact:true}).click();
  await page.getByRole('button',{name:'按专业查',exact:true}).click();
  await show(initial);
  await page.getByRole('button',{name:'下一页专业'}).click();
  await show(page2);
  await page.getByRole('textbox',{name:'跨校专业关键词'}).fill('软件工程、信息安全');
  await page.locator('.mf-region summary').click();
  for(const province of filter.province)await page.locator('.mf-region').getByRole('button',{name:province,exact:true}).click();
  await page.locator('.mf-region summary').click();
  await page.getByLabel('跨校首选科目').selectOption('物理类');
  await page.getByRole('button',{name:'化学',exact:true}).click();
  await page.getByText('再选择一门再选科目',{exact:false}).waitFor();
  await page.getByRole('button',{name:'生物',exact:true}).click();
  await page.getByLabel('最低年学费').fill('4000');
  await page.getByLabel('最高年学费').fill('8000');
  const expected=await find(combined);
  await show(expected);
  const rows=page.locator('.mf-row');
  await rows.first().locator('h2 button').click();
  await page.getByRole('dialog').getByRole('heading',{name:'专业与历史录取'}).waitFor();
  await page.getByRole('button',{name:'返回专业列表'}).click();
  await rows.first().getByRole('button',{name:'对比',exact:true}).click();
  await rows.nth(1).getByRole('button',{name:'对比',exact:true}).click();
  await page.getByRole('button',{name:'并排比较'}).click();
  await page.getByRole('region',{name:'招生选项并排对照'}).waitFor();
  await page.keyboard.press('Escape');
  await page.getByLabel('最高年学费').fill('1000');
  await page.getByText('最低学费应小于或等于最高学费。').waitFor();
  await page.getByLabel('最高年学费').fill('8000');
  await page.getByLabel('跨校专业关键词').fill('不存在的测试专业名称');
  await page.getByRole('heading',{name:'没找到符合条件的专业'}).waitFor();
  await page.getByRole('button',{name:'清除专业筛选'}).click();
  await show(initial);
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.getByRole('button',{name:'按院校查',exact:true}).click();
  await page.getByLabel('搜索学校',{exact:true}).waitFor();
  assert.deepEqual(failures,[]);
  console.log('跨校专业检索通过',JSON.stringify({options:initial.total,matchCount:matches.length,withNotes:withNotes.total,titleOnly:titleOnly.total}));
}finally{await browser.close();}
