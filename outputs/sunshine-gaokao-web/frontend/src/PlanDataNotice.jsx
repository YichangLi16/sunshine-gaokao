import React,{useEffect,useState} from 'react';
import {request} from './api';
export default function PlanDataNotice({id,version}){
 const [state,setState]=useState(null),[retry,bump]=useState(0);
 useEffect(()=>{let live=true;setState(null);request('/me/plans/'+encodeURIComponent(id)+'/versions/'+version+'/data-changes').then(data=>live&&setState({data}),()=>live&&setState({failed:true}));return()=>{live=false};},[id,version,retry]);
 if(!state)return null;
 if(state.failed)return <p className="reference-label">未能检查招生资料变化。 <button className="text-link" type="button" onClick={()=>bump(i=>i+1)}>重试检查</button></p>;
 if(!state.data.items.length)return null;
 return <details className="catalog-changes"><summary>{state.data.items.length} 项招生资料有变化或需核对</summary><p>对照第 {version} 版保存时的招生目录</p>
 {state.data.items.map(x=><section key={x.position}><strong>第 {x.position} 项　{x.school} · {x.major}</strong>{x.status==='CHANGED'?<dl>{x.changes.map(change=><div key={change.field}><dt>{change.field}</dt><dd><span>{change.before||'未列明'}</span> → <b>{change.after||'未列明'}</b></dd></div>)}</dl>:<p>{x.status==='NOT_LISTED'?'当前目录未找到同代码选项，请核对院校和专业代码。':'当前目录有多条同代码记录，请查看院校详情。'}</p>}</section>)}</details>;
}
