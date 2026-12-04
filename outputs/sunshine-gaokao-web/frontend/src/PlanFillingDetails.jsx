import React from 'react';

export default function PlanFillingDetails({filling,items=[]}) {
  if (!filling?.enabled) return null;
  const hasSafe = items.some(item => item.riskLevel === '保');
  const ranked = items.filter(item => ['冲','稳','保'].includes(item.riskLevel)).length;
  return <div className="plan-filling-details">
    <b>生成时已填满 112 项 · {filling.sortPriority==='MAJOR_FIRST'?'同组专业优先':'同组地域优先'}</b>
    {ranked>0&&!hasSafe&&<p role="note"><strong>当前方案缺少保档。</strong> 在上方选择“分析保档”，可查看符合现有条件的替代志愿。</p>}
    <p>优先选择意向及相关专业，向更远地区补齐 {filling.outsideRegions} 项。{filling.alternateMajors > 0 ? `其中 ${filling.alternateMajors} 项为其他专业，已标记“补齐备选专业”，可逐项调整。` : '本次无需加入其他专业。'}</p>
    <small>{filling.ordering} 距离用于比较城市远近，不是校园距离或交通里程。{filling.unknownLocations > 0 ? `有 ${filling.unknownLocations} 项缺少对应城市坐标，放在同组末尾。` : ''}</small>
  </div>;
}

export function PlanLocation({item}) {
  if (!item.geoBasis) return null;
  const distance = item.geoDistanceKm;
  return <p className="plan-location">
    <span>{[item.province, item.city !== item.province && item.city].filter(Boolean).join(' · ')}</span>
    {distance != null && item.geoTarget && <span>{distance === 0 ? '意向地区内' : `距${item.geoTarget}约 ${Math.round(distance).toLocaleString()} 公里 · 城市直线距离`}</span>}
    {item.fillReason && <span className="fill-label">{item.fillReason}</span>}
  </p>;
}
