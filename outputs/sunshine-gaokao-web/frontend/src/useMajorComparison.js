import {useEffect,useState} from 'react';
import {request} from './api';
import {optionKey,titleOf} from './major-reading';

// A tab remembers public catalogue identities. Re-opened comparisons read current plan data.
const storageKey='liaoning-major-comparison-v1';
function identity(o){
  return {id:optionKey(o),year:o.year,schoolCode:o.schoolCode,majorCode:o.majorCode,subject:o.subject,title:titleOf(o)};
}
function readSelection(owner,year){
  try{
    const saved=JSON.parse(sessionStorage.getItem(storageKey));
    if(!saved||saved.owner!==owner||saved.year!==year||!Array.isArray(saved.items))return [];
    return saved.items.filter(i=>i&&/^[A-Za-z0-9]{1,10}$/.test(i.schoolCode)&&/^\d+$/.test(i.id)).slice(0,3);
  }catch{return [];}
}
function saveSelection(owner,year,options){
  try{
    sessionStorage.setItem(storageKey,JSON.stringify({owner,year,items:options.map(identity)}));
  }catch{/* Browsers that disallow tab storage can still compare within the catalogue. */}
}
export function useMajorComparison(owner,year){
  const [picked,setPicked]=useState([]);
  const [restoring,setRestoring]=useState(false);
  const [notice,setNotice]=useState('');
  const [failed,setFailed]=useState(false);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    let active=true;
    const saved=readSelection(owner,year);
    setPicked([]);setNotice('');setFailed(false);setRestoring(Boolean(saved.length));
    if(!saved.length)return;
    const schools=[...new Set(saved.map(i=>i.schoolCode))];
    Promise.all(schools.map(code=>request('/explore/schools/'+code+'/options'))).then(results=>{
      if(!active)return;
      const catalogue=new Map(results.flatMap(r=>r.items).map(o=>[optionKey(o),o]));
      const current=[];
      for(const reference of saved){
        const o=catalogue.get(reference.id);
        if(o&&Object.entries(identity(o)).every(([k,v])=>reference[k]===v))current.push(o);
      }
      if(current.length<saved.length)setNotice(`有 ${saved.length-current.length} 个已选招生选项在当前目录中找不到，请重新选择。`);
      setPicked(current);
      saveSelection(owner,year,current);
    }).catch(()=>{
      if(active){setNotice('暂时未能恢复已选的对比专业。');setFailed(true);}
    }).finally(()=>{if(active)setRestoring(false);});
    return()=>{active=false;};
  },[owner,year,attempt]);
  function toggle(option){
    if(restoring)return;
    const exists=picked.some(o=>optionKey(o)===optionKey(option));
    if(!exists&&(picked.length>=3||picked.some(o=>o.year!==option.year)))return;
    const next=exists?picked.filter(o=>optionKey(o)!==optionKey(option)):[...picked,option];
    setPicked(next);setNotice('');setFailed(false);
    saveSelection(owner,year,next);
  }
  return {picked,toggle,restoring,notice,failed,retry:()=>setAttempt(n=>n+1)};
}
