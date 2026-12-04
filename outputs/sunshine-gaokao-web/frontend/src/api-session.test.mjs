import assert from 'node:assert/strict';
import test from 'node:test';
import {request, setRequestIdentity} from './api.js';

test('discard an older account’s successful response after switching accounts', async t=>{
  const pending=Promise.withResolvers();
  t.mock.method(globalThis,'fetch',()=>pending.promise);
  t.after(()=>setRequestIdentity(null));
  setRequestIdentity({id:41});
  const result=request('/me/plans');
  setRequestIdentity({id:42});
  pending.resolve(Response.json({data:[{id:'synthetic-plan-a'}]}));
  await assert.rejects(result,{code:'STALE_SESSION'});
});

test('a CSRF refresh identifying a different account never retries the old plan update', async t=>{
  // Node has no window. Install only the event target used by the session handler.
  const previous=Object.getOwnPropertyDescriptor(globalThis,'window');
  const events=new EventTarget();
  Object.defineProperty(globalThis,'window',{configurable:true,value:events});
  t.after(()=>{
    setRequestIdentity(null);
    if(previous)Object.defineProperty(globalThis,'window',previous);else delete globalThis.window;
  });
  let expirations=0;
  events.addEventListener('gaokao:session-expired',()=>{expirations++;setRequestIdentity(null);});
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,{method})=>{
    calls.push([url,method]);
    if(url==='/api/auth/session')return Response.json({data:{user:{id:42},csrfToken:'synthetic-token-b'}});
    return Response.json({error:{code:'CSRF'}},{status:403});
  });
  setRequestIdentity({id:41});
  await assert.rejects(request('/me/plans/synthetic-plan-a',{name:'synthetic edit'},'PUT'),{code:'STALE_SESSION'});
  assert.equal(expirations,1);
  assert.deepEqual(calls,[['/api/me/plans/synthetic-plan-a','PUT'],['/api/auth/session','GET']]);
});
