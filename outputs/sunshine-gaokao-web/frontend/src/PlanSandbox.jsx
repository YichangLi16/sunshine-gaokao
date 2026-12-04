import React,{useState,useEffect,useRef,useCallback} from 'react';
import {GitCompareArrows,ArrowRight} from 'lucide-react';
import {request} from './api';
import {Dialog} from './Dialog';
import {BoundaryFields,boundarySummary} from './BoundaryFields';
import {compareScenario} from './scenario-diff';
import './sandbox.css';

const priorities={REGION_FIRST:'地域优先',MAJOR_FIRST:'专业优先'};
const strategies={BALANCED:'均衡',REACH:'多一点挑战',SAFE:'稳妥一些'};
const tabs=[['added','新增'],['removed','退出'],['moved','换位'],['unchanged','原位保留']];
const switches=[['relatedMajors','考虑相关专业'],['nearbyRegions','考虑周边地区'],['fillToCapacity','优先填满 112 项'],['aiAssisted','使用 DeepSeek 辅助匹配']];
function initial(snapshot,profile){
 const g=snapshot.plan.generation||{},p=g.preferences||{},fallback=(snapshot.profile??profile)?.preferences||{};
 const originalPriority=p.sortPriority||g.sandbox?.priority||'REGION_FIRST';
 return {boundaries:p.boundaries||{},majors:p.majors??fallback.majors??'',provinces:p.provinces??'',budget:p.budget===null?'':p.budget??fallback.budget??'',strategy:p.strategy||g.strategy||'BALANCED',relatedMajors:p.relatedMajors??true,nearbyRegions:p.nearbyRegions??true,fillToCapacity:p.fillToCapacity??true,aiAssisted:p.aiAssisted??false,priority:originalPriority};
}
function Baseline({snapshot,current}){
 const p=snapshot.plan.generation?.preferences,who=snapshot.profile??current;
 return <section className="sb-baseline"><div className="sb-caption">对照基准 · 第 {snapshot.plan.version} 版</div><h3>{snapshot.plan.name}</h3>
 <p>{snapshot.plan.year} 年 · {snapshot.plan.context?.subject} · 已填 {snapshot.plan.items.length} 项。{who?(snapshot.profile?'沿用保存时的档案：':'原版未附档案，将使用本年度当前档案：')+who.score+' 分，'+[who.first,...(who.seconds||[])].filter(Boolean).join('、')+'。':'尚无成绩档案，请先到「我的空间」保存成绩和选科。'}</p>
 {p?<p>原偏好：{p.majors||'不限专业'} · {p.provinces||'不限地区'} · {p.budget==null?'不限学费':'每年不超过 '+p.budget+' 元'} · {priorities[p.sortPriority]||'地域优先'} · {strategies[p.strategy]||'均衡'}</p>:<p>此版本没有保存生成偏好，可自行设定本次试算条件。</p>}
 {boundarySummary(p?.boundaries).length>0&&<p>{boundarySummary(p.boundaries).join(' · ')}</p>}
 {p&&<details><summary>原方案的扩展设置</summary><p>{switches.map(([key,label])=>label+'：'+(p[key]===true?'已开启':p[key]===false?'未开启':'未记录')).join('；')}</p></details>}
 <small>只比较这个已保存版本；编辑器内尚未保存的改动不会进入试算。</small></section>;
}
function MatchNotes({item}){
 const major=item.majorMatch==='不限'?'不限专业':item.majorMatch;
 const fill=item.fillReason==='补齐备选专业'||major==='补齐备选专业';
 const tags=[major||'',item.fillReason&&item.fillReason!==major?item.fillReason:'',[true,1,'1'].includes(item.lockedPosition)?'已锁定位置':''].filter(Boolean);
 return tags.length?<span className="sb-match-notes">{tags.map(t=><span key={t} className={fill&&t==='补齐备选专业'?'sb-fill-tag':''}>{t}</span>)}</span>:null;
}
function Difference({before,after}){
 const diff=React.useMemo(()=>compareScenario(before,after),[before,after]);
 const [tab,setTab]=useState(()=>tabs.find(([k])=>diff[k].length)?.[0]||'added'),[page,setPage]=useState(0);
 const rows=diff[tab],pages=Math.ceil(rows.length/8);
 return <section className="sb-comparison"><h3>志愿变化</h3><p>原方案 {before.length} 项，试算 {after.length} 项；其中 {diff.retained} 项两份都有。</p>
 {tab==='moved'&&diff.moved.length>0&&<small>换位按实际序号比较，也包含新增或退出其他志愿造成的顺延、前移。</small>}
 <div className="sb-tabs" role="group" aria-label="按变化类型查看">{tabs.map(([key,label])=><button type="button" key={key} aria-pressed={tab===key} onClick={()=>{setTab(key);setPage(0);}}>{label} <b>{diff[key].length}</b></button>)}</div>
 {!rows.length?<p className="sb-no-change">没有{tabs.find(t=>t[0]===tab)[1]}的志愿。</p>:<ol className="sb-rows">{rows.slice(page*8,page*8+8).map(({item,beforePosition,afterPosition})=><li key={item.id}><div><b>{item.school}</b> · {item.major}<small>{[item.schoolCode&&'院校 '+item.schoolCode,item.majorCode&&'专业 '+item.majorCode,item.riskLevel&&item.riskLevel+'档'].filter(Boolean).join(' · ')}</small><MatchNotes item={item}/></div><span>{beforePosition===null?'新增': '原 #'+beforePosition} → {afterPosition===null?'退出':'现 #'+afterPosition}</span></li>)}</ol>}
 {pages>1&&<div className="sb-pages"><button type="button" className="button" disabled={page===0} onClick={()=>setPage(page-1)}>上一页</button>{page+1} / {pages}<button type="button" className="button" disabled={page+1===pages} onClick={()=>setPage(page+1)}>下一页</button></div>}</section>;
}
function Trial({plan,profile,onSaved,onExit}){
 const [snapshot,setSnapshot]=useState(null),[loadTry,loadAgain]=useState(0),[form,setForm]=useState(null);
 const [pending,setPending]=useState(''),[error,setError]=useState(''),[result,setResult]=useState(null),[name,setName]=useState('');
 const alive=useRef(true),write=useRef(false),activeJob=useRef(false);
 const base='/me/plans/'+encodeURIComponent(plan.id), close=useCallback(()=>{if(!write.current)onExit();},[onExit]);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{let live=true;setError('');request(base+'/versions/'+plan.version).then(data=>{if(live){setSnapshot(data);setForm(initial(data,profile));}}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[base,plan.version,profile,loadTry]);
 const set=(key,value)=>setForm(prev=>({...prev,[key]:value}));
 async function preview(e){
  e.preventDefault();if(activeJob.current||!form)return;activeJob.current=true;setPending('preview');setError('');
  try{const {priority,...pref}=form;const res=await request(base+'/sandbox/preview',{sourceVersion:snapshot.plan.version,priority,preferences:{...pref,year:snapshot.plan.year,count:112,budget:form.budget===''?null:Number(form.budget)}});
   if(alive.current){setResult(res);const label=priorities[form.priority];setName(snapshot.plan.name.slice(0,110)+' · '+label);}
  }catch(err){if(alive.current)setError(err.message);}finally{activeJob.current=false;if(alive.current)setPending('');}
 }
 async function save(e){
  e.preventDefault();if(activeJob.current||!name.trim()||!result)return;
  activeJob.current=true;write.current=true;setPending('save');setError('');
  try{const copy=await request(base+'/sandbox/save',{token:result.token,name:name.trim()});if(alive.current){onSaved(copy);onExit();}}
  catch(err){if(alive.current){if(err.status===409)setResult(null);setError(err.message);}}
  finally{activeJob.current=false;write.current=false;if(alive.current)setPending('');}
 }
 return <Dialog wide title="方案沙盘" onClose={close}><div className="sb-layout">
 {!snapshot?<>{!error?<p role="status">正在读取原方案…</p>:<p role="alert">{error} <button type="button" className="button" onClick={()=>loadAgain(v=>v+1)}>重新读取</button></p>}</>:<>
 <Baseline snapshot={snapshot} current={profile}/>
 {!result?<form className="sb-trial" onSubmit={preview}><fieldset disabled={!!pending}><legend>换一种偏好，看看会怎么填</legend>
 <div className="sb-priorities">{Object.entries(priorities).map(([id,label])=><label key={id}><input type="radio" name="sandboxPriority" checked={form.priority===id} onChange={()=>set('priority',id)}/><span><b>{label}</b><small>{id==='REGION_FIRST'?'同组先看离意向城市有多近':'同组先看是否属于意向专业'}</small></span></label>)}</div>
 <div className="sb-grid"><label className="field"><span>意向专业</span><input value={form.majors} maxLength={500} placeholder="例如：计算机、软件工程" onChange={e=>set('majors',e.target.value)}/></label><label className="field"><span>意向地区</span><input value={form.provinces} maxLength={500} placeholder="例如：北京、天津" onChange={e=>set('provinces',e.target.value)}/></label>
 <label className="field"><span>学费上限（元 / 年）</span><input type="number" min="0" max="2147483647" step="1" placeholder="不限" value={form.budget} onChange={e=>set('budget',e.target.value)}/></label><label className="field"><span>冲稳保配比策略</span><select value={form.strategy} onChange={e=>set('strategy',e.target.value)}>{Object.entries(strategies).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>
 <details className="sb-boundaries"><summary>必须满足与明确排除{boundarySummary(form.boundaries).length>0?' · 已设 '+boundarySummary(form.boundaries).length+' 栏':''}</summary><p>必须条件按栏同时满足，任一排除条件命中即跳过。多个词可用顿号分隔。</p><BoundaryFields kind="required" values={form.boundaries} onChange={v=>set('boundaries',v)}/><BoundaryFields kind="excluded" values={form.boundaries} onChange={v=>set('boundaries',v)}/></details>
 <div className="sb-switches">{switches.map(([k,v])=><label key={k}><input type="checkbox" checked={form[k]} onChange={e=>set(k,e.target.checked)}/>{v}</label>)}</div>
 {form.fillToCapacity&&<p className="sb-hint">填满模式会扩大地区，并在必要时补入其他专业；必须条件、明确排除、选科、预算与已保存的锁定项仍须满足。</p>}
 {form.aiAssisted&&<p className="sb-hint">开启后，将向 DeepSeek 发送专业、地区偏好与候选目录以辅助排序。</p>}
 </fieldset>{pending==='preview'&&<div role="status" className="sb-working"><progress aria-label="试算进度"/>正在匹配志愿，原方案保持不变…</div>}
 {error&&<p role="alert" className="planner-error">{error}</p>}
 <div className="sb-actions"><button type="button" className="button" onClick={close}>取消</button><button type="submit" className="button primary" disabled={!!pending||(snapshot.profile??profile)?.score==null}>开始试算 <ArrowRight size={15}/></button></div></form>:<>
 <div className="sb-result-caption"><b>试算结果 · {priorities[result.priority]}</b><small>{form.majors||'不限专业'} · {form.provinces||'不限地区'} · {strategies[form.strategy]}</small>
 {result.profile&&<small>本次使用{result.profileBasis==='SAVED_SNAPSHOT'?'原版':'当前'}档案 · {result.profile.score} 分 · {result.profile.first}类</small>}</div>
 <Difference before={snapshot.plan.items} after={result.items}/><form onSubmit={save} className="sb-save"><label className="field"><span>新方案名称</span><input aria-label="沙盘新方案名称" value={name} maxLength={120} required disabled={!!pending} onChange={e=>setName(e.target.value)}/></label>
 <p>另存后会在「我的方案」中新增一份，原方案与未保存的编辑继续保留。{result.expiresAt&&<small> 此预览保留至 {new Date(result.expiresAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})}。</small>}</p>
 {error&&<p role="alert" className="planner-error">{error}</p>}<div className="sb-actions"><button type="button" className="button" onClick={close} disabled={!!pending}>放弃试算</button><button type="button" className="button" disabled={!!pending} onClick={()=>{setResult(null);setError('');}}>调整条件</button><button type="submit" className="button primary" disabled={!!pending||!name.trim()}>{pending==='save'?'正在保存…':'另存为新方案'}</button></div></form></>}
 </>}</div></Dialog>;
}
export default function PlanSandbox({plan,profile,onSaved,disabled}){
 const [open,setOpen]=useState(false),close=useCallback(()=>setOpen(false),[]);
 return <><button type="button" className="button" disabled={disabled} onClick={()=>setOpen(true)}><GitCompareArrows size={16}/>方案沙盘</button>{open&&<Trial plan={plan} profile={profile} onSaved={onSaved} onExit={close}/>}</>;
}
