import React,{useState,useEffect,createContext,useContext,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {Sun,LayoutDashboard,UserRound,Search,Compass,Layers3,ChartNoAxesCombined,MessageSquare,Route,Monitor,Smartphone,ShieldCheck,ArrowUpRight,Bell,ChevronDown,LogOut,FlaskConical,Menu,Upload,Database,BookOpen,Activity,Settings2,RefreshCw,Check,Download} from 'lucide-react';
import data from './local-data.json';
import {INITIAL_CONTEXT,pathOf,contextKey,clone,makePlan,commitPlan,planIssues,capacity} from './domain';
import {freshModel,loadModel,readLatest,persist,STORAGE_KEY} from './store';
import {Button,Tag,Notice,Modal,Confirm} from './ui';
import {Dashboard,Profile,Explore,Recommend,Plans,Snapshots,Policies,Paths,Trends,Account} from './pages';
import {ImportPage,PublishPage,AdminDirectory,AuditPage} from './admin';
import './liquid-glass.css';
import {GlassBackdrop,GlassEffects,GlassNavigation,DeviceSwitch} from './GlassUI';
import {GlassHome} from './GlassHome';
import {MotionLayer} from './Motion.jsx';
import {Waves} from 'lucide-react';
const Context=createContext();export const useApp=()=>useContext(Context);
const studentNav=[['dashboard','决策工作台',LayoutDashboard],['profile','我的报考档案',UserRound],['explore','院校与专业',Search],['recommend','志愿推荐',Compass],['plans','我的志愿方案',Layers3],['trends','历史趋势',ChartNoAxesCombined],['policies','政策与问答',MessageSquare],['paths','招生路径与时间线',Route]];
const adminNav=[['import','数据导入与质量',Upload],['publish','数据与规则发布',Database],['directory','账号与来源管理',BookOpen],['audit','审计与运行状态',Activity]];
function App(){
 const [model,setModel]=useState(loadModel),[ctx,setCtx]=useState(clone(INITIAL_CONTEXT)),[terminal,setTerminal]=useState('web'),[page,setPage]=useState('dashboard'),[menu,setMenu]=useState(false),[modal,setModal]=useState(null),[toast,setToast]=useState(null),[scenario,setScenario]=useState('正常'),[auth,setAuth]=useState(true),[busy,setBusy]=useState(false);
 const [exploreQuery,setExploreQuery]=useState('');
 const initialPlan=model.plans.find(p=>contextKey(p.context)===contextKey(INITIAL_CONTEXT))||makePlan(INITIAL_CONTEXT);
 const [drafts,setDrafts]=useState(()=>({web:clone(initialPlan),mobile:clone(initialPlan)})),[baseVersions,setBaseVersions]=useState({web:initialPlan.version,mobile:initialPlan.version}),[favorites,setFavorites]=useState([]),[compare,setCompare]=useState([]);
 const [motionEnabled,setMotionEnabled]=useState(()=>localStorage.getItem('sunshine-motion')!=='off');
 const timer=useRef();const device=terminal==='mobile'?'mobile':'web';const draft=drafts[device];
 useEffect(()=>{document.documentElement.dataset.motion=motionEnabled?'on':'off';},[motionEnabled]);
 function notify(text,type='success'){setToast({text,type});clearTimeout(timer.current);timer.current=setTimeout(()=>setToast(null),4500);}
 function updateModel(fn){const latest=readLatest();const next=typeof fn==='function'?fn(latest):fn;try{persist(next);setModel(next);return next;}catch{notify('本地存储失败，请检查浏览器存储权限；尚未保存','error');return null;}}
 function log(action,detail=''){updateModel(m=>({...m,audit:[{id:`TRACE-${Date.now()}`,action,detail,time:new Date().toISOString()},...m.audit]}));}
 useEffect(()=>{persist(model);const listener=e=>{if(e.key===STORAGE_KEY){setModel(loadModel());notify('检测到另一窗口更新；本地编辑内容已保留');}};window.addEventListener('storage',listener);return()=>{window.removeEventListener('storage',listener);clearTimeout(timer.current);};},[]);
 function nav(next){setPage(next);setMenu(false);window.scrollTo({top:0,behavior:'instant'});}
 function setDraft(fn){setDrafts(d=>({...d,[device]:typeof fn==='function'?fn(d[device]):fn}));}
 function switchTerminal(value){if(value==='web'||value==='mobile'){const target=drafts[value];if(!target.version&&!target.items.length){const saved=readLatest().plans.find(p=>contextKey(p.context)===contextKey(ctx)&&p.status!=='已归档');if(saved){setDrafts(d=>({...d,[value]:clone(saved)}));setBaseVersions(v=>({...v,[value]:saved.version}));}}}setTerminal(value);setPage(value==='admin'?'import':'dashboard');setMenu(false);window.scrollTo({top:0,behavior:'instant'});}
 function changeContext(next){if(contextKey(next)===contextKey(ctx)&&next.cutoff===ctx.cutoff&&next.view===ctx.view)return;setModal({type:'confirm',title:'切换招生上下文',text:'当前结果和未保存编辑将重新载入。已保存的其他年度、批次及轮次方案保留，不会被转换或覆盖。',confirm:()=>{setCtx(next);const saved=readLatest().plans.find(p=>contextKey(p.context)===contextKey(next)&&p.status!=='已归档')||makePlan(next);saved.context=clone(next);setDrafts({web:clone(saved),mobile:clone(saved)});setBaseVersions({web:saved.version,mobile:saved.version});setCompare([]);setScenario('正常');notify('已切换上下文，资料与规则重新定位');}});}
 function add(item){if(draft.items.length>=capacity(ctx)){notify('已达到当前演示容量，不能继续添加','error');return;}if(draft.status==='已归档'){notify('已归档方案只读，请复制后编辑','error');return;}if(draft.items.some(x=>x.id===item.id)){notify('该招生选项已在方案中','error');return;}setDraft(p=>({...p,items:[...p.items,{...clone(item),locked:false}],status:'草稿'}));notify('已加入当前志愿草案');}
 function save(copy=false){if(scenario==='网络失败'){notify('503 模拟网络失败：编辑内容已保留，未保存','error');return;}setBusy(true);setTimeout(()=>{const latest=readLatest();const current=latest.plans.find(p=>p.id===draft.id);const incoming=copy?{...clone(draft),id:`plan-copy-${Date.now()}`,name:draft.name+' · 副本',version:0}:clone(draft);const issues=planIssues(incoming,model.profile,ctx);incoming.status=issues.errors.length?'需复核':'校验通过（演示）';const result=commitPlan(copy?null:current,incoming,copy?0:baseVersions[device],{profile:model.profile,dataVersion:latest.dataVersion,ruleVersion:latest.ruleVersion});if(result.conflict){setModal({type:'conflict',current:result.current});setBusy(false);return;}const next={...latest,plans:[...latest.plans.filter(p=>p.id!==result.plan.id),result.plan],audit:[{id:`TRACE-${Date.now()}`,action:copy?'另存方案副本':'保存方案',detail:`${incoming.name} v${result.plan.version} · ${terminal}`,time:new Date().toISOString()},...latest.audit]};if(updateModel(next)){setDraft(result.plan);setBaseVersions(v=>({...v,[device]:result.plan.version}));notify(`已保存本地模拟版本 v${result.plan.version}；未提交官方系统`);setModal(null);}setBusy(false);},550);}
 function simulateConflict(){const latest=readLatest();const remote=clone(latest.plans.find(p=>p.id===draft.id)||draft);remote.version=Math.max(remote.version,baseVersions[device])+1;remote.name=draft.name+' · 手机端修改';if(remote.items.length>1)remote.items.reverse();if(remote.snapshot){remote.snapshot.items=clone(remote.items);remote.snapshot.savedAt=new Date().toISOString();}updateModel({...latest,plans:[...latest.plans.filter(p=>p.id!==remote.id),remote]});notify('已模拟另一端提交新版本；点击保存可查看 409 冲突');}
 const effectiveData={...data,items:data.items.map(item=>{const revised=model.publishedRecords?.find(r=>String(r['院校代码'])===item.code&&String(r['专业代码'])===item.majorCode);return revised?{...item,plan:{...item.plan,count:+revised['招生人数'],demoRevision:true}}:item;})};
 const api={exploreQuery,setExploreQuery,model,updateModel,ctx,changeContext,terminal,device,page,nav,modal,setModal,notify,draft,setDraft,save,busy,scenario,setScenario,favorites,setFavorites,compare,setCompare,data:effectiveData,baseVersion:baseVersions[device],setBaseVersion:v=>setBaseVersions(a=>({...a,[device]:v})),add,log,simulateConflict,setAuth};
 const pages={dashboard:GlassHome,profile:Profile,explore:Explore,recommend:Recommend,plans:Plans,snapshots:Snapshots,policies:Policies,paths:Paths,trends:Trends,account:Account,import:ImportPage,publish:PublishPage,directory:AdminDirectory,audit:AuditPage};const Page=pages[page]||Dashboard;const path=pathOf(ctx);const navs=terminal==='admin'?adminNav:studentNav;
 return <Context.Provider value={api}><GlassBackdrop/><GlassEffects/>
 <a className="skip-link" href="#workspace-main">跳到内容</a>
 <div className={`glass-app ${terminal==='mobile'?'phone-mode':''} ${terminal==='admin'?'admin-mode':''}`}>
 <header className="app-chrome">
   <button className="product-brand" aria-label="阳光高考首页" onClick={()=>nav(terminal==='admin'?'import':'dashboard')}><span className="product-symbol"><Sun size={24} strokeWidth={1.3}/></span><span>阳光高考<small>{terminal==='admin'?'数据工作区':'志愿 · 由你决定'}</small></span></button>
   {auth&&terminal!=='mobile'&&<GlassNavigation admin={terminal==='admin'}/>}
   <div className="chrome-tools"><DeviceSwitch terminal={terminal} onChange={switchTerminal}/><button className="round-button" aria-label="切换流动效果" title="切换动态效果" aria-pressed={motionEnabled} onClick={()=>{setMotionEnabled(!motionEnabled);localStorage.setItem('sunshine-motion',motionEnabled?'off':'on');}}><Waves size={17}/></button><button className="quiet-avatar" aria-label="账户设置" onClick={()=>nav('account')}>林</button></div>
 </header>
 {!auth?<div className="login-stage"><Account loginOnly/></div>:<div className="canvas-shell">
 <div className={`workspace ${terminal==='mobile'?'handset':''}`}>
  {terminal==='mobile'&&<><div className="phone-status"><b>9:41</b><span>●●● ▰</span></div><header className="mobile-appbar"><Sun size={22}/><strong>阳光高考</strong><button className="round-button" aria-label="全部功能" onClick={()=>setModal({type:'phone-menu'})}><Menu size={19}/></button></header></>}
  <div className="scope-row"><div className="context-selectors"><span className="region-label">辽宁省</span><select aria-label="目标招生年度" value={ctx.year} onChange={e=>changeContext({...ctx,year:+e.target.value,cutoff:`${e.target.value}-06-25T12:00`})}>{[2025,2026,2024,2020].map(y=><option key={y} value={y}>{y} 年</option>)}</select><select aria-label="招生路径" value={ctx.path} onChange={e=>changeContext({...ctx,path:e.target.value})}>{PATH_OPTIONS()}</select></div><button className="sample-status" onClick={()=>setModal({type:'notifications'})}><span className="small-dot"/>本地样例 · 仅供演示<ChevronDown size={12}/></button></div>
  <main id="workspace-main" className="page-content" key={`${page}-${ctx.year}-${ctx.path}`}><Page/></main>
  {terminal==='mobile'&&<nav className="phone-bottom glass-control" data-glass aria-label="手机主导航">{[['dashboard',LayoutDashboard,'首页'],['explore',Search,'院校'],['recommend',Compass,'推荐'],['plans',Layers3,'方案']].map(([id,Icon,label])=><button key={id} onClick={()=>nav(id)} className={page===id?'active':''}><Icon size={21}/><span>{label}</span></button>)}<button onClick={()=>setModal({type:'phone-menu'})}><Menu size={21}/><span>更多</span></button></nav>}
 </div>
 {terminal==='mobile'&&<aside className="phone-explainer"><p>移动端交互预览</p><h2>你的下一站，<br/>也在掌心。</h2><p>相同的档案与方案，轻松接续。<br/>这是一份手机尺寸网页，<br/>原生 Android 端计划使用 Kotlin 与 Compose。</p><Button variant="primary" onClick={()=>nav('plans')}>继续编辑方案<ArrowUpRight size={17}/></Button><Button onClick={simulateConflict}>体验双端保存冲突</Button><span>合成示例，不代表官方已提交志愿。</span></aside>}
 </div>}
 <div className="preview-dock glass-control" data-glass><span className="preview-word">设计预览</span><button aria-label="演示状态" onClick={()=>setModal({type:'scenarios'})}><Settings2 size={15}/>演示设置</button><button aria-label="查看通知" onClick={()=>setModal({type:'notifications'})}><Bell size={15}/></button></div>
 </div>
 {toast&&<div className={`toast ${toast.type}`} role="status">{toast.type==='error'?<FlaskConical size={18}/>:<Check size={18}/>}<span>{toast.text}</span></div>}
 {modal?.type==='confirm'&&<Confirm title={modal.title} text={modal.text} onConfirm={modal.confirm} onClose={()=>setModal(null)} label={modal.label} danger={modal.danger}/>}
 {modal?.type==='scenarios'&&<Modal title="原型演示控制台" onClose={()=>setModal(null)}><p className="muted">只改变本地演示状态，不发送网络业务请求。</p><div className="scenario-grid">{['正常','加载中','空数据','资格不符','数据待核验','网络失败','导出失败','模型不可用','配额耗尽'].map(s=><button className={`scenario ${scenario===s?'active':''}`} key={s} onClick={()=>{setScenario(s);setModal(null);notify(`已切换：${s}`);}}>{s}</button>)}</div><Button onClick={()=>{setModal(null);simulateConflict();}}>模拟手机端提交新版本</Button><Button variant="danger" onClick={()=>setModal({type:'confirm',title:'重置本地演示数据',text:'清除本原型在浏览器中保存的档案、方案和演示发布记录。下载到电脑的文件不受影响。',confirm:()=>{persist(freshModel());location.reload();}})}>重置演示</Button></Modal>}
 {modal?.type==='phone-menu'&&<Modal title="所有功能" onClose={()=>setModal(null)}><div className="phone-tools-grid">{[...studentNav,['snapshots','快照与导出',Download],['account','账户与隐私',UserRound]].map(([id,label,Icon])=><Button key={id} onClick={()=>{setModal(null);nav(id);}}><Icon size={17}/>{label}</Button>)}</div></Modal>}
 {modal?.type==='notifications'&&<Modal title="消息与版本提醒" onClose={()=>setModal(null)}><Notice title="样例资料已就绪">{model.announcement}</Notice><p className="body-copy">保存仅写入当前浏览器的 localStorage。没有真实账号、服务端同步或官方提交。</p><Button onClick={()=>{setModal(null);nav('snapshots');}}>查看方案快照 <ChevronDown size={16}/></Button></Modal>}
 {modal?.type==='conflict'&&<Modal title="409 · 方案版本冲突" onClose={()=>setModal(null)} wide><Notice tone="warning" title="另一端已保存，当前编辑没有被覆盖">请比较差异后重新载入，或保留本地内容另存副本。</Notice><div className="conflict-grid"><div><Tag>当前本地 v{baseVersions[device]}</Tag><h3>{draft.name}</h3><ol>{draft.items.map(x=><li key={x.id}>{x.school} · {x.major}</li>)}</ol></div><div><Tag tone="lime">已提交 v{modal.current.version}</Tag><h3>{modal.current.name}</h3><ol>{modal.current.items.map(x=><li key={x.id}>{x.school} · {x.major}</li>)}</ol></div></div><div className="modal-actions"><Button onClick={()=>{setDraft(clone(modal.current));setBaseVersions(v=>({...v,[device]:modal.current.version}));setModal(null);notify('已重新载入模拟最新版本');}}>重新载入最新版本</Button><Button variant="primary" onClick={()=>save(true)} busy={busy}>本地内容另存副本</Button></div></Modal>}
 </Context.Provider>;
}
import {PATHS} from './domain';function PATH_OPTIONS(){return PATHS.map(p=><option key={p.id} value={p.id}>{p.label}</option>);}
createRoot(document.getElementById('root')).render(<App/>);





