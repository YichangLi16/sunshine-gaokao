// Synthetic records exercise the acceptance checker itself, including its failure paths.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import https from 'node:https';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const run=promisify(execFile);
const command=fileURLToPath(new URL('../scripts/check-first-release.mjs',import.meta.url));
const hash=x=>createHash('sha256').update(x).digest('hex');
const openssl=process.env.OPENSSL || (process.platform==='win32' && fs.existsSync('C:/Program Files/Git/usr/bin/openssl.exe')?'C:/Program Files/Git/usr/bin/openssl.exe':'openssl');

test('candidate-specific evidence, distinct dated rounds and rejection of missing or altered evidence',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'gk-gate-unit-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const at=name=>path.join(root,name);
  const write=(name,data)=>{fs.mkdirSync(path.dirname(at(name)),{recursive:true});fs.writeFileSync(at(name),data);};
  execFileSync(openssl,['req','-x509','-nodes','-newkey','rsa:2048','-days','1','-subj','/CN=localhost',
    '-addext','subjectAltName=IP:127.0.0.1','-keyout',at('tls.key'),'-out',at('tls.crt')],{stdio:'ignore'});
  const homepage='<html>test fixture</html>';
  let runningServerJarSha256=hash('test fixture backend');
  write('web/index.html',homepage);write('server.jar','test fixture backend');
  const manifest=hash(homepage)+'  web/index.html\n'+hash('test fixture backend')+'  server.jar\n';
  write('SHA256SUMS',manifest);
  const notices=['r1','r2'].map((id,i)=>{
    write(id+'.txt','round '+id);
    return {id,date:'2026-07-0'+(i+1),attachments:[{sha256:hash('round '+id)}]};
  });
  const server=https.createServer({cert:fs.readFileSync(at('tls.crt')),key:fs.readFileSync(at('tls.key'))},(req,res)=>{
    const url=new URL(req.url,'https://localhost'),q=url.searchParams;
    if(url.pathname==='/'){res.end(homepage);return;}
    let data;
    if(url.pathname==='/api/health/ready') data={year:2026,status:'READY',serverJarSha256:runningServerJarSha256};
    else if(url.pathname.endsWith('availability')) data={year:2026,subject:q.get('subject'),planOptions:1,scoreSegments:1};
    else if(q.get('track')==='collection') {
      const id=q.get('bulletin')||'r1';
      data={year:2026,phase:'collection',track:'collection',noticeId:id,notices,total:id==='r1'?2:1,items:[{}]};
    } else data={year:2026,track:q.get('track'),phase:'first',notices:[],total:q.get('subject')?1:2,items:[{}]};
    res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data}));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin='https://127.0.0.1:'+server.address().port;
  const fileRef={file:'fixture.txt',sha256:hash('isolated test')};write(fileRef.file,'isolated test');
  const writeDoc=(track,stage,body)=>write(track+'/'+stage+'.json',JSON.stringify({
    track,stage,origin,year:2026,provinceCode:'21',checkedBy:'checker-unit-test',checkedAt:new Date().toISOString(),
    releaseSha256:hash(manifest),artifacts:[fileRef],result:'PASS',...body
  }));
  const cases=(ids)=>ids.map(id=>({id,result:'PASS',expected:{step:id},actual:{step:id}}));
  for(const track of ['ordinary','art','sport','early','collection']){
    const kind=track==='collection'?'DATED_REMAINING_PLACES':'FIRST_ROUND_PLAN';
    const groups=(track==='collection'?notices.map((n,i)=>({id:n.id,date:n.date,round:n.id,noticeId:n.id,matched:2-i})):
      ['物理类','历史类'].map(subject=>({id:subject,subject,matched:1}))).map(g=>({...g,sourceId:'fixture',expected:g.matched,missing:0,unexpected:0,duplicates:0}));
    const sources=track==='collection'?notices.map(n=>({id:n.id,file:n.id+'.txt',sha256:n.attachments[0].sha256})):[{...fileRef,id:'fixture'}];
    for(const g of groups) if(track==='collection') g.sourceId=g.noticeId;
    writeDoc(track,'data',{kind,coverage:'PROVINCE_WIDE',sources:sources.map(s=>({...s,kind,publisher:'fixture',reference:'unit test'})),groups});
    writeDoc(track,'rules',{ruleVersion:'fixture',policyReference:'fixture',cases:cases(['eligible','ineligible','missing-qualification','capacity-boundary'])});
    writeDoc(track,'workflow',{cases:cases(['profile','generate','edit','save','export'])});
    writeDoc(track,'sync',{webBuild:'fixture',androidBuild:'fixture',planId:'fixture',cases:cases(['web-save','android-read','android-edit','web-read-updated','web-export']).map(c=>({...c,planId:'fixture'}))});
  }
  async function check() {
    try {await run(process.execPath,[command,'--site',origin,'--release',root,'--evidence',root,'--report',at('result.json')],
      {env:{...process.env,NODE_EXTRA_CA_CERTS:at('tls.crt')}});
      return {code:0,report:JSON.parse(fs.readFileSync(at('result.json')))};
    } catch(e) {return {code:e.code,report:JSON.parse(fs.readFileSync(at('result.json')))};}
  }
  const valid=await check();
  assert.equal(valid.code,0,JSON.stringify(valid.report));
  assert.equal(valid.report.tracks.collection.snapshot.total,3);
  runningServerJarSha256=hash('old backend');
  const mismatched=await check();
  assert.equal(mismatched.code,1);
  assert.equal(mismatched.report.identity.webEntryMatches,true);
  assert.equal(mismatched.report.identity.serverJarMatches,false);
  assert.equal(mismatched.report.release.passed,false);
  runningServerJarSha256=hash('test fixture backend');
  const art=JSON.parse(fs.readFileSync(at('art/data.json')));
  // Relabeling an actual collection attachment as first round still fails.
  art.sources[0].file='r1.txt';art.sources[0].sha256=notices[0].attachments[0].sha256;
  write('art/data.json',JSON.stringify(art));
  fs.unlinkSync(at('sport/rules.json'));
  const lost=await check();
  assert.equal(lost.code,1);
  assert.equal(lost.report.tracks.sport.rules.passed,false);
  assert.equal(lost.report.tracks.art.data.passed,false);
  write('fixture.txt','changed');
  assert.equal((await check()).report.tracks.ordinary.sync.passed,false);
});
