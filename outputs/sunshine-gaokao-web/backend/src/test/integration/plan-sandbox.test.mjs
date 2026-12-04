import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

// Use an isolated test account against an already-running local Java service.
const port=process.env.GK_TEST_PORT||'8081';
if(!/^\d{1,5}$/.test(port))throw Error('Expected local test port');
const origin='http://127.0.0.1:'+port;
async function account(){
 let cookie='',csrf='';
 const api=async (path,method='GET',body,status=200)=>{
  const response=await fetch(origin+'/api'+path,{method,signal:AbortSignal.timeout(90000),headers:{
    ...(cookie?{cookie}:{}),...(method==='GET'?{}:{origin,'X-CSRF-Token':csrf}),...(body?{'Content-Type':'application/json'}:{})
  },body:body?JSON.stringify(body):undefined});
  for(const token of response.headers.getSetCookie())if(token.startsWith('GKSESSION='))cookie=token.split(';')[0];
  const json=await response.json();if(json.data?.csrfToken)csrf=json.data.csrfToken;
  assert.equal(response.status,status,path+': '+(json.error?.message||''));return json.data??json.error;
 };
 await api('/auth/session');await api('/auth/register','POST',{username:'sx_'+randomUUID().replaceAll('-','').slice(0,12),password:randomUUID()});
 return api;
}
test('trial binds its profile, exact result and source; retry cannot create two copies',async()=>{
 const api=await account();const route='/me/plans';
 const prefs={count:112,year:2026,strategy:'BALANCED',majors:'计算机',provinces:'北京',budget:null,relatedMajors:false,nearbyRegions:false,fillToCapacity:true,aiAssisted:false};
 const profile={year:2026,version:0,displayName:'沙盘冻结测试',score:600,rank:null,rankSource:'一分一段区间',first:'物理',seconds:['化学','生物'],majors:'计算机',budget:null};
 try{
  const blank=await api(route,'POST',{name:'未保存过档案的草案',year:2026,subject:'物理类'});
  await api('/me/profile','PUT',profile);
  const preview=(plan)=>api(route+'/'+plan.id+'/sandbox/preview','POST',{sourceVersion:plan.version,priority:'MAJOR_FIRST',preferences:prefs});
  const save=(plan,t,status)=>api(route+'/'+plan.id+'/sandbox/save','POST',{name:'沙盘另存',token:t.token},status);
  const first=await preview(blank);assert.equal(first.profileBasis,'CURRENT_PROFILE');assert.equal(first.profile.score,600);
  const scored=await api(route,'POST',{name:'保存时已有档案的草案',year:2026,subject:'物理类'});
  await api('/me/profile','PUT',{...profile,score:601,version:1});
  assert.equal((await save(blank,first,409)).code,'SANDBOX_PROFILE_CHANGED');
  const second=await preview(scored);assert.equal(second.profileBasis,'SAVED_SNAPSHOT');assert.equal(second.profile.score,600);
  await save(blank,second,409);
  const [x,y]=await Promise.all([save(scored,second),save(scored,second)]);
  assert.equal(x.id,y.id);assert.equal((await api(route)).length,3);
  assert.deepEqual(x.items.map(i=>i.id),second.items.map(i=>i.id));assert.equal(x.generation.profile.score,600);
  assert.equal((await api(route+'/'+scored.id)).version,1);
 }finally{for(const p of await api(route))await api(route+'/'+p.id+'?version='+p.version,'DELETE');}
});
