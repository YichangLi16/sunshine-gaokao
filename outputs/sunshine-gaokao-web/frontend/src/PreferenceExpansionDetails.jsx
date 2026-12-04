import React from 'react';
import './preference-expansion.css';

export default function PreferenceExpansionDetails({expansion}) {
  if (!expansion) return null;
  const majors = expansion.majors || [];
  const regions = expansion.regions || [];
  if (expansion.status !== 'APPLIED') return <p className="reference-label" role="status">{expansion.reason}</p>;
  return <details className="item-reason expansion-details">
    <summary>DeepSeek 关联分析 · {majors.length} 个专业方向 · {regions.length} 个周边城市</summary>
    <p>{expansion.scope}</p>
    {majors.length > 0 && <div><h3>也值得考虑的专业</h3><ul>{majors.map(item => <li key={item.name}><b>{item.name}</b> — {item.reason}</li>)}</ul></div>}
    {regions.length > 0 && <div><h3>周边城市与在辽招生院校</h3><ul>{regions.map(item => <li key={`${item.province}/${item.city}`}><b>{item.province === item.city ? item.city : `${item.province} · ${item.city}`}</b> — {item.reason}<p>{item.schools?.join('、')}{item.schoolCount > (item.schools?.length || 0) ? ` 等 ${item.schoolCount} 所院校` : ''}</p></li>)}</ul></div>}
    {!majors.length && !regions.length && <p>本次没有匹配到适用的 AI 关联方向，是否补齐取决于生成时的填满设置。</p>}
    <p>关联内容是 AI 建议，可在方案中查看逐项理由、移除不感兴趣的专业；需要严格限制偏好时，可关闭“优先填满112项”后重新生成。</p>
  </details>;
}
