import React from 'react';
import {ChevronDown, RotateCcw} from 'lucide-react';

function FilterSelect({label, name, value, options, placeholder, disabled, onChange}) {
  return <label className="atlas-filter" data-active={Boolean(value)} data-disabled={Boolean(disabled)}>
    <span className="atlas-filter-caption" aria-hidden="true">{label}</span>
    <strong aria-hidden="true" className="atlas-filter-value">{value || placeholder}</strong>
    <select aria-label={name} value={value} disabled={disabled} onChange={event => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {options.map(option => <option key={option} value={option}>{option}</option>)}
    </select>
    <ChevronDown size={14} aria-hidden="true"/>
  </label>;
}

export default function SchoolFilters({options, error, filters, onChange, onReset, canReset, onRetry}) {
  const {province, city, ownership} = filters;
  const regions = options?.regions || [];
  const cities = regions.find(region => region.province === province)?.cities || [];
  return <div className="atlas-filter-panel" role="group" aria-label="院校筛选">
    <div className="atlas-filter-row">
      <FilterSelect label="院校所在省份" name="院校所在省份" placeholder="全国" value={province}
        options={regions.map(region => region.province)} disabled={!options} onChange={value => onChange({...filters, province:value, city:''})}/>
      <FilterSelect label="城市／区县" name="院校所在城市" placeholder={province ? '全部' : '先选省份'} value={city}
        options={cities} disabled={!cities.length} onChange={value => onChange({...filters, city:value})}/>
      <FilterSelect label="办学性质" name="办学性质" placeholder="不限" value={ownership}
        options={options?.ownerships || []} disabled={!options} onChange={value => onChange({...filters, ownership:value})}/>
      {canReset && <button type="button" className="atlas-reset" onClick={onReset}><RotateCcw size={14} aria-hidden="true"/>重置条件</button>}
    </div>
    {error && <div className="atlas-filter-error" role="status">筛选选项加载失败。<button type="button" onClick={onRetry}>重试</button></div>}
  </div>;
}
