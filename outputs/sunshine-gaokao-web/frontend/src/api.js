let csrf='';
let identity=null, epoch=0;
export const sessionEpoch=()=>epoch;
export function setRequestIdentity(user){
 const next=user?.id==null?null:String(user.id);
 if(identity!==next){identity=next;epoch++;}
}
const stale=()=>Object.assign(new Error('登录状态已变化，请重试。'),{code:'STALE_SESSION'});
function notifyExpiry(){
 if(identity!==null)window.dispatchEvent(new Event('gaokao:session-expired'));
}
export function planItemsPayload(items){return items.map(({id,lockedContent,lockedPosition})=>({id,lockedContent:Boolean(lockedContent),lockedPosition:Boolean(lockedPosition)}));}
export async function request(path,body,method=body===undefined?'GET':'POST',refreshCsrf=true){
 const started=epoch;
 const response=await fetch('/api'+path,{method,credentials:'same-origin',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(method==='GET'?{}:{'X-CSRF-Token':csrf})},body:body===undefined?undefined:JSON.stringify(body)});
 const result=await response.json();
 if(started!==epoch)throw stale();
 if(!response.ok){
  if(response.status===401&&!path.startsWith('/auth/'))notifyExpiry();
  if(response.status===403&&result.error?.code==='CSRF'&&refreshCsrf&&method!=='GET'){
   const current=await request('/auth/session');
   if(started!==epoch)throw stale();
   if(!['/auth/login','/auth/register'].includes(path) && String(current.user?.id??'')!==String(identity??'')){notifyExpiry();throw stale();}
   csrf=current.csrfToken;return request(path,body,method,false);
  }
  const e=new Error(result.error?.message||'服务暂时不可用');e.code=result.error?.code;e.status=response.status;throw e;
 }
 return result.data;
}
export async function session(){const result=await request('/auth/session');csrf=result.csrfToken;return result.user;}
export async function authenticate(mode,body){const result=await request('/auth/'+mode,body);csrf=result.csrfToken;return result.user;}
export async function generatePlan(input,onProgress){
 const id=crypto.randomUUID();let running=true,timer,last={completed:0,total:6,percent:0,stage:'正在提交生成任务',status:'RUNNING',elapsedSeconds:0};
 onProgress(last);
 const poll=async()=>{
  try{const p=await request('/me/plans/generation-progress/'+id);if(running){last=p;onProgress(p);}}
  catch(e){if(running&&e.status!==404)onProgress({...last,trackingUnavailable:true});}
  if(running)timer=setTimeout(poll,500);
 };
 timer=setTimeout(poll,200);
 try{const result=await request('/me/plans/generate?progressId='+id,input);onProgress({...last,completed:6,total:6,percent:100,stage:'方案已保存',status:'COMPLETED'});return result;}
 catch(e){onProgress({...last,stage:'生成未完成',status:'FAILED'});throw e;}
 finally{running=false;clearTimeout(timer);}
}
