import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

const {request}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base='http://127.0.0.1:'+(process.env.GK_TEST_PORT||'8081');
const client=await request.newContext({baseURL:base,timeout:60000});
let csrf,registered=false;
async function call(url,method='GET',data,status=200){
  const res=await client.fetch('/api'+url,{method,data,headers:{Origin:base,'X-CSRF-Token':csrf||''}});
  const body=await res.json();assert.equal(res.status(),status,url+' '+JSON.stringify(body.error));
  if(body.data?.csrfToken)csrf=body.data.csrfToken;
  return body.data??body.error;
}
try{
  await call('/auth/session');await call('/auth/register','POST',{username:'cov_'+randomUUID().slice(0,8),password:randomUUID()});registered=true;
  const pf={year:2026,version:0,displayName:'保档回归样例',score:600,rank:null,rankSource:'本人提供',first:'物理',seconds:['化学','生物'],majors:'计算机',budget:10000};
  const profile=await call('/me/profile','PUT',pf);
  const plan=await call('/me/plans/generate','POST',{year:2026,count:112,strategy:'BALANCED',fillToCapacity:true,
    aiAssisted:false,majors:'计算机',provinces:'北京',budget:10000,boundaries:{excludedRegions:'上海',excludedKeywords:'中外合作'}});
  const origin='/me/plans/'+plan.id;
  const first=(tier,n)=>plan.items.filter(i=>i.riskLevel===tier).slice(0,n);
  const picked=[...first('冲',2),...first('稳',2),...first('保',1)];assert.equal(picked.length,5);
  const items=picked.map((i,n)=>({id:i.id,lockedPosition:n===0,lockedContent:n===0||n===2}));
  const source=await call(origin,'PUT',{name:'局部补保回归',version:plan.version,items});
  const snapshot=await call(origin+'/versions/'+source.version);
  const preview=targetSafe=>call(origin+'/coverage/preview','POST',{version:source.version,targetSafe});
  const confirmed=async(token,name,status)=>call(origin+'/coverage/save','POST',{token,name},status);
  await call(origin+'/coverage/preview','POST',{version:source.version,targetSafe:6},422);
  const enough=await preview(1);
  assert.equal(enough.before['保'],1);assert.equal(enough.changes.length,0);assert.ok(!enough.token);
  const trial=await preview(5);
  const whatIf=(dimension,terms)=>call(origin+'/coverage/preview','POST',{version:source.version,targetSafe:5,adjustment:{dimension,terms}});
  const restricted=await whatIf('REGION',['上海']);
  assert.equal(restricted.comparison.newMatchedCount,0,'explicit hard exclusion must win');
  assert.deepEqual(restricted.comparison.newMatchedOptions,[]);
  const expand=()=>whatIf('REGION',['天津','辽宁','河北']);
  const expanded=await expand(),repeated=await expand(),c=expanded.comparison;
  assert.deepEqual(repeated.comparison,c);assert.deepEqual(repeated.changes,expanded.changes);
  assert.equal(c.baselineAfterSafe,trial.after['保']);assert.equal(c.adjustedAfterSafe,expanded.after['保']);
  assert.equal(c.adjustedMatchedSafe-c.baselineMatchedSafe,c.newMatchedCount);assert.ok(c.newMatchedCount>0);
  assert.ok(c.newMatchedOptions.length<=12);assert.equal(new Set(c.newMatchedOptions.map(i=>i.id)).size,c.newMatchedOptions.length);
  for(const item of c.newMatchedOptions){
    assert.ok(['天津','辽宁','河北'].some(term=>(item.province+item.city).includes(term)));
    assert.ok(item.major.includes('计算机'));assert.ok(Number(item.tuition)<=pf.budget);
    assert.ok(!items.some(old=>old.id===item.id));
  }
  const baselineIds=new Set(trial.changes.map(x=>x.to.id));
  assert.equal(c.newSwapCount,expanded.changes.filter(x=>!baselineIds.has(x.to.id)).length);
  const moreMajors=await whatIf('MAJOR',['软件工程','网络空间安全']);
  assert.deepEqual(moreMajors.comparison.originalTerms,['计算机']);
  assert.equal((await call('/me/plans')).length,1);
  const widened=await confirmed(expanded.token,'地区试算副本');
  assert.equal(widened.generation.preferences.majors,'计算机');
  assert.equal(widened.generation.preferences.provinces,'北京、天津、辽宁、河北');
  assert.deepEqual(widened.generation.coverage.adjustment,{dimension:'REGION',terms:['天津','辽宁','河北']});
  assert.deepEqual(widened.generation.preferences.boundaries,source.generation.preferences.boundaries);
  await call('/me/plans/'+widened.id+'?version='+widened.version,'DELETE');
  assert.deepEqual(await call(origin+'/versions/'+source.version),snapshot);
  assert.equal(trial.before['保'],1);assert.equal(trial.after['保'],3);assert.equal(trial.remaining,2);
  assert.equal(trial.lockedNonSafe,2);assert.ok(trial.token);assert.equal(trial.changes.length,2);
  assert.deepEqual(trial.changes.map(x=>x.position).sort((a,b)=>a-b),[2,4]);
  assert.equal((await call('/me/plans')).length,1);
  const [copy,concurrentCopy]=await Promise.all([confirmed(trial.token,'两项补保'),confirmed(trial.token,'两项补保')]);
  assert.equal(concurrentCopy.id,copy.id,'two confirmations created separate copies');
  assert.notEqual(copy.id,source.id);
  const expected=items.map(i=>i.id);
  for(const change of trial.changes){
    assert.equal(expected[change.position-1],change.from.id);assert.equal(change.to.riskLevel,'保');
    assert.equal(copy.items[change.position-1].reason,change.to.reason,'saved reasons must match the preview');
    expected[change.position-1]=change.to.id;
  }
  assert.deepEqual(copy.items.map(i=>i.id),expected);assert.equal(new Set(expected).size,items.length);
  for(let i=0;i<items.length;i++){
    const row=copy.items[i];assert.equal(row.lockedContent,items[i].lockedContent);assert.equal(row.lockedPosition,items[i].lockedPosition);
    assert.ok(!String(row.province).includes('上海'));assert.ok(!(row.major+row.note).includes('中外合作'));
    assert.ok(Number(row.tuition)<=pf.budget);assert.equal(row.year,2026);
  }
  assert.equal((await confirmed(trial.token,'两项补保')).id,copy.id);assert.equal((await call('/me/plans')).length,2);
  assert.deepEqual(await call(origin+'/versions/'+source.version),snapshot);
  const staleProfile=await preview(3);
  const updated=await call('/me/profile','PUT',{...pf,version:profile.version,seconds:['生物','地理']});
  await confirmed(staleProfile.token,'过期档案',409);assert.equal((await call('/me/plans')).length,2);
  const adjusted=await preview(5);
  assert.equal(adjusted.profileVersion,updated.version);
  if(source.items[4].requirement?.includes('化学'))assert.equal(adjusted.before['保'],0,'ineligible old safe option counted as coverage');
  await call('/me/profile','PUT',{...pf,version:updated.version});
  const stalePlan=await preview(3);
  await call(origin,'PUT',{name:'修改源名称',version:source.version,items});
  await confirmed(stalePlan.token,'过期方案',409);
  await call('/me/plans/'+copy.id+'?version='+copy.version,'DELETE');
  assert.equal((await confirmed(trial.token,'重复回执',409)).code,'COVERAGE_COPY_DELETED');
  assert.equal((await call('/me/plans')).length,1);
  console.log(JSON.stringify({source:source.items.length,from:trial.before,to:trial.after,unfilled:trial.remaining,positions:trial.changes.map(x=>x.position),copySize:copy.items.length,locked:2,retrySameCopy:true,staleProfileAndPlanRejected:true,regionBaseline:c.baselineMatchedSafe,regionAdjusted:c.adjustedMatchedSafe,newMatched:c.newMatchedCount,newSwap:c.newSwapCount,excludedRegionAdds:restricted.comparison.newMatchedCount}));
}finally{
  try{if(registered)for(const p of await call('/me/plans'))await call('/me/plans/'+p.id+'?version='+p.version,'DELETE');}
  finally{await client.dispose();}
}
