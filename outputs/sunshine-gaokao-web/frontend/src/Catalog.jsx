import React,{useState,useEffect,useCallback} from 'react';
import {Search,Plus,ArrowUpRight,RefreshCw} from 'lucide-react';
import {request} from './api';
import {CampusPhoto,CampusCredit,hasCampusPhoto} from './CampusPhoto';
import {Dialog} from './Dialog';

const format=n=>Number(n).toLocaleString('zh-CN');
function Button({children,primary=false,...props}){return <button type="button" className={`button ${primary?'primary':''}`} {...props}>{children}</button>}
export default function Catalog({initialQuery,onAdd,busy}){
 const [q,setQ]=useState(initialQuery),[subject,setSubject]=useState(''),[page,setPage]=useState(1),[result,setResult]=useState({items:[],total:0}),[loading,setLoading]=useState(true),[error,setError]=useState(''),[retry,setRetry]=useState(0),[detail,setDetail]=useState(null);
 const closeDetail=useCallback(()=>setDetail(null),[]);
 useEffect(()=>{
  let live=true;setLoading(true);setError('');
  const timer=setTimeout(()=>request(`/catalog/options?q=${encodeURIComponent(q)}&subject=${encodeURIComponent(subject)}&page=${page}`).then(r=>{if(live)setResult(r);}).catch(e=>{if(live)setError(e.message);}).finally(()=>live&&setLoading(false)),200);
  return()=>{live=false;clearTimeout(timer);};
 },[q,subject,page,retry]);
 return <><div className="page-head"><div><h1>院校与专业</h1><p>找到想了解的方向，再放进自己的志愿草案。</p></div><span className="catalog-scope">2025 · 普通类本科批</span></div>
 <div className="search-panel panel"><div className="search-input"><Search size={20}/><input aria-label="搜索院校或专业" value={q} placeholder="搜索院校、专业或院校代码" onChange={e=>{setQ(e.target.value);setPage(1);}}/>{q&&<button onClick={()=>{setQ('');setPage(1);}} aria-label="清空搜索">清空</button>}</div><div className="filter-row"><select aria-label="招生科类" value={subject} onChange={e=>{setSubject(e.target.value);setPage(1);}}><option value="">全部科类</option><option>物理类</option><option>历史类</option></select><span>辽宁省 · 本科批</span></div></div>
 <div className="catalog-summary"><span aria-live="polite">{loading?'正在查找…':error?'查询未完成':`找到 ${format(result.total)} 个院校专业招生选项`}</span></div>
 {error?<div className="panel catalog-state" role="alert"><h2>暂时没能载入资料</h2><p>{error}</p><Button onClick={()=>setRetry(retry+1)}>重新查询<RefreshCw size={16}/></Button></div>:loading?<div className="catalog-loading" role="status">正在读取院校专业资料…</div>:!result.items.length?<div className="panel catalog-state"><h2>没有找到匹配的院校专业</h2><p>试试缩短关键词，或切换科类。</p><Button onClick={()=>{setQ('');setSubject('');setPage(1);}}>查看全部院校专业</Button></div>:<><div className="school-grid catalog-results">{result.items.map(item=><article className="school-card" key={item.id}>
 {hasCampusPhoto(item.school)&&<div className="school-photo-frame"><CampusPhoto school={item.school}/><CampusCredit school={item.school}/></div>}
 <div className="catalog-school"><div><small>院校代码 {item.schoolCode}</small><h2>{item.school}</h2></div><span>{item.subject}</span></div><h3 className="catalog-major">{item.major}<small>专业代码 {item.majorCode}</small></h3><div className="catalog-facts"><div><span>招生计划</span><b>{item.count??'—'}<small> 人</small></b></div><div><span>学费／年</span><b>{item.tuition?formatTuition(item.tuition):'待补充'}</b></div></div><p className="catalog-requirement">选科要求：{item.requirement||'资料未提供'}</p><div className="catalog-card-actions"><Button onClick={()=>setDetail(item)}>查看详情<ArrowUpRight size={15}/></Button><Button primary disabled={busy} onClick={()=>onAdd(item)}>加入草案<Plus size={15}/></Button></div>
 </article>)}</div><div className="pagination"><span>第 {page} / {Math.max(1,Math.ceil(result.total/12))} 页</span><Button disabled={page<=1} onClick={()=>setPage(page-1)}>上一页</Button><Button disabled={page*12>=result.total} onClick={()=>setPage(page+1)}>下一页</Button></div></>}
 {detail&&<Dialog title="招生选项详情" onClose={closeDetail}><div className="catalog-detail-heading"><small>{detail.schoolCode} · {detail.subject} · {detail.batch}</small><h2>{detail.school}</h2><h3>{detail.major} <small>专业代码 {detail.majorCode}</small></h3></div><dl className="catalog-detail-facts">{[['招生计划',`${detail.count??'待补充'} 人`],['选科要求',detail.requirement||'未提供'],['学制',detail.duration?`${detail.duration} 年`:'未提供'],['学费／年',detail.tuition?formatTuition(detail.tuition):'未提供'],['专业备注',detail.note||'资料未提供额外备注']].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><div className="modal-actions"><Button onClick={closeDetail}>返回列表</Button><Button primary disabled={busy} onClick={()=>{onAdd(detail);closeDetail();}}>加入草案<Plus size={15}/></Button></div></Dialog>}
 </>;
}
function formatTuition(value){return /^\d+(\.\d+)?$/.test(value)?`${format(value)} 元`:value;}

export function AddOptionDialog({item,plans,selected,busy,error,onClose,onConfirm}){
 const compatible=plans.filter(p=>p.context?.subject===item.subject);
 const [target,setTarget]=useState(compatible.find(p=>p.id===selected?.id)?.id||compatible[0]?.id||'new');
 return <Dialog title="加入志愿草案" onClose={onClose}><div className="catalog-detail-heading"><small>{item.subject} · {item.batch}</small><h2>{item.school}</h2><h3>{item.major}</h3></div>{error&&<div className="product-message error" role="alert">{error}</div>}<label className="field"><span>保存到哪份方案</span><select aria-label="目标方案" value={target} disabled={busy} onChange={e=>setTarget(e.target.value)}>{compatible.map(p=><option key={p.id} value={p.id}>{p.name} · {p.itemCount} 项</option>)}<option value="new">新建一份{item.subject}方案</option></select><small>只展示科类一致的方案；添加后立即保存。</small></label><div className="modal-actions"><Button onClick={onClose} disabled={busy}>取消</Button><Button primary disabled={busy} onClick={()=>onConfirm(target)}>{busy?'正在保存…':'确认加入'}<Plus size={16}/></Button></div></Dialog>;
}
