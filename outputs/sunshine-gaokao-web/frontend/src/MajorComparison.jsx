import React from 'react';
import {ArrowRight,ArrowUpRight,BookOpen,Check,Columns2,Plus,X} from 'lucide-react';
import {Dialog} from './Dialog';
import {CampusCredit} from './CampusPhoto';
import {optionKey,readMajor,READING_ROWS,isDifferent,titleOf,specified} from './major-reading';
import './major-comparison.css';

function FieldValue({value}){return value||<span className="mc-unknown">未注明</span>;}
export function SourceLinks({option}){
  let u;try{u=new URL(option.charterUrl);}catch{}
  const safe=u&&u.protocol==='https:'&&u.hostname==='gaokao.chsi.com.cn';
  return <div className="mc-sources">{safe&&<a href={u.href} target="_blank" rel="noreferrer">招生章程 <ArrowUpRight size={14}/></a>}<CampusCredit school={option.school}/></div>;
}
export function CompareToggle({option,picked,onToggle,restoring=false,max=3}){
  const has=picked.some(p=>optionKey(p)===optionKey(option));
  const otherYear=picked.some(o=>o.year!==option.year);
  return <button type="button" className="mc-toggle" aria-pressed={has} disabled={restoring||(!has&&(otherYear||picked.length>=max))} onClick={()=>onToggle(option)}>{has?<Check size={14}/>:<Plus size={14}/>} {has?'已选对比':otherYear?'仅限同年':picked.length>=max?'对比已满':'对比'}</button>;
}
export function ComparisonTray({picked,remove,open}){
  if(!picked.length)return null;
  return <section className="mc-tray" aria-label="已选专业"><div className="mc-tray-heading"><Columns2 size={18}/><strong>专业对比</strong><span>{picked.length} / 3</span></div><ul>{picked.map(o=><li key={optionKey(o)}><span title={o.school+' · '+o.major}>{o.school} · {titleOf(o)}</span><button aria-label={'移除对比：'+o.school+' '+o.major} onClick={()=>remove(o)}><X size={14}/></button></li>)}</ul>
  <button type="button" className="mc-view button primary" disabled={picked.length<2} onClick={open}>{picked.length<2?'再选一个专业':'并排比较'}<ArrowRight size={15}/></button></section>;
}
export function MajorComparison({picked,onClose,read,differences,setDifferences}){
  const entries=picked.map(readMajor);
  const rows=READING_ROWS.filter(([key])=>key!=='path').map(([key,label])=>({key,label,values:entries.map(x=>x[key])})).filter(r=>!differences||isDifferent(r.values));
  return <Dialog title="专业对比" wide onClose={onClose}><div className="mc-analysis"><div className="mc-analysis-intro"><p>从 {picked.length} 个招生选项里，决定自己更想去哪一个。</p><label><input type="checkbox" checked={differences} onChange={e=>setDifferences(e.target.checked)}/>只看不同项</label></div>
  <div className="mc-table-scroll" tabIndex="0" role="region" aria-label="招生选项并排对照"><table className="mc-table"><thead><tr><th scope="col">招生选项</th>{picked.map(o=><th key={optionKey(o)} scope="col"><div className="mc-school">{o.school}</div><h3>{titleOf(o)}</h3><small className="mc-column-meta">{o.year} · {o.subject} · {o.batch}</small><button type="button" onClick={()=>read(o)}>查看选项原文 <BookOpen size={14}/></button></th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.key}><th scope="row">{r.label}</th>{r.values.map((v,i)=><td key={optionKey(picked[i])}><FieldValue value={v}/></td>)}</tr>)}</tbody></table></div>
  {!rows.length&&<p className="mc-identical">这些选项的已列信息相同。</p>}<small>字段按招生计划和专业备注整理。点选“查看选项原文”可核对完整条件。</small></div></Dialog>;
}
export function MajorReading({option,showOriginal=false}){
  const facts=readMajor(option);
  return <div className="mc-reading"><div className="mc-stats">{[['tuition','学费'],['duration','学制'],['count',option.year+' 招生计划']].map(([key,label])=><div key={key}><span>{label}</span><strong><FieldValue value={facts[key]}/></strong></div>)}</div>
  <h3>就读与报考</h3><dl>{READING_ROWS.filter(([k])=>['requirement','campus','teaching','streams','feesNote','constraints'].includes(k)).map(([key,label])=><div key={key}><dt>{label}</dt><dd><FieldValue value={facts[key]}/></dd></div>)}</dl>
  <details className="mc-original" open={showOriginal||undefined}><summary>招生选项原文</summary><div><small>专业全称</small><p>{specified(option.major)}</p><small>专业备注</small><p><FieldValue value={facts.raw}/></p></div></details><SourceLinks option={option}/></div>;
}
