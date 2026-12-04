import React from 'react';

const groups = {
  required: [
    ['requiredRegions', '必须就读的地区', '例如 北京、天津'],
    ['requiredMajors', '必须包含的专业方向', '例如 计算机、软件工程'],
  ],
  excluded: [
    ['excludedRegions', '排除地区', '省份或城市'],
    ['excludedMajors', '排除专业', '专业名称关键词'],
    ['excludedKeywords', '排除培养条件', '例如 中外合作、定向'],
  ],
};

export function boundarySummary(values = {}) {
  return Object.values(groups).flat().filter(([key]) => values?.[key]?.trim()).map(([key, label]) => label + ' · ' + values[key]);
}

export function BoundaryFields({kind, values = {}, onChange}) {
  return <div className="boundary-inputs">
    {groups[kind].map(([key, label, placeholder]) => <label key={key} className="field">
      <span>{label}</span>
      <input value={values?.[key] || ''} maxLength={500} placeholder={placeholder}
        onChange={event => onChange({...values, [key]:event.target.value})}/>
    </label>)}
  </div>;
}
