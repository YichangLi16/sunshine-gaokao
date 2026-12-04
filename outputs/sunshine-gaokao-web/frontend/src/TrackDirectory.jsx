import React, {useEffect, useState} from 'react';
import {ArrowUpRight, ChevronLeft, ChevronRight, Search} from 'lucide-react';
import {request} from './api';
import TrackScore from './TrackScore';
import {QualificationDialog,TrackDraftAccess} from './TrackDrafts';
import BatchCompatibility from './BatchCompatibility';
import './track-directory.css';

const tracks = {early:'提前批', art:'艺术类', sport:'体育类', collection:'征集志愿'};
const display = value => value == null || value === '' || value === 'null' ? '—' : value;
const shortTitle = title => title.replace(/^辽宁省2026年普通高等学校招生录取/, '').replace(/统计表$/, '');

function ReferenceTable({rows, remaining,onCheck}) {
  return <div className="track-table-wrap"><table className="track-table">
    <caption className="track-sr">{remaining ? '所选公告的剩余计划' : '2026 年首轮计划'}</caption>
    <thead><tr><th scope="col">院校与专业</th><th scope="col">招生批次</th><th scope="col">选科要求</th><th scope="col">{remaining ? '剩余名额' : '计划人数'}</th><th scope="col">资格</th></tr></thead>
    <tbody>{rows.map((r, i) => <tr key={r.id ?? [r.attachment,r.schoolCode,r.majorCode,i].join('-')}>
      <td><strong>{r.school}</strong><span>{r.major} · {r.majorCode}</span>
        {display(r.note)!=='—' && <details><summary>专业备注</summary><p>{r.note}</p></details>}</td>
      <td>{r.batch}<span>{r.subject}</span></td><td>{display(r.requirement)}</td><td>{display(r.count)}</td><td><button type="button" className="text-link" onClick={()=>onCheck(r)}>核对资格</button></td>
    </tr>)}</tbody></table></div>;
}

export default function TrackDirectory({user,profile,onLogin,authOpen}) {
  const [checking,setChecking]=useState(null);
  const [track,setTrack] = useState('early');
  const [phase,setPhase] = useState('first');
  const [subject,setSubject] = useState('');
  const [bulletin,setBulletin] = useState('');
  const [term,setTerm] = useState('');
  const [page,setPage] = useState(1);
  const [retry,setRetry] = useState(0);
  const [result,setResult] = useState(null);
  const [problem,setProblem] = useState(null);
  const [noticeList,setNoticeList] = useState({track:'', items:[]});
  const remaining = phase==='collection' || track==='collection';
  const params = new URLSearchParams({track,phase,subject,bulletin,q:term.trim(),page:String(page)}).toString();
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      request('/explore/tracks?' + params).then(data => {
        if (!active) return;
        setResult({params,data});
        setNoticeList({track,items:data.notices});
      }).catch(error => { if(active) setProblem({params,message:error.message}); });
    }, term.trim() ? 180 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [params,track,retry,term]);
  const data = result?.params===params ? result.data : null;
  const error = problem?.params===params && !data ? problem.message : '';
  const notices = noticeList.track===track ? noticeList.items : [];
  const selected = notices.find(n => n.id===(bulletin || data?.noticeId || notices[0]?.id));
  const pages = data ? Math.ceil(data.total/data.pageSize) : 0;
  function chooseTrack(key) {
    setTrack(key);setPage(1);setTerm('');setBulletin('');setPhase(key==='collection' ? 'collection':'first');setProblem(null);
  }
  return <section className="track-directory" aria-label="专项与征集查询">
    <div className="track-tabs" role="group" aria-label="填报场景">{Object.entries(tracks).map(([key,label])=>
      <button type="button" key={key} aria-pressed={track===key} onClick={()=>chooseTrack(key)}>{label}</button>)}</div>
    <div className="track-heading"><div><h2>{tracks[track]}{track==='collection'?'剩余计划':'招生资料'}</h2>
      <p>{remaining ? '按公告日期查看当次公布的名额。各次公告独立查询。' : track==='art' ? '当前首轮资料收录辽宁传媒学院的艺术类专业。' : track==='sport' ? '可查辽宁体育类文化课成绩和征集剩余名额。' : '查看本科提前批 A 段、B 段及高职（专科）提前批，展开专业备注可阅读报考条件。'}</p></div><TrackDraftAccess user={user} profile={profile} onLogin={onLogin}/></div>
    <BatchCompatibility/>
    <div className="track-controls">
      {track!=='collection' && <label>计划类型<select value={phase} onChange={e=>{setPhase(e.target.value);setBulletin('');setPage(1);}}><option value="first">首轮招生计划</option><option value="collection">征集剩余计划</option></select></label>}
      {remaining && <label className="track-bulletin">公告日期与批次<select aria-label="公告日期与批次" value={selected?.id || ''} onChange={e=>{setBulletin(e.target.value);setPage(1);}}>
        {notices.length===0 && <option value="">读取公告</option>}{notices.map(n=><option key={n.id} value={n.id}>{n.date} · {shortTitle(n.title)}</option>)}</select></label>}
      <label>科类<select value={subject} onChange={e=>{setSubject(e.target.value);setPage(1);}}><option value="">全部科类</option><option>历史类</option><option>物理类</option></select></label>
      <label className="track-search">院校或专业<div><Search size={16}/><input value={term} maxLength={80} placeholder="输入院校或专业名称" onChange={e=>{setTerm(e.target.value);setPage(1);}}/></div></label>
    </div>
    {remaining && selected && <a className="track-link" href={selected.url} target="_blank" rel="noreferrer">辽宁招生考试之窗 · 查看当次公告和附件 <ArrowUpRight size={15}/></a>}
    <div role="status" aria-live="polite" className="track-status">{data ? (data.total>0 ? `共 ${data.total.toLocaleString('zh-CN')} 条` : track==='sport' && !remaining ? '暂未收录全省体育类首轮分专业计划。' : '当前条件下没有招生选项。') : error || '正在读取招生资料…'}</div>
    {error && <button className="button" onClick={()=>{setProblem(null);setRetry(v=>v+1);}}>重新读取</button>}
    {data?.total>0 && <><ReferenceTable rows={data.items} remaining={remaining} onCheck={setChecking}/><div className="atlas-pages"><span>第 {page} / {pages} 页</span>
      <button type="button" disabled={page===1} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={16}/>上一页</button>
      <button type="button" disabled={page>=pages} onClick={()=>setPage(p=>p+1)}>下一页<ChevronRight size={16}/></button></div></>}
    {(track==='art'||track==='sport') && <TrackScore key={track} track={track}/>}
    {checking&&<QualificationDialog row={checking} user={user} profile={profile} hidden={authOpen} onLogin={onLogin} onClose={()=>setChecking(null)}/>}
  </section>;
}
