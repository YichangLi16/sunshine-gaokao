import React,{useEffect,useState} from 'react';
import {Download,Printer} from 'lucide-react';
import {request} from './api';
import {Dialog} from './Dialog';
import {feeOf,specified} from './major-reading';
import './plan-exports.css';

const versionPageSize=8;

function savedTime(value){
  const date=new Date(value);
  return value&&!Number.isNaN(date.valueOf())?date.toLocaleString('zh-CN',{hour12:false,timeZone:'Asia/Shanghai'}):'未记录';
}

function VersionList({data,page,setPage,onSelect}){
  return <>
    <p className="version-list-note">选择保存版本，核对志愿顺序或下载当时的方案。</p>
    {data.items.length?<div className="table-scroll"><table><thead><tr><th>版本</th><th>方案名称</th><th>志愿数</th><th>保存时间</th><th>操作</th></tr></thead>
      <tbody>{data.items.map(row=><tr key={row.version}><td>第 {row.version} 版</td><td>{row.name}</td><td>{row.itemCount}</td><td>{savedTime(row.savedAt)}</td><td><button className="button" onClick={()=>onSelect(row.version)}>查看第 {row.version} 版</button></td></tr>)}</tbody></table></div>:<p>还没有保存记录。</p>}
    {data.total>versionPageSize&&<div className="pagination"><button className="button" disabled={page===1} onClick={()=>setPage(page-1)}>上一页</button><span>{page} / {Math.ceil(data.total/versionPageSize)}</span><button className="button" disabled={page*versionPageSize>=data.total} onClick={()=>setPage(page+1)}>下一页</button></div>}
  </>;
}

const reviewLabels={BLOCK:'存在冲突',REVIEW:'需人工核对',PREFERENCE:'偏好提示'};

function ReviewItems({issues}){
  const rows=new Map();
  for(const issue of issues){
    const key=issue.position??issue.id;
    if(!rows.has(key))rows.set(key,[]);
    rows.get(key).push(issue);
  }
  return <ul>{[...rows].map(([key,group])=><li key={key}>
    <b>第 {group[0].position??'—'} 项 · {group[0].school} · {group[0].major}</b>
    {group.map((issue,i)=><p key={i}><span>{reviewLabels[issue.severity]||'提醒'}</span>{issue.message}</p>)}
  </li>)}</ul>;
}

function SavedReview({review}){
  const [open,setOpen]=useState(false);
  if(!review)return <p className="checklist-legacy">该版本保存时未记录核对结果。</p>;
  const counts=Object.keys(reviewLabels).filter(type=>review.counts?.[type]>0)
    .map(type=>review.counts[type]+' 项'+reviewLabels[type]).join(' · ');
  return <section className="checklist-review">
    <div><span>保存时核对</span><strong>{counts||'未记录到冲突或核对提醒'}</strong>
      {review.issues?.length>0&&<button type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'收起明细':'展开明细'}</button>}
    </div>
    {open&&<ReviewItems issues={review.issues}/>}
  </section>;
}

function SnapshotSheet({snapshot,base,version,dirty}){
  const [downloading,setDownloading]=useState(''),[error,setError]=useState('');
  const [printPreferences,setPrintPreferences]=useState(false);
  const {plan,profile}=snapshot;
  const rows=plan.items||[],context=plan.context||{};
  const issues=snapshot.review?.issues||[];
  const requiredIssues=issues.filter(issue=>issue.severity!=='PREFERENCE');
  const preferenceCount=issues.length-requiredIssues.length;
  const printedIssues=printPreferences?issues:requiredIssues;
  const exportUrl=format=>'/api'+base+'/export?version='+version+(format==='xlsx'?'&format=xlsx':'');
  async function download(event,format){
    event.preventDefault();
    if(downloading)return;
    setDownloading(format);setError('');
    try{
      const response=await fetch(exportUrl(format),{credentials:'same-origin'});
      if(!response.ok){
        const details=await response.json().catch(()=>null);
        throw new Error(details?.error?.message||'暂时无法导出，稍后可重试。');
      }
      const expected=format==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'application/json';
      if(!response.headers.get('content-type')?.toLowerCase().includes(expected))throw new Error('服务返回的文件格式有误，请稍后重试。');
      const file=await response.blob();
      const url=URL.createObjectURL(file),a=document.createElement('a');
      a.href=url;
      const safeName=(plan.name||'志愿方案').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').slice(0,90);
      a.download=safeName+'-第'+version+'版.'+format;
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
    }catch(e){setError(e instanceof TypeError?'网络连接中断，请重试下载。':e.message);}
    finally{setDownloading('');}
  }
  const scope=[plan.year&&plan.year+' 年','辽宁省',context.subject,context.batch].filter(Boolean).join(' · ');
  return <>
    {dirty&&<p className="checklist-unsaved">编辑页有未保存的修改。本次核对和导出使用第 {version} 版的保存内容。</p>}
    <div className="checklist-actions">
      <a className="button primary" aria-disabled={!!downloading} href={exportUrl('xlsx')} download onClick={e=>download(e,'xlsx')}><Download size={15} aria-hidden/>{downloading==='xlsx'?'正在下载…':'下载 Excel 核对表'}</a>
      <button className="button" onClick={()=>window.print()}><Printer size={15} aria-hidden/>打印核对表</button>
      {preferenceCount>0&&<label className="checklist-print-option"><input type="checkbox" checked={printPreferences} onChange={e=>setPrintPreferences(e.target.checked)}/>打印时附上偏好提示</label>}
      <a className="checklist-json" aria-disabled={!!downloading} href={exportUrl('json')} download onClick={e=>download(e,'json')}>{downloading==='json'?'正在下载…':'下载第 '+version+' 版 JSON'}</a>
    </div>
    {error&&<p className="checklist-error" role="alert">下载失败。{error}</p>}
    <article className="checklist-sheet" aria-label="志愿核对表">
      <div className="checklist-heading">
        <p>{scope}</p><h3>{plan.name||'志愿方案'}</h3>
        <div className="checklist-meta"><strong>第 {version} 版</strong><span>{rows.length} 项志愿</span><span>保存于 {savedTime(snapshot.savedAt)}</span></div>
      </div>
      <p className="checklist-profile">{profile?[profile.displayName,profile.score!=null&&profile.score+' 分',profile.rank!=null&&'位次 '+profile.rank].filter(Boolean).join(' · ')||'此版本未记录成绩':'保存时尚无考生档案'}</p>
      <SavedReview review={snapshot.review}/>
      {snapshot.review&&<p className="checklist-print-summary">本次打印包含 {requiredIssues.length} 条冲突或人工核对提醒、{printPreferences?preferenceCount:0} 条偏好提示。{!printPreferences&&preferenceCount>0&&'此保存版本另有 '+preferenceCount+' 条偏好提示，可在网页或 JSON 快照中查看。'}</p>}
      {rows.length?<div className="checklist-scroll" tabIndex={0} role="region" aria-label="志愿顺序与专业明细">
        <table className="checklist-table"><caption>志愿顺序与专业明细</caption>
          <thead><tr><th scope="col">顺序</th><th scope="col">院校 / 代码</th><th scope="col">专业 / 代码</th><th scope="col">选科要求</th><th scope="col">学费</th><th scope="col">分档</th></tr></thead>
          <tbody>{rows.map((item,i)=><tr key={i}><td>{item.position??i+1}</td>
            <td><b>{specified(item.school)||'—'}</b><small>{specified(item.schoolCode)||'—'}</small></td>
            <td><b>{specified(item.major)||'—'}</b><small>{specified(item.majorCode)||'—'}</small></td>
            <td>{specified(item.requirement)||'—'}</td><td>{feeOf(item.tuition)||'—'}</td><td>{specified(item.riskLevel)||'—'}</td></tr>)}</tbody>
        </table></div>:<p className="checklist-empty">此版本尚未添加志愿。</p>}
      <footer className="checklist-foot">个人志愿草案，正式填报请在辽宁省官方系统完成。</footer>
      {printedIssues.length>0&&<section className="checklist-review checklist-appendix"><h4>逐项核对提醒 · 第 {version} 版 · {printedIssues.length} 条</h4><ReviewItems issues={printedIssues}/></section>}
    </article>
  </>;
}

export default function PlanVersions({plan,startVersion,onClose}){
  const [page,setPage]=useState(1),[version,setVersion]=useState(startVersion),[retry,setRetry]=useState(0);
  const [result,setResult]=useState(null);
  const base='/me/plans/'+encodeURIComponent(plan.id);
  const path=version===null?base+'/versions?page='+page+'&size='+versionPageSize:base+'/versions/'+version;
  const key=path+'|'+retry;
  useEffect(()=>{
    let active=true;
    request(path).then(data=>{
      if(version!==null&&(!data?.plan||!Array.isArray(data.plan.items)||Number(data.plan.version)!==version))throw new Error('此版本的志愿记录无法读取。');
      if(active)setResult({key,data});
    }).catch(e=>{if(active)setResult({key,error:e instanceof TypeError?'网络连接中断，请重新载入。':e.message});});
    return ()=>{active=false;};
  },[path,key,version]);
  const ready=result?.key===key;
  return <Dialog wide title={version===null?'方案保存历史':'志愿核对与导出'} onClose={onClose}>
    {version!==null&&<button className="text-back checklist-versions" onClick={()=>setVersion(null)}>← 查看保存版本</button>}
    {!ready?<p role="status">正在读取已保存的版本…</p>:result.error?<p role="alert">{result.error} <button className="button" onClick={()=>setRetry(n=>n+1)}>重新载入</button></p>:version===null?
      <VersionList data={result.data} page={page} setPage={setPage} onSelect={setVersion}/>:
      <SnapshotSheet key={path} snapshot={result.data} version={version} base={base} dirty={plan._edited}/>}
  </Dialog>;
}

