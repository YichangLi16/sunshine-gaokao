import {execFileSync} from 'node:child_process';
import path from 'node:path';
const serial=process.env.ANDROID_SERIAL;
if(process.env.DISPOSABLE_ANDROID_SMOKE!=='1'||!/^emulator-[0-9]+$/.test(serial||''))throw Error('An explicitly selected disposable emulator is required.');
const bin=process.env.ADB_PATH||path.join(process.env.LOCALAPPDATA,'Android/Sdk/platform-tools/adb.exe');
const adb=(...args)=>execFileSync(bin,['-s',serial,...args],{windowsHide:true,timeout:20000});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const texts=(n,t)=>n.text===t||n['content-desc']===t;
async function nodes(){
  adb('shell','uiautomator','dump','/sdcard/gaokao-test-ui.xml');
  const xml=adb('exec-out','cat','/sdcard/gaokao-test-ui.xml').toString('utf8');
  return [...xml.matchAll(/<node\b([^>]*)>/g)].map(m=>Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(a=>[a[1],a[2]])));
}
async function find(label,pick){
  const deadline=Date.now()+35000;let last=[];
  do{last=await nodes();const n=pick(last);if(n)return n;await sleep(180);}while(Date.now()<deadline);
  throw Error('Native control missing: '+label+' / '+last.filter(n=>n.text&&!n.password?.includes('true')&&n.class!=='android.widget.EditText').map(n=>n.text).slice(0,14).join(','));
}
async function tap(label,pick) {
  const n=await find(label,pick);
  const [left,top,right,bottom]=n.bounds.match(/-?\d+/g).map(Number);
  adb('shell','input','tap',String((left+right)>>1),String((top+bottom)>>1));
}
const byText=t=>list=>list.find(n=>texts(n,t));
const lastText=t=>list=>list.filter(n=>texts(n,t)).at(-1);
const edit=i=>list=>list.filter(n=>n.class==='android.widget.EditText')[i];

export {adb,find,tap,byText,lastText,edit,sleep};
