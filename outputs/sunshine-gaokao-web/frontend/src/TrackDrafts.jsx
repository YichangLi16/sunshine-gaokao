import React,{useEffect,useState} from 'react';
import {Dialog} from './Dialog';
import {request} from './api';
import './track-drafts.css';

const base='/me/track-drafts';
const factsUrl='/explore/track-qualification';
const statuses={MATCHED_LISTED:'已满足可核对条件',NEEDS_INFO:'需补充信息',REVIEW:'需人工核对',MISMATCH:'条件不符'};
const checkLabels={PASS:'符合',FAIL:'不符',MISSING:'待填写',REVIEW:'人工核对'};
const directions={design:'美术与设计',calligraphy:'书法',directing:'戏剧影视导演',musicEducation:'音乐教育',musicPerformance:'音乐表演',dance:'舞蹈',acting:'戏剧影视表演',fashion:'服装表演',broadcasting:'播音与主持'};
const scopeFields=['year','track','phase','noticeId','batch','subject'];
const sameScope=(a,b)=>scopeFields.every(k=>String(a[k]??'')===String(b[k]??''));
const inputEntries=draft=>(draft?.entries??[]).map(({optionRef,facts})=>({optionRef,facts}));
const errorText=err=>err.status===409?'另一处已更新这份草案。请载入最新版后重新核对。':err.message;
const titleFor=d=>[d.batch,d.subject,d.phase==='collection'?'征集':'首轮'].join(' · ');
function details(d) {
  return d.phase==='collection'?(d.bulletinDate||d.entries?.[0]?.qualification.option.bulletinDate||'征集计划'): '首轮招生计划';
}
async function findDraft(row) {
  const {items}=await request(base);
  const match=items.find(d=>sameScope(d,row));
  return match?request(base+'/'+match.id):null;
}
function addOrUpdate(draft,row,facts) {
  const next=inputEntries(draft);
  const prior=next.findIndex(x=>x.optionRef===row.optionRef);
  const entry={optionRef:row.optionRef,facts};
  if(prior>=0) next[prior]=entry;
  else {
    const last=(draft?.entries??[]).findLastIndex(x=>x.qualification.option.schoolCode===row.schoolCode);
    next.splice(last>=0&&draft.majorsPerSchool>0?last+1:next.length,0,entry);
  }
  return next;
}

export function QualificationDialog({row,user,profile,onLogin,onClose,onSaved,initialDraft,hidden=false}) {
  const stored=initialDraft?.entries.find(x=>x.optionRef===row.optionRef)?.facts;
  const [facts,setFacts]=useState(()=>stored??{first:profile?.first||null,seconds:profile?.seconds||[],culture:profile?.score??null});
  const [result,setResult]=useState(null),[draft,setDraft]=useState(initialDraft??null);
  const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [refresh,setRefresh]=useState(0),[saved,setSaved]=useState('');
  useEffect(()=>{
    let active=true;
    setReady(false);setDraft(null);setError('');
    if(!user) return;
    (initialDraft&&refresh===0?Promise.resolve(initialDraft):findDraft(row)).then(d=>{
      if(active){
        setDraft(d);setReady(true);
        const existing=d?.entries.find(x=>x.optionRef===row.optionRef);
        if(existing?.facts && refresh===0){setFacts(existing.facts);setResult(null);}
      }
    }).catch(e=>{if(active)setError(errorText(e));});
    return ()=>{active=false;};
  },[row.optionRef,user,initialDraft,refresh]);
  function update(key,value) {
    setFacts(prev=>({...prev,[key]:value}));setResult(null);setError('');setSaved('');
  }
  async function check() {
    setBusy(true);setError('');setSaved('');
    try {setResult(await request(factsUrl,{optionRef:row.optionRef,facts}));}
    catch(e){setError(e.message);setResult(null);} finally{setBusy(false);}
  }
  async function save() {
    setBusy(true);setError('');
    try {
      const item=await request(base,{id:draft?.id??null,version:draft?.version??0,entries:addOrUpdate(draft,row,facts),adjustments:draft?.adjustments??{}},'PUT');
      setDraft(item);setSaved('已存入专项草案 · 第 '+item.version+' 版');onSaved?.(item);
    } catch(e){setError(errorText(e)); if(e.status===409)setReady(false);} finally{setBusy(false);}
  }
  const number=(label,key,max,step=1)=><label>{label}<input type="number" min="0" max={max} step={step} value={facts[key]??''}
    onChange={e=>update(key,e.target.value===''?null:Number(e.target.value))}/></label>;
  if(hidden)return null;
  return <Dialog title="专项资格核对" onClose={busy?()=>{}:onClose} wide>
    <div className="track-draft-body"><small>{titleFor(row)}{row.bulletinDate?' · '+row.bulletinDate:''}</small>
    <h3>{row.school} · {row.major}</h3><p>选科要求　{row.requirement||'见招生说明'}</p>
    {row.note&&row.note!=='null'&&<details><summary>招生备注</summary><p>{row.note}</p></details>}
    <fieldset className="track-facts" disabled={busy||Boolean(user&&!ready&&!error)}><legend>用于本专业核对的信息</legend>
    <div className="track-facts-grid"><label>首选科目<select value={facts.first??''} onChange={e=>update('first',e.target.value||null)}><option value="">请选择</option><option>物理</option><option>历史</option></select></label>
    <div><span>再选科目</span><div className="track-checks">{['化学','生物','思想政治','地理'].map(s=><label key={s}><input type="checkbox" checked={(facts.seconds??[]).includes(s)} onChange={e=>update('seconds',e.target.checked?[...(facts.seconds??[]),s]:(facts.seconds??[]).filter(x=>x!==s))} disabled={!(facts.seconds??[]).includes(s)&&(facts.seconds??[]).length>=2}/>{s}</label>)}</div></div>
    {number('文化课成绩','culture',770)}
    {row.track==='early' || /英语/.test(row.note||'') ? number('英语单科成绩','englishScore',150) : null}
    {(row.track==='early'||/面试/.test(row.note||''))&&<label>本项目面试结果<select value={facts.interview??''} onChange={e=>update('interview',e.target.value||null)}><option value="">尚未填写</option><option value="passed">合格</option><option value="failed">未通过</option></select></label>}
    {['art','sport'].includes(row.track)&&<>{number('专业统考成绩','professional',row.track==='sport'?100:300,'0.1')}<label>统考方向<select value={facts.direction??''} onChange={e=>update('direction',e.target.value||null)}><option value="">请选择</option>{Object.entries(row.track==='sport'?{sport:'体育'}:directions).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label></>}
    </div></fieldset>
    {result&&<div className="track-outcome"><strong>{statuses[result.status]}</strong><ul>{result.checks.map((c,i)=><li key={c.key+i}><b>{c.label} · {checkLabels[c.status]}</b><span>{c.message}</span>{c.evidence&&<small>{c.evidence}</small>}</li>)}</ul></div>}
    {error&&<p role="alert">{error}</p>}{saved&&<p role="status">{saved}</p>}
    <div className="track-draft-actions"><button className="button" disabled={busy} onClick={check}>{busy?'正在处理…':'核对条件'}</button>
    {!user?<button className="button" onClick={onLogin}>登录以保存草案</button>:<>
    {!ready&&error&&<button className="button" disabled={busy} onClick={()=>setRefresh(v=>v+1)}>载入最新版</button>}
    <button className="button primary" disabled={!ready||busy||!result||result.status==='MISMATCH'||Boolean(saved)} onClick={save}>保存到专项草案</button></>}
    </div></div>
  </Dialog>;
}

function move(items,index,step) {
  const next=[...items]; const [v]=next.splice(index,1);next.splice(index+step,0,v);return next;
}
function schoolGroups(entries,grouped) {
  const groups=[];
  for(const e of entries) {
    const row=e.qualification.option;
    if(grouped&&groups.at(-1)?.code===row.schoolCode)groups.at(-1).entries.push(e);
    else groups.push({code:row.schoolCode,school:row.school,entries:[e]});
  }
  return groups;
}
function OrderButtons({label,index,length,onMove,disabled}) {
  return <span className="track-order"><button type="button" title={'上移'+label} aria-label={'上移'+label} disabled={disabled||index===0} onClick={()=>onMove(-1)}>↑</button>
  <button type="button" title={'下移'+label} aria-label={'下移'+label} disabled={disabled||index+1===length} onClick={()=>onMove(1)}>↓</button></span>;
}
function DraftManager({onClose,onEdit,initialId}) {
  const [items,setItems]=useState([]),[draft,setDraft]=useState(null),[busy,setBusy]=useState(true),[error,setError]=useState('');
  const [confirm,setConfirm]=useState(null),[reload,setReload]=useState(0),[selected,setSelected]=useState(initialId??'');
  useEffect(()=>{
    let active=true;setBusy(true);setError('');setConfirm(null);
    (async()=>{const {items}=await request(base);
      const d=selected?await request(base+'/'+selected):null;
      if(active){setItems(items);setDraft(d);}
    })().catch(e=>{if(active)setError(errorText(e));}).finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[reload,selected]);
  async function persist(entries,adjustments) {
    setBusy(true);setError('');setConfirm(null);
    try {
      const d=await request(base,{id:draft.id,version:draft.version,entries:entries.map(({optionRef,facts})=>({optionRef,facts})),adjustments},'PUT');
      setDraft(d);setItems(rows=>rows.map(r=>r.id===d.id?d:r));
    } catch(e){setError(errorText(e));} finally{setBusy(false);}
  }
  async function remove() {
    if(confirm==='draft'||draft.entries.length===1){
      setBusy(true);setError('');
      try{await request(base+'/'+draft.id+'?version='+draft.version,undefined,'DELETE');setDraft(null);setSelected('');setConfirm(null);setReload(v=>v+1);}
      catch(e){setError(errorText(e));}finally{setBusy(false);}return;
    }
    const entries=draft.entries.filter(e=>e.optionRef!==confirm);const adjustments={...draft.adjustments};
    for(const k of Object.keys(adjustments)) if(!entries.some(e=>String(e.qualification.option.schoolCode)===k))delete adjustments[k];
    await persist(entries,adjustments);
  }
  async function download() {
    setBusy(true);setError('');
    try{
      const snapshot=await request(base+'/'+draft.id+'/export?version='+draft.version);
      const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json;charset=utf-8'}));
      const link=document.createElement('a');link.href=url;link.download=snapshot.year+'-'+snapshot.batch+'-'+snapshot.subject+'-v'+snapshot.version+'.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){setError(errorText(e));}finally{setBusy(false);}
  }
  const grouped=draft?.majorsPerSchool>0;const groups=draft?schoolGroups(draft.entries,grouped):[];
  return <Dialog title="我的专项草案" onClose={busy&&draft?()=>{}:onClose} wide><div className="track-draft-body">
    {error&&<p role="alert">{error} <button className="button" onClick={()=>{if(!draft)setSelected('');setReload(v=>v+1);}}>重新载入</button></p>}
    {!draft?<>{busy?<p role="status">正在读取草案…</p>:!items.length&&!error?<p>在「院校专业 → 专项与征集」选择专业，核对条件后即可保存。</p>:null}
      <div className="track-draft-list">{items.map(d=><button key={d.id} disabled={busy} onClick={()=>setSelected(d.id)}><b>{titleFor(d)}</b><span>{details(d)} · {d.itemCount} 项 · 第 {d.version} 版</span></button>)}</div></>:
    <><button className="text-link" disabled={busy} onClick={()=>{setDraft(null);setSelected('');}}>← 全部专项草案</button>
    <h3>{titleFor(draft)}</h3><p>{details(draft)} · 已选 {groups.length} / {draft.capacity} {grouped?'所院校':'个志愿'} · 第 {draft.version} 版</p>
    <ol className="track-draft-order">{groups.map((g,i)=><li key={g.entries[0].optionRef}>
      <div className="track-draft-line"><strong>{i+1}. {g.school}</strong><OrderButtons label={g.school} index={i} length={groups.length} disabled={busy} onMove={step=>persist(move(groups,i,step).flatMap(x=>x.entries),draft.adjustments)}/></div>
      {grouped&&<label>院校内专业调剂 <select value={draft.adjustments[g.code]===undefined?'':String(draft.adjustments[g.code])} disabled={busy} onChange={e=>{const a={...draft.adjustments};if(e.target.value==='')delete a[g.code];else a[g.code]=e.target.value==='true';persist(draft.entries,a);}}><option value="">未选择</option><option value="true">服从</option><option value="false">不服从</option></select></label>}
      {g.entries.map((e,j)=><div className="track-entry" key={e.optionRef}><div><b>{e.qualification.option.major}</b><span>{statuses[e.qualification.status]}</span></div>
        <div className="track-entry-tools">{grouped&&<OrderButtons label={e.qualification.option.major} index={j} length={g.entries.length} disabled={busy} onMove={step=>persist(groups.flatMap((x,idx)=>idx===i?move(x.entries,j,step):x.entries),draft.adjustments)}/>}
        <button className="text-link" disabled={busy} onClick={()=>onEdit(e.qualification.option,draft)}>查看与核对</button><button className="text-link" disabled={busy} onClick={()=>setConfirm(e.optionRef)}>移除</button></div></div>)}</li>)}</ol>
    {confirm?<div className="track-draft-actions" role="group"><span>{confirm==='draft'||draft.entries.length===1?'删除这份专项草案？':'从草案移除这个专业？'}</span>
      <button className="button" onClick={()=>setConfirm(null)}>取消</button><button className="button" disabled={busy} onClick={remove}>确认移除</button></div>:
    <div className="track-draft-actions"><button className="button primary" disabled={busy} onClick={download}>核对并导出 JSON</button>
      <button className="button" disabled={busy} onClick={()=>setConfirm('draft')}>删除草案</button></div>}</>}
  </div></Dialog>;
}
export function TrackDraftAccess({user,profile,onLogin}) {
  const [open,setOpen]=useState(false),[edit,setEdit]=useState(null),[initialId,setInitialId]=useState('');
  return <><button type="button" className="button" onClick={()=>{if(!user){onLogin?.();return;}setInitialId('');setOpen(true);}}>我的专项草案</button>
    {user&&open&&(edit?<QualificationDialog row={edit.row} user={user} profile={profile} initialDraft={edit.draft} onClose={()=>setEdit(null)} onSaved={d=>setInitialId(d.id)}/>:
      <DraftManager initialId={initialId} onClose={()=>setOpen(false)} onEdit={(row,draft)=>{setInitialId(draft.id);setEdit({row,draft});}}/>)}</>;
}
