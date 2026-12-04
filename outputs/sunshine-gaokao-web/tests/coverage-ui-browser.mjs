import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.BASE_URL||'http://127.0.0.1:8081';
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||undefined});
const page=await browser.newPage({viewport:{width:1440,height:950},reducedMotion:'reduce'});
page.setDefaultTimeout(7000);
const items=Array.from({length:6},(_,i)=>({id:i+1,position:i+1,school:'测试院校'+(i+1),major:i%2?'计算机科学与技术':'信息安全',riskLevel:i<3?'冲':'稳',lockedPosition:i===0,lockedContent:i===0}));
const plan={id:'plan-a',year:2026,name:'物理类 · 交互测试方案',version:3,itemCount:6,items,context:{subject:'物理类',batch:'本科批',category:'普通类'}};
const tested=[];
let mode='partial',names=[],copy;
await page.route('**/api/**',async route=>{
  const url=new URL(route.request().url()),api=url.pathname.slice(4);
  const payload=route.request().postDataJSON();
  const ok=data=>route.fulfill({json:{data}});
  if(api==='/auth/session')return ok({user:{username:'交互测试'},csrfToken:'test'});
  if(api==='/explore/schools')return ok({items:[],total:0});
  if(api==='/me/profile')return ok({year:2026,version:2,first:'物理',seconds:['化学','生物'],score:600});
  if(api==='/me/plans')return ok([plan]);
  if(api==='/me/plans/plan-a')return ok(plan);
  if(api==='/me/plans/plan-b'&&copy)return ok(copy);
  if(api.endsWith('/data-changes'))return ok({items:[]});
  if(api.endsWith('/coverage/preview')){
    assert.equal(payload.version,3);
    if(mode==='stale')return route.fulfill({status:409,json:{error:{code:'PLAN_CONFLICT',message:'方案已有新版本，请载入最新方案。'}}});
    if(mode==='noProfile')return route.fulfill({status:422,json:{error:{code:'PROFILE_REQUIRED',message:'请先填写成绩档案。'}}});
    const target=payload.targetSafe??3;
    if(mode==='enough')return ok({version:3,profileVersion:2,total:6,targetSafe:2,before:{冲:2,稳:2,保:2,未分档:0},after:{冲:2,稳:2,保:2,未分档:0},remaining:0,eligibleSafe:1,lockedNonSafe:0,changes:[],token:null,reasons:['已有足够保档。']});
    const changes=mode==='none'?[]:items.slice(1,1+Math.min(target,2)).map(i=>({position:i.position,from:i,to:{id:i.id+100,school:'候选院校'+i.id,major:'软件工程',riskLevel:'保',tuition:'5500',province:'辽宁',city:'沈阳',reason:'按当前选科和学费筛选，参考该专业最低投档位次。'}}));
    let comparison;
    if(payload.adjustment){
      assert.deepEqual(payload.adjustment,{dimension:'REGION',terms:['天津','河北']});
      comparison={...payload.adjustment,originalTerms:['北京'],baselineMatchedSafe:0,adjustedMatchedSafe:1,baselineAfterSafe:2,adjustedAfterSafe:2,
        newMatchedCount:1,newMatchedOptions:[{id:4,school:'试算院校',major:'信息安全',province:'天津',city:'天津'}],newSwapCount:1};
    }
    return ok({version:3,profileVersion:2,total:6,before:{冲:3,稳:3,保:0,未分档:0},after:{冲:3-changes.length,稳:3,保:changes.length,未分档:0},targetSafe:target,remaining:target-changes.length,eligibleSafe:mode==='none'?0:2,lockedNonSafe:1,changes,reasons:mode==='none'?['符合当前条件的保档专业均已列入方案。']:[],token:changes.length?'preview-token':null,originalPreferences:{REGION:['北京'],MAJOR:['计算机']},comparison});
  }
  if(api.endsWith('/coverage/save')){
    assert.equal(payload.token,'preview-token');
    names.push(payload.name);
    copy={...plan,id:'plan-b',name:payload.name,generation:{coverage:{sourceId:plan.id,sourceVersion:3,targetSafe:2,replaced:2,before:{保:0},after:{保:2}}}};
    return ok(copy);
  }
  return route.fulfill({status:404,json:{error:{message:'Unknown fixture endpoint '+api}}});
});
async function capture(filename){
  if(!process.env.GK_EVIDENCE_DIR)return;
  await mkdir(process.env.GK_EVIDENCE_DIR,{recursive:true});
  await page.screenshot({path:path.resolve(process.env.GK_EVIDENCE_DIR,filename+'.png')});
}
const dialog=page.getByRole('dialog',{name:'保档分析'});
const analyze=page.getByRole('button',{name:'分析保档'});
try{
  await page.goto(base);await page.getByRole('button',{name:'我的方案',exact:true}).click();
  await page.getByRole('button',{name:/物理类 · 交互测试方案/}).first().click();
  await page.getByLabel('方案名称',{exact:true}).fill('尚未保存');
  assert.ok(await analyze.isDisabled());
  await page.getByRole('button',{name:'载入最新版本'}).click();
  await analyze.click();await dialog.getByText(/距离目标还差 1 项/).waitFor();
  assert.equal(await dialog.locator('.coverage-differences ol>li').count(),2);
  await dialog.locator('summary').first().click();await dialog.getByText(/按当前选科和学费筛选/).first().waitFor();
  for(const [width,height] of [[1440,950],[768,980],[390,844]]){
    await page.setViewportSize({width,height});await page.evaluate(()=>document.fonts.ready);
    const rect=await dialog.boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=width+1&&rect.y>=0&&rect.y+rect.height<=height+1);
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await capture('coverage-fixture-'+width);
  }
  await dialog.getByRole('spinbutton').fill('2');
  assert.equal(await dialog.getByRole('button',{name:'另存补保方案'}).count(),0);
  await dialog.getByRole('button',{name:'重新试算'}).click();await dialog.getByText('调整后可达到目标保档数。',{exact:false}).waitFor();
  await dialog.getByLabel('偏好范围').selectOption('REGION');
  assert.ok(await dialog.getByRole('button',{name:'重新试算'}).isDisabled());
  await dialog.getByLabel('补充地区',{exact:true}).fill('天津、河北');
  assert.equal(await dialog.getByRole('button',{name:'另存补保方案'}).count(),0);
  await dialog.getByRole('button',{name:'重新试算'}).click();
  await dialog.getByRole('heading',{name:'补充地区后的变化'}).waitFor();
  await dialog.getByText('查看新增匹配的 1 项').click();await dialog.getByText('试算院校',{exact:true}).waitFor();
  await capture('coverage-preference-comparison');
  await dialog.getByLabel('新方案名称').fill('保档调整副本');
  await dialog.getByRole('button',{name:'另存补保方案'}).click();await dialog.waitFor({state:'hidden'});
  assert.deepEqual(names,['保档调整副本']);assert.equal(await page.getByLabel('方案名称',{exact:true}).inputValue(),plan.name);
  tested.push('dirty protection','partial preview','basis','desktop/tablet/narrow','recalculate','single-variable preference comparison','save copy');
  mode='none';await analyze.click();await dialog.getByText(/保档专业均已列入方案/).waitFor();
  assert.equal(await dialog.getByRole('button',{name:'另存补保方案'}).count(),0);
  await page.keyboard.press('Escape');
  mode='stale';await analyze.click();await dialog.getByRole('button',{name:'载入最新方案'}).click();await dialog.waitFor({state:'hidden'});
  mode='noProfile';await analyze.click();await dialog.getByRole('button',{name:'填写成绩档案'}).waitFor();await page.keyboard.press('Escape');
  mode='enough';await analyze.click();await dialog.getByText(/现有方案已达到目标保档数/).waitFor();
  assert.equal(await dialog.getByRole('button',{name:'另存补保方案'}).count(),0);await page.keyboard.press('Escape');
  await page.getByRole('button',{name:/保档调整副本/}).first().click();
  await page.getByRole('heading',{name:'补保方案记录'}).waitFor();assert.equal(await page.getByText(/旧版生成规则|已填满 112 项/).count(),0);
  console.log(JSON.stringify({passed:[...tested,'empty pool','stale version','missing profile','already covered','copy provenance']}));
} finally{await browser.close();}
