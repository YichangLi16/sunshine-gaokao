export const INITIAL_PROFILE = { name:'林同学', score:586, rank:18000, rankSource:'个人位次（演示）', first:'物理', seconds:['化学','生物'], region:'辽宁省', professional:245, professionalMax:300, qualified:'待核验', interview:'待核验', direction:'美术与设计', cities:['辽宁'], majorPreference:'计算机、电子信息', budget:10000, version:1 };
export const INITIAL_CONTEXT = {year:2025,path:'ordinary',cutoff:'2025-06-25T12:00',view:'模拟推荐'};
export const PATHS = [
 {id:'ordinary',category:'普通类',level:'本科',batch:'常规批',round:'首轮',label:'普通本科 · 常规批',model:'文化位次',structure:'parallel',capacity:112},
 {id:'college',category:'普通类',level:'高职专科',batch:'常规批',round:'首轮',label:'普通专科 · 常规批',model:'文化位次',structure:'parallel',capacity:60},
 {id:'art',category:'艺术类',level:'本科',batch:'常规批',round:'首轮',label:'艺术本科 · 平行志愿',model:'艺术综合分',structure:'parallel',capacity:60},
 {id:'art-college',category:'艺术类',level:'高职专科',batch:'常规批',round:'首轮',label:'艺术专科 · 平行志愿',model:'艺术综合分',structure:'parallel',capacity:30},
 {id:'sport',category:'体育类',level:'本科',batch:'常规批',round:'首轮',label:'体育本科 · 常规批',model:'体育综合分',structure:'parallel',capacity:50},
 {id:'sport-college',category:'体育类',level:'高职专科',batch:'常规批',round:'首轮',label:'体育专科 · 常规批',model:'体育综合分',structure:'parallel',capacity:30},
 {id:'early',category:'普通类',level:'本科',batch:'提前批 A',round:'首轮',label:'普通提前本科 A · 院校制',model:'特殊资格',structure:'grouped',capacity:2},
 {id:'early-b',category:'普通类',level:'本科',batch:'提前批 B',round:'首轮',label:'普通提前本科 B · 专业制',model:'文化位次',structure:'parallel',capacity:60},
 {id:'early-college',category:'普通类',level:'高职专科',batch:'提前批',round:'首轮',label:'普通专科提前 · 院校制',model:'特殊资格',structure:'grouped',capacity:2},
 {id:'art-early',category:'艺术类',level:'本科',batch:'提前批',round:'首轮',label:'艺术提前本科 · 院校制',model:'校考资格',structure:'grouped',capacity:1},
 {id:'collect',category:'普通类',level:'本科',batch:'常规批',round:'第一次征集',label:'普通本科 · 第一次征集',model:'文化位次',structure:'parallel',capacity:112},
 {id:'collect2',category:'普通类',level:'本科',batch:'常规批',round:'第二次征集',label:'普通本科 · 第二次征集',model:'文化位次',structure:'parallel',capacity:112},
 ...['art','sport','college','art-college','sport-college','early','early-b','early-college'].map(id=>({id:id+'-collect',category:id.startsWith('art')?'艺术类':id.startsWith('sport')?'体育类':'普通类',level:id.includes('college')?'高职专科':'本科',batch:id.startsWith('early')?'提前批':'常规批',round:'第一次征集',label:({art:'艺术本科',sport:'体育本科',college:'普通专科','art-college':'艺术专科','sport-college':'体育专科',early:'普通提前 A','early-b':'普通提前 B','early-college':'普通专科提前'})[id]+' · 第一次征集',model:'对应路径模型',structure:id==='early'||id==='early-college'?'grouped':'parallel',capacity:({art:60,sport:50,college:60,'art-college':30,'sport-college':30,early:2,'early-b':60,'early-college':2})[id]})),
 {id:'college-collect2',category:'普通类',level:'高职专科',batch:'常规批',round:'第二次征集',label:'普通专科 · 第二次征集',model:'文化位次',structure:'parallel',capacity:60}
];
export const pathOf = ctx => PATHS.find(p=>p.id===ctx.path)||PATHS[0];
export const contextKey = ctx => `${ctx.year}:${ctx.path}`;
export const clone = value => JSON.parse(JSON.stringify(value));
export const fmt = n => n == null || n === '' ? '—' : Number(n).toLocaleString('zh-CN');
export function capacity(ctx){return ctx.year===2026?pathOf(ctx).capacity:12;}
export function validateProfile(p,path=PATHS[0]){
 const e={}; if(!p.name?.trim())e.name='请填写演示称呼';
 if(p.score===''||!Number.isFinite(+p.score)||+p.score<0||+p.score>750)e.score='文化分须为 0–750（演示满分）';
 if(p.rank!==''&&(!Number.isInteger(+p.rank)||+p.rank<1))e.rank='位次须为正整数，或留空查询区间';
 if(!['物理','历史'].includes(p.first))e.first='请选择首选科目';
 if(p.seconds.length!==2||new Set(p.seconds).size!==2)e.seconds='再选科目须选择两个不同科目';
 if(['艺术类','体育类'].includes(path.category)){
  if(!Number.isFinite(+p.professionalMax)||+p.professionalMax<=0)e.professionalMax='专业满分须为大于 0 的有限数值';
  if(p.professional===''||+p.professional<0||+p.professional>+p.professionalMax)e.professional='请填写范围内的专业成绩';
 }
 return e;
}
export function median(values){const a=values.filter(x=>Number.isFinite(x)&&x>0).sort((a,b)=>a-b);if(!a.length)return null;const i=Math.floor(a.length/2);return a.length%2?a[i]:(a[i-1]+a[i])/2;}
export function layer(rank,history){
 const h=median(history); if(!h||rank===''||rank==null||!Number.isFinite(+rank)||+rank<=0)return {label:'资料不足',h,g:null};
 const g=(h-Number(rank))/h; return {label:g<0?'冲':g<0.1?'稳':'保',h,g};
}
export function intervalLayer(low,high,history){const a=layer(low,history),b=layer(high,history);return a.label===b.label?a.label:'跨档风险';}
export function rankInterval(score,segments){const s=segments.find(x=>x.score===+score); if(!s||!s.count)return null; return {low:s.cumulative-s.count+1,high:s.cumulative,sourceRow:s.row};}
export function eligibility(item,p,ctx){
 if([2020,2024].includes(+ctx.year))return {status:'待核验',reason:'该年度演示规则未配置，不沿用其他年度规则'};
 if(item.fixture){
  const path=pathOf(ctx); if(path.category!=='普通类'&&p.qualified!=='通过')return {status:p.qualified==='不通过'?'不符合':'待核验',reason:'缺少专业考试合格状态，不能默认通过'};
  if((path.structure==='grouped'||path.batch.includes('提前'))&&p.interview!=='通过')return {status:p.interview==='不通过'?'不符合':'待核验',reason:'面试／校考／资格名单需官方核对（演示）'};
  return {status:'演示通过',reason:'合成夹具条件满足；仍需人工核对章程及资格'};
 }
 if(p.first!=='物理')return {status:'不符合',reason:'该样例为物理类，与当前首选科目不一致'};
 if(item.requirement?.includes('化学')&&!p.seconds.includes('化学'))return {status:'不符合',reason:'该样例选科要求包含化学，当前档案未选化学'};
 if(!item.plan.count)return {status:'待核验',reason:'缺少与专业名称匹配的当年计划'};
 return {status:'演示通过',reason:'按本地样例解析的选科条件满足；来源与体检条件仍需人工核对'};
}
export function scoreModel(p,ctx){const path=pathOf(ctx);if(path.category!=='普通类'&&(p.score===''||p.professional===''||!Number.isFinite(+p.score)||!Number.isFinite(+p.professional)||!Number.isFinite(+p.professionalMax)||+p.professionalMax<=0))return {value:null,formula:'缺少有效的文化成绩、专业成绩或专业满分',note:'不可计算；空值与零分分别处理'}; if(path.category==='艺术类'){const c=+p.score/750*100,pr=+p.professional/+p.professionalMax*100;const w=p.direction==='戏剧影视导演'?.7:['美术与设计','书法'].includes(p.direction)?.6:.5;return {value:w*c+(1-w)*pr,formula:`${w} × (文化分 ÷ 750 × 100) + ${(1-w).toFixed(1)} × (专业分 ÷ ${p.professionalMax} × 100)`,note:'需求书 2026 公式的演示，2025 适用性及舍入规则待核验；不能用于正式排序'};}
 if(path.category==='体育类'){const divisor=path.level==='本科'?7.5:5;return {value:+p.score/divisor + +p.professional,formula:`文化分 ÷ ${divisor} + 专业原始分`,note:'需求书 2026 公式演示，非 2025 真实资格或排序结论'};}
 return {value:p.rank,formula:'个人文化位次；数值越小排名越靠前',note:'仅演示参数分层，不构成录取概率'};
}
export function syntheticItems(ctx){const p=pathOf(ctx); return Array.from({length:6},(_,i)=>({id:`FIX-${ctx.path}-${i}`,school:['辽东示范大学','滨海示范学院','沈北示范大学'][i%3],code:`DEMO${i}`,major:p.category==='艺术类'?['视觉传达设计','数字媒体艺术','播音与主持'][i%3]:p.category==='体育类'?['体育教育','社会体育指导','运动训练'][i%3]:p.structure==='grouped'?['提前批专业组 A','提前批专业组 B'][i%2]:'软件技术',majorCode:`0${i+1}`,region:'辽宁省',kind:'合成示例',subject:'物理类',batch:p.batch,fixture:true,requirement:'合成条件：以档案资格状态控制',plan:{count:p.round==='首轮'?10+i:2+i,fee:6000},history:[],source:'合成夹具，非真实院校或招生数据'}));}
export function candidateItems(items,ctx){if(+ctx.year!==2025)return syntheticItems(ctx);if(['ordinary','collect','collect2','early-b'].includes(ctx.path)){if(ctx.path==='early-b')return syntheticItems(ctx);if(ctx.path.startsWith('collect'))return items.slice(2,8).map((x,i)=>({...x,id:`${x.id}-${ctx.path}`,fixture:true,plan:{...x.plan,count:i+1},source:'征集轮次合成剩余计划，未使用首轮计划数'}));return items;}return syntheticItems(ctx);}
export function evaluate(item,p,ctx){const e=eligibility(item,p,ctx);const raw=item.history.filter(h=>h.year<ctx.year&&h.rank!=null);const ambiguous=new Set(raw.map(h=>h.year)).size!==raw.length;const history=ambiguous?[]:raw;const result=layer(p.rank,history.map(h=>h.rank));return {...e,...result,history,ambiguous,label:e.status==='演示通过'?result.label:e.status};}
export function generateDraft(pool,p,ctx,{target=6,risk='均衡',locked=[]}={}){
 if(!Number.isInteger(+target)||+target<1||+target>capacity(ctx))return {error:`目标数量须为 1–${capacity(ctx)}，这是当前演示容量`};
 if(locked.length>+target)return {error:'目标数量小于锁定项数量，请先解锁或增大目标数量'};
 const invalid=locked.find(x=>!pool.some(y=>y.id===x.id)||eligibility(x,p,ctx).status!=='演示通过');
 if(invalid)return {error:`锁定项「${invalid.major}」已不适用；请先处理锁定项，不会自动移除`};
 const valid=pool.filter(x=>eligibility(x,p,ctx).status==='演示通过'&&(!x.fixture?evaluate(x,p,ctx).history.length>=2:false));
 const order=risk==='保守'?['保','稳','冲']:risk==='进取'?['冲','稳','保']:['冲','稳','保'];
 const groups=order.map(label=>valid.filter(x=>evaluate(x,p,ctx).label===label));const chosen=[...clone(locked)];
 let i=0;while(chosen.length<+target&&groups.some(a=>a.length)){const group=groups[i++%groups.length];const x=group.shift();if(x&&!chosen.some(y=>y.id===x.id))chosen.push({...clone(x),locked:false});}
 return {items:chosen,shortfall:Math.max(0,+target-chosen.length),target:+target,risk};
}
export function planIssues(plan,p,ctx){const errors=[],warnings=[];if(plan.items.length>capacity(ctx))errors.push('志愿数量超过当前上下文容量');if(new Set(plan.items.map(i=>i.id)).size!==plan.items.length)errors.push('存在重复招生选项');for(const item of plan.items){const e=eligibility(item,p,ctx);if(e.status!=='演示通过')errors.push(`${item.major}：${e.reason}`);}
 if(!plan.items.length)warnings.push('方案尚未添加志愿');if(plan.items.length&&plan.items.every(x=>evaluate(x,p,ctx).label==='冲'))warnings.push('当前均为冲刺项，建议查看其他层级');if(plan.items.some(x=>evaluate(x,p,ctx).label==='资料不足'))warnings.push('部分条目缺少同模型可比历史，不提供分层');warnings.push('来源与真实资格尚未核验；所有结果仅作原型演示');return {errors,warnings};}
export function makePlan(ctx){return {id:`plan-${contextKey(ctx)}-${Date.now()}`,name:`${ctx.year} ${pathOf(ctx).label}方案`,context:clone(ctx),items:[],version:0,snapshot:null,status:'草稿'};}
export function commitPlan(current,incoming,expected,{profile,dataVersion,ruleVersion}){if(current&&current.version!==expected)return {conflict:true,current:clone(current)};const next=clone(incoming);next.version=(current?.version||0)+1;next.snapshot={planName:incoming.name,profile:clone(profile),items:clone(incoming.items),context:clone(incoming.context),dataVersion,ruleVersion,cutoff:incoming.context.cutoff,savedAt:new Date().toISOString(),provenance:'静态原型：本地资料未官方核验；模拟规则'};return {plan:next};}
export function parseCSV(text){const rows=[];let row=[],cell='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(cell);cell='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(Boolean))rows.push(row);row=[];cell='';}else cell+=c;}if(quoted)throw Error('CSV 引号未闭合');row.push(cell);if(row.some(Boolean))rows.push(row);return rows;}
export function auditCSV(rows){if(!rows.length)return {errors:['文件为空'],records:[]};const header=rows[0].map(x=>x.trim().replace(/^\uFEFF/,''));const required=['院校代码','专业代码','招生人数'];const errors=required.filter(h=>!header.includes(h)).map(h=>`缺少列：${h}`);const records=rows.slice(1).map((r,i)=>Object.fromEntries([...header.map((h,j)=>[h,r[j]??'']),['行号',i+2]]));const seen=new Set();records.forEach(r=>{for(const key of ['院校代码','专业代码']){if(!r[key]?.trim())errors.push(`第 ${r.行号} 行：${key} 不可为空`);}if(!/^\d+$/.test(r['招生人数']||'')||+r['招生人数']<0)errors.push(`第 ${r.行号} 行：招生人数应为非负整数`);const key=r['院校代码']+':'+r['专业代码'];if(seen.has(key))errors.push(`第 ${r.行号} 行：重复院校专业键 ${key}`);seen.add(key);});return {errors,records};}



