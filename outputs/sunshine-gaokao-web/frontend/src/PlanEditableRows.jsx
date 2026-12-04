import React,{useState} from 'react';
import {ArrowDown,ArrowUp,Check,LockKeyhole,Search} from 'lucide-react';
import RankTrend from './RankTrend';
import PlanLocator from './PlanLocator';
import {PlanLocation} from './PlanFillingDetails';
import {captureLocks,changeLock,lockMode,orderEdit} from './plan-order';
import './plan-locks.css';
import './roster.css';

function RecommendationReason({item,plan}){
 const [open,setOpen]=useState(false);
 return <details className="item-reason" onToggle={event=>setOpen(event.currentTarget.open)}>
  <summary>为什么推荐这一项</summary>
  {open&&<><p>{item.reason}</p><RankTrend history={item.history} placement={item.placement} year={plan.year} personalRank={plan.generation?.rank}/></>}
 </details>;
}

export default function PlanEditableRows({plan,onChange,onSave,busy}){
 const [notice,setNotice]=useState(null);
 const [locating,setLocating]=useState(false);
 const items=plan.items;
 const savedLocks=plan.savedLocks??captureLocks(items);
 function edit(index,action){
  const result=orderEdit(items,savedLocks,index,action);
  if(result.reason){setNotice({id:items[index].id,text:result.reason});return;}
  setNotice(null);onChange({...plan,items:result.items,savedLocks});
 }
 function selectMode(index,mode){
  setNotice(null);onChange({...plan,items:changeLock(items,index,mode),savedLocks});
 }
 function locate(id){
  setLocating(false);
  requestAnimationFrame(()=>{
   const row=document.getElementById('plan-option-'+id);
   row?.focus({preventScroll:true});
   row?.scrollIntoView({block:'center',behavior:'instant'});
  });
 }
 return <section className="draft-roster" aria-label="志愿顺序">
  <header className="roster-tools">
   <div className="roster-heading"><h3>志愿顺序</h3><span>{items.length} 项</span></div>
   <div className="roster-actions">
    {plan._edited&&<button type="button" className="roster-save" onClick={onSave} disabled={busy}><Check size={15}/>保存修改</button>}
    <button type="button" onClick={()=>setLocating(true)}><Search size={15}/>查找志愿</button>
   </div>
  </header>
  {items.map((item,index)=>{
  const mode=lockMode(item),ordinal=index+1;
  return <div className="product-plan-row" key={item.id} id={'plan-option-'+item.id} tabIndex={-1}>
   <b>{ordinal}</b>
   <div><h3>{item.school}</h3><p>{item.major} · 专业代码 {item.majorCode} {item.riskLevel&&<span className={`risk-label risk-${item.riskLevel}`}>{item.riskLevel}</span>}</p>
    <PlanLocation item={item}/>{item.reason&&<RecommendationReason item={item} plan={plan}/>}
    <small className="reference-label">{item.subject} · {item.batch}</small>
    <div className="plan-lock-setting"><label data-locked={mode!=='none'}><LockKeyhole size={14} aria-hidden="true"/><select aria-label={`第${ordinal}项锁定方式`} value={mode} disabled={busy} onChange={event=>selectMode(index,event.target.value)}><option value="none">不锁定</option><option value="content">锁定志愿</option><option value="position">锁定位置</option></select></label>
     <small>{savedLocks.get(item.id)!==mode?'锁定设置已修改，保存方案后生效。':mode==='position'?`保留此志愿及第 ${ordinal} 位。`:mode==='content'?'保留此志愿，可以调整顺序。':''}</small>
    </div>
    {notice?.id===item.id&&<p className="plan-lock-notice" role="status">{notice.text}</p>}
   </div>
   <button className="round-button" aria-label={`上移第${ordinal}项`} disabled={busy||index===0} onClick={()=>edit(index,'up')}><ArrowUp size={16}/></button>
   <button className="round-button" aria-label={`下移第${ordinal}项`} disabled={busy||index===items.length-1} onClick={()=>edit(index,'down')}><ArrowDown size={16}/></button>
   <button type="button" className="button" aria-label={`移除第${ordinal}项`} disabled={busy} onClick={()=>edit(index,'remove')}>移除</button>
  </div>;
 })}
 {locating&&<PlanLocator items={items} onClose={()=>setLocating(false)} onLocate={locate}/>}
 </section>;
}
