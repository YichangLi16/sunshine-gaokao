import React,{useEffect,useState} from 'react';
import './generation-progress.css';
export default function GenerationProgress({progress,busy}){
 const [seconds,setSeconds]=useState(0);
 useEffect(()=>{if(!busy)return;setSeconds(0);const start=Date.now(),timer=setInterval(()=>setSeconds(Math.floor((Date.now()-start)/1000)),1000);return()=>clearInterval(timer);},[busy]);
 if(!progress)return null;
 const completed=progress.completed??0,total=progress.total??6,percent=Math.floor(completed/total*100);
 const failed=progress.status==='FAILED';
 return <section className={`generation-progress${failed?' failed':''}`} aria-label="方案生成进度">
  <div className="generation-progress-heading"><strong role="status">{progress.stage}</strong><span>{percent}%</span></div>
  <div className="generation-progress-track" role="progressbar" aria-label="方案生成进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`${completed}/${total}个阶段已完成，${progress.stage}`}><span style={{width:`${percent}%`}}/></div>
  <div className="generation-progress-caption"><span>{completed} / {total} 个阶段已完成</span><span>{busy?'已等待':'用时'} {Math.max(seconds,progress.elapsedSeconds??0)} 秒</span></div>
  <p>{failed?'生成未完成，请查看提示，调整后可重新生成。':progress.trackingUnavailable?'正在等待服务器响应，进度暂未更新。':completed===6?'方案已保存，正在打开。':progress.stage?.startsWith('DeepSeek')?'正在等待 AI 分析，进度会在该阶段完成后更新。':'正在处理报考条件与当年数据，进度按实际完成阶段更新。'}</p>
 </section>;
}
