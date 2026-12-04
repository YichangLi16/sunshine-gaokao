// Only images near the viewport use this loader. A stalled CDN must not leave a blank forever.
export function loadCampusImage(sources,{signal,hedgeMs=1800,timeoutMs=9000,makeImage=()=>new Image()}={}) {
 return new Promise((resolve,reject)=>{
  let settled=false,failed=0;const cleanups=[];
  const clean=()=>{for(const fn of cleanups)fn();signal?.removeEventListener('abort',abort);};
  const finish=(error,src)=>{if(settled)return;settled=true;clean();error?reject(error):resolve(src);};
  const abort=()=>finish(new DOMException('Image request cancelled','AbortError'));
  if(signal?.aborted)return abort();signal?.addEventListener('abort',abort,{once:true});
  if(!sources.length)return finish(new Error('No image sources'));
  sources.forEach((src,i)=>{
   const start=setTimeout(()=>{
    if(settled)return;const img=makeImage();let ended=false;
    const stop=()=>{clearTimeout(timeout);img.onload=null;img.onerror=null;img.removeAttribute('src');};
    const fail=()=>{if(ended||settled)return;ended=true;stop();if(++failed===sources.length)finish(new Error('All image sources failed'));};
    const timeout=setTimeout(fail,timeoutMs);cleanups.push(stop);
    img.referrerPolicy='no-referrer';img.decoding='async';
    img.onload=()=>{if(ended||settled)return;if(img.naturalWidth>0){ended=true;finish(null,src);}else fail();};
    img.onerror=fail;img.src=src;
   },i*hedgeMs);cleanups.push(()=>clearTimeout(start));
  });
 });
}
