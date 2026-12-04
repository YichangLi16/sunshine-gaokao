import React, {useRef, useState} from 'react';
import {ArrowDownLeft, Search} from 'lucide-react';
import {Dialog} from './Dialog';

const PAGE_SIZE = 12;
const label = item => item.riskLevel || '未分档';

export default function PlanLocator({items, onClose, onLocate}) {
  const search = useRef(null);
  const [query, setQuery] = useState('');
  const [tier, setTier] = useState('全部');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const term = query.trim().toLocaleLowerCase();
  const matches = items.map((item,index) => ({item, number:index + 1})).filter(({item, number}) => {
    if (tier !== '全部' && label(item) !== tier) return false;
    return String(number) === term || [item.school, item.major, item.schoolCode, item.majorCode]
      .some(value => value != null && String(value).toLocaleLowerCase().includes(term));
  });
  const tiers = ['全部','冲','稳','保','未分档'].filter(value => value === '全部' || items.some(item => label(item) === value));
  return <Dialog title="定位志愿" onClose={onClose} initialFocusRef={search}>
    <div className="roster-finder">
      <label className="roster-search"><Search size={18} aria-hidden="true"/>
        <input ref={search} type="search" aria-label="搜索本方案" placeholder="输入学校、专业、代码或志愿序号" value={query}
          onChange={event => {setQuery(event.target.value); setLimit(PAGE_SIZE);}}/>
      </label>
      <div className="roster-tiers" role="group" aria-label="按分档筛选">{tiers.map(value =>
        <button type="button" key={value} aria-pressed={tier === value}
          onClick={() => {setTier(value); setLimit(PAGE_SIZE);}}>{value}</button>)}</div>
      <p role="status" className="roster-count">{matches.length ? '找到 '+matches.length+' 项志愿' : '没有匹配的志愿，请更换关键词或分档。'}</p>
      <div className="roster-results">{matches.slice(0,limit).map(({item,number}) =>
        <button type="button" key={item.id} onClick={() => onLocate(item.id)}>
          <span className="roster-result-number">{number}</span>
          <span><strong>{item.school}</strong><small>{item.major} · {label(item)}</small></span>
          <ArrowDownLeft size={16} aria-hidden="true"/>
        </button>)}</div>
      {matches.length > limit && <button type="button" className="button" onClick={() => setLimit(value => value + PAGE_SIZE)}>显示更多志愿</button>}
    </div>
  </Dialog>;
}
