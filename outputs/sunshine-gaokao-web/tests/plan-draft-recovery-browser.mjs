// Real browser and production frontend. All API responses and accounts are synthetic.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath, pathToFileURL} from 'node:url';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=fileURLToPath(new URL('../frontend/',import.meta.url));
const requireFrontend=createRequire(new URL('../frontend/package.json',import.meta.url));
const {preview}=await import(pathToFileURL(requireFrontend.resolve('vite')).href);
const server=await preview({root,configFile:false,logLevel:'error',preview:{host:'127.0.0.1',port:0}});
const origin='http://127.0.0.1:'+server.httpServer.address().port;
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.EDGE_PATH||undefined});
  const ctx=await browser.newContext({reducedMotion:'reduce',serviceWorkers:'block'});
  const page=await ctx.newPage();
  page.setDefaultTimeout(8000);
  const pageErrors=[];
  page.on('pageerror',err=>pageErrors.push(err.message));
  const alice={id:41,username:'student_a',role:'STUDENT'};
  const bob={id:42,username:'student_b',role:'STUDENT'};
  const planId='1b7d7cf6-3ca9-41ae-9d25-f03d3ed21440';
  const items=[101,102].map((id,i)=>({id,school:'示例院校'+(i+1),major:'示例专业'+(i+1),majorCode:'0'+i,subject:'物理类',batch:'本科批',lockedContent:false,lockedPosition:false}));
  let cloud={id:planId,year:2026,name:'联测初稿',version:3,context:{subject:'物理类'},items};
  let active=alice,writes=0;
  await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==origin)return route.abort();
    if(!url.pathname.startsWith('/api/'))return route.continue();
    const path=url.pathname.slice(4);
    const send=data=>route.fulfill({json:{data}});
    const reject=(status,code)=>route.fulfill({status,json:{error:{code,message:'测试服务 '+code}}});
    if(path==='/auth/session')return send({user:active,csrfToken:'fixture'});
    if(path==='/auth/logout'){active=null;return send({});}
    if(path==='/auth/login'){
      active=req.postDataJSON().username===bob.username?bob:alice;
      return send({user:active,csrfToken:'fixture'});
    }
    if(path==='/explore/schools')return send({items:[],total:0});
    if(!active)return reject(401,'SESSION_EXPIRED');
    if(path==='/me/profile')return send(null);
    if(path==='/me/plans')return send(active===alice?[{...cloud,itemCount:cloud.items.length}]:[]);
    if(path==='/me/favorites')return send({items:[],searches:[]});
    if(active===alice && path==='/me/plans/'+planId){
      if(req.method()==='GET')return send(cloud);
      if(req.method()==='PUT'){
        const input=req.postDataJSON();
        if(input.version!==cloud.version)return reject(409,'VERSION_CONFLICT');
        cloud={...cloud,name:input.name,version:cloud.version+1,items:input.items.map(row=>({...items.find(x=>x.id===row.id),...row}))};
        writes++;return send(cloud);
      }
    }
    if(active===alice && path.endsWith('/data-changes'))return send({items:[]});
    return reject(404,'NOT_FOUND');
  });
  const button=(name)=>page.getByRole('button',{name,exact:true});
  const field=()=>page.getByLabel('方案名称',{exact:true});
  async function open(){await button('我的方案').click();await page.locator('.saved-plan').filter({hasText:cloud.name}).click();}
  async function login(account){
    const form=page.getByRole('dialog',{name:'登录账号'});
    await form.getByLabel('账号',{exact:true}).fill(account.username);
    await form.getByLabel('密码',{exact:true}).fill('only-a-synthetic-password');
    await form.getByRole('button',{name:'登录',exact:true}).click();
    await form.waitFor({state:'hidden'});
  }

  await page.goto(origin);
  await open();
  await field().fill('我调整过的方案');
  await page.getByLabel('上移第2项').click();
  await page.getByLabel('第1项锁定方式').selectOption('position');
  await page.reload();await open();
  await page.getByRole('heading',{name:'发现未保存的草稿'}).waitFor();
  await button('恢复草稿').click();
  assert.equal(await field().inputValue(),'我调整过的方案');
  assert.equal(await page.locator('.product-plan-row').first().getAttribute('id'),'plan-option-102');
  assert.equal(await page.getByLabel('第1项锁定方式').inputValue(),'position');
  assert.equal(writes,0,'a restore must never save to the server by itself');
  const saved=page.waitForResponse(r=>r.url().endsWith('/'+planId)&&r.request().method()==='PUT');
  await button('保存方案').click();await saved;
  assert.equal(writes,1);
  assert.deepEqual(cloud.items.map(x=>[x.id,x.lockedPosition]),[[102,true],[101,false]]);
  await page.reload();await open();await field().waitFor();
  assert.equal(await field().inputValue(),'我调整过的方案');
  assert.equal(await button('恢复草稿').count(),0);
  console.log('PASS refresh, explicit recovery, order and locks, clean snapshot after saving');

  await field().fill('未同步的甲方案');
  cloud={...cloud,version:cloud.version+1,name:'另一台设备的版本'};
  await button('保存方案').click();
  await page.getByRole('heading',{name:'云端已有更新'}).waitFor();
  assert.equal(writes,1);
  assert.equal(await button('恢复草稿').count(),0);
  const download=page.waitForEvent('download');
  await button('下载本地顺序留底').click();
  const copy=await download;
  assert.match(await readFile(await copy.path(),'utf8'),/未同步的甲方案/);
  await button('丢弃草稿').click();await button('确认丢弃').click();
  assert.equal(await field().inputValue(),'另一台设备的版本');
  console.log('PASS concurrent edit keeps the cloud version and offers a local copy');

  await field().fill('仅甲可见的草稿');
  active=null;
  await button('保存方案').click();
  await page.getByRole('dialog',{name:'登录账号'}).waitFor();
  assert.equal(await field().count(),0);
  assert.doesNotMatch(await page.locator('body').innerText(),/仅甲可见的草稿|另一台设备的版本/);
  await login(bob);await button('我的方案').click();
  assert.equal(await page.locator('.saved-plan').count(),0);
  assert.doesNotMatch(await page.locator('body').innerText(),/仅甲可见的草稿/);
  await button('退出登录').click();await button('退出并清除草稿').click();await button('登录 / 注册').click();
  await login(alice);await open();await button('恢复草稿').click();
  assert.equal(await field().inputValue(),'仅甲可见的草稿');
  const other=await ctx.newPage();
  other.setDefaultTimeout(8000);
  await other.goto(origin);
  await other.getByRole('button',{name:'我的方案',exact:true}).click();
  await other.locator('.saved-plan').filter({hasText:cloud.name}).click();
  await other.getByLabel('方案名称',{exact:true}).fill('第二个标签页的草稿');
  await button('退出登录').click();await button('退出并清除草稿').click();
  await other.getByRole('button',{name:'登录 / 注册',exact:true}).waitFor();
  assert.equal(await other.getByLabel('方案名称',{exact:true}).count(),0);
  await button('登录 / 注册').click();await login(alice);await open();
  assert.equal(await field().inputValue(),'另一台设备的版本');
  assert.equal(await button('恢复草稿').count(),0);
  await other.reload();
  await other.getByRole('button',{name:'我的方案',exact:true}).click();
  await other.locator('.saved-plan').filter({hasText:cloud.name}).click();
  assert.equal(await other.getByLabel('方案名称',{exact:true}).inputValue(),'另一台设备的版本');
  assert.deepEqual(pageErrors,[]);
  console.log('PASS expiry, account isolation, same-owner recovery, explicit sign-out across two tabs');
} finally {
  await browser?.close();
  await server.close();
}
