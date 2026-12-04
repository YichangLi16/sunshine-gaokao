import React,{useEffect,useState} from 'react';
import {request} from './api';

export default function BatchCompatibility(){
  const [opened,setOpened]=useState(false);
  const [choices,setChoices]=useState([]);
  const [selected,setSelected]=useState([]);
  const [answer,setAnswer]=useState(null);
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  const params=new URLSearchParams(selected.map(id=>['choice',id])).toString();
  useEffect(()=>{
    if(!opened)return;
    let current=true;
    setError('');
    request('/explore/batch-rules?'+params).then(data=>{
      if(current){setChoices(data.choices);setAnswer({params,...data});}
    }).catch(e=>{if(current)setError(e.message);});
    return ()=>{current=false;};
  },[opened,params,retry]);
  const labels=Object.fromEntries(choices.map(c=>[c.id,c.label]));
  const result=answer?.params===params ? answer:null;
  return <details className="track-rules" onToggle={event=>setOpened(event.currentTarget.open)}>
    <summary>查看各批次志愿数量与兼报限制</summary>
    {opened && <><p>选择打算填报的批次和轮次，可查看志愿上限及省级公告列出的兼报冲突。</p>
      <label>添加填报批次 <select value="" onChange={e=>{if(e.target.value)setSelected(v=>[...v,e.target.value]);}}>
        <option value="">选择批次及轮次</option>{choices.filter(c=>!selected.includes(c.id)).map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
      <ul>{choices.filter(c=>selected.includes(c.id)).map(c=><li key={c.id}><div><strong>{c.label}</strong><span>最多 {c.capacity} 个{c.unit}志愿{c.majorsPerSchool>0 ? `，每校 ${c.majorsPerSchool} 个专业及专业服从选项` : ''}</span>
        {c.id==='earlyA1' && <span>香港中文大学、综合评价录取院校除外</span>}</div><button type="button" aria-label={'移除'+c.label} onClick={()=>setSelected(v=>v.filter(id=>id!==c.id))}>移除</button></li>)}</ul>
      {error?<p role="alert">{error} <button onClick={()=>setRetry(v=>v+1)}>重新读取</button></p>:!result?<p role="status">正在核对批次…</p>:<>
        {selected.length>=2 && <div role="status">{result.conflicts.length?<><strong>以下组合不能兼报</strong>{result.conflicts.map(c=><p key={c.left+c.right}>{labels[c.left]} 与 {labels[c.right]}（第 {c.clause} 项限制）</p>)}</>:'当前组合未触发公告列出的批次兼报限制。报考资格还需符合院校及专业要求。'}</div>}
        <a href={result.source} target="_blank" rel="noreferrer">查看辽宁省 2026 年志愿设置与兼报规定 ↗</a>
      </>}</>}
  </details>;
}
