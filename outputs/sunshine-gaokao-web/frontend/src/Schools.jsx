import RankTrend from './RankTrend';
import SchoolFilters from './SchoolFilters';
import MajorFinder from './MajorFinder';
import TrackDirectory from './TrackDirectory';
import {FavoriteToggle,SaveSchoolSearch} from './Favorites';
import {MajorReading, CompareToggle, ComparisonTray, MajorComparison} from './MajorComparison';
import {useMajorComparison} from './useMajorComparison';
import {titleOf, feeOf, specified} from './major-reading';
import React,{useState,useEffect,useCallback,useRef,useLayoutEffect} from 'react';
import {flushSync} from 'react-dom';
import {LayoutGrid,List,MapPin,ArrowRight,ChevronLeft,ChevronRight,Search,ArrowUpRight,ArrowLeft,Plus,Cpu,HeartPulse,Scale,BookOpen,FlaskConical,Landmark} from 'lucide-react';
import {request} from './api';import {CampusPhoto,CampusCredit} from './CampusPhoto';import {Dialog} from './Dialog';import facultyMedia from './faculty-media.json';
const n=x=>Number(x).toLocaleString('zh-CN');
function Btn({children,primary=false,...props}){return <button type="button" className={`button ${primary?'primary':''}`} {...props}>{children}</button>}
import './schools-atlas.css';
export function MajorMark({major,discipline,school}){major=(major||'').split(/[（(]/)[0];const faculty=facultyMedia[school];if(faculty?.programs.includes(major))return <div className="major-mark faculty-mark"><img src={faculty.src} alt={faculty.name+'官网标识'}/></div>;const type=/医|护理|药|临床/.test(major)?'医学':/计算|信息|智能|软件|自动|电子/.test(major)?'信息与工程':/法学|政治/.test(major)?'法学':/金融|经济|管理|会计/.test(major)?'经管':/物理|化学|生物|数学/.test(major)?'理学':discipline||'专业探索';const Icon=type==='医学'?HeartPulse:type==='信息与工程'?Cpu:type==='法学'?Scale:type==='经管'?Landmark:type==='理学'?FlaskConical:BookOpen;return <div className="major-mark"><Icon size={25} strokeWidth={1.2}/><span>{type}</span></div>}

function schoolLocation(school){
  return [...new Set([school.province,school.city].filter(Boolean))].join(' · ');
}
function SubjectSelect({value,onChange}){
  return <select aria-label="招生科类" value={value} onChange={event=>onChange(event.target.value)}>
    <option value="">全部科类</option><option>物理类</option><option>历史类</option>
  </select>;
}
function highlightCard(event){
  if(event.pointerType!=='mouse')return;
  const el=event.currentTarget,box=el.getBoundingClientRect();
  el.style.setProperty('--atlas-x', ((event.clientX-box.left)/box.width*6-3)+'px');
  el.style.setProperty('--atlas-y', ((event.clientY-box.top)/box.height*4-2)+'px');
}
const emptyFilters = {province:'', city:'', ownership:''};
function SchoolCard({school,onOpen}){
  return <article className="university-card atlas-card" onPointerMove={highlightCard}>
    <div className="atlas-card-surface">
      <div className="atlas-card-media" style={{viewTransitionName:'campus-'+school.code}}>
        <CampusPhoto school={school.school}/>
      </div>
      <div className="atlas-card-body">
        <div className="atlas-loc">{schoolLocation(school) && <><MapPin size={13}/>{schoolLocation(school)}</>}{school.ownership&&<span>{school.ownership}</span>}</div>
        <button className="university-open atlas-open" data-school-code={school.code} onClick={()=>onOpen(school)}>
          <h2>{school.school}</h2><ArrowRight size={20} aria-hidden="true"/>
        </button>
        <div className="atlas-card-facts"><span><b>{n(school.options)}</b> 个招生选项</span><span>院校代码 {school.code}</span></div>
      </div>
    </div>
    <div className="atlas-card-foot"><CampusCredit school={school.school}/></div>
  </article>;
}

export default function Schools({initialQuery='',initialEntry=null,onAdd,busy,user,profile,onLogin,authOpen,year=2026,personalRank,personalSubject,comparisonOwner=''}){
 const saved=initialEntry?.savedSearch;
 const [mode,setMode]=useState('schools');
 const [q,setQ]=useState(saved?.q??initialQuery),[subject,setSubject]=useState(saved?.subject||''),[page,setPage]=useState(1);
 const [filters,setFilters]=useState(()=>({province:saved?.province||'',city:saved?.city||'',ownership:saved?.ownership||''}));
 const [filterOptions,setFilterOptions]=useState(null),[filterError,setFilterError]=useState(false),[filterRetry,setFilterRetry]=useState(0);
 const [view,setView]=useState('gallery'),[school,setSchool]=useState(initialEntry?.record||null),[majorSubject,setMajorSubject]=useState(''),[majorQ,setMajorQ]=useState('');
 const [data,setData]=useState({items:[],total:0}),[options,setOptions]=useState([]);
 const [listLoading,setListLoading]=useState(true),[majorLoading,setMajorLoading]=useState(true);
 const [listError,setListError]=useState(''),[majorError,setMajorError]=useState('');
 const [listRetry,setListRetry]=useState(0),[majorRetry,setMajorRetry]=useState(0),[detail,setDetail]=useState(null);
 const pendingName=useRef(initialEntry?.record?'':initialEntry?.name||'');
 const [resolvingEntry,setResolvingEntry]=useState(Boolean(pendingName.current));
 const returnPoint=useRef(initialEntry?.record?{code:initialEntry.record.code,y:0}:null),listRoot=useRef(null),heading=useRef(null),returning=useRef(false);
 const {picked,toggle:toggleComparison,restoring,notice,failed,retry:retryComparison}=useMajorComparison(comparisonOwner,year);
 const [differences,setDifferences]=useState(false);
 const [comparing,setComparing]=useState(false);
 const [returnToComparison,setReturnToComparison]=useState(false);
 const closeComparison=useCallback(()=>setComparing(false),[]);
 const closeDetail=useCallback(()=>{
   setDetail(null);
   if(returnToComparison && picked.length>=2)setComparing(true);
   setReturnToComparison(false);
 },[returnToComparison,picked.length]);
 function readCompared(option){
   setComparing(false);
   setReturnToComparison(true);
   setDetail(option);
 }

 useEffect(()=>{
   let active=true;
   setFilterError(false);
   request('/explore/schools/filters').then(result=>{
     if(active)setFilterOptions(result);
   }).catch(()=>{if(active)setFilterError(true);});
   return ()=>{active=false;};
 },[year,filterRetry]);

 useEffect(()=>{
   let active=true;
   setListLoading(true);setListError('');
   const params=new URLSearchParams({q,subject,page:String(page)});
   for(const [key,value] of Object.entries(filters)) {
     if(value)params.set(key,value);
   }
   const timer=setTimeout(()=>request('/explore/schools?'+params).then(result=>{
     if(!active)return;
     setData(result);
     if(pendingName.current){
       const record=pendingName.current===q?result.items.find(item=>item.school===q):null;
       if(record){returnPoint.current={code:record.code,y:0};setSchool(record);}
       pendingName.current='';setResolvingEntry(false);
     }
   }).catch(error=>{if(active)setListError(error.message);}).finally(()=>{if(active)setListLoading(false);}),180);
   return ()=>{active=false;clearTimeout(timer);};
 },[q,subject,page,year,listRetry,filters]);
 useEffect(()=>{
   if(!school)return;
   let active=true;
   setMajorLoading(true);setMajorError('');
   request('/explore/schools/'+school.code+'/options?subject='+encodeURIComponent(majorSubject)).then(result=>{
     if(active)setOptions(result.items);
   }).catch(error=>{if(active)setMajorError(error.message);}).finally(()=>{if(active)setMajorLoading(false);});
   return ()=>{active=false;};
 },[school,majorSubject,year,majorRetry]);
 function transition(change){
   const update=()=>flushSync(change);
   if(document.startViewTransition&&!matchMedia('(prefers-reduced-motion: reduce)').matches)document.startViewTransition(update);
   else update();
 }
 function openSchool(next){
   returnPoint.current={code:next.code,y:window.scrollY};
   transition(()=>{setSchool(next);setMajorQ('');setMajorSubject(subject);setMajorError('');setOptions([]);setMajorLoading(true);});
 }
 function backToList(){
   transition(()=>{returning.current=true;setSchool(null);});
 }
 useLayoutEffect(()=>{
   if(school){
     window.scrollTo({top:0,behavior:'instant'});
     heading.current?.focus({preventScroll:true});
   }
 },[school]);
 useLayoutEffect(()=>{
   if(!school&&returning.current&&!listLoading){
     returning.current=false;
     const point=returnPoint.current;
     if(!point)return;
     const button=Array.from(listRoot.current?.querySelectorAll('[data-school-code]')||[]).find(item=>item.dataset.schoolCode===String(point.code));
     button?.focus({preventScroll:true});
     window.scrollTo({top:point.y,behavior:'instant'});
   }
 },[school,listLoading]);
 const hasConditions=Boolean(q||subject||filters.province||filters.city||filters.ownership);
 function updateFilters(next){setFilters(next);setPage(1);}
 function clearCatalog(){setQ('');setSubject('');updateFilters(emptyFilters);}
 const visible=options.filter(option=>option.major.includes(majorQ.trim()));
 const pages=Math.max(1,Math.ceil(data.total/(data.size||9)));
 const error=school?majorError:listError, loading=school?majorLoading:listLoading;
 if(resolvingEntry&&!listError)return <div className="explorer-loading" role="status"><span/>正在读取{pendingName.current}的招生专业…</div>;
 return <div className={'school-explorer school-atlas'+(picked.length?' mc-has-tray':'')} ref={listRoot}>
 {!school?<><header className="atlas-heading"><div><h1>院校与专业</h1><p>浏览在辽宁招生的大学，按兴趣查专业、比较历年录取位次。</p></div><span className="atlas-year">{data.referenceYear||year} 年 · {mode==='tracks'?'辽宁招生':'辽宁本科招生'}</span></header>
   <div className="mf-modes" role="group" aria-label="检索方式"><button type="button" aria-pressed={mode==='schools'} onClick={()=>setMode('schools')}>按院校查</button><button type="button" aria-pressed={mode==='majors'} onClick={()=>setMode('majors')}>按专业查</button><button type="button" aria-pressed={mode==='tracks'} onClick={()=>setMode('tracks')}>专项与征集</button></div>
   {mode==='schools'&&<><div className="atlas-search"><label><Search size={21}/><input aria-label="搜索学校" placeholder="搜索学校名称或专业关键词" value={q} onChange={event=>{setQ(event.target.value);setPage(1);}}/></label>{q&&<button className="atlas-clear" type="button" onClick={()=>{setQ('');setPage(1);}}>清空</button>}<SubjectSelect value={subject} onChange={value=>{setSubject(value);setPage(1);}}/></div>
   <SchoolFilters options={filterOptions} error={filterError} filters={filters} onChange={updateFilters}
     onReset={clearCatalog} canReset={hasConditions} onRetry={()=>setFilterRetry(count=>count+1)}/>
   {hasConditions&&<SaveSchoolSearch criteria={{q,subject,...filters}}/>}
   <div className="atlas-indexbar"><span aria-live="polite">{loading?'查询中…':error?'院校目录':<>共 <b>{n(data.total)}</b> 所招生院校</>}</span>
     <div className="atlas-view" role="group" aria-label="院校展示方式"><button type="button" aria-pressed={view==='gallery'} onClick={()=>setView('gallery')}><LayoutGrid size={15}/>校园图录</button><button type="button" aria-pressed={view==='list'} onClick={()=>setView('list')}><List size={16}/>紧凑列表</button></div>
   </div></>}</>:<>
   <button className="atlas-back" onClick={backToList}><ArrowLeft size={16}/>返回院校列表</button>
   <header className="atlas-school-hero"><div className="atlas-school-info"><div className="atlas-hero-loc"><MapPin size={15}/>{[schoolLocation(school),school.ownership].filter(Boolean).join(' · ')||'辽宁招生'}</div>
     <h1 tabIndex="-1" ref={heading}>{school.school}</h1><div className="atlas-school-meta"><span>院校代码 <b>{school.code}</b></span><span>{year} 年辽宁招生</span></div><CampusCredit school={school.school}/>
   </div><div className="atlas-hero-image" style={{viewTransitionName:'campus-'+school.code}}><CampusPhoto school={school.school} eager variant="hero"/></div></header>
   {facultyMedia[school.school]&&<a className="faculty-link" href={facultyMedia[school.school].page} target="_blank" rel="noreferrer"><span>了解相关学院</span><div><img src={facultyMedia[school.school].src} alt={facultyMedia[school.school].name+'官网标识'}/></div><ArrowUpRight size={18}/></a>}
   <div className="atlas-major-head"><div><h2>招生专业</h2><p>选择 2–3 个招生选项，可跨校对比。</p></div><div className="atlas-search"><label><Search size={18}/><input aria-label="搜索校内专业" placeholder="搜索校内专业" value={majorQ} onChange={event=>setMajorQ(event.target.value)}/></label><SubjectSelect value={majorSubject} onChange={setMajorSubject}/></div></div></>}
 {!school&&mode==='tracks'?<TrackDirectory authOpen={authOpen} user={user} profile={profile} onLogin={onLogin}/>:!school&&mode==='majors'?<MajorFinder regions={filterOptions?.regions} regionError={filterError} retryRegions={()=>setFilterRetry(n=>n+1)} onDetail={setDetail} onAdd={onAdd} busy={busy} picked={picked} toggleComparison={toggleComparison} restoring={restoring}/>:error?<div className="panel"><h2>暂时没能读取资料</h2><p>{error}</p><Btn onClick={()=>school?setMajorRetry(value=>value+1):setListRetry(value=>value+1)}>重新载入</Btn></div>:loading?<div className="explorer-loading" role="status"><span/>正在读取{school?'专业':'院校'}资料…</div>:!school?<>
   {data.total>0?<><div className={'university-grid atlas-grid '+(view==='list'?'atlas-list':'atlas-gallery')}>{data.items.map(item=><SchoolCard school={item} key={item.code} onOpen={openSchool}/>)}</div>
   <div className="atlas-pages"><span>第 <b>{page}</b> / {pages} 页</span><button type="button" disabled={page===1} onClick={()=>{setPage(page-1);listRoot.current?.scrollIntoView({block:'start'});}}><ChevronLeft size={16}/>上一页</button><button type="button" disabled={page>=pages} onClick={()=>{setPage(page+1);listRoot.current?.scrollIntoView({block:'start'});}}>下一页<ChevronRight size={16}/></button></div></>:
   <div className="atlas-empty"><Search size={25}/><h2>没有找到匹配的学校</h2><p>试试缩短关键词，或放宽地区、办学性质和科类条件。</p>{hasConditions&&<Btn onClick={clearCatalog}>清除筛选</Btn>}</div>}</>:<>
   <p className="atlas-count" aria-live="polite">共 <b>{n(visible.length)}</b> 个招生选项</p>
   <div className="major-list atlas-majors">{visible.map(o=><article className="major-row" key={o.id}><MajorMark school={o.school} major={o.major} discipline={o.discipline}/><div className="major-name"><small>{o.subject} · 专业代码 {o.majorCode}</small><h3>{titleOf(o)}</h3><p>{[o.requirement?.replaceAll(',', ' + '),o.note&&o.note!=='null'?o.note:''].filter(Boolean).join(' · ')}</p></div><div className="major-metric"><span>{o.year} 招生计划</span><b>{specified(o.count)?n(o.count)+' 人':'未注明'}</b></div><div className="major-metric"><span>学费／年</span><b>{feeOf(o.tuition)||'未注明'}</b></div><div className="major-actions"><FavoriteToggle option={o}/><CompareToggle restoring={restoring} option={o} picked={picked} onToggle={toggleComparison}/><Btn onClick={()=>setDetail(o)}>详情<ArrowUpRight size={14}/></Btn><Btn primary disabled={busy||o.year!==2026} onClick={()=>onAdd(o)}>{o.year===2026?'加入':'2026计划未导入'}<Plus size={15}/></Btn></div></article>)}</div>
   {!visible.length&&<div className="atlas-empty"><Search size={25}/><h2>未找到符合条件的专业</h2><p>可以调整专业关键词或招生科类。</p>{(majorQ||majorSubject)&&<Btn onClick={()=>{setMajorQ('');setMajorSubject('');}}>清除筛选</Btn>}</div>}</>}
 {notice&&<div role="status" className="mc-notice">{notice} {failed&&<button type="button" onClick={retryComparison}>重新读取</button>}</div>}
 {!detail&&!comparing&&<ComparisonTray picked={picked} remove={toggleComparison} open={()=>{setDifferences(false);setComparing(true);}}/>}
 {comparing&&<MajorComparison differences={differences} setDifferences={setDifferences} picked={picked} onClose={closeComparison} read={readCompared}/>}
 {detail&&<Dialog wide title="专业与历史录取" onClose={closeDetail}>
   <div className="catalog-detail-heading">
     <MajorMark school={detail.school} major={detail.major} discipline={detail.discipline}/>
     <small>{detail.school} · {detail.subject} · 专业代码 {detail.majorCode}</small>
     <h2>{titleOf(detail)}</h2>
   </div>
   <MajorReading option={detail} showOriginal={returnToComparison}/>
   <h3 className="history-title">历年录取与当年投档</h3>
   <p>{detail.year} 年招生计划已收录，{detail.placement?'下表另列本年度投档结果。':'暂未匹配到该专业的当年投档结果。'}</p>
   <RankTrend history={detail.history} placement={detail.placement} year={detail.year} personalRank={personalSubject===detail.subject?personalRank:undefined}/>
   <div className="table-scroll"><table><thead><tr><th>年份</th><th>数据类型</th><th>最低分</th><th>位次</th></tr></thead>
     <tbody>{(detail.history||[]).map(h=><tr key={h.year}><td>{h.year}</td><td>录取结果</td><td>{h.score??'—'}</td><td>{Number(h.rank)>0?n(h.rank):'—'}</td></tr>)}
     {detail.placement&&<tr><td><strong>{detail.placement.year}</strong></td><td>本科批投档</td><td><strong>{detail.placement.score} 分</strong></td><td>{detail.placement.rankLow?`${n(detail.placement.rankLow)}–${n(detail.placement.rankHigh)}（同分区间）`:'未提供精确位次'}</td></tr>}</tbody>
   </table></div>
   <div className="modal-actions">
     <Btn onClick={closeDetail}>{returnToComparison&&picked.length>=2?'返回专业对比':'返回专业列表'}</Btn>
     <FavoriteToggle option={detail}/>
     <CompareToggle restoring={restoring} option={detail} picked={picked} onToggle={toggleComparison}/>
     <Btn primary disabled={busy||detail.year!==2026} onClick={()=>{onAdd(detail);closeDetail();}}>加入草案<Plus size={15}/></Btn>
   </div>
 </Dialog>}
 </div>;
}
