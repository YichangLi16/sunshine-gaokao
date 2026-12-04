import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const lock=path.join(root,'.local/import.lock');
fs.mkdirSync(path.dirname(lock),{recursive:true});
let handle;
try{handle=fs.openSync(lock,'wx');}catch{console.error('A local import is already running. If an earlier run was interrupted, inspect .local/import.lock before retrying.');process.exit(1);}
try{
 fs.writeFileSync(handle,String(process.pid));
 const python=process.env.GK_PYTHON||'C:/Users/ROG/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe';
 const desktop=path.join(process.env.USERPROFILE||'C:/Users/ROG','Desktop/辽宁-2026志愿填报资料');
 const steps=[[python,['scripts/prepare_data.py']],[python,['scripts/supplement_data.py']],[process.execPath,['scripts/start.mjs','--import']]];
 if(fs.existsSync(desktop))steps.push([python,['scripts/prepare-desktop-supplement.py','--source-root',desktop]],[process.execPath,['scripts/start.mjs','--import-dir','.local/desktop-supplement-20261110']]);
 steps.push([process.execPath,['scripts/start.mjs','--prepare-years']],[process.execPath,['scripts/start.mjs','--prepare-planning']]);
 for(const [executable,args] of steps){
  const result=spawnSync(executable,args,{cwd:root,windowsHide:true,stdio:'inherit',env:{...process.env,PYTHONIOENCODING:'utf-8'}});
  if(result.error||result.status!==0)throw new Error('Import step failed; original files and previous editions are preserved. See the output above.');
 }
 console.log('Liaoning import complete. See .local/import/coverage.json for content years and layouts still needing parsers.');
}catch(e){console.error(e.message);process.exitCode=1;}finally{fs.closeSync(handle);fs.unlinkSync(lock);}
