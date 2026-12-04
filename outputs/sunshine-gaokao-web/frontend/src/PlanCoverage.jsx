import React,{useCallback,useEffect,useRef,useState} from 'react';
import {ArrowRight,Layers2} from 'lucide-react';
import {Dialog} from './Dialog';
import {request} from './api';
import './coverage.css';

const tiers=['冲','稳','保','未分档'];
const PAGE_SIZE=5;

function TierStrip({counts,total,label}) {
  return <div className="coverage-strip">
    <span>{label}</span>
    <div className="coverage-bar" aria-hidden="true">
      {tiers.map(tier=>counts[tier]>0&&<i key={tier} data-tier={tier} style={{width:(100*counts[tier]/total)+'%'}}/>)}
    </div>
    <div className="coverage-key">{tiers.filter(tier=>tier!=='未分档'||counts[tier]>0).map(tier=><span key={tier} data-tier={tier}>{tier} <b>{counts[tier]??0}</b></span>)}</div>
  </div>;
}

function Choice({item,addition}) {
  const location=[item.province,item.city!==item.province&&item.city].filter(Boolean).join(' · ');
  const feeText=item.tuition!=null&&String(item.tuition).trim()!==''?String(item.tuition).trim():'';
  const fee=feeText&&(/^\d+(\.\d+)?$/.test(feeText)?Number(feeText).toLocaleString('zh-CN')+' 元/年':feeText);
  return <div className={'coverage-choice'+(addition?' incoming':'')}>
    <span className="coverage-mobile-label">{addition?'换入':'原志愿'}</span>
    <strong>{item.school}</strong><span>{item.major}</span>
    <small>{[item.riskLevel||'未分档',location,fee].filter(Boolean).join(' · ')}</small>
    {addition&&item.reason&&<details><summary>替换依据</summary><p>{item.reason}</p></details>}
  </div>;
}

function Changes({changes}) {
  const [page,setPage]=useState(0);
  const pages=Math.ceil(changes.length/PAGE_SIZE);
  return <section className="coverage-differences" aria-label="建议替换的位置">
    <h3>建议替换的位置 <span>{changes.length} 项</span></h3>
    <div className="coverage-columns" aria-hidden="true"><span>位置</span><span>原志愿</span><span>建议换入</span></div>
    <ol>{changes.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE).map(change=><li key={change.position}>
      <span className="coverage-slot" aria-label={'第 '+change.position+' 项'}>{change.position}</span>
      <Choice item={change.from}/><Choice item={change.to} addition/>
    </li>)}</ol>
    {pages>1&&<div className="coverage-paging" aria-label="替换明细分页">
      <button type="button" disabled={page===0} onClick={()=>setPage(page-1)}>上一页</button>
      <span aria-live="polite">{page+1} / {pages}</span>
      <button type="button" disabled={page===pages-1} onClick={()=>setPage(page+1)}>下一页</button>
    </div>}
  </section>;
}

function PreferenceComparison({trial}) {
  const dimension=trial.dimension==='REGION'?'地区':'专业';
  return <section className="coverage-comparison" aria-label="偏好试算对比">
    <h3>补充{dimension}后的变化</h3>
    <p>原意向为{trial.originalTerms.join('、')}，此次加入{trial.terms.join('、')}。</p>
    <dl><div><dt>符合意向的方案外保档选项</dt><dd>{trial.baselineMatchedSafe} → <b>{trial.adjustedMatchedSafe}</b> 项</dd></div>
      <div><dt>按同一目标可排入的保档志愿</dt><dd>{trial.baselineAfterSafe} → <b>{trial.adjustedAfterSafe}</b> 项</dd></div></dl>
    {trial.newMatchedCount>0?<details><summary>查看新增匹配的 {trial.newMatchedCount} 项{trial.newMatchedCount>trial.newMatchedOptions.length?'（列出前 '+trial.newMatchedOptions.length+' 项）':''}</summary>
      <ul>{trial.newMatchedOptions.map(o=><li key={o.id}><b>{o.school}</b> · {o.major}<small>{[o.province,o.city!==o.province&&o.city].filter(Boolean).join(' · ')}</small></li>)}</ul></details>
      :<p>现有成绩、选科与硬性条件下，本次补充没有新增匹配的保档选项。</p>}
    <p>和沿用原偏好相比，换入建议中有 {trial.newSwapCount} 个不同的志愿。</p>
  </section>;
}

function CoverageDialog({plan,onClose,onReload,onProfile,onSaved}) {
  const [report,setReport]=useState(null),[target,setTarget]=useState('');
  const [name,setName]=useState(()=>(plan.name.slice(0,110)+' · 补保'));
  const [pending,setPending]=useState('preview'),[error,setError]=useState(null);
  const [requestNumber,setRequestNumber]=useState(0);
  const [requestedTarget,setRequestedTarget]=useState(null);
  const [dimension,setDimension]=useState(''),[terms,setTerms]=useState('');
  const [requestedAdjustment,setRequestedAdjustment]=useState(null),[original,setOriginal]=useState({});
  const saving=useRef(false);
  const alive=useRef(true);
  const base='/me/plans/'+encodeURIComponent(plan.id)+'/coverage';
  useEffect(()=>{alive.current=true;return ()=>{alive.current=false;};},[]);
  useEffect(()=>{
    let current=true;
    setPending('preview');setError(null);setReport(null);
    const payload={version:plan.version};
    if(requestedTarget!==null)payload.targetSafe=requestedTarget;
    if(requestedAdjustment)payload.adjustment=requestedAdjustment;
    request(base+'/preview',payload).then(data=>{
      if(current){setReport(data);setOriginal(data.originalPreferences||{});setTarget(String(data.targetSafe));}
    }).catch(e=>{if(current)setError(e);}).finally(()=>{if(current)setPending('');});
    return ()=>{current=false;};
  },[base,plan.version,requestedTarget,requestedAdjustment,requestNumber]);
  const close=useCallback(()=>{if(!saving.current)onClose();},[onClose]);
  const total=report?.total??plan.items.length;
  const valid=/^\d+$/.test(target)&&Number.isSafeInteger(Number(target))&&Number(target)>=1&&Number(target)<=total;
  const additions=[...new Set(terms.trim().split(/[,，、;；\s]+/).filter(Boolean))];
  const adjustment=dimension?{dimension,terms:additions}:null;
  const validAdjustment=!dimension||additions.length>0&&additions.length<=8&&additions.every(t=>t.length<=40)&&additions.some(t=>!original[dimension]?.includes(t));
  const changed=report!==null&&(Number(target)!==report.targetSafe||JSON.stringify(adjustment)!==JSON.stringify(requestedAdjustment));
  const stale=error?.status===409;
  const expired=error?.status===410;
  const needsProfile=error?.code==='PROFILE_REQUIRED';
  function calculate(event){
    event?.preventDefault();
    if(pending||saving.current||stale||!validAdjustment||(!valid&&target!==''))return;
    setRequestedTarget(valid?Number(target):null);setRequestedAdjustment(adjustment);setRequestNumber(i=>i+1);
  }
  async function save(event) {
    event.preventDefault();
    if(!report?.token||!valid||changed||pending||saving.current||!name.trim()||stale||expired)return;
    saving.current=true;setPending('save');setError(null);
    try{
      const copy=await request(base+'/save',{token:report.token,name:name.trim()});
      if(alive.current){onSaved(copy);onClose();}
    } catch(e){if(alive.current)setError(e);}
    finally{saving.current=false;if(alive.current)setPending('');}
  }
  const showReport=report&&!changed&&valid;
  return <Dialog title="保档分析" wide onClose={close}><div className="coverage-body">
    <p className="coverage-context"><strong>{plan.name}</strong><span>第 {plan.version} 版 · {plan.context?.subject}</span></p>
    {(report||requestedTarget!==null)&&<form onSubmit={calculate} className="coverage-target">
      <label><span>目标保档数</span><input type="number" min="1" step="1" max={total} required value={target}
        disabled={!!pending||stale} aria-describedby="coverage-target-limit" onChange={e=>setTarget(e.target.value)}/></label>
      <small id="coverage-target-limit">可设 1–{total} 项</small>
      {(original.REGION?.length>0||original.MAJOR?.length>0)&&<div className="coverage-preferences">
        <label><span>偏好范围</span><select value={dimension} disabled={!!pending||stale} onChange={e=>{setDimension(e.target.value);setTerms('');}}>
          <option value="">沿用原偏好</option>
          {original.REGION?.length>0&&<option value="REGION">补充意向地区</option>}
          {original.MAJOR?.length>0&&<option value="MAJOR">补充专业方向</option>}
        </select></label>
        {dimension&&<label className="coverage-additions"><span>{dimension==='REGION'?'补充地区':'补充专业'}</span>
          <input type="text" value={terms} maxLength={327} disabled={!!pending||stale} onChange={e=>setTerms(e.target.value)}
            aria-describedby="coverage-original-pref" placeholder={dimension==='REGION'?'例如 天津、河北':'例如 软件工程、网络空间安全'}/></label>}
        {dimension&&<small id="coverage-original-pref">原意向为{original[dimension]?.join('、')}。每次可补充 1–8 项，用顿号分开。</small>}
      </div>}
      <button className="button" type="submit" disabled={!!pending||!valid||!validAdjustment||stale}>重新试算</button>
    </form>}
    {pending==='preview'&&<p role="status" className="coverage-message">正在核对选科、锁定位置和可换入的保档专业…</p>}
    {error&&<div className="coverage-error" role="alert"><p>{error.message||'暂时无法连接，请重试。'}</p>
      {stale?<button type="button" onClick={()=>{close();onReload();}}>载入最新方案</button>
       :needsProfile&&onProfile?<button type="button" onClick={()=>{close();onProfile();}}>填写成绩档案</button>
       :(!report||expired)&&<button type="button" onClick={calculate}>重新读取预览</button>}
    </div>}
    {changed&&!pending&&!stale&&<p role="status" className="coverage-message">试算条件已修改，请重新试算。</p>}
    {showReport&&<div className="coverage-results">
      {report.comparison&&<PreferenceComparison trial={report.comparison}/>}
      <section className="coverage-result" aria-label="保档试算结果">
        <div className="coverage-result-head"><h3>{report.changes.length?'调整后的保档':'当前保档'}</h3>
          <p><b>{report.after['保']}</b><span> / {report.targetSafe} 项目标</span></p>
        </div>
        <div className="coverage-chart">
          <TierStrip label="原方案" counts={report.before} total={report.total}/>
          {report.changes.length>0&&<TierStrip label="补保后" counts={report.after} total={report.total}/>}
        </div>
        <p className="coverage-result-note">{report.remaining>0
          ? '按当前条件，距离目标还差 '+report.remaining+' 项。'
          :report.changes.length?'调整后可达到目标保档数。':'现有方案已达到目标保档数。'}
          <span>按最新档案和招生数据分档。</span></p>
      </section>
      <div className="coverage-explanation"><p>可换入的保档专业 <b>{report.eligibleSafe}</b> 项 <span>·</span> 已锁定的非保档志愿 <b>{report.lockedNonSafe}</b> 项</p>
        {report.reasons?.length>0&&<details open={!report.changes.length||!report.token}><summary>查看筛选依据</summary><ul>{report.reasons.map((reason,i)=><li key={i}>{reason}</li>)}</ul></details>}
      </div>
      {report.changes.length>0&&<Changes changes={report.changes}/>}
      {report.token&&report.changes.length>0&&<form className="coverage-save" onSubmit={save}>
        <label><span>新方案名称</span><input type="text" required maxLength={120} value={name} disabled={!!pending} onChange={e=>setName(e.target.value)}/></label>
        <button className="button primary" type="submit" disabled={!!pending||!name.trim()||stale||expired}>{pending==='save'?'正在保存…':'另存补保方案'}</button>
      </form>}
    </div>}
  </div></Dialog>;
}

export function CoverageOrigin({plan,plans}) {
  const origin=plan.generation.coverage;
  const source=plans.find(p=>p.id===origin.sourceId);
  return <section className="coverage-origin"><h3>补保方案记录</h3>
    <p>来源于{source?'「'+source.name+'」':'原方案'}第 {origin.sourceVersion} 版。另存时替换了 {origin.replaced} 项，保档由 <b>{origin.before['保']}</b> 项增至 <b>{origin.after['保']}</b> 项，目标为 {origin.targetSafe} 项。</p>
    {origin.adjustment&&<p>本次补充的{origin.adjustment.dimension==='REGION'?'地区':'专业'}为{origin.adjustment.terms.join('、')}。</p>}
    {plan.generation.profileChanged&&<small>档案已有更新，可重新分析当前保档覆盖。</small>}
  </section>;
}

export default function PlanCoverage({plan,busy,onSaved,onReload,onProfile}) {
  const [open,setOpen]=useState(false);
  const safe=plan.items.filter(item=>item.riskLevel==='保').length;
  const unranked=plan.items.filter(item=>!item.riskLevel).length;
  const eligible=plan.year===2026&&['本科批','常规批'].includes(plan.context?.batch)&&plan.context?.category==='普通类'&&plan.context?.level!=='专科';
  return <><div className="coverage-entry">
    <Layers2 size={23} strokeWidth={1.5} aria-hidden="true"/>
    <div><h3>保档覆盖</h3><p>{!eligible?'适用于 2026 年普通类本科批。':!plan.items.length?'添加志愿后，可分析保档缺口。'
      :plan._edited?'保存当前修改后可试算补保。'
      :'已标为保档 '+safe+' 项'+(unranked?' · '+unranked+' 项未分档':' · 共 '+plan.items.length+' 项志愿')}</p></div>
    <button className="button" type="button" disabled={!eligible||busy||plan._edited||!plan.items.length} onClick={()=>setOpen(true)}>分析保档 <ArrowRight size={15}/></button>
  </div>
  {open&&<CoverageDialog plan={plan} onClose={()=>setOpen(false)} onSaved={onSaved} onReload={onReload} onProfile={onProfile}/>}
  </>;
}
