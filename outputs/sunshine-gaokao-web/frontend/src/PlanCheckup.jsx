import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ArrowLeft, ArrowRight, Check, ClipboardCheck, LocateFixed} from 'lucide-react';
import {Dialog} from './Dialog';
import {request} from './api';
import {lockMode} from './plan-order';

const levels={BLOCK:'条件冲突',REVIEW:'需要确认',PREFERENCE:'偏好偏离'};
function Review({plan,onClose,onReplaced}) {
  const [report,setReport]=useState(null), [level,setLevel]=useState('BLOCK'), [limit,setLimit]=useState(8);
  const [source,setSource]=useState(null), [alternatives,setAlternatives]=useState(null), [picked,setPicked]=useState(null);
  const [pending,setPending]=useState(''), [error,setError]=useState(''), [stale,setStale]=useState(false), [retry,setRetry]=useState(0);
  const live=useRef(true), sequence=useRef(0), writing=useRef(false);
  const base='/me/plans/'+encodeURIComponent(plan.id);
  const close=useCallback(()=>{if(!writing.current)onClose();},[onClose]);
  useEffect(()=>{live.current=true;return ()=>{live.current=false;};},[]);
  useEffect(()=>{
    let current=true;
    setError('');setReport(null);setPending('report');
    request(base+'/checkup').then(result=>{
      if(!current)return;
      if(result.version!==plan.version) {setStale(true);setError('方案已有新版本。请关闭窗口，载入最新版本后重新体检。');return;}
      setReport(result);setLevel(Object.keys(levels).find(key=>result.counts[key]>0)||'BLOCK');
    }).catch(err=>{if(current)setError(err.message);}).finally(()=>{if(current)setPending('');});
    return ()=>{current=false;};
  },[base,plan.version,retry]);
  function locate(id) {
    close();
    requestAnimationFrame(()=>{
      const row=document.getElementById('plan-option-'+id);
      row?.focus({preventScroll:true});
      row?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    });
  }
  function fail(err) {
    if(err.status===409)setStale(true);
    setError(err.status===409?'档案或方案已有更新。请关闭窗口，载入最新版本后重新体检。':err.message);
  }
  function overview() {
    sequence.current++;setSource(null);setPicked(null);setAlternatives(null);setError('');setPending('');
  }
  async function candidates(item) {
    const serial=++sequence.current;
    setSource(item);setPicked(null);setAlternatives(null);setError('');setPending('alternatives');
    try {
      const data=await request(base+'/alternatives?optionId='+encodeURIComponent(item.id)+'&version='+plan.version);
      if(live.current&&sequence.current===serial){
        if(data.version!==plan.version||data.profileVersion!==report.profileVersion){setStale(true);setError('档案或方案已有更新，请重新打开体检。');}
        else setAlternatives(data);
      }
    } catch(err){if(live.current&&sequence.current===serial)fail(err);}
    finally{if(live.current&&sequence.current===serial)setPending('');}
  }
  async function replace() {
    if(!picked||!alternatives||writing.current||stale)return;
    writing.current=true;setPending('save');setError('');
    try {
      const saved=await request(base+'/replace',{version:alternatives.version,profileVersion:alternatives.profileVersion,optionId:source.id,replacementId:picked.id});
      if(live.current)onReplaced(saved);
    } catch(err){if(live.current)fail(err);}
    finally{writing.current=false;if(live.current)setPending('');}
  }
  const filtered=report?.issues.filter(issue=>issue.severity===level)||[];
  const sourceIndex=source?plan.items.findIndex(item=>item.id===source.id)+1:0;
  return <Dialog wide title={source?'同档替换':'整表体检'} onClose={close}>
    <div className="audit-body">
      {!source&&<p className="audit-context">{plan.name} <span>第 {plan.version} 版</span></p>}
      {error&&<div className="audit-error" role="alert">{error} {!stale&&!source&&!report&&<button className="text-link" onClick={()=>setRetry(retry+1)}>重新读取</button>}</div>}
      {pending==='report'&&<p role="status">正在逐项核对选科、学费和偏好…</p>}
      {report&&!source&&<>
        <p className="audit-intro">{report.profileAvailable?'按最新报考档案与本方案的生成条件检查':'请先保存本年度报考档案，以完成选科检查和同档替换'} · 共 {report.total} 项志愿</p>
        <div className="audit-counts" role="group" aria-label="按问题类型查看">{Object.entries(levels).map(([key,label])=><button key={key} type="button" data-level={key} aria-pressed={level===key} onClick={()=>{setLevel(key);setLimit(8);}}><b>{report.counts[key]||0}<small> 项</small></b><span>{label}</span></button>)}</div>
        {filtered.length?<><ul className="audit-list">{filtered.slice(0,limit).map((issue,i)=><li key={[issue.id,issue.code,i].join('-')}><div className="audit-issue-heading"><span className="audit-position">第 {issue.position} 项</span><h3>{issue.school} <small>{issue.major}</small></h3></div><p>{issue.message}</p><div className="audit-issue-actions">
          <button type="button" className="text-link" onClick={()=>locate(issue.id)}><LocateFixed size={14}/>定位志愿</button>
          <button type="button" className="text-link" disabled={issue.locked||stale||!report.profileAvailable} onClick={()=>candidates(issue)}>{issue.locked?'志愿已锁定':'查看同档候选'}<ArrowRight size={14}/></button>
        </div></li>)}</ul>{filtered.length>limit&&<button className="button" type="button" onClick={()=>setLimit(limit+8)}>再显示 {Math.min(filtered.length-limit,8)} 条</button>}</>:<p className="audit-clear"><Check size={17}/>本次体检未发现“{levels[level]}”问题。</p>}
        {plan.items.length>0&&<label className="field audit-other"><span>查看其他位置的同档候选</span><select disabled={stale||!report.profileAvailable} value="" onChange={e=>{const item=plan.items.find(row=>String(row.id)===e.target.value);if(item)candidates(item);}}><option value="">选择志愿位置</option>{plan.items.map((item,i)=><option key={item.id} value={item.id} disabled={lockMode(item)!=='none'}>第 {i+1} 项 · {item.school} · {item.major}{lockMode(item)!=='none'?'（已锁定）':''}</option>)}</select></label>}
      </>}
      {source&&<>
        <button type="button" className="text-link" disabled={pending==='save'||stale} onClick={overview}><ArrowLeft size={14}/>返回体检结果</button>
        <div className="audit-from"><span>第 {sourceIndex} 项 · 当前志愿</span><h3>{source.school}</h3><p>{source.major}</p></div>
        {pending==='alternatives'&&<p role="status">正在查找符合条件的同档候选…</p>}
        {alternatives&&<><div className="audit-candidate-head"><h3>可替换志愿</h3><span>{alternatives.items.length} 项</span></div>
          {alternatives.notice&&<p className="audit-intro">{alternatives.notice}</p>}
          {!alternatives.items.length&&!alternatives.notice&&<p>当前条件下没有可用的同档候选。</p>}
          {alternatives.items.length>0&&<div className="audit-options" role="radiogroup" aria-label="选择替换志愿">{alternatives.items.map(candidate=><label className="audit-option" key={candidate.id}><input type="radio" name="replacement" checked={picked?.id===candidate.id} disabled={!!pending||stale} onChange={()=>setPicked(candidate)}/><span><strong>{candidate.school} · {candidate.major}</strong><small>{[candidate.riskLevel&&candidate.riskLevel+'档',candidate.province,candidate.city,candidate.tuition==null?'学费未公布':Number(candidate.tuition).toLocaleString('zh-CN')+' 元 / 年'].filter(Boolean).join(' · ')}</small>{candidate.reason&&<small>{candidate.reason}</small>}</span></label>)}</div>}
          {picked&&<div className="audit-confirm"><p>将第 {sourceIndex} 项换为 <strong>{picked.school} · {picked.major}</strong>，其余志愿保留原顺序。</p><button type="button" className="button primary" disabled={!!pending||stale} onClick={replace}>{pending==='save'?'正在保存…':'确认替换并保存'}</button></div>}
        </>}
      </>}
    </div>
  </Dialog>;
}

export default function PlanCheckup({plan,busy,onReplaced}) {
  const [open,setOpen]=useState(false);
  const close=useCallback(()=>setOpen(false),[]);
  return <><div className="audit-entry"><ClipboardCheck size={24} strokeWidth={1.5} aria-hidden="true"/><div><h3>整表体检</h3><p>{plan._edited?'先保存当前修改，再逐项检查。':'核对选科、学费和偏好，查看有问题的志愿及同档替代。'}</p></div><button className="button" type="button" disabled={busy||plan._edited||!plan.items.length} onClick={()=>setOpen(true)}>开始体检 <ArrowRight size={15}/></button></div>
    {open&&<Review plan={plan} onClose={close} onReplaced={saved=>{close();onReplaced(saved);}}/>}
  </>;
}
