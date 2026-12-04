import React,{useEffect,useRef} from 'react';
import {damp,normalizedPoint} from './motion';

export function MotionLayer({disabled=false}){
 const ring=useRef(null);
 useEffect(()=>{
  const reduce=matchMedia('(prefers-reduced-motion: reduce)'),fine=matchMedia('(pointer: fine)');
  if(disabled||reduce.matches||!fine.matches)return;
  let frame=0,last=0,x=-100,y=-100,targetX=-100,targetY=-100,active=null,button=null,visible=false;
  function update(e){
   if(e.pointerType==='touch'||reduce.matches||!fine.matches)return;
   targetX=e.clientX;targetY=e.clientY;
   if(!visible){x=targetX;y=targetY;visible=true;ring.current?.classList.add('visible');}
   const card=e.target.closest('.school-card,.metric,.hero,.policy-card,.recommend-row');
   if(active!==card){active?.style.removeProperty('--hover');active?.style.removeProperty('--tilt-x');active?.style.removeProperty('--tilt-y');active=card;}
   if(card){const p=normalizedPoint(e.clientX,e.clientY,card.getBoundingClientRect());card.style.setProperty('--mx',`${p.x*100}%`);card.style.setProperty('--my',`${p.y*100}%`);card.style.setProperty('--hover','1');card.style.setProperty('--tilt-x',`${(p.y-.5)*-3}deg`);card.style.setProperty('--tilt-y',`${(p.x-.5)*3}deg`);}
   const next=e.target.closest('.button:not(:disabled)');
   if(button!==next){button?.style.removeProperty('--mag-x');button?.style.removeProperty('--mag-y');button=next;}
   if(next){const r=next.getBoundingClientRect();next.style.setProperty('--mag-x',`${Math.max(-4,Math.min(4,(e.clientX-r.left-r.width/2)*.09))}px`);next.style.setProperty('--mag-y',`${Math.max(-3,Math.min(3,(e.clientY-r.top-r.height/2)*.09))}px`);}
   ring.current?.classList.toggle('interactive',!!e.target.closest('a,button,input,select,textarea,label'));
   if(!frame){last=performance.now();frame=requestAnimationFrame(tick);}
  }
  function tick(time){const dt=time-last;last=time;x=damp(x,targetX,dt,.2);y=damp(y,targetY,dt,.2);ring.current?.style.setProperty('transform',`translate3d(${x}px,${y}px,0)`);if(Math.abs(x-targetX)+Math.abs(y-targetY)>.1)frame=requestAnimationFrame(tick);else frame=0;}
  function leave(){visible=false;ring.current?.classList.remove('visible');active?.style.removeProperty('--hover');active?.style.removeProperty('--tilt-x');active?.style.removeProperty('--tilt-y');active=null;button?.style.removeProperty('--mag-x');button?.style.removeProperty('--mag-y');button=null;}
  function settingsChanged(){leave();}
  document.addEventListener('pointermove',update,{passive:true});document.documentElement.addEventListener('pointerleave',leave);window.addEventListener('blur',leave);reduce.addEventListener('change',settingsChanged);
  return()=>{cancelAnimationFrame(frame);leave();document.removeEventListener('pointermove',update);document.documentElement.removeEventListener('pointerleave',leave);window.removeEventListener('blur',leave);reduce.removeEventListener('change',settingsChanged);};
 },[disabled]);
 return <div className="flow-cursor" ref={ring} aria-hidden="true"><span/></div>;
}

export function FluidField(){
 const ref=useRef(null);
 useEffect(()=>{
  const canvas=ref.current,host=canvas.parentElement,context=canvas.getContext('2d');
  if(!context)return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),fine=matchMedia('(pointer: fine)');
  let width=1,height=1,frame=0,last=0,time=0,energy=0,target={x:.73,y:.48},point={...target};
  function draw(){
   context.clearRect(0,0,width,height);
   // Parallel ribbons bend around a damped pointer, rather than moving any text.
   for(let line=0;line<30;line++){
    context.beginPath();
    for(let step=0;step<=64;step++){
     const nx=step/64;
     const base=height*.05+line*height*.031+Math.sin(nx*4.8+time*.12+line*.12)*height*.09;
     const distance=nx-target.x;
     const influence=Math.exp(-distance*distance/0.042);
     const bend=(point.y-.5)*height*.32*influence + Math.sin(nx*6.2+line*.15+time*.26)*height*.028;
     const x=nx*width,y=base+bend;
     step===0?context.moveTo(x,y):context.lineTo(x,y);
    }
    const alpha=.055+(line%5===0?.10:0);context.strokeStyle=`rgba(155,194,255,${alpha})`;context.lineWidth=line%5===0?1.2:.65;context.stroke();
   }
  }
  function tick(now){if(document.documentElement.dataset.motion==='off'){changed();return;}const dt=Math.min(now-last||16.67,48);last=now;time+=dt/1000;point.x=damp(point.x,target.x,dt,.065);point.y=damp(point.y,target.y,dt,.065);host.style.setProperty('--flow-x',`${(point.x-.5)*18}px`);host.style.setProperty('--flow-y',`${(point.y-.5)*14}px`);draw();energy-=dt;if(energy>0&&!document.hidden)frame=requestAnimationFrame(tick);else frame=0;}
  function wake(){if(!frame&&!reduced.matches&&fine.matches&&document.documentElement.dataset.motion!=='off'){last=performance.now();frame=requestAnimationFrame(tick);}}
  function resize(){const r=host.getBoundingClientRect();width=r.width;height=r.height;const dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);context.setTransform(dpr,0,0,dpr,0,0);draw();}
  function move(e){if(e.pointerType==='touch'||reduced.matches||!fine.matches||document.documentElement.dataset.motion==='off')return;target=normalizedPoint(e.clientX,e.clientY,host.getBoundingClientRect());energy=1800;wake();}
  function leave(){target={x:.73,y:.48};energy=1000;wake();}
  function changed(){cancelAnimationFrame(frame);frame=0;point={x:.73,y:.48};target={...point};host.style.removeProperty('--flow-x');host.style.removeProperty('--flow-y');draw();}
  const observer=new ResizeObserver(resize);observer.observe(host);host.addEventListener('pointermove',move,{passive:true});host.addEventListener('pointerleave',leave);reduced.addEventListener('change',changed);resize();
  return()=>{observer.disconnect();cancelAnimationFrame(frame);host.removeEventListener('pointermove',move);host.removeEventListener('pointerleave',leave);reduced.removeEventListener('change',changed);host.style.removeProperty('--flow-x');host.style.removeProperty('--flow-y');};
 },[]);
 return <canvas className="fluid-field" ref={ref} aria-hidden="true"/>;
}
