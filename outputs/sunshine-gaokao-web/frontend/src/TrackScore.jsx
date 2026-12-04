import React,{useEffect,useState} from 'react';
import {ArrowUpRight} from 'lucide-react';
import {request} from './api';
import TrackComposite from './TrackComposite';
import './track-score.css';

const fmt=n=>n.toLocaleString('zh-CN');
const kinds={art:'艺术类',sport:'体育类'};
const messages={
  NO_SAME_SCORE:'统计表内没有这个分数的同分考生记录。',
  OUTSIDE_RANGE:'这个分数超出了该表已列出的分段范围。',
  UNAVAILABLE:'当前科类的文化课成绩表暂时无法查询。'
};
function Result({data}) {
  const hasRank=data.status==='MATCH'||data.status==='GROUPED';
  return <div className="track-score-result">
    <div><span>{data.category} · {data.subject} · {data.score} 分</span>
      {hasRank?<><strong>{fmt(data.rankLow)}{data.rankHigh!==data.rankLow&&'–'+fmt(data.rankHigh)} <small>名</small></strong>
        <p>{data.status==='GROUPED'?data.bandLow+'–'+data.bandHigh+' 分合并统计，该段共 '+fmt(data.count)+' 人。':'同分 '+fmt(data.count)+' 人，累计 '+fmt(data.cumulative)+' 人。'}</p></>:<p>{messages[data.status]||'该分段暂时无法查询。'}{data.tableMin!=null&&'本表列出 '+data.tableMin+'–'+data.tableMax+' 分。'}</p>}
    </div>{data.sourceUrl&&<a className="track-link" href={data.sourceUrl} target="_blank" rel="noreferrer">成绩统计表原文<ArrowUpRight size={14}/></a>}
  </div>;
}
export default function TrackScore({track}) {
  const [score,setScore]=useState(''),[subject,setSubject]=useState('物理类');
  const [input,setInput]=useState(null),[result,setResult]=useState(null),[error,setError]=useState('');
  useEffect(()=>{
    if(!input||input.track!==track)return;
    let alive=true;
    request('/explore/track-scores?'+new URLSearchParams(input)).then(data=>{if(alive)setResult({input,data});})
      .catch(e=>{if(alive)setResult({input,message:e.message});});
    return ()=>{alive=false;};
  },[input,track]);
  const active=input&&input.track===track&&input.score===score&&input.subject===subject;
  const current=active&&result?.input===input?result:null;
  const waiting=active&&!current;
  const invalidate=()=>{setInput(null);setError('');};
  function submit(e){
    e.preventDefault();setError('');
    if(!/^\d{1,3}$/.test(score)||Number(score)>750){setInput(null);setError('请填写 0–750 之间的整数分数。');return;}
    setInput({track,subject,score});
  }
  if(!kinds[track])return null;
  return <section className="track-score" aria-label={kinds[track]+'文化分位次查询'}>
    <div><h3>文化分位次查询</h3><p>使用 2026 辽宁{kinds[track]}成绩统计表，按文化课总分与政策加分之和查询。综合分和专业统考成绩另行计算。</p></div>
    <form onSubmit={submit} noValidate><label>首选科类<select aria-label="文化分查询科类" value={subject} onChange={e=>{invalidate();setSubject(e.target.value);}}><option>物理类</option><option>历史类</option></select></label>
      <label>文化分<input type="number" min="0" max="750" step="1" inputMode="numeric" aria-label="文化课含政策加分成绩" value={score} onChange={e=>{invalidate();setScore(e.target.value);}} placeholder="0–750"/></label>
      <button type="submit" className="button primary" disabled={Boolean(waiting)}>{waiting?'正在查询…':'查询文化分位次'}</button>
    </form>
    <div aria-live="polite">{error&&<p>{error}</p>}{current?.message&&<p>{current.message}，请重新查询。</p>}{current?.data&&<Result data={current.data}/>}</div>
    <TrackComposite track={track} subject={subject} culture={score}/>
  </section>;
}
