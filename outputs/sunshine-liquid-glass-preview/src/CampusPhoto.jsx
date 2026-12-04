import React,{useState} from 'react';
import {ExternalLink,ImageOff} from 'lucide-react';
import photos from './campus-images.json';

export function CampusPhoto({school,eager=false}){
 const photo=photos[school], [failed,setFailed]=useState(false);
 return photo&&!failed?<img className="campus-photo" src={photo.src} alt={photo.alt} loading={eager?'eager':'lazy'} decoding="async" onError={()=>setFailed(true)}/>:<div className="campus-photo-fallback"><ImageOff size={23}/><span>{school}</span><small>校园照片暂不可用</small></div>;
}
export function CampusCredit({school}){
 const photo=photos[school];
 return photo?<a className="campus-credit" href={photo.page} target="_blank" rel="noreferrer" aria-label={`查看${school}校园照片官网来源`}>图片：{photo.credit}<ExternalLink size={11}/></a>:null;
}
