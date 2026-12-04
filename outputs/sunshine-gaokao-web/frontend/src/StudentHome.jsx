import React, {useState} from 'react';
import {ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, FileText, MapPin, PencilLine, Search} from 'lucide-react';
import {CampusPhoto} from './CampusPhoto';
import './student-home.css';

const landscapes = [
  {school: '大连医科大学', place: '辽宁 · 大连'},
  {school: '渤海大学', place: '辽宁 · 锦州'},
  {school: '沈阳航空航天大学', place: '辽宁 · 沈阳'},
];
const number = new Intl.NumberFormat('zh-CN');

function campusMotion(event) {
  if (event.pointerType !== 'mouse' ||
    !window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return;
  const card = event.currentTarget;
  const bounds = card.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / bounds.width;
  const y = (event.clientY - bounds.top) / bounds.height;
  card.style.setProperty('--home-pan-x', ((x - 0.5) * 6).toFixed(1) + 'px');
  card.style.setProperty('--home-pan-y', ((y - 0.5) * 4).toFixed(1) + 'px');
  card.style.setProperty('--home-light-x', (x * 100).toFixed(1) + '%');
}

function CampusSearch({query, onQuery, onSearch, onOpenSchool, total, year}) {
  const [slide, setSlide] = useState(0);
  const {school, place} = landscapes[slide];
  function turn(direction) {
    setSlide(current => (current + direction + landscapes.length) % landscapes.length);
  }
  return <section className="student-campus-hero" aria-labelledby="student-search-heading"
    onPointerMove={campusMotion} onPointerLeave={event => {
      for (const prop of ['--home-pan-x', '--home-pan-y', '--home-light-x']) event.currentTarget.style.removeProperty(prop);
    }}>
    <div className="student-landscape" key={school}><CampusPhoto school={school} eager variant="hero"/></div>
    <div className="student-hero-ink">
      <h1 id="student-search-heading">查院校，选专业</h1>
      <p>{year} 年辽宁普通本科{total > 0 && ' · ' + number.format(total) + ' 所招生院校'}</p>
      <form className="student-home-search" onSubmit={event => {event.preventDefault(); onSearch(query.trim());}}>
        <Search size={19} aria-hidden="true"/>
        <input type="search" aria-label="首页院校搜索" value={query} placeholder="输入大学名称或专业关键词"
          onChange={event => onQuery(event.target.value)}/>
        <button type="submit" aria-label="搜索院校">搜索 <ArrowRight size={16} aria-hidden="true"/></button>
      </form>
    </div>
    <div className="student-photo-tools">
      <button type="button" className="student-photo-link" onClick={()=>onOpenSchool(school)}
        aria-label={'查看'+school+'招生专业'}>
        <span aria-live="polite"><small><MapPin size={12} aria-hidden="true"/>{place}</small><strong>{school}</strong></span>
        <ArrowUpRight size={17} aria-hidden="true"/>
      </button>
      <div className="student-photo-step">
        <button type="button" aria-label="上一张校园照片" onClick={()=>turn(-1)}><ChevronLeft size={17}/></button>
        <button type="button" aria-label="下一张校园照片" onClick={()=>turn(1)}><ChevronRight size={17}/></button>
      </div>
    </div>
  </section>;
}

function AccountOverview({user, profile, plans, onProfile, onPlans, onOpenPlan, onGenerate, onFavorites}) {
  const latest = plans[0];
  const subjects = [profile?.first, ...(profile?.seconds || [])].filter(Boolean).join(' · ');
  return <div className="student-account">
    <section className="student-account-panel">
      <header><h2>报考档案</h2><PencilLine size={19} aria-hidden="true"/></header>
      {profile ? <>
        <div className="student-figures">
          <div><span>文化成绩</span><strong>{profile.score??'—'}<small> 分</small></strong></div>
          <div><span>个人位次</span>{profile.rank == null ? <span>未填写</span> : <strong>{number.format(profile.rank)}<small> 名</small></strong>}</div>
        </div>
        <p className="student-card-note">{[profile.displayName, subjects].filter(Boolean).join('　·　')}</p>
      </> : <div className="student-card-empty"><strong>成绩与位次</strong><p>{user?'填写高考成绩，查看对应分数段的位次范围。':'登录后可填写成绩，查看对应分数段的位次范围。'}</p></div>}
      <button type="button" className="student-action" onClick={onProfile} aria-label="维护报考档案">
        {profile ? '编辑报考档案' : '填写报考档案'}<ArrowRight size={15}/>
      </button>
    </section>
    <section className="student-account-panel">
      <header><h2>志愿方案</h2>{latest ? <button type="button" className="student-inline" onClick={onPlans}>全部 {plans.length} 份<ArrowRight size={14}/></button> : <FileText size={19} aria-hidden="true"/>}</header>
      {latest ? <div className="student-card-empty">
        <strong title={latest.name}>{latest.name}</strong><p>最近保存 · 第 {latest.version} 版 · {latest.itemCount ?? latest.items?.length ?? 0} 项志愿</p>
      </div> : <div className="student-card-empty"><strong>冲、稳、保志愿草案</strong><p>按成绩、专业和地域偏好生成，保存后可逐项调整。</p></div>}
      <div className="student-plan-links">
        {latest && <button type="button" className="student-action" onClick={()=>onOpenPlan(latest.id)}>继续编辑<ArrowRight size={15}/></button>}
        <button type="button" className={latest?'student-inline':'student-action'} onClick={onGenerate}>生成我的方案{!latest&&<ArrowRight size={15}/>}</button>
        <button type="button" className="student-inline" onClick={onFavorites}>查看我的备选<ArrowUpRight size={14}/></button>
        {!latest && <button type="button" className="student-inline" onClick={onPlans}>查看方案列表<ArrowUpRight size={14}/></button>}
      </div>
    </section>
  </div>;
}

export default function StudentHome({year,user,profile,plans,catalog,query,onQuery,onSearch,onOpenSchool,onProfile,onPlans,onGenerate,onOpenPlan,onFavorites}) {
  const schools = (catalog.items || []).slice(0,3);
  return <div className="student-home">
    <CampusSearch query={query} onQuery={onQuery} onSearch={onSearch} onOpenSchool={onOpenSchool} total={catalog.total} year={year}/>
    <AccountOverview {...{user, profile, plans, onProfile, onPlans, onOpenPlan, onGenerate, onFavorites}}/>
    <section className="student-schools" aria-labelledby="student-schools-heading">
      <header><h2 id="student-schools-heading">在辽招生院校</h2>
        <button type="button" className="student-inline" onClick={()=>onSearch('')}>查看全部院校<ArrowRight size={16}/></button></header>
      {schools.length ? <div className="student-school-list">{schools.map(s=>
        <button type="button" key={s.code} onClick={()=>onOpenSchool(s.school,s)}>
          <div className="student-school-thumb" aria-hidden="true" data-initials={s.school.slice(0,2)}><CampusPhoto school={s.school} variant="thumb"/></div>
          <span><strong>{s.school}</strong><small>{[s.city, s.options == null ? '' : number.format(s.options)+' 个招生选项'].filter(Boolean).join(' · ')}</small></span>
          <ArrowUpRight size={16} aria-hidden="true"/>
        </button>)}</div> : <p className="student-school-empty">暂无可展示的院校，进入院校查询可重新加载。</p>}
    </section>
  </div>;
}
