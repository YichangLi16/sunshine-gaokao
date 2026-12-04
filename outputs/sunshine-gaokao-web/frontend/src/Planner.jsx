import React, {useEffect, useState} from 'react';
import {ArrowRight, Check, LockKeyhole, MapPin, SlidersHorizontal, Ban} from 'lucide-react';
import {request} from './api';
import GenerationProgress from './GenerationProgress';
import {BoundaryFields} from './BoundaryFields';

const strategies = [
  ['SAFE', '稳妥一些', [20, 40, 40]],
  ['BALANCED', '均衡探索', [30, 40, 30]],
  ['REACH', '多一点挑战', [40, 40, 20]],
];
function RuleSection({icon: Icon, title, description, children}) {
  return <section className="criterion">
    <div className="criterion-intro"><Icon size={19} strokeWidth={1.6} aria-hidden="true"/><h2>{title}</h2></div>
    <p>{description}</p>{children}
  </section>;
}
export default function Planner({profile,busy,progress,onGenerate,onProfile,error,year=2026}) {
  const [fillToCapacity,setFill]=useState(true), [relatedMajors,setRelated]=useState(true), [nearbyRegions,setNearby]=useState(true);
  const [majors,setMajors]=useState(profile?.preferences?.majors||''), [provinces,setRegions]=useState(profile?.preferences?.provinces||'');
  const [budget,setBudget]=useState(profile?.preferences?.budget??''), [boundaries,setBoundaries]=useState({});
  const [aiAssisted,setAi]=useState(true), [strategy,setStrategy]=useState('BALANCED');
  const [availability,setAvailability]=useState(null), [availabilityError,setAvailabilityError]=useState('');
  useEffect(()=>{
    let live=true;
    setAvailability(null);setAvailabilityError('');
    request('/planning/availability?year='+year+'&subject='+encodeURIComponent((profile?.first||'物理')+'类'))
      .then(value=>{if(live)setAvailability(value);}).catch(err=>{if(live)setAvailabilityError(err.message);});
    return ()=>{live=false;};
  },[year,profile?.first]);
  const mix=strategies.find(([id])=>id===strategy)[2];
  function submit(event) {
    event.preventDefault();
    if(!busy && profile && availability?.canGenerate)
      onGenerate({year,count:112,fillToCapacity,relatedMajors,nearbyRegions,aiAssisted,strategy,majors,provinces,budget:budget===''?null:Number(budget),boundaries});
  }
  return <div className="decision-page">
    <header className="decision-head"><div><h1>编排志愿方案</h1><p>先划定报考范围，再选择同一档里更想去的学校和专业。</p></div><span>{year} 年 · 辽宁普通本科批</span></header>
    <form className="decision-layout" onSubmit={submit}>
      <fieldset disabled={busy} className="decision-sheet">
        <RuleSection icon={LockKeyhole} title="必须满足" description="只选符合这些条件的志愿。同一栏可用顿号分隔多个选项，地区与专业条件同时生效。">
          <BoundaryFields kind="required" values={boundaries} onChange={setBoundaries}/>
          <label className="field decision-budget"><span>每年学费上限（元）</span><input aria-label="生成方案学费上限" type="number" min="0" max="2147483647" step="1" value={budget} placeholder="不限" onChange={e=>setBudget(e.target.value)}/></label>
        </RuleSection>
        <RuleSection icon={MapPin} title="优先考虑" description="符合硬条件的候选中，优先安排你喜欢的地区和专业。">
          <div className="boundary-inputs"><label className="field"><span>专业方向</span><input aria-label="生成方案专业偏好" maxLength={500} value={majors} onChange={e=>setMajors(e.target.value)} placeholder="例如 计算机、自动化"/></label>
          <label className="field"><span>意向地区</span><input aria-label="生成方案地域偏好" maxLength={500} value={provinces} onChange={e=>setRegions(e.target.value)} placeholder="例如 北京、辽宁"/></label></div>
          <div className="decision-switches"><label><input type="checkbox" checked={relatedMajors} onChange={e=>setRelated(e.target.checked)}/>也考虑相关专业</label>
          <label><input type="checkbox" checked={nearbyRegions} onChange={e=>setNearby(e.target.checked)}/>也考虑周边地区</label></div>
        </RuleSection>
        <RuleSection icon={Ban} title="明确排除" description="命中任一排除条件的选项都会跳过。培养条件会匹配专业名称、方向和备注。">
          <BoundaryFields kind="excluded" values={boundaries} onChange={setBoundaries}/>
        </RuleSection>
        <RuleSection icon={SlidersHorizontal} title="冲稳保配比" description="选择三档的目标比例，实际数量随符合条件的候选变化。">
          <div className="decision-strategies">{strategies.map(([id,label,shares])=><button type="button" key={id} aria-pressed={id===strategy} onClick={()=>setStrategy(id)}><strong>{label}{id===strategy&&<Check size={14}/>}</strong><small>{shares.join(' / ')}%</small></button>)}</div>
          <div className="decision-switches"><label><input type="checkbox" checked={fillToCapacity} onChange={e=>setFill(e.target.checked)}/>优先填满 112 项</label><label><input type="checkbox" checked={aiAssisted} onChange={e=>setAi(e.target.checked)}/>DeepSeek 辅助匹配</label></div>
          <details className="decision-method"><summary>匹配依据与 AI 使用范围</summary><p>系统根据当年计划与选科要求筛选，优先使用当年投档分对应位次区间，缺少区间时参考往年位次。填满模式可扩大软偏好，始终保留必须条件、排除条件和学费上限。</p><p>启用 DeepSeek 后，系统发送专业、地区偏好及候选目录，用于分析关联并辅助排序。账号、姓名、成绩和位次保留在本系统。历史分层仅作填报参考。</p></details>
        </RuleSection>
      </fieldset>
      <aside className="decision-summary">
        <div className="decision-summary-heading"><h2>本次生成</h2><span>普通本科批</span></div>
        <dl className="decision-capacity"><div><dt>志愿位置</dt><dd>112 <small>项</small></dd></div><div><dt>报考成绩</dt><dd>{profile?.score??'—'} <small>分</small></dd></div></dl>
        <div className="decision-profile"><p>{profile?[profile.first,...(profile.seconds||[])].filter(Boolean).join(' · '):'生成前请先建立报考档案'}</p><button type="button" className="text-link" disabled={busy} onClick={onProfile}>{profile?'修改档案':'建立档案'} <ArrowRight size={13}/></button></div>
        <div className="decision-allocation"><h3>目标配比</h3><div className="allocation-bar" aria-hidden="true">{mix.map((v,i)=><span key={i} style={{flex:v}}/>)}</div><div className="allocation-legend">{mix.map((v,i)=><span key={i}>{['冲','稳','保'][i]} <b>{v}%</b></span>)}</div></div>
        {availabilityError&&<p role="alert" className="planner-error">{availabilityError}</p>}
        {availability&&!availability.canGenerate&&<p className="planner-error" role="status">{year} 年该科类{!availability.planOptions?'招生计划':''}{!availability.planOptions&&!availability.scoreSegments?'与':''}{!availability.scoreSegments?'一分一段表':''}尚未齐备。</p>}
        {error&&<p role="alert" className="planner-error">{error}</p>}
        <button className="button primary decision-submit" disabled={busy||!profile||!availability?.canGenerate}>{busy?'正在生成方案…':'一键生成冲稳保方案'}<ArrowRight size={16}/></button>
        <GenerationProgress progress={progress} busy={busy}/>
      </aside>
    </form>
  </div>;
}
