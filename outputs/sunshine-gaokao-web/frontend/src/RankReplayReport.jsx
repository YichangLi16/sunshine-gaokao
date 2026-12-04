import React, {useState} from 'react';
import './rank-replay.css';

// A data owner may supply this aggregate report before building a release.
const reports = import.meta.glob('../../docs/rank-replay-2025.json', {eager: true, import: 'default'});
const report = reports['../../docs/rank-replay-2025.json'];
const tiers = ['冲','稳','保'];
const format = value => value.toLocaleString('zh-CN');
const sampleKey = sample => sample.subjects + sample.rank;

function Screening({sample}) {
  const {screening,selected} = sample;
  const stages = [
    ['首选科类',screening.trackExcluded],
    ['计划路径',screening.pathExcluded],
    ['再选科目',screening.subjectsExcluded],
    ['可用历史位次',screening.historyMissing],
    ['冲稳保分档范围',screening.outsideBand],
  ];
  let remaining = report.rosterSize;
  const rows = stages.map(([label,excluded]) => {
    remaining -= excluded;
    return {label,excluded,remaining};
  });
  const totalPool = remaining;
  return <div aria-live="polite" aria-atomic="true" className="replay-breakdown">
    <p className="replay-finding">
      {!totalPool ? '该样例没有可分档选项。' : !sample.tiers.保.pool ? '符合条件的选项中没有保档。' : '保档候选 '+format(sample.tiers.保.pool)+' 项，选入 '+format(sample.tiers.保.selected)+' 项。'}
      {screening.largestReferenceRank!=null && <span> 按专业取历年最低位次中位数，符合条件的专业中，最大的中位数为 {format(screening.largestReferenceRank)}。</span>}
    </p>
    <div className="replay-analysis">
      <div>
        <h4>招生目录筛选过程</h4>
        <table aria-label="招生目录逐步筛选"><thead><tr><th>环节</th><th>本步排除</th><th>剩余</th></tr></thead>
          <tbody><tr><th scope="row">普通本科目录</th><td>—</td><td>{format(report.rosterSize)}</td></tr>
            {rows.map(row=><tr key={row.label}><th scope="row">{row.label}</th><td>{format(row.excluded)}</td><td>{format(row.remaining)}</td></tr>)}
          </tbody>
        </table>
        {screening.unspecifiedPath>0 && <p className="replay-note">同科类的 {format(screening.unspecifiedPath)} 项未单列计划类型，回测按已有字段继续筛选。</p>}
      </div>
      <div>
        <h4>分档和选入结果</h4>
        <table aria-label="各档候选及当年对照"><thead><tr><th>档位</th><th>候选</th><th>选入</th><th>可对照</th><th>达到位次</th></tr></thead>
          <tbody>{tiers.map(tier=>{
            const entry=sample.tiers[tier];
            return <tr key={tier}><th scope="row">{tier}</th><td>{format(entry.pool)}</td><td>{entry.selected}</td><td>{entry.known}</td><td>{entry.known?entry.withinRecordedRank:'—'}</td></tr>;
          })}</tbody>
        </table>
        <p className="replay-note">共 {format(totalPool)} 个候选，按均衡策略选入 {format(selected)} 项。可对照表示已选项中有 {report.targetYear} 年最低位次记录。</p>
      </div>
    </div>
  </div>;
}

export default function RankReplayReport() {
  if (!report?.samples?.length) return <section className="panel replay-report">
    <div className="section-head"><h2>2025 年位次回测</h2></div>
    <p>此版本未提供回测样例。报告可用后，这里将展示历年位次筛选过程及其与 2025 年结果的对照。</p>
  </section>;
  return <ReportDetails/>;
}

function ReportDetails() {
  const initialSample = report.samples.find(sample => sample.selected > 0 && sample.tiers.保.pool === 0) || report.samples[0];
  const [selectedKey,setSelectedKey]=useState(sampleKey(initialSample));
  const current=report.samples.find(sample=>sampleKey(sample)===selectedKey);
  return <section className="panel replay-report">
    <div className="section-head"><h2>{report.targetYear} 年位次回测</h2><span>普通本科 · 均衡策略</span></div>
    <p>先用 {report.referenceYears[0]}–{report.referenceYears.at(-1)} 年专业最低位次选择志愿，再用 {report.targetYear} 年结果对照。各样例均未限制地区、专业或学费。</p>
    <div className="table-scroll"><table aria-label="八个样例的年度回测总览"><thead><tr><th>选科组合</th><th>样例位次</th><th>选入</th><th>冲 / 稳 / 保</th><th>可对照</th><th>达到最低位次</th></tr></thead>
      <tbody>{report.samples.map(sample=>{
        const sum=field=>tiers.reduce((n,t)=>n+sample.tiers[t][field],0);
        return <tr key={sampleKey(sample)}><th scope="row">{sample.subjects}</th><td>{format(sample.rank)}</td><td>{sample.selected}</td><td>{tiers.map(t=>sample.tiers[t].selected).join(' / ')}</td><td>{sum('known')}</td><td>{sum('known')?sum('withinRecordedRank'):'—'}</td></tr>;
      })}</tbody></table></div>
    <div className="replay-controls">
      <h3>样例筛选明细</h3>
      <label>查看样例<select value={selectedKey} onChange={e=>setSelectedKey(e.target.value)}>
        {report.samples.map(sample=><option key={sampleKey(sample)} value={sampleKey(sample)}>{sample.subjects} · 第 {format(sample.rank)} 名</option>)}
      </select></label>
    </div>
    <Screening sample={current}/>
    <p className="replay-note">“达到位次”统计样例位次优于或等于当年专业最低位次的选项数。回测按年度隔离资料，未还原逐日发布情况。</p>
  </section>;
}
