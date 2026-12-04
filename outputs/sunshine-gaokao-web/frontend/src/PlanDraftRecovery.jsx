import React,{useState} from 'react';

export default function PlanDraftRecovery({recovery,current,onRestore,onDiscard}){
 const [confirm,setConfirm]=useState(false);
 const {draft,status}=recovery, conflict=status==='conflict';
 const currentRows=new Map(current.items.map(item=>[String(item.id),item]));
 const savedAt=new Date(draft.updatedAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});
 function downloadCopy(){
  const rows=draft.items.map((item,i)=>{
   const label=currentRows.get(String(item.id))??item.added;
   return [i+1,item.id,label?.school||'—',label?.major||'—',item.lockedPosition?'锁定位置':item.lockedContent?'锁定志愿':'无'].join('\t');
  });
  const text=['本地未保存草稿',draft.name,'基于云端第 '+draft.baseVersion+' 版','暂存于 '+new Date(draft.updatedAt).toLocaleString('zh-CN'),'序号\t志愿编号\t院校\t专业\t锁定',...rows].join('\r\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF',text],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='本地志愿草稿.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <section className="panel" aria-labelledby="local-draft-title">
  <h2 id="local-draft-title">{conflict?'云端已有更新':'发现未保存的草稿'}</h2>
  <p>此标签页在 {savedAt} 暂存了「{draft.name||'未命名方案'}」，共 {draft.items.length} 项，基于第 {draft.baseVersion} 版。</p>
  <p>{conflict?`云端现为第 ${current.version} 版。本地草稿保持原样，请先对照两份顺序，避免覆盖其他设备的修改。`:'恢复后可以继续编辑。点击保存方案，才会生成新的云端版本。'}</p>
  <details><summary>查看本地草稿顺序</summary>{draft.items.length?<ol>{draft.items.map(item=>{
   const label=currentRows.get(String(item.id))??item.added;
   return <li key={item.id}>{label?[label.school,label.major].filter(Boolean).join(' · '):'原志愿编号 '+item.id}
    {item.lockedPosition?'（锁定位置）':item.lockedContent?'（锁定志愿）':''}</li>;
  })}</ol>:<p>草稿里没有志愿项。</p>}</details>
  {conflict&&<details><summary>查看云端顺序 · 第 {current.version} 版</summary>{current.items.length?<ol>{current.items.map(item=><li key={item.id}>{item.school} · {item.major}</li>)}</ol>:<p>云端方案里没有志愿项。</p>}</details>}
  {confirm?<><p>丢弃后无法找回这份本地草稿。云端方案不会改变。</p><div className="modal-actions">
   <button type="button" className="button" onClick={()=>setConfirm(false)}>保留草稿</button>
   <button type="button" className="button primary" onClick={onDiscard}>确认丢弃</button></div></>:
   <div className="modal-actions"><button type="button" className="button" onClick={()=>setConfirm(true)}>丢弃草稿</button>
   {conflict?<button type="button" className="button" onClick={downloadCopy}>下载本地顺序留底</button>:<button type="button" className="button primary" onClick={onRestore}>恢复草稿</button>}</div>}
 </section>;
}
