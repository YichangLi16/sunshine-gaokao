import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlanDraftStore, PLAN_DRAFT_TTL_MS} from './local-plan-draft.js';

function fixture() {
  let time = 100000;
  const data = new Map();
  const storage = {get length(){return data.size;}, key:i=>[...data.keys()][i],
    getItem:key=>data.get(key) ?? null, setItem:(key,value)=>data.set(key,value), removeItem:key=>data.delete(key)};
  const build = ()=>createPlanDraftStore(()=>storage,()=>time);
  const api = build();
  const server = {id:'bd245814-77d2-4866-bf47-568acc8b2dd5', version:3, year:2026, name:'原方案',
    generation:{profile:{score:601}}, items:[{id:31,school:'甲校',major:'数学',lockedContent:true},
      {id:32,school:'乙校',major:'物理',history:[{year:2024}]}, {id:33,school:'丙校'}]};
  const edited = {...server,name:'未完成的名称',items:[{...server.items[1],lockedPosition:true},
    {...server.items[0],lockedContent:false}]};
  return {api,build,server,edited,data,storage,tick:delta=>{time+=delta;}};
}

test('刷新后还原名称、锁定、顺序和删除，并以服务端记录为准显示专业详情',()=>{
  const {api,build,server,edited,data}=fixture();
  assert.equal(api.writePlanDraft(1,edited),true);
  const raw = [...data.values()][0];
  for(const privateOrRedundant of ['score','profile','generation','history','甲校','乙校','物理'])
    assert.ok(!raw.includes(privateOrRedundant));
  const latest = {...server, items:server.items.map(r=>({...r,source:'new catalog'}))};
  const result = build().resolvePlanDraft('1',latest);
  assert.equal(result.status,'ready');
  assert.equal(result.plan._edited,true);
  assert.equal(result.plan.name,edited.name);
  assert.deepEqual(result.plan.items.map(r=>r.id),[32,31]);
  assert.equal(result.plan.items[0].source,'new catalog');
  assert.equal(result.plan.items[0].lockedPosition,true);
  assert.equal(result.plan.items[0].lockedContent,true);
  assert.equal(result.plan.savedLocks.get(31),'content');
  assert.equal(result.plan.savedLocks.get(32),'none');
  assert.equal(result.plan.items[1].lockedContent,false);
  assert.equal(server.items[0].lockedContent,true);
});

test('换号后无法列出或恢复原账号草稿；主动退出仅清除本账号',()=>{
  const {api,server,edited,data}=fixture();
  assert.ok(api.writePlanDraft(1,edited));
  assert.deepEqual(api.resolvePlanDraft(11,server),{status:'none'});
  assert.deepEqual(api.listPlanDrafts(null),[]);
  assert.deepEqual(api.listPlanDrafts(11),[]);
  assert.ok(api.writePlanDraft(11,{...edited,name:'另一账号'}));
  assert.ok(api.writePlanDraft(1,{...edited,id:'another-plan'}));
  data.set('unrelated','untouched');
  assert.ok(api.clearAccountDrafts(1));
  assert.deepEqual(api.listPlanDrafts(1),[]);
  assert.equal(api.resolvePlanDraft(11,server).plan.name,'另一账号');
  assert.equal(data.get('unrelated'),'untouched');
});

test('两端版本冲突保留双方，拒绝后续编辑隐式覆盖旧草稿',()=>{
  const {api,server,edited}=fixture();
  assert.ok(api.writePlanDraft(5,edited));
  const remote = {...server,version:4,name:'手机修改'};
  const result=api.resolvePlanDraft(5,remote);
  assert.equal(result.status,'conflict');
  assert.equal(result.plan,undefined);
  assert.equal(result.draft.baseVersion,3);
  assert.deepEqual(result.draft.items.map(r=>r.id),[32,31]);
  assert.equal(api.writePlanDraft(5,remote),false);
  assert.equal(api.listPlanDrafts(5)[0].name,edited.name);
  assert.equal(remote.name,'手机修改');
  assert.ok(api.removePlanDraft(5,remote.id));
  assert.deepEqual(api.resolvePlanDraft(5,remote),{status:'none'});
  assert.ok(api.writePlanDraft(5,remote));
});

test('2 小时以最后一次编辑计，读取不会延长；清单按更新时间排序',()=>{
  const {api,tick,edited,data}=fixture();
  api.writePlanDraft(1,edited);
  tick(500);
  api.writePlanDraft(1,{...edited,id:'next'});
  assert.deepEqual(api.listPlanDrafts(1).map(d=>d.planId),['next',edited.id]);
  tick(PLAN_DRAFT_TTL_MS-501);
  assert.equal(api.listPlanDrafts(1).length,2);
  tick(1);
  assert.deepEqual(api.listPlanDrafts(1).map(d=>d.planId),['next']);
  assert.equal(data.size,1);
});

test('无效、损坏或复制到其他账号下的存储不能恢复',()=>{
  const {api,edited,server,data}=fixture();
  assert.equal(api.writePlanDraft(null,edited),false);
  assert.equal(api.writePlanDraft(1,{...edited,items:[{id:1},{id:'1'}]}),false);
  assert.equal(api.writePlanDraft(1,{...edited,id:'../invalid'}),false);
  assert.ok(api.writePlanDraft(1,edited));
  const key=[...data.keys()][0];
  data.set(key.replace(':1:',':2:'),data.get(key));
  assert.deepEqual(api.resolvePlanDraft(2,server),{status:'none'});
  data.set(key,'broken');
  assert.deepEqual(api.resolvePlanDraft(1,server),{status:'none'});
  assert.equal(data.size,0);
});

test('存储不可用或已经写满时返回状态，不中断当前页编辑',()=>{
  const {storage,server,edited}=fixture();
  const offline=createPlanDraftStore(()=>{throw Error('SecurityError');});
  assert.equal(offline.writePlanDraft(1,edited),false);
  assert.deepEqual(offline.resolvePlanDraft(1,server),{status:'none'});
  assert.deepEqual(offline.listPlanDrafts(1),[]);
  assert.equal(offline.clearAccountDrafts(1),false);
  assert.equal(offline.removePlanDraft(1,server.id),false);
  storage.setItem=()=>{throw Error('QuotaExceededError');};
  assert.equal(createPlanDraftStore(()=>storage).writePlanDraft(1,edited),false);
});

test('未保存的新增选项只缓存辨识标签；服务端缺行时无法无声跳过',()=>{
  const {api,server,edited,data}=fixture();
  const plus={...edited,items:[...edited.items,{id:99,school:'新校',major:'计算机',majorCode:'01',credential:'never persist'}]};
  assert.ok(api.writePlanDraft(1,plus,server));
  assert.ok(![...data.values()][0].includes('never persist'));
  assert.deepEqual(api.resolvePlanDraft(1,server).plan.items.at(-1),{
    id:99,school:'新校',major:'计算机',majorCode:'01',lockedContent:false,lockedPosition:false});
  assert.equal(api.resolvePlanDraft(1,{...server,items:[]}).status,'conflict');
});

test('方案移除全部行、名称暂留空仍可恢复，基线不匹配时拒绝写入',()=>{
  const {api,server,edited}=fixture();
  assert.equal(api.writePlanDraft(1,edited,{...server,version:server.version+1}),false);
  assert.ok(api.writePlanDraft(1,{...edited,items:[],name:''}));
  const {plan}=api.resolvePlanDraft(1,server);
  assert.deepEqual(plan.items,[]);
  assert.equal(plan.name,'');
});
