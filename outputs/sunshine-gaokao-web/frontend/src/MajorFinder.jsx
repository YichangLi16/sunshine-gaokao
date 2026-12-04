import React,{useEffect,useRef,useState} from 'react';
import {ArrowUpRight,Check,ChevronDown,ChevronLeft,ChevronRight,Plus,Search} from 'lucide-react';
import {request} from './api';
import {CompareToggle} from './MajorComparison';
import {FavoriteToggle} from './Favorites';
import {readMajor,titleOf} from './major-reading';
import './major-finder.css';

const initial={q:'',subject:'',seconds:[],provinces:[],minFee:'',maxFee:'',notes:false};
const number=new Intl.NumberFormat('zh-CN');
const toggleItem=(items,value)=>items.includes(value)?items.filter(item=>item!==value):[...items,value];

function criteriaFor(fields,page) {
  const terms=[...new Set(fields.q.split(/[,，、;；]/).map(s=>s.trim()).filter(Boolean))];
  if(terms.length>8||terms.some(s=>s.length>60))return {error:'最多输入 8 个关键词，每个不超过 60 字。'};
  if(fields.seconds.length===1)return {error:'再选择一门再选科目，即可查看符合选科组合的专业。'};
  const params=new URLSearchParams({page:String(page)});
  for(const key of ['minFee','maxFee']){
    const value=fields[key];
    if(!value)continue;
    if(!/^\d+$/.test(value)||Number(value)>10000000)return {error:'学费请填写 0 至 10,000,000 之间的整数。'};
    params.set(key,value);
  }
  if(fields.minFee&&fields.maxFee&&Number(fields.minFee)>Number(fields.maxFee))return {error:'最低学费应小于或等于最高学费。'};
  if(fields.subject)params.set('subject',fields.subject);
  if(fields.notes)params.set('notes','true');
  for(const term of terms)params.append('term',term);
  for(const value of fields.seconds)params.append('second',value);
  for(const value of fields.provinces)params.append('province',value);
  return {query:params.toString()};
}

function RankReference({option}) {
  const placement=option.placement;
  if(placement?.rankLow>0&&placement.rankHigh>=placement.rankLow)return <><small>{placement.year} 投档同分位次</small><b>{number.format(placement.rankLow)}–{number.format(placement.rankHigh)}</b></>;
  const last=option.history?.filter(r=>r.rank>0).at(-1);
  if(last)return <><small>{last.year} 最低录取位次</small><b>{number.format(last.rank)}</b></>;
  return <><small>投档与录取位次</small><span>暂无数据</span></>;
}

export default function MajorFinder({regions,regionError,retryRegions,onDetail,onAdd,busy,picked,toggleComparison,restoring}) {
  const [fields,setFields]=useState(initial),[page,setPage]=useState(1),[attempt,retry]=useState(0);
  const [result,setResult]=useState(null);
  const top=useRef(null);
  function update(patch){setFields(prev=>({...prev,...patch}));setPage(1);}
  const {query,error}=criteriaFor(fields,page);
  useEffect(()=>{
    if(!query)return;
    let current=true;
    const timer=setTimeout(()=>{
      request('/explore/majors?'+query).then(data=>{
        if(current)setResult({query,attempt,data});
      }).catch(err=>{if(current)setResult({query,attempt,message:err.message});});
    },180);
    return ()=>{current=false;clearTimeout(timer);};
  },[query,attempt]);
  const latest=result&&result.query===query&&result.attempt===attempt?result:null;
  const data=latest?.data;
  const active=fields.q||fields.subject||fields.provinces.length||fields.minFee||fields.maxFee||fields.notes;
  function clear(){setFields(initial);setPage(1);}
  function go(n){setPage(n);top.current?.scrollIntoView({block:'start'});}
  return <section className="major-finder" aria-label="跨校查专业">
    <div className="atlas-search"><label><Search size={20}/><input aria-label="跨校专业关键词" placeholder="搜索专业，可用顿号分隔多个方向" value={fields.q} onChange={e=>update({q:e.target.value})}/></label>{fields.q&&<button className="atlas-clear" type="button" onClick={()=>update({q:''})}>清空</button>}</div>
    <div className="mf-filter-box">
      <div className="mf-filter-line">
        <details className="mf-region" onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary').focus();}}}><summary>院校所在省份 <strong>{fields.provinces.length?fields.provinces.join('、'):'全国'}</strong><ChevronDown size={14}/></summary>
          <div className="mf-region-panel"><p>可多选省份</p>{regionError?<button type="button" onClick={retryRegions}>重新读取省份</button>:!regions?<span>正在读取省份…</span>:regions.map(({province})=><button key={province} type="button" aria-pressed={fields.provinces.includes(province)} onClick={()=>update({provinces:toggleItem(fields.provinces,province)})}>{fields.provinces.includes(province)&&<Check size={13}/>}{province}</button>)}<button type="button" onClick={e=>{const box=e.currentTarget.closest('details');box.open=false;box.querySelector('summary').focus();}}>收起</button></div>
        </details>
        <label className="mf-select">首选科目<select aria-label="跨校首选科目" value={fields.subject} onChange={e=>update({subject:e.target.value,seconds:[]})}><option value="">不限</option><option value="物理类">物理</option><option value="历史类">历史</option></select></label>
        <div className="mf-budget" role="group" aria-label="年学费范围"><span>年学费</span>
          <input type="number" aria-label="最低年学费" min="0" step="1" placeholder="最低" value={fields.minFee} onChange={e=>update({minFee:e.target.value})}/><span>至</span>
          <input type="number" aria-label="最高年学费" min="0" step="1" placeholder="最高" value={fields.maxFee} onChange={e=>update({maxFee:e.target.value})}/><span>元</span>
        </div>
        <label className="mf-notes"><input type="checkbox" checked={fields.notes} onChange={e=>update({notes:e.target.checked})}/>搜索范围含专业备注</label>
        {Boolean(active)&&<button type="button" className="atlas-reset" onClick={clear}>重置条件</button>}
      </div>
      {fields.subject&&<div className="mf-seconds" role="group" aria-label="再选科目"><span>再选科目（可选两门）</span>{['化学','生物','思想政治','地理'].map(s=><button key={s} type="button" aria-pressed={fields.seconds.includes(s)} disabled={fields.seconds.length===2&&!fields.seconds.includes(s)} onClick={()=>update({seconds:toggleItem(fields.seconds,s)})}>{s}</button>)}</div>}
    </div>
    <div ref={top} className="mf-results-top" aria-live="polite">{error||latest?.message||(!data?'正在检索专业…':<>共 <strong>{number.format(data.total)}</strong> 个招生选项</>)}
      {latest?.message&&<button type="button" className="atlas-reset" onClick={()=>retry(n=>n+1)}>重试</button>}
    </div>
    {data&&<>{data.total>0?<><div className="mf-results">{data.items.map(o=>{
      const facts=readMajor(o);
      const name=titleOf(o);
      const variant=o.major.slice(name.length).trim();
      return <article key={o.id} className="mf-row" data-option-id={o.id}>
        <div className="mf-program"><small>{o.school} <span>·</span> {[...new Set([o.province,o.city].filter(Boolean))].join(' · ')}</small>
          <h2><button type="button" onClick={()=>onDetail(o)}>{name} <ArrowUpRight size={15}/></button></h2>
          {variant&&<p className="mf-variant" title={variant}>{variant}</p>}
          <p>{o.subject} · 专业代码 {o.majorCode}{facts.requirement&&' · '+facts.requirement}</p>
          {facts.campus&&!variant.includes(facts.campus)&&<p className="mf-campus" title={facts.campus}>{facts.campus}</p>}
        </div>
        <div className="mf-stat"><small>学费</small><b>{facts.tuition||'未注明'}</b></div>
        <div className="mf-stat"><RankReference option={o}/></div>
        <div className="mf-actions"><FavoriteToggle option={o}/><CompareToggle option={o} picked={picked} onToggle={toggleComparison} restoring={restoring}/><button type="button" className="mc-toggle mf-add" disabled={busy||o.year!==2026} onClick={()=>onAdd(o)}><Plus size={14}/>加入草案</button></div>
      </article>;
    })}</div>
    <div className="atlas-pages"><span>第 <b>{page}</b> / {Math.ceil(data.total/data.size)} 页</span><button type="button" aria-label="上一页专业" disabled={page<=1} onClick={()=>go(page-1)}><ChevronLeft size={15}/>上一页</button><button type="button" aria-label="下一页专业" disabled={page>=Math.ceil(data.total/data.size)} onClick={()=>go(page+1)}>下一页<ChevronRight size={15}/></button></div></>:<div className="atlas-empty"><Search size={24}/><h2>没找到符合条件的专业</h2><p>试试减少条件，或将专业备注纳入搜索。</p><button type="button" className="button" onClick={clear}>清除专业筛选</button></div>}</>}
  </section>;
}
