import React,{useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';

export function Dialog({title,onClose,children,wide=false,initialFocusRef}){
 const ref=useRef(null),dismiss=useRef(onClose);
 dismiss.current=onClose;
 useEffect(()=>{
  const previous=document.activeElement,overflow=document.body.style.overflow;
  document.body.style.overflow='hidden';(initialFocusRef?.current||ref.current)?.focus({preventScroll:true});
  const key=e=>{
   if(e.key==='Escape')dismiss.current();
   if(e.key!=='Tab')return;
   const controls=[...ref.current.querySelectorAll('button:not(:disabled),input,select,a[href],[tabindex="0"]')].filter(el=>el.getClientRects().length);
   if(!controls.length){e.preventDefault();return;}
   if(e.shiftKey&&(document.activeElement===controls[0]||document.activeElement===ref.current)){e.preventDefault();controls.at(-1).focus();}
   else if(!e.shiftKey&&(document.activeElement===controls.at(-1)||document.activeElement===ref.current)){e.preventDefault();controls[0].focus();}
  };
  document.addEventListener('keydown',key);
  return()=>{document.removeEventListener('keydown',key);document.body.style.overflow=overflow;previous?.focus({preventScroll:true});};
 },[]);
 return createPortal(<div className="modal-backdrop"><section ref={ref} tabIndex={-1} className={`modal catalog-dialog ${wide?'trend-dialog':''}`} role="dialog" aria-modal="true" aria-label={title}><header><h2>{title}</h2><button className="round-button" aria-label="关闭窗口" onClick={onClose}><X size={20}/></button></header><div className="modal-body">{children}</div></section></div>,document.body);
}
