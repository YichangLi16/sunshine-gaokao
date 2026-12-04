import React, {createContext,useContext,useEffect,useRef,useState} from 'react';
import {Bookmark,Check,Plus,Search,Trash2} from 'lucide-react';
import {request} from './api';
import {Dialog} from './Dialog';
import {CompareToggle,MajorComparison,MajorReading} from './MajorComparison';
import './favorites.css';

const Context=createContext(null);
const empty={items:[],searches:[]};
const filterText = s => [s.q,s.subject,s.province,s.city,s.ownership].filter(Boolean).join(' · ');

export function FavoritesProvider({user,year,active,onLogin,onSessionExpired,children}){
  const scope=(user?.username||'')+'|'+year;
  const current=useRef(scope);
  current.current=scope;
  const [saved,setSaved]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
  const [busy,setBusy]=useState(false),lock=useRef(null),sequence=useRef(0);
  const data=saved?.scope===scope ? saved : empty;
  const path=(suffix='',version='') => '/me/favorites'+suffix+'?year='+year+(version?'&version='+encodeURIComponent(version):'');
  async function refresh(){
    if(!user||lock.current===scope)return;
    const ticket=++sequence.current;
    setLoading(true);setError('');
    try{
      const next=await request(path());
      if(ticket===sequence.current&&current.current===scope)setSaved({...next,scope});
    }catch(e){if(ticket===sequence.current&&current.current===scope){
      setError(e.message);
      if(e.status===401){setSaved(null);onSessionExpired();}
    }}
    finally{if(ticket===sequence.current&&current.current===scope)setLoading(false);}
  }
  useEffect(()=>{
    if(!active||!user)return;
    refresh();
    function resume(){if(document.visibilityState==='visible')refresh();}
    document.addEventListener('visibilitychange',resume);
    return ()=>{sequence.current++;document.removeEventListener('visibilitychange',resume);};
  },[scope,active]);
  async function write(suffix,body,method,apply,version){
    if(lock.current===scope)throw new Error('正在保存上一项，请稍后重试');
    lock.current=scope;
    ++sequence.current;setLoading(false);setBusy(true);
    try{
      const value=await request(path(suffix,version),body,method);
      if(current.current===scope)setSaved(previous=>({...apply(previous?.scope===scope?previous:empty,value),scope}));
      return value;
    }catch(e){
      if(e.status===401&&current.current===scope){setSaved(null);onSessionExpired();}
      throw e;
    }finally{
      if(lock.current===scope){lock.current=null;setBusy(false);}
    }
  }
  const actions={
    add:item=>write('/'+item.id,undefined,'PUT',(p,row)=>({...p,items:[row,...p.items.filter(i=>i.id!==row.id)]})),
    remove:item=>write('/'+item.id,undefined,'DELETE',p=>({...p,items:p.items.filter(i=>i.id!==item.id)}),item.version),
    note:(item,note)=>write('/'+item.id+'/note',{version:item.version,note},'PUT',(p,row)=>({...p,items:p.items.map(i=>i.id===row.id?row:i)})),
    save:input=>write('/searches',input,'POST',(p,row)=>({...p,searches:[row,...p.searches.filter(s=>s.id!==row.id)]})),
    deleteSearch:id=>write('/searches/'+id,undefined,'DELETE',p=>({...p,searches:p.searches.filter(s=>s.id!==id)}))
  };
  return <Context.Provider value={{...data,...actions,user,year,loading,busy,onLogin,refresh,error,ready:saved?.scope===scope}}>{children}</Context.Provider>;
}

export function FavoriteToggle({option}){
  const ctx=useContext(Context),[fail,setFail]=useState('');
  const existing=ctx.items.find(row=>String(row.id)===String(option.id));
  const [confirm,setConfirm]=useState(null);
  async function toggle(){
    setFail('');
    if(!ctx.user){ctx.onLogin(option);return;}
    if(existing){setConfirm(existing);return;}
    try{await ctx.add(option);}catch(e){setFail(e.message);}
  }
  const disabled=Number(option.year)!==ctx.year||ctx.busy||Boolean(ctx.user&&(!ctx.ready||ctx.loading));
  return <span className="favorite-control">
    <button className="fav-toggle" type="button" aria-pressed={Boolean(existing)} aria-label={existing?'已存备选':'存为备选'} disabled={disabled} onClick={toggle}>
      {existing?<Check size={14}/>:<Bookmark size={14}/>} {existing?'已备选':'备选'}
    </button>
    {ctx.error&&!ctx.ready&&<button type="button" className="fav-link" onClick={ctx.refresh}>重试备选</button>}
    {fail&&!confirm&&<small role="alert">{fail}</small>}
    {confirm&&<span className="fav-inline-confirm" role="group" aria-label="确认移除备选">
      <small>{confirm.note?'连同个人备注一起移除？':'移除这个备选？'}</small>
      <button className="fav-link" type="button" disabled={ctx.busy} onClick={()=>setConfirm(null)}>取消</button>
      <button className="fav-link" type="button" disabled={ctx.busy} onClick={async()=>{
        try{await ctx.remove(confirm);setConfirm(null);}
        catch(e){setFail(e.message);setConfirm(null);if(e.status===409)await ctx.refresh();}
      }}>确认移除</button>
    </span>}
  </span>;
}

export function SaveSchoolSearch({criteria}){
  const ctx=useContext(Context);
  const [editing,setEditing]=useState(false),[name,setName]=useState(''),[error,setError]=useState('');
  const description=filterText(criteria);
  if(!description)return null;
  return <>
    <button className="fav-link" type="button" disabled={ctx.busy||Boolean(ctx.user&&(!ctx.ready||ctx.loading))} onClick={()=>{
      if(!ctx.user){ctx.onLogin();return;}
      setName(description.slice(0,60));setError('');setEditing(true);
    }}><Bookmark size={14}/>保存此筛选</button>
    {ctx.error&&!ctx.ready&&<button type="button" className="fav-link" onClick={ctx.refresh}>重试常用筛选</button>}
    {editing&&<Dialog title="保存常用筛选" onClose={()=>setEditing(false)}>
      <form onSubmit={async event=>{
        event.preventDefault();
        try{await ctx.save({...criteria,name:name.trim()});setEditing(false);}
        catch(e){setError(e.message);}
      }}><p>{description}</p><label className="field"><span>筛选名称</span>
        <input maxLength={60} required value={name} onChange={e=>setName(e.target.value)}/></label>
        {error&&<p role="alert">{error}</p>}
        <div className="modal-actions"><button className="button primary" disabled={!name.trim()||ctx.busy}>保存筛选</button></div>
      </form>
    </Dialog>}
  </>;
}

function NoteEditor({item,onClose}){
  const ctx=useContext(Context);
  const [note,setNote]=useState(item.note),[base,setBase]=useState(item),[error,setError]=useState(''),[conflict,setConflict]=useState(false);
  const latest=ctx.items.find(row=>row.id===item.id);
  return <Dialog title="个人备注" onClose={onClose}>
    <form onSubmit={async e=>{
      e.preventDefault();setError('');
      try{await ctx.note(base,note);onClose();}
      catch(err){setError(err.message);if(err.status===409){setConflict(true);await ctx.refresh();}}
    }}><h3>{item.school} · {item.major}</h3>
      <label className="field"><span>我的取舍理由</span><textarea maxLength={500} rows={4} value={note} onChange={e=>setNote(e.target.value)}/></label>
      {error&&<p role="alert">{error}</p>}
      {conflict&&<div className="fav-conflict">{latest && latest.version!==base.version?
        <><p>最新备注：{latest.note||'（空）'}</p><button className="button" type="button" onClick={()=>{setBase(latest);setConflict(false);setError('');}}>保留我的输入，基于新版继续编辑</button></>
        :<button className="button" type="button" onClick={ctx.refresh}>重新读取备选</button>}</div>}
      <div className="modal-actions"><span>{note.length} / 500</span><button className="button primary" disabled={ctx.busy||conflict}>保存备注</button></div>
    </form>
  </Dialog>;
}

export default function Favorites({onBrowse,onSearch,onAdd}){
  const ctx=useContext(Context);
  const [editor,setEditor]=useState(null),[deleting,setDeleting]=useState(null),[error,setError]=useState('');
  const [selection,setSelection]=useState([]),[comparison,setComparison]=useState(null),[original,setOriginal]=useState(null);
  const [differences,setDifferences]=useState(false),[reading,setReading]=useState(false);
  const selected=ctx.items.filter(item=>item.available&&selection.includes(item.id));
  async function compare(){
    setReading(true);setError('');
    try{
      const schools=[...new Set(selected.map(o=>o.schoolCode))];
      const results=await Promise.all(schools.map(code=>request('/explore/schools/'+encodeURIComponent(code)+'/options')));
      const options=results.flatMap(r=>r.items);
      const picks=selected.map(item=>options.find(o=>o.id===item.id&&o.year===ctx.year));
      if(picks.some(o=>!o))throw new Error('部分招生选项已变更，请刷新备选后重新选择');
      setDifferences(false);setComparison(picks);
    }catch(e){setError(e.message);}finally{setReading(false);}
  }
  return <section className="favorites-page"><header className="page-head"><div><h1>我的备选</h1><p>{ctx.year} 年辽宁普通本科 · 专业备选与常用院校筛选</p></div>
    <button className="button" type="button" disabled={ctx.busy||ctx.loading} onClick={ctx.refresh}>刷新备选</button></header>
    {(ctx.error||error)&&<p role="alert">{ctx.error||error}</p>}
    {ctx.loading&&!ctx.ready&&<p role="status">正在读取备选…</p>}
    {ctx.ready&&<>
    <section className="favorite-searches"><h2>常用筛选</h2>
    {ctx.searches.length?<ul>{ctx.searches.map(s=><li key={s.id}><button type="button" className="fav-search-open" onClick={()=>onSearch(s)}><Search size={16}/><span><b>{s.name}</b><small>{filterText(s)}</small></span></button><button type="button" className="fav-icon" aria-label={'删除筛选 '+s.name} onClick={()=>{setError('');setDeleting({search:s});}}><Trash2 size={15}/></button></li>)}</ul>
      :<p>在院校目录选择地区、科类等条件后，可保存并在这里再次使用。</p>}
    </section>
    <section className="favorite-list"><header><h2>备选专业 <small>{ctx.items.length}</small></h2>
    {selected.length>0&&<button type="button" className="button primary" disabled={selected.length<2||reading} onClick={compare}>{reading?'读取中…':'并排比较'}（{selected.length}/3）</button>}</header>
    {ctx.items.length===0?<div className="fav-empty"><Bookmark size={26}/><h3>还没有备选专业</h3><p>在招生专业旁点击「备选」，即可留存专业并写下取舍理由。</p><button className="button primary" onClick={onBrowse}>查院校与专业</button></div>:
      ctx.items.map(item=><article key={item.id} className="fav-row"><div><small>{item.subject} · {item.batch} · 专业代码 {item.majorCode}</small>
      <h3>{item.major}</h3><p>{item.school}</p>{item.note&&<p className="fav-note">{item.note}</p>}
      {!item.available&&<small>此版本招生选项已归档</small>}</div>
      <div className="fav-actions"><button className="button" onClick={()=>setEditor(item)}>{item.note?'编辑备注':'添加备注'}</button>
      {item.available&&<><CompareToggle option={item} picked={selected} restoring={reading} onToggle={()=>setSelection(ids=>ids.includes(item.id)?ids.filter(id=>id!==item.id):[...ids,item.id])}/>
        <button className="button" onClick={()=>onAdd(item)}><Plus size={14}/>加入方案</button></>}
      <button className="fav-icon" type="button" aria-label={'移除备选 '+item.school+' '+item.major} onClick={()=>{setError('');setDeleting({item});}}><Trash2 size={15}/></button></div></article>)}
    </section></>}
    {editor&&<NoteEditor item={editor} onClose={()=>setEditor(null)}/>}
    {comparison&&!original&&<MajorComparison picked={comparison} differences={differences} setDifferences={setDifferences} onClose={()=>setComparison(null)} read={setOriginal}/>}
    {original&&<Dialog wide title="招生选项原文" onClose={()=>setOriginal(null)}><h3>{original.school} · {original.major}</h3><MajorReading option={original} showOriginal/></Dialog>}
    {deleting&&<Dialog title={deleting.item?'移除备选及备注？':'删除常用筛选？'} onClose={()=>setDeleting(null)}>
      <p>{deleting.item?deleting.item.school+' · '+deleting.item.major:deleting.search.name}</p>
      {error&&<p role="alert">{error}</p>}<div className="modal-actions"><button className="button" onClick={()=>setDeleting(null)}>取消</button>
      <button className="button primary" disabled={ctx.busy} onClick={async()=>{
       try{if(deleting.item)await ctx.remove(deleting.item);else await ctx.deleteSearch(deleting.search.id);setDeleting(null);}
       catch(e){setError(e.message);if(e.status===409){setDeleting(null);await ctx.refresh();}}
      }}>确认移除</button></div></Dialog>}
  </section>;
}
