import React,{useState,useEffect,useRef,useCallback} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {ArrowUpRight,Check,Plus,RefreshCw,ShieldCheck,FileText,X} from 'lucide-react';
import {request,session,authenticate,planItemsPayload,generatePlan,sessionEpoch,setRequestIdentity} from './api';
import {writePlanDraft,resolvePlanDraft,removePlanDraft,clearAccountDrafts,listPlanDrafts} from './local-plan-draft.js';
import PlanDraftRecovery from './PlanDraftRecovery';
import {AddOptionDialog} from './Catalog';
import Catalog from './Schools';
import {TrackDraftAccess} from './TrackDrafts';
import ScoreDistribution from './ScoreDistribution';
import Planner from './Planner';
import PlanReferenceDetails from './PlanReferenceDetails';
import PlanFillingDetails from './PlanFillingDetails';
import PreferenceExpansionDetails from './PreferenceExpansionDetails';
import PlanEditableRows from './PlanEditableRows';
import PlanVersions from './PlanVersions';
import {Dialog} from './Dialog';
import AssistantView from './AssistantView';
import PlanSandbox from './PlanSandbox';
import PlanCheckup from './PlanCheckup';
import PlanCoverage,{CoverageOrigin} from './PlanCoverage';
import PlanDataNotice from './PlanDataNotice';
import RankReplayReport from './RankReplayReport';
import AppChrome from './AppChrome';
import Favorites,{FavoritesProvider} from './Favorites';
import StudentHome from './StudentHome';
import './base.css';import './product.css';import './experience.css';import './decision.css';import './shell.css';
function Button({children,onClick,primary=false,disabled=false,type='button',...props}){return <button type={type} className={`button ${primary?'primary':''}`} onClick={onClick} disabled={disabled} {...props}>{children}</button>}
function Field({label,children,hint}){return <div className="field"><span>{label}</span>{children}{hint&&<small>{hint}</small>}</div>}
function Empty({title,children,action}){return <div className="empty"><FileText size={28}/><h3>{title}</h3><p>{children}</p>{action}</div>}
function App(){const year=2026;const [generationProgress,setGenerationProgress]=useState(null);const [page,setPage]=useState('home'),[user,setUser]=useState(null),[profile,setProfile]=useState(null),[plans,setPlans]=useState([]),[catalog,setCatalog]=useState({items:[],total:0}),[message,setMessage]=useState(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[authOpen,setAuthOpen]=useState(false),[selected,setSelected]=useState(null);const [pendingOption,setPendingOption]=useState(null);const [afterLogin,setAfterLogin]=useState(null);const closeAdd=useCallback(()=>setPendingOption(null),[]);
 const pendingFavorite=useRef(null),viewer=useRef(null),channel=useRef(null),sequence=useRef(0),navigation=useRef(0),base=useRef(null);
 const [catalogEntry,setCatalogEntry]=useState(null),[homeQuery,setHomeQuery]=useState('');
 const [recovery,setRecovery]=useState(null),[storageOk,setStorageOk]=useState(true),[confirmExit,setConfirmExit]=useState(false);
 const [localIds,setLocalIds]=useState([]);
 const refreshDrafts=(id=viewer.current?.id)=>setLocalIds(id?listPlanDrafts(id).map(d=>String(d.planId)):[]);
 function rememberViewer(u){viewer.current=u;setRequestIdentity(u);setUser(u);}
 function nav(next,entry=null){
  const ticket=++navigation.current, started=sessionEpoch();
  const change=()=>{if(ticket===navigation.current&&started===sessionEpoch())flushSync(()=>{setCatalogEntry(entry);setPage(next);});};
  if(document.startViewTransition&&!matchMedia('(prefers-reduced-motion: reduce)').matches)document.startViewTransition(change);else change();
  window.scrollTo({top:0,behavior:'instant'});
 }
 function resetPrivate(){
  ++sequence.current;++navigation.current;rememberViewer(null);base.current=null;pendingFavorite.current=null;
  setPage('home');setHomeQuery('');setCatalogEntry(null);setProfile(null);setPlans([]);setSelected(null);setPendingOption(null);setAfterLogin(null);
  setGenerationProgress(null);setRecovery(null);setLocalIds([]);setStorageOk(true);setConfirmExit(false);setBusy(false);setAuthOpen(false);setMessage(null);
 }
 function expired(){
  if(!viewer.current)return;
  resetPrivate();setAuthOpen(true);setMessage({text:'登录已失效。请重新登录原账号后打开方案，查看本标签页的草稿。',error:true});
 }
 async function action(fn){
  const ticket=++sequence.current;setBusy(true);setMessage(null);
  try{return await fn();}catch(e){if(ticket===sequence.current&&e.code!=='STALE_SESSION')setMessage({text:e.message,error:true});}
  finally{if(ticket===sequence.current)setBusy(false);}
 }
 async function refresh(who=viewer.current,targetYear=year){
  const started=sessionEpoch();
  const [c,p,ps]=await Promise.all([request('/explore/schools'),who?request('/me/profile?year='+targetYear):null,who?request('/me/plans'):[]]);
  if(started!==sessionEpoch())throw Object.assign(new Error('登录状态已变化'),{code:'STALE_SESSION'});
  setCatalog(c);setProfile(p);setPlans(ps.filter(p=>p.year===targetYear));refreshDrafts(who?.id);
 }
 useEffect(()=>{
  let live=true;
  window.addEventListener('gaokao:session-expired',expired);
  if(typeof BroadcastChannel!=='undefined'){
   channel.current=new BroadcastChannel('gaokao-account-state');
   channel.current.onmessage=({data})=>{
    if(data?.type==='logout'){
     clearAccountDrafts(data.owner);
     if(String(viewer.current?.id)!==String(data.owner))return;
    }else if(data?.type!=='login'||!viewer.current||String(viewer.current.id)===String(data.owner))return;
    resetPrivate();setMessage({text:'其他标签页的登录状态已更改，请重新登录。'});
   };
  }
  session().then(async u=>{if(live){rememberViewer(u);await refresh(u);}}).catch(e=>{if(live&&e.code!=='STALE_SESSION'&&!e.status)setMessage({text:'无法连接服务，请确认 Web 服务已启动。',error:true});}).finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;window.removeEventListener('gaokao:session-expired',expired);channel.current?.close();};
 },[]);
 function secure(next){if(!user){setAfterLogin(next);setAuthOpen(true);return;}nav(next);}
 function loadServerPlan(p){
  base.current=p;setSelected(p);setStorageOk(true);
  const state=resolvePlanDraft(viewer.current?.id,p);
  setRecovery(state.status==='none'?null:state);refreshDrafts();
 }
 function editPlan(next){
  if(!viewer.current||next.id!==base.current?.id||recovery)return;
  const ok=writePlanDraft(viewer.current.id,next,base.current);setStorageOk(ok);
  if(ok)setLocalIds(ids=>ids.includes(String(next.id))?ids:[...ids,String(next.id)]);
  setSelected(next);
 }
 function guardLeave(){
  return !selected?._edited||storageOk||window.confirm('此浏览器无法暂存草稿。继续操作会丢失尚未保存的修改，仍要继续吗？');
 }
 useEffect(()=>{
  if(!selected?._edited||storageOk)return;
  const warn=e=>{e.preventDefault();e.returnValue='';};
  window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
 },[selected?._edited,storageOk]);
 async function openPlan(id){if(!guardLeave())return;await action(async()=>{const p=await request('/me/plans/'+id);loadServerPlan(p);nav('plans');});}
 async function savePlan(){
  if(!selected||recovery||!viewer.current)return;
  const owner=viewer.current.id;
  await action(async()=>{
   let p;
   try{p=await request('/me/plans/'+selected.id,{name:selected.name,version:selected.version,items:planItemsPayload(selected.items)},'PUT');}
   catch(e){
    if(e.status===409&&selected._edited&&storageOk){
     const latest=await request('/me/plans/'+selected.id);
     if(latest.version!==selected.version){loadServerPlan(latest);setMessage({text:'云端版本已变化，你的草稿仍保留在此标签页。'});return;}
    }
    throw e;
   }
   removePlanDraft(owner,p.id);loadServerPlan(p);
   setMessage({text:'方案已保存为第 '+p.version+' 版'});await refresh();
  });
 }
 function discardDraft(){if(!viewer.current||!base.current)return;removePlanDraft(viewer.current.id,base.current.id);setRecovery(null);setSelected(base.current);refreshDrafts();}
 function restoreDraft(){if(recovery?.status!=='ready')return;setSelected(recovery.plan);setRecovery(null);setStorageOk(true);}
 function signOut(){setConfirmExit(true);}
 function commitSignOut(){
  const owner=user?.id;
  return action(async()=>{
   try{await request('/auth/logout',{});}catch(e){if(e.status!==401&&e.code!=='STALE_SESSION')throw e;}
   clearAccountDrafts(owner);channel.current?.postMessage({type:'logout',owner});
   if(viewer.current&&String(viewer.current.id)!==String(owner))return;
   resetPrivate();await session();
  });
 }
 return <><a href="#main" className="skip-link">跳到内容</a><div className="glass-app product-app study-app">
 <AppChrome page={page} user={user} busy={busy} onLogin={()=>setAuthOpen(true)} onLogout={signOut} onNavigate={next=>['plans','admin','favorites'].includes(next)?secure(next):nav(next)}/>
 <div className="canvas-shell">{!['home','catalog'].includes(page)&&<div className="scope-row"><div className="context-selectors"><span className="region-label">辽宁省</span><span>2026 年</span><span>普通类</span></div></div>}
 {message&&<div className={`product-message ${message.error?'error':''}`} role={message.error?'alert':'status'}>{message.text}<button aria-label="关闭提示" onClick={()=>setMessage(null)}><X size={16}/></button></div>}
 <FavoritesProvider key={user?.id??'guest'} user={user} year={year} active={page==='catalog'||page==='favorites'} onSessionExpired={expired} onLogin={option=>{pendingFavorite.current=option||null;setAuthOpen(true);}}><main id="main" tabIndex={-1} className="page-content">
 {loading?<div className="panel" role="status"><p>正在载入你的志愿空间…</p></div>:page==='home'?<StudentHome year={year} user={user} profile={profile} plans={plans} catalog={catalog} query={homeQuery} onQuery={setHomeQuery} onSearch={term=>{setHomeQuery(term);nav('catalog');}} onOpenSchool={(name,record)=>{setHomeQuery(name);nav('catalog',{name,record});}} onProfile={()=>secure('profile')} onPlans={()=>secure('plans')} onGenerate={()=>secure('planner')} onOpenPlan={openPlan} onFavorites={()=>secure('favorites')}/>:
 page==='profile'?<Profile year={year} key={year+'-'+(profile?.id||'new')} profile={profile} busy={busy} onSave={input=>action(async()=>{const p=await request('/me/profile',input,'PUT');setProfile(p);setMessage({text:`档案已保存，当前为第 ${p.version} 版`});})}/>:
 page==='catalog'?<Catalog authOpen={authOpen} user={user} profile={profile} onLogin={()=>setAuthOpen(true)} comparisonOwner={user?.username||''} year={year} personalSubject={profile?.first ? profile.first+'类' : ''} personalRank={profile?.rank} key={year} initialQuery={homeQuery} initialEntry={catalogEntry} busy={busy} onAdd={item=>{setMessage(null);setPendingOption(item);if(!user)setAuthOpen(true);}}/>:
 page==='planner'?<Planner progress={generationProgress} year={year} key={year} profile={profile} busy={busy} error={message?.error?message.text:null} onProfile={()=>secure('profile')} onGenerate={input=>action(async()=>{if(!guardLeave())return;const started=sessionEpoch();const p=await generatePlan(input,value=>{if(started===sessionEpoch())setGenerationProgress(value);});loadServerPlan(p);await refresh();setMessage({text:`已生成 ${p.items.length} 项冲稳保草案，可以继续调整。`});nav('plans');})}/>:
 page==='favorites'?<Favorites onBrowse={()=>nav('catalog')} onSearch={s=>{setHomeQuery(s.q);nav('catalog',{savedSearch:s});}} onAdd={setPendingOption}/>: 
 page==='assistant'?<AssistantView user={user} onLogin={()=>setAuthOpen(true)}/>:
 page==='plans'&&user?<PlansView recovery={recovery} onRestore={restoreDraft} onDiscard={discardDraft} localIds={localIds} storageOk={storageOk} user={user} onProfile={()=>secure('profile')} profile={profile} onReplaced={p=>{if(viewer.current?.id!==user.id)return;loadServerPlan(p);setPlans(rows=>rows.map(row=>row.id===p.id?{...row,name:p.name,itemCount:p.items.length,version:p.version}:row));setMessage({text:'已替换志愿并保存为第 '+p.version+' 版。'});}} onCopySaved={copy=>{if(viewer.current?.id!==user.id)return;setPlans(ps=>[{...copy,itemCount:copy.items.length},...ps.filter(p=>p.id!==copy.id)]);setMessage({text:'已另存「'+copy.name+'」。当前仍在编辑原方案。'});}} year={year} key={year} onDelete={p=>action(async()=>{await request(`/me/plans/${p.id}?version=${p.version}`,undefined,'DELETE');removePlanDraft(user.id,p.id);base.current=null;setRecovery(null);setSelected(null);await refresh();setMessage({text:'方案已删除'});})} plans={plans} selected={selected} setSelected={editPlan} busy={busy} onOpen={openPlan} onCreate={name=>action(async()=>{if(!guardLeave())return;const p=await request('/me/plans',{name,year,subject:(profile?.first||'物理')+'类'});loadServerPlan(p);await refresh();})} onSave={savePlan} onReload={()=>openPlan(selected.id)} onGenerate={()=>secure('planner')} onBrowse={()=>nav('catalog')}/>:
 page==='admin'&&user?.role==='ADMIN'?<Admin action={action}/>:null}
 </main></FavoritesProvider></div></div>{pendingOption&&user&&!authOpen&&<AddOptionDialog key={pendingOption.id} item={pendingOption} plans={plans} selected={selected} busy={busy} error={message?.error?message.text:null} onClose={closeAdd} onConfirm={target=>action(async()=>{if(!guardLeave())return;let p;if(target==='new'){p=await request('/me/plans',{name:`${year} 我的辽宁${pendingOption.subject}志愿方案`,year,subject:pendingOption.subject});}else{p=await request('/me/plans/'+target);}if(resolvePlanDraft(user.id,p).status!=='none'||(selected?.id===p.id&&selected._edited)){setPendingOption(null);if(storageOk||selected?.id!==p.id)loadServerPlan(p);nav('plans');setMessage({text:'这份方案有未保存的编辑。请先处理草稿，再加入新的院校专业。'});return;}if(p.items.some(x=>x.id===pendingOption.id))throw new Error('该院校专业已在这份方案中。');const saved=await request('/me/plans/'+p.id,{name:p.name,version:p.version,items:planItemsPayload([...p.items,{id:pendingOption.id,lockedContent:false,lockedPosition:false}])},'PUT');loadServerPlan(saved);setPendingOption(null);await refresh();setMessage({text:`已加入「${saved.name}」，当前共 ${saved.items.length} 项。`});nav('plans');})}/>} {confirmExit&&<Dialog title="退出并清除本账号的本地草稿？" onClose={()=>setConfirmExit(false)}><p>这会清除本标签页以及本浏览器其他已打开标签页中该账号的未保存草稿。需要保留的修改请先保存。云端已保存的方案不受影响。</p><div className="modal-actions"><Button disabled={busy} onClick={()=>setConfirmExit(false)}>返回编辑</Button><Button primary disabled={busy} onClick={commitSignOut}>退出并清除草稿</Button></div></Dialog>} {authOpen&&<Auth error={message?.error?message.text:null} busy={busy} close={()=>{setAuthOpen(false);pendingFavorite.current=null;setPendingOption(null);setAfterLogin(null);}} submit={(mode,body)=>action(async()=>{const u=await authenticate(mode,body);rememberViewer(u);channel.current?.postMessage({type:'login',owner:u.id});const bookmark=pendingFavorite.current;pendingFavorite.current=null;if(bookmark){try{await request('/me/favorites/'+bookmark.id+'?year='+year,undefined,'PUT');setMessage({text:'已存入我的备选'});}catch(e){if(viewer.current?.id!==u.id)return;setMessage({text:e.message,error:true});}}if(viewer.current?.id!==u.id)return;setAuthOpen(false);await refresh(u);if(afterLogin){nav(afterLogin);setAfterLogin(null);}})}/>}</>;
}
function Profile({profile,onSave,busy,year}){const p=profile;const [form,setForm]=useState({year,version:p?.version||0,displayName:p?.displayName||'',score:p?.score??'',rank:p?.rank??'',rankSource:p?.rankSource||'本人提供',first:p?.first||'物理',seconds:p?.seconds||['化学','生物'],majors:p?.preferences?.majors||'',budget:p?.preferences?.budget??''});const set=(k,v)=>setForm(f=>({...f,[k]:v}));return <><div className="page-head"><div><h1>我的报考档案</h1><p>保存你的成绩与选科，为院校查询和方案编排建立坐标。</p></div><span className="tag">{p?`已保存 · 第 ${p.version} 版`:'尚未保存'}</span></div><form className="panel product-profile" onSubmit={e=>{e.preventDefault();onSave({...form,score:form.score===''?null:Number(form.score),rank:form.rank===''?null:Number(form.rank),budget:form.budget===''?null:Number(form.budget)});}}><div className="section-head"><h2>基本信息与文化成绩</h2><span>{year} · 辽宁 · 普通类</span></div><div className="form-grid"><Field label="考生称呼"><input aria-label="考生称呼" required maxLength={32} value={form.displayName} onChange={e=>set('displayName',e.target.value)}/></Field><Field label="报考地区"><input aria-label="报考地区" readOnly value="辽宁省"/></Field><Field label="文化成绩"><input aria-label="文化成绩" type="number" min="0" max="750" value={form.score} onChange={e=>set('score',e.target.value)}/></Field><Field label="个人位次" hint="以官方成绩信息为准；尚未确认时可以留空。"><input aria-label="个人位次" type="number" min="1" max="2000000" value={form.rank} onChange={e=>set('rank',e.target.value)}/></Field><Field label="位次来源"><select aria-label="位次来源" value={form.rankSource} onChange={e=>set('rankSource',e.target.value)}><option>本人提供</option><option>一分一段区间</option></select></Field><Field label="首选科目"><select aria-label="首选科目" value={form.first} onChange={e=>set('first',e.target.value)}><option>物理</option><option>历史</option></select></Field></div><ScoreDistribution year={year} personalRank={form.rank} score={form.score} onChange={value=>set('score',value)} subject={form.first+'类'}/><Field label="再选科目（选两科）"><div className="subject-options" role="group" aria-label="再选科目">{['化学','生物','思想政治','地理'].map(s=><button type="button" key={s} className={form.seconds.includes(s)?'selected':''} aria-pressed={form.seconds.includes(s)} onClick={()=>set('seconds',form.seconds.includes(s)?form.seconds.filter(x=>x!==s):[...form.seconds,s])}>{form.seconds.includes(s)&&<Check size={14}/>} {s}</button>)}</div></Field><div className="section-head product-section-gap"><h2>个人偏好</h2></div><div className="form-grid"><Field label="意向专业关键词"><input aria-label="意向专业关键词" maxLength="500" value={form.majors} onChange={e=>set('majors',e.target.value)}/></Field><Field label="学费上限（元／年）"><input aria-label="学费上限" type="number" min="0" value={form.budget} onChange={e=>set('budget',e.target.value)}/></Field></div><div className="modal-actions"><Button primary type="submit" disabled={busy}>保存报考档案<Check size={16}/></Button></div></form></>}
function PlansView({recovery,onRestore,onDiscard,localIds,storageOk,user,onProfile,profile,onReplaced,onCopySaved,plans,selected,setSelected,busy,onOpen,onCreate,onSave,onReload,onBrowse,onGenerate,onDelete,year}){const [name,setName]=useState(`${year} 我的辽宁志愿方案`);const [deleting,setDeleting]=useState(null);const [exportStart,setExportStart]=useState(null);const closeDelete=useCallback(()=>setDeleting(null),[]);return <><div className="page-head"><div><h1>我的志愿方案</h1><p>先保存想法，再逐项比较。草案的每次保存都会保留版本。</p></div><div className="track-draft-actions"><TrackDraftAccess user={user} profile={profile}/><Button primary onClick={onGenerate}>生成冲稳保方案<Plus size={16}/></Button></div></div><section className="panel"><div className="plan-create"><input aria-label="新方案名称" value={name} maxLength="120" onChange={e=>setName(e.target.value)}/><Button primary disabled={busy} onClick={()=>onCreate(name)}>新建方案<Plus size={16}/></Button></div><div className="saved-plans">{plans.map(p=><button className={`saved-plan ${selected?.id===p.id?'selected':''}`} key={p.id} disabled={busy} onClick={()=>onOpen(p.id)}><FileText size={20}/><span><b>{p.name}</b><small>{p.itemCount} 项 · 第 {p.version} 版{localIds.includes(String(p.id))?' · 有本地草稿':''}</small></span><ArrowUpRight size={16}/></button>)}</div></section>{selected&&recovery?<PlanDraftRecovery key={selected.id+':'+recovery.draft.updatedAt} recovery={recovery} current={selected} onRestore={onRestore} onDiscard={onDiscard}/>:selected?<section className="panel"><div className="plan-toolbar"><div className="plan-name"><input aria-label="方案名称" disabled={busy} maxLength={120} value={selected.name} onChange={e=>setSelected({...selected,name:e.target.value,_edited:true})}/><div>个人草稿 · 第 {selected.version} 版 · {selected.context?.subject}</div>{selected._edited&&<small role="status">{storageOk?'已暂存到此标签页 · 尚未保存到云端。草稿自最后编辑起保留 2 小时，退出账号会清除。':'此浏览器无法暂存，请保存方案后再离开。'}</small>}</div><div className="plan-toolbar-actions"><Button disabled={busy} onClick={()=>setExportStart({id:selected.id,version:selected.version})}>核对与导出</Button><PlanSandbox key={selected.id+':'+selected.version} plan={selected} profile={profile} onSaved={onCopySaved} disabled={busy}/><Button disabled={busy} onClick={onReload}>载入最新版本<RefreshCw size={15}/></Button><Button disabled={busy} onClick={()=>setDeleting(selected)}>删除方案<X size={15}/></Button></div></div><PlanDataNotice key={selected.id+':'+selected.version} id={selected.id} version={selected.version}/><div className="plan-review-tools"><PlanCheckup key={'audit:'+selected.id+':'+selected.version} plan={selected} busy={busy} onReplaced={onReplaced}/><PlanCoverage key={'coverage:'+selected.id+':'+selected.version} plan={selected} busy={busy} onSaved={onCopySaved} onReload={onReload} onProfile={onProfile}/></div>{selected.generation?.coverage?<CoverageOrigin plan={selected} plans={plans}/>:<>{selected.generation&&<div className="generation-summary"><div><span>2026 普通本科 · 112 个志愿位置 · 可自由调整{selected.generation.profileChanged?' · 档案已更新':''}</span><h3>{selected.items.length} 项个人志愿草案</h3></div><div>{['冲','稳','保'].map(level=><span key={level} className={`risk-label risk-${level}`}>{level} {selected.items.filter(x=>x.riskLevel===level).length}</span>)}{selected.items.some(x=>!x.riskLevel)&&<span className="risk-label">手动 {selected.items.filter(x=>!x.riskLevel).length}</span>}</div><small>{selected.generation.generated<selected.generation.requested?`目标 ${selected.generation.requested} 项，符合当前条件的组合生成 ${selected.generation.generated} 项。`:''} {selected.generation.profileChanged?'当前层级沿用生成时的档案，按新档案匹配请重新生成。':''} 数据分层参考，不代表录取概率。 {selected.generation.ai?.status==='APPLIED'?'DeepSeek 已辅助偏好排序':selected.generation.expansion?.status==='APPLIED'?'AI 关联分析已采用；AI 排序未采用，本次按规则排序':selected.generation.ai?.reason||'规则模型生成'}</small></div>}<PlanReferenceDetails generation={selected.generation}/><PlanFillingDetails filling={selected.generation?.filling} items={selected.items}/><PreferenceExpansionDetails expansion={selected.generation?.expansion}/></>}{selected.items.length?<PlanEditableRows key={selected.id+':'+selected.version} plan={selected} onSave={onSave} onChange={next=>setSelected({...next,_edited:true})} busy={busy}/>:<Empty title="这份方案还没有院校专业" action={<Button primary onClick={onBrowse}>去选院校专业<ArrowUpRight size={16}/></Button>}>从 {year} 年辽宁普通本科资料中选择意向院校专业，添加后就会显示在这里。</Empty>}{selected.items.length<112&&<details className="vacant-slots"><summary>已填 {selected.items.length} / 112 · 剩余 {112-selected.items.length} 个位置</summary><p>符合条件的候选不足时保留空位，可调整偏好后重新生成，或补充当年招生专业。</p><div>{Array.from({length:112-selected.items.length},(_,i)=><span key={i}>{selected.items.length+i+1} 待补充</span>)}</div></details>}<div className="notice"><ShieldCheck size={18}/><div>保存的方案为个人草案，尚未提交官方填报系统。</div></div><div className="modal-actions"><Button onClick={onBrowse}>继续添加院校专业<Plus size={15}/></Button><Button primary disabled={busy} onClick={onSave}>保存方案<Check size={15}/></Button></div><button className="button plan-history-trigger" type="button" onClick={()=>setExportStart({id:selected.id,version:null})}>查看保存历史</button>{exportStart?.id===selected.id&&<PlanVersions key={selected.id} plan={selected} startVersion={exportStart.version} onClose={()=>setExportStart(null)}/>}</section>:<Empty title="选择一份方案继续编辑">或者从上方创建你的第一份志愿草稿。</Empty>}{deleting&&<Dialog title="删除这份方案？" onClose={closeDelete}><p>「{deleting.name}」将从你的方案列表移除。此操作不会修改报考档案或其他方案。</p><div className="modal-actions"><Button disabled={busy} onClick={closeDelete}>保留方案</Button><Button primary disabled={busy} onClick={async()=>{await onDelete(deleting);setDeleting(null);}}>确认删除</Button></div></Dialog>}</>}
function Admin({action}){const [stats,setStats]=useState(null),[imports,setImports]=useState([]),[sources,setSources]=useState([]),[rows,setRows]=useState([]),[current,setCurrent]=useState(null),[page,setPage]=useState(1),[sourcePage,setSourcePage]=useState(1),[tab,setTab]=useState('imports');const reload=()=>action(async()=>{const [s,i,f]=await Promise.all([request('/admin/overview'),request('/admin/imports'),request('/admin/sources?page='+sourcePage)]);setStats(s);setImports(i);setSources(f.items);});useEffect(()=>{reload();},[sourcePage]);useEffect(()=>{if(current)action(async()=>{const data=await request(`/admin/imports/${current.id}/rows?page=${page}`);setRows(data.items);});},[current,page]);return <><div className="page-head"><div><h1>辽宁招生资料工作区</h1><p>保留原始依据，分年度核验，逐批发布。</p></div><Button onClick={reload}>重新载入<RefreshCw size={15}/></Button></div>{stats&&<div className="data-overview surface">{[['独立资料',stats.uniqueFiles],['文件位置',stats.fileLocations],['暂存记录',stats.stagedRows],['参考招生选项',stats.referenceOptions]].map(([l,v])=><div key={l}><span>{l}</span><strong>{Number(v).toLocaleString()}</strong></div>)}</div>}<div className="admin-tabs"><Button primary={tab==='imports'} onClick={()=>setTab('imports')}>导入与核验</Button><Button primary={tab==='sources'} onClick={()=>setTab('sources')}>来源目录</Button><Button primary={tab==='replay'} onClick={()=>setTab('replay')}>位次回测</Button></div>{tab==='replay'?<RankReplayReport/>:tab==='imports'?<><section className="panel"><div className="section-head"><h2>已导入资料</h2><span>正式发布区与暂存区隔离</span></div><div className="import-batch-list">{imports.map(b=><button key={b.id} className={current?.id===b.id?'selected':''} onClick={()=>{setPage(1);setCurrent(b);}}><FileText size={21}/><div><h3>{b.title}</h3><p>{Number(b.rowCount).toLocaleString()} 条 · {Object.keys(b.report?.years||{}).join(' / ')}</p></div><span className="tag">{b.verificationStatus==='OWNER_CONFIRMED'?'来源已确认':'待整理'}</span><ArrowUpRight size={17}/></button>)}</div><div className="notice"><ShieldCheck size={18}/><div>已单独建立2025普通本科参考资料库，可供考生查询与编排个人草案。资料所有者已确认计划来源于官网收集整理；版本与行号保留在后台，正式发布流程另行管理。</div></div></section>{current&&<section className="panel"><div className="section-head"><h2>{current.title}</h2><span>原始内容预览 · 仅管理员可见</span></div><div className="table-scroll"><table><thead><tr><th>源行</th><th>年度</th><th>科类</th><th>院校</th><th>专业／分段</th><th>原始字段</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td>{row.sourceRow}</td><td>{row.year}</td><td>{row.subject}</td><td>{row.school||'—'}<small>{row.schoolCode}</small></td><td>{row.major||row.raw?.['分数(分)']||'—'}</td><td><details><summary>查看字段</summary><dl>{Object.entries(row.raw).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v==null?'未提供':typeof v==='object'?JSON.stringify(v,null,2):String(v)}</dd></div>)}</dl></details></td></tr>)}</tbody></table></div><div className="pagination"><Button disabled={page<=1} onClick={()=>setPage(page-1)}>上一页</Button><span>第 {page} 页 · 共 {Number(current.rowCount).toLocaleString()} 条</span><Button disabled={page*20>=current.rowCount} onClick={()=>setPage(page+1)}>下一页</Button></div></section>}</>:<section className="panel"><div className="section-head"><h2>资料来源目录</h2><span>相同内容保留一个来源及多个文件位置</span></div><div className="table-scroll"><table><thead><tr><th>名称</th><th>格式</th><th>副本数</th><th>核验状态</th></tr></thead><tbody>{sources.map(s=><tr key={s.id}><td>{s.title}</td><td>{s.fileType.toUpperCase()}</td><td>{s.locations}</td><td><span className="tag">{s.verificationStatus==='OWNER_CONFIRMED'?'来源已确认':'待整理'}</span></td></tr>)}</tbody></table></div><div className="pagination"><Button disabled={sourcePage<=1} onClick={()=>setSourcePage(sourcePage-1)}>上一页</Button><span>第 {sourcePage} 页</span><Button disabled={sources.length<20} onClick={()=>setSourcePage(sourcePage+1)}>下一页</Button></div></section>}</>}
function Auth({busy,close,submit,error}){const [mode,setMode]=useState('login'),[username,setUsername]=useState(''),[password,setPassword]=useState('');const ref=useRef();useEffect(()=>{const before=document.activeElement;ref.current?.focus();const key=e=>{if(e.key==='Escape')close();if(e.key==='Tab'){const focus=ref.current.querySelectorAll('button:not(:disabled),input');if(e.shiftKey&&document.activeElement===focus[0]){e.preventDefault();focus[focus.length-1].focus();}else if(!e.shiftKey&&document.activeElement===focus[focus.length-1]){e.preventDefault();focus[0].focus();}}};document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);before?.focus();};},[]);return <div className="modal-backdrop"><section className="modal auth-panel" role="dialog" aria-modal="true" aria-label={mode==='login'?'登录账号':'注册账号'} ref={ref} tabIndex={-1}><header><h2>{mode==='login'?'欢迎回到你的志愿空间':'建立你的志愿空间'}</h2><button className="round-button" aria-label="关闭登录" onClick={close}><X size={20}/></button></header><form className="modal-body" onSubmit={e=>{e.preventDefault();submit(mode,{username,password});}}><>{error&&<div className="product-message error" role="alert">{error}</div>}</><Field label="账号"><input autoComplete="username" aria-label="账号" required pattern="[A-Za-z0-9_]{3,32}" value={username} onChange={e=>setUsername(e.target.value)}/></Field><Field label="密码" hint={mode==='register'?'使用12–128位密码；账号支持字母、数字和下划线。':undefined}><input autoComplete={mode==='login'?'current-password':'new-password'} aria-label="密码" required type="password" minLength={mode==='register'?12:1} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)}/></Field><div className="modal-actions"><Button onClick={()=>setMode(mode==='login'?'register':'login')}>{mode==='login'?'创建账号':'已有账号'}</Button><Button type="submit" primary disabled={busy}>{busy?'正在处理…':mode==='login'?'登录':'注册并登录'}</Button></div></form></section></div>}
createRoot(document.getElementById('root')).render(<App/>);
