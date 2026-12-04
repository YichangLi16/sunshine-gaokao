import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createShareGateway} from '../scripts/share-gateway.mjs';

test('temporary HTTPS gateway protects the live Java API',async t=>{
 const origin='https://team.example',authorization='Basic '+Buffer.from('group:test-password').toString('base64');
 let seen;
 const upstream=http.createServer(async(req,res)=>{
  let body='';for await(const chunk of req)body+=chunk;
  seen={url:req.url,headers:req.headers,body,method:req.method};
  res.writeHead(200,{'Content-Type':'application/json','Set-Cookie':'GKSESSION=sample; HttpOnly; SameSite=Lax'});
  res.end(JSON.stringify({ok:true}));
 });
 await new Promise(r=>upstream.listen(0,'127.0.0.1',r));
 const upstreamPort=upstream.address().port;
 const gateway=createShareGateway({username:'group',password:'test-password',getOrigin:()=>origin,upstreamPort});
 await new Promise(r=>gateway.listen(0,'127.0.0.1',r));
 t.after(()=>{gateway.closeAllConnections();gateway.close();upstream.closeAllConnections();upstream.close();});
 function request({path='/',method='GET',headers={},body=''}={}){
  return new Promise((resolve,reject)=>{
   const req=http.request({host:'127.0.0.1',port:gateway.address().port,path,method,headers:{host:'team.example',authorization,...headers}},res=>{
    let text='';res.on('data',c=>text+=c);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,text}));
   });req.on('error',reject);req.end(body);
  });
 }
 await t.test('unauthenticated visitors are challenged',async()=>{
  const r=await request({headers:{authorization:''}});assert.equal(r.status,401);assert.match(r.headers['www-authenticate'],/^Basic /);
 });
 await t.test('host and external origins cannot be spoofed',async()=>{
  assert.equal((await request({headers:{host:'evil.example'}})).status,421);
  assert.equal((await request({method:'POST',headers:{origin:'https://evil.example'}})).status,403);
  assert.equal((await request({method:'POST'})).status,403);
 });
 await t.test('admin, encoded admin and hidden paths stay private',async()=>{
  for(const path of ['/api/admin/overview','/api/%61dmin/audit','/.env','/api/admin;foo/overview','/%2561pi/admin/audit'])assert.ok([400,403].includes((await request({path})).status),path);
 });
 await t.test('valid writes preserve CSRF and session but strip the group password',async()=>{
  const r=await request({path:'/api/me/profile?year=2026',method:'PUT',headers:{origin,'x-csrf-token':'csrf-token',cookie:'GKSESSION=sample','content-type':'application/json'},body:'{"year":2026}'});
  assert.equal(r.status,200);assert.equal(seen.headers.origin,'http://127.0.0.1:'+upstreamPort);
  assert.equal(seen.headers['x-csrf-token'],'csrf-token');assert.equal(seen.headers.cookie,'GKSESSION=sample');assert.equal(seen.headers.authorization,undefined);
  assert.equal(seen.body,'{"year":2026}');assert.equal(seen.url,'/api/me/profile?year=2026');
  assert.match(r.headers['set-cookie'][0],/; Secure$/);assert.equal(r.headers['x-frame-options'],'DENY');assert.equal(r.headers['cache-control'],'no-store');
 });
 await t.test('authenticated static files remain accessible',async()=>{
  assert.equal((await request({path:'/assets/app.js'})).status,200);
 });
 await t.test('sandbox calculations share the generation budget; saving a preview does not consume another run',async()=>{
  const post=path=>request({path,method:'POST',headers:{origin}});
  for(let i=0;i<10;i++)assert.equal((await post('/api/me/plans/sample/sandbox/preview')).status,200);
  assert.equal((await post('/api/me/plans/generate')).status,429);
  assert.equal((await post('/api/me/plans/sample/sandbox/save')).status,200);
 });
 await t.test('backend outages return a useful error',async()=>{
  await new Promise(r=>upstream.close(r));assert.equal((await request()).status,502);
 });
});
