import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

const origin='http://127.0.0.1:8081';
function client(){
  let cookie='',csrf='';
  return async function request(route,method='GET',body){
    const response=await fetch(origin+'/api'+route,{method,signal:AbortSignal.timeout(15000),headers:{
      ...(cookie?{cookie}:{}),...(method==='GET'?{}:{origin,'X-CSRF-Token':csrf}),
      ...(body?{'Content-Type':'application/json'}:{})
    },body:body?JSON.stringify(body):undefined});
    for(const token of response.headers.getSetCookie())if(token.startsWith('GKSESSION='))cookie=token.split(';')[0];
    const json=await response.json();if(json.data?.csrfToken)csrf=json.data.csrfToken;
    return {status:response.status,data:json.data,code:json.error?.code,json,disposition:response.headers.get('content-disposition')};
  };
}
function success(reply){assert.equal(reply.status,200,reply.code);return reply.data;}
async function register(){
  const request=client();success(await request('/auth/session'));
  success(await request('/auth/register','POST',{username:'vqa_'+randomUUID().replaceAll('-','').slice(0,16),password:randomUUID()}));
  return request;
}

test('a saved plan version remains private, immutable and exportable',async()=>{
  const owner=await register(),another=await register();
  const first=success(await owner('/me/plans','POST',{name:'版本联调初稿',year:2026,subject:'物理类'}));
  const route='/me/plans/'+first.id;
  let liveVersion=first.version;
  try{
    const older=success(await owner(route+'/versions/1'));
    assert.equal(older.plan.name,'版本联调初稿');assert.deepEqual(older.plan.items,[]);
    const catalog=success(await owner('/catalog/options?year=2026&subject='+encodeURIComponent('物理类')+'&size=10'));
    const items=catalog.items.filter(option=>option.category===first.context.category&&option.level===first.context.level&&option.batch===first.context.batch&&option.round===first.context.round).slice(0,2).map(option=>({id:option.id,lockedContent:false,lockedPosition:false}));
    assert.equal(items.length,2);
    const updated=success(await owner(route,'PUT',{name:'版本联调定稿',version:first.version,items}));
    liveVersion=updated.version;
    const ordered=success(await owner(route,'PUT',{name:'版本联调调整顺序',version:liveVersion,items:items.toReversed()}));liveVersion=ordered.version;
    const newest=success(await owner(route+'/versions?size=1'));
    assert.equal(newest.total,3);assert.deepEqual(newest.items.map(item=>item.version),[3]);assert.equal(newest.items[0].itemCount,2);
    const previous=success(await owner(route+'/versions?page=3&size=1')).items[0];
    assert.equal(previous.version,1);assert.equal(previous.name,older.plan.name);assert.equal(previous.itemCount,0);assert.equal(previous.savedAt,older.savedAt);
    assert.deepEqual(success(await owner(route+'/versions/1')),older);
    const download=await owner(route+'/export?version=1');assert.equal(download.status,200);assert.deepEqual(download.json,older);assert.match(download.disposition,/gaokao-plan-v1\.json/);
    const beforeReordering=await owner(route+'/export?version=2');assert.equal(beforeReordering.status,200);assert.deepEqual(beforeReordering.json.plan.items.map(item=>item.id),items.map(item=>item.id));
    const latest=await owner(route+'/export');assert.equal(latest.status,200);assert.equal(latest.json.plan.version,3);assert.equal(latest.json.plan.name,'版本联调调整顺序');assert.deepEqual(latest.json.plan.items.map(item=>item.id),items.map(item=>item.id).toReversed());
    assert.equal((await owner(route+'/versions/4')).status,404);assert.equal((await owner(route+'/versions/0')).status,422);assert.equal((await owner(route+'/versions?size=0')).status,422);
    assert.equal((await client()(route+'/versions')).status,401);
    for(const suffix of ['/versions','/versions/1','/export?version=1'])assert.equal((await another(route+suffix)).status,404,suffix);
  }finally{
    success(await owner(route+'?version='+liveVersion,'DELETE'));
  }
  for(const suffix of ['/versions','/versions/1','/export?version=1'])assert.equal((await owner(route+suffix)).status,404,suffix);
});
