import React,{useEffect,useRef,useState} from 'react';
import {ExternalLink,GraduationCap,ImageOff} from 'lucide-react';
import photos from './campus-media-index.json';
import {campusSources} from './campus-media';
import {loadCampusImage} from './campus-loader';
import './campus-loading.css';
export function hasCampusPhoto(school){return Boolean(photos[school]);}
const assetBase=(import.meta.env.VITE_CAMPUS_ASSET_BASE_URL||'').replace(/\/+$/,'');
const winners=new Map();

export function CampusPhoto({school,eager=false,variant='card'}){
 const photo=photos[school];
 const sources=campusSources(photo,variant,assetBase);
 if(sources.some(s=>s.startsWith('https://')))sources.splice(1,0,`/api/campus-image?school=${encodeURIComponent(school)}`);
 return sources.length?<CampusImage key={`${school}:${sources.join('|')}`} photo={photo} sources={sources} variant={variant} school={school} eager={eager}/>:<div className="campus-photo-fallback" data-photo-state="missing"><GraduationCap size={23}/><span>{school}</span><small>校园影像待补充</small></div>;
}
function CampusImage({photo,sources,variant,school,eager}){
 const ref=useRef(),key=sources.join('|');
 const [visible,setVisible]=useState(eager),[attempt,setAttempt]=useState(0),[state,setState]=useState({status:'loading'});
 useEffect(()=>{
  if(visible)return;if(!('IntersectionObserver' in window)){setVisible(true);return;}
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setVisible(true);observer.disconnect();}},{rootMargin:'250px'});
  observer.observe(ref.current);return()=>observer.disconnect();
 },[visible]);
 useEffect(()=>{
  if(!visible)return;const controller=new AbortController();setState({status:'loading'});
  const cached=winners.get(key),ordered=cached?[cached,...sources.filter(s=>s!==cached)]:sources;
  loadCampusImage(ordered,{signal:controller.signal}).then(src=>{
   if(controller.signal.aborted)return;
   if(winners.size>=128)winners.delete(winners.keys().next().value);winners.set(key,src);setState({status:'loaded',src});
  }).catch(error=>{if(error.name!=='AbortError'){winners.delete(key);setState({status:'error'});}});
  return()=>controller.abort();
 },[visible,attempt,key]);
 useEffect(()=>{if(state.status!=='error')return;const retry=()=>setAttempt(n=>n+1);window.addEventListener('online',retry);return()=>window.removeEventListener('online',retry);},[state.status]);
 return <div className="campus-image-shell" ref={ref} data-photo-state={state.status}>
  {state.status==='loaded'?<img className="campus-photo" src={state.src} referrerPolicy="no-referrer" alt={photo.alt||school+'校园'} style={photo.objectPosition?{objectPosition:photo.objectPosition}:undefined} decoding="async" onError={()=>{winners.delete(key);setState({status:'error'});}}/>:
   <div className="campus-photo-fallback"><span>{school}</span>{state.status==='loading'?<small className="photo-loading-label">正在载入校园照片<span aria-hidden="true">…</span></small>:<><ImageOff size={22}/><small>校园照片暂时未能加载</small>{variant==='hero'?<button className="photo-retry" type="button" onClick={()=>setAttempt(n=>n+1)}>重新加载照片</button>:<small>进入学校页面可重试</small>}</>}</div>}
 </div>;
}
export function CampusCredit({school}){
 const photo=photos[school];
 return /^https?:\/\//.test(photo?.website||'')?<a className="campus-credit school-website" href={photo.website} target="_blank" rel="noreferrer" aria-label={`访问${school}官网`}>学校官网<ExternalLink size={12}/></a>:null;
}
