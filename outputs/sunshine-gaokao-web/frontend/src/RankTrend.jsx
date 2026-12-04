import React,{useState} from 'react';
const n=x=>Number(x).toLocaleString('zh-CN');
export default function RankTrend({history=[],year=2026,personalRank,placement}){
 const [hover,setHover]=useState(null);
 const rows=history.filter(h=>h.year<year&&Number(h.rank)>0).map(h=>({...h,low:Number(h.rank),high:Number(h.rank)})).sort((a,b)=>a.year-b.year);
 const hasPlacement=placement?.year===year&&Number(placement.rankLow)>0&&Number(placement.rankHigh)>=Number(placement.rankLow);
 if(hasPlacement)rows.push({...placement,rank:(Number(placement.rankLow)+Number(placement.rankHigh))/2,low:Number(placement.rankLow),high:Number(placement.rankHigh),placement:true});
 const rankLabel=h=>h.placement?`${n(h.low)}–${n(h.high)}`:n(h.rank);
 if(!rows.length)return <div className="chart-unavailable">暂无可绘制的位次记录，当年投档最低分可在下方表格查看。</div>;
 const min=Math.min(...rows.map(h=>h.low)),max=Math.max(...rows.map(h=>h.high)),pad=Math.max(100,(max-min)*.3),lo=Math.max(1,min-pad),hi=max+pad;
 const first=rows[0].year,last=rows.at(-1).year,x=v=>rows.length===1?400:85+(v-first)/(last-first)*630,y=v=>45+(v-lo)/(hi-lo)*130;
 const active=rows.find(h=>h.year===hover)||rows.at(-1);
 return <section className="rank-trend"><div className="trend-heading"><div><span>{hasPlacement?`往年录取与 ${year} 投档位次`:'往年最低录取位次'}</span><small>{hasPlacement?'实心点：往年录取位次 · 空心区间：当年投档分对应位次':'位次越小，排名越靠前'}</small></div><div><strong style={active.placement?{fontSize:'clamp(18px,2.2vw,30px)'}:undefined}>{rankLabel(active)}</strong><span> 名 · {active.year}{active.placement?' 投档区间':''}</span></div></div><svg viewBox="0 0 800 240" role="img" aria-label={`专业历史录取位次，${rows.map(h=>h.year+'年'+rankLabel(h)+(h.placement?'名投档分对应区间':'名最低录取位次')).join('，')}`}>
 {[0,.5,1].map(t=><g key={t}><line x1="85" x2="715" y1={45+t*130} y2={45+t*130} stroke="#dce3ed" strokeDasharray="3 7"/><text x="72" y={49+t*130} textAnchor="end" fill="#6e7b8d" fontSize="12">{n(Math.round(lo+(hi-lo)*t))}</text></g>)}
 {rows.slice(1).map((h,i)=><path key={h.year} d={`M ${x(rows[i].year)} ${y(rows[i].rank)} L ${x(h.year)} ${y(h.rank)}`} fill="none" stroke="#527cbe" strokeWidth="3" strokeDasharray={h.placement||h.year-rows[i].year>1?'5 6':undefined}/>)}
 {personalRank>=lo&&personalRank<=hi&&<g><line x1="85" x2="715" y1={y(personalRank)} y2={y(personalRank)} stroke="#858d98" strokeDasharray="5 5"/><text x="715" y={y(personalRank)-7} textAnchor="end" fontSize="11" fill="#626d7c">你的位次 {n(personalRank)}</text></g>}
 {rows.map(h=><g key={h.year} onMouseEnter={()=>setHover(h.year)} onFocus={()=>setHover(h.year)} tabIndex="0" role="button" aria-label={`${h.year}年${h.placement?'投档分对应位次区间':'最低录取位次'}${rankLabel(h)}，${h.placement?'投档最低分':'最低分'}${h.score??'未提供'}`} onClick={()=>setHover(h.year)}><circle cx={x(h.year)} cy={y(h.rank)} r="18" fill="transparent"/>{h.placement&&<g stroke="#527cbe" strokeWidth="3"><line x1={x(h.year)} x2={x(h.year)} y1={y(h.low)} y2={y(h.high)}/><line x1={x(h.year)-7} x2={x(h.year)+7} y1={y(h.low)} y2={y(h.low)}/><line x1={x(h.year)-7} x2={x(h.year)+7} y1={y(h.high)} y2={y(h.high)}/></g>}<circle cx={x(h.year)} cy={y(h.rank)} r={h.year===active.year?7:5} fill={h.placement?'white':'#527cbe'} stroke={h.placement?'#527cbe':'white'} strokeWidth="3"/><text x={x(h.year)} y={y(h.low)-16} textAnchor="middle" fill="#455f84" fontSize={h.placement?11:13}>{rankLabel(h)}</text><text x={x(h.year)} y="211" textAnchor="middle" fontSize="13" fill="#63738a">{h.year}{h.placement?' 投档':''}</text></g>)}
 </svg><div className="score-chart-caption"><span>{active.year} 年{active.placement?'投档最低分':'最低录取分'} {active.score??'—'} 分</span><small>{hasPlacement?'当年区间对应同年同科类一分一段表；空心标记定位区间，不代表精确录取位次。':'悬停或点击查看 · 缺失年份以虚线跨越。'}</small></div></section>;
}
