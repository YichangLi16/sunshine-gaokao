// Runs against the signed-out disposable emulator selected by emulator-driver.mjs.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {adb,find,tap,byText,lastText,edit} from './emulator-driver.mjs';
const {request}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base='http://127.0.0.1:8081';
const session=await request.newContext({baseURL:base});
let csrf='',source;
async function api(url,method='GET',data){
  const r=await session.fetch('/api'+url,{method,data,headers:{Origin:base,'X-CSRF-Token':csrf}});
  const payload=await r.json();assert.equal(r.status(),200,url+' '+(payload.error?.code||''));
  if(payload.data?.csrfToken)csrf=payload.data.csrfToken;
  return payload.data;
}
async function saveFile(format,label,version){
  await tap(format,byText(label));
  await tap('系统保存',nodes=>nodes.find(n=>n['resource-id']==='com.google.android.documentsui:id/button1'||
    n['resource-id']==='com.android.documentsui:id/button1'||/^(SAVE|Save|保存)$/.test(n.text)));
  const basename='辽宁志愿方案-'+source.id.slice(0,8)+'-第'+version+'版.'+format;
  // DocumentsUI creates the destination before returning the URI to the application.
  const deadline=Date.now()+12000;
  do {
    const found=adb('shell','find','/sdcard/Download','-name',basename).toString('utf8').trim();
    if(found){
      const contents=adb('exec-out','cat',found);
      if(format==='xlsx' && contents.length>=22 && contents.readUInt32LE(contents.length-22)===0x06054b50)return contents;
      if(format==='json' && contents.toString('utf8').trimEnd().endsWith('}'))return contents;
    }
    await new Promise(done=>setTimeout(done,200));
  }while(Date.now()<deadline);
  throw Error(basename+' did not finish writing in Downloads');
}
try{
  const username='exportqa_'+randomBytes(4).toString('hex'),password=randomBytes(12).toString('hex');
  await api('/auth/session');await api('/auth/register','POST',{username,password});
  const first=await api('/me/plans','POST',{name:'历史版志愿核对',year:2026,subject:'物理类'});
  source=first;const route='/me/plans/'+first.id;
  const options=await api('/explore/schools/0141/options');
  const item=options.items.find(i=>i.subject==='物理类'&&i.count>0);
  assert.ok(item);source=await api(route,'PUT',{name:'已调整志愿顺序',version:first.version,items:[{id:item.id,lockedContent:false,lockedPosition:false}]});
  adb('shell','am','start','-n','cn.liaoning.gaokao.android.debug/cn.liaoning.gaokao.android.MainActivity');
  await tap('登录账号',byText('登录账号'));await tap('账号',edit(0));adb('shell','input','text',username);
  await tap('密码',edit(1));adb('shell','input','text',password);adb('shell','input','keyevent','4');
  await tap('登录',lastText('登录'));await find('登录完成',byText('我的档案'));
  await tap('志愿方案',byText('志愿方案'));await tap('打开方案',byText(source.name));
  await tap('当前版',byText('导出已保存快照'));await find('当前版本',byText('导出第 '+source.version+' 版'));
  const excel=await saveFile('xlsx','Excel 核对表（.xlsx）',source.version);
  const parse='import sys,io,zipfile,xml.etree.ElementTree as ET\nwith zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as z:\n assert z.testzip() is None\n print(" ".join(t for n in z.namelist() if n.startswith("xl/") and n.endswith(".xml") for t in ET.fromstring(z.read(n)).itertext()))';
  const text=execFileSync(process.env.PYTHON_BIN||'python',['-c',parse],{input:excel,encoding:'utf8',env:{...process.env,PYTHONIOENCODING:'utf-8'}});
  for(const value of [source.name,item.school,item.major,item.schoolCode,item.majorCode])assert.ok(text.includes(value),String(value));
  await tap('历史版本',byText('历史版本'));await tap('旧版',byText('第 '+first.version+' 版 · '+first.name));await tap('导出此版',byText('导出此版'));
  const snapshot=JSON.parse((await saveFile('json','JSON 快照（.json）',first.version)).toString('utf8'));
  assert.deepEqual(snapshot,await api(route+'/versions/'+first.version));assert.equal(snapshot.plan.items.length,0);
  assert.equal((await api(route)).version,source.version);
  console.log(JSON.stringify({android:'0.1.7',xlsxVersion:source.version,jsonVersion:first.version,systemPicker:true,schoolCode:item.schoolCode,majorCode:item.majorCode}));
}finally{
  try{if(source)await api('/me/plans/'+source.id+'?version='+source.version,'DELETE');}finally{await session.dispose();}
}
