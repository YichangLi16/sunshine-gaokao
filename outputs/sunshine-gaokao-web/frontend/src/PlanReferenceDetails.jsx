import React from 'react';
import './generation-progress.css';
export default function PlanReferenceDetails({generation}){
 if(!generation)return null;
 const policy=generation.referencePolicy;
 return <div className="reference-policy">{policy?<><strong>优先参考 2026 已公布投档数据</strong><p>{policy.currentPlacementCount} 项采用 2026 投档位次区间；{policy.historicalFallbackCount} 项因缺少当年区间采用往年记录。曲线同时展示往年走势与当年区间。</p><p>这是基于已公布结果的辅助对照；同分区间按前沿分层，冲稳保不代表录取概率。</p></>:<><strong>这份方案采用旧版生成规则</strong><p>重新生成后，将优先参考已收录的 2026 投档数据。</p></>}</div>;
}
