import React,{useEffect,useState} from 'react';
import {ArrowUpRight} from 'lucide-react';
import {request} from './api';

function Calculator({track,initialSubject,initialCulture}) {
  const [rules,setRules]=useState(null),[rulesError,setRulesError]=useState(''),[reload,setReload]=useState(0);
  const [fields,setFields]=useState({direction:'',batch:'undergrad',subject:initialSubject,culture:initialCulture,professional:''});
  const [query,setQuery]=useState(null),[answer,setAnswer]=useState(null),[error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    setRulesError('');
    request('/explore/track-formulas?'+new URLSearchParams({track})).then(data=>{if(active)setRules(data);})
      .catch(e=>{if(active)setRulesError(e.message);});
    return ()=>{active=false;};
  },[track,reload]);
  useEffect(()=>{
    if(!query)return;
    let active=true;
    request('/explore/track-composite?'+new URLSearchParams(query)).then(data=>{if(active)setAnswer({data,query});})
      .catch(e=>{if(active)setAnswer({message:e.message,query});});
    return ()=>{active=false;};
  },[query]);
  function update(key,value){setFields(f=>({...f,[key]:value}));setQuery(null);setError('');}
  if(!rules)return rulesError?<p role="status">{rulesError} <button type="button" onClick={()=>setReload(n=>n+1)}>重试</button></p>:<p role="status">正在读取计分规则…</p>;
  const direction=fields.direction||rules.directions[0].id;
  function submit(e){
    e.preventDefault();
    if(!/^\d{1,3}$/.test(fields.culture)||Number(fields.culture)>rules.cultureInputMax){setError('请填写含适用加分的文化课总成绩（0–'+rules.cultureInputMax+' 的整数）。');return;}
    if(!/^\d{1,3}(?:\.\d)?$/.test(fields.professional)||Number(fields.professional)>rules.professionalMax){setError('请按成绩单填写专业总成绩，范围为 0–'+rules.professionalMax+' 分，最多一位小数。');return;}
    setError('');setQuery({track,...fields,direction});
  }
  const current=query&&query===answer?.query?answer:null;
  const data=current?.data;
  const pending=query&&!current;
  return <div className="track-calc-body">
    <p>{rules.scope}</p>
    <form onSubmit={submit} noValidate>
      <label>批次<select aria-label="综合分批次" value={fields.batch} onChange={e=>update('batch',e.target.value)}><option value="undergrad">本科批</option><option value="vocational">高职（专科）批</option></select></label>
      {rules.directions.length>1&&<label>统考方向<select aria-label="综合分专业方向" value={direction} onChange={e=>update('direction',e.target.value)}>{rules.directions.map(d=><option value={d.id} key={d.id}>{d.label}</option>)}</select></label>}
      <label>首选科类<select aria-label="综合分科类" value={fields.subject} onChange={e=>update('subject',e.target.value)}><option>物理类</option><option>历史类</option></select></label>
      <label>文化分（含适用加分）<input aria-label="测算文化分" type="number" min="0" max={rules.cultureInputMax} step="1" value={fields.culture} onChange={e=>update('culture',e.target.value)}/></label>
      <label>专业统考总分<input aria-label="测算专业分" type="number" min="0" max={rules.professionalMax} step="0.1" placeholder={'满分 '+rules.professionalMax} value={fields.professional} onChange={e=>update('professional',e.target.value)}/></label>
      <button type="submit" className="button primary" disabled={Boolean(pending)}>{pending?'正在计算…':'计算综合分'}</button>
    </form>
    <div aria-live="polite">
      {(error||current?.message)&&<p>{error||current.message}</p>}
      {data&&<div className="track-calc-result">
        {data.status==='SCORED'?<strong>测算综合分 <b>{data.composite}</b></strong>:<strong>未达到本批次省级分数要求</strong>}
        <p>{data.directionLabel} · {data.subject} · {data.batch==='undergrad'?'本科批':'高职（专科）批'}</p>
        <dl><div><dt>文化控制线</dt><dd>{data.cultureLine} 分 · {data.culturePassed?'已达到':'未达到'}</dd></div>
          <div><dt>专业合格线</dt><dd>{data.professionalLine} 分 · {data.professionalPassed?'合格':'未达线'}（{data.professionalPassFrom} 分起认定合格）</dd></div>
          <div><dt>计算式</dt><dd>{data.formula}</dd></div></dl>
        <p>{data.rounding} 各校专业另有要求时，请查看招生章程。</p></div>}
    </div>
    <div className="track-calc-links">{rules.sources.map(s=><a className="track-link" key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.title}<ArrowUpRight size={12}/></a>)}</div>
  </div>;
}
export default function TrackComposite({track,subject,culture}){
  const [open,setOpen]=useState(false);
  return <details className="track-composite" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>平行志愿综合分测算</summary>
    {open&&<Calculator track={track} initialSubject={subject} initialCulture={culture}/>}
  </details>;
}
