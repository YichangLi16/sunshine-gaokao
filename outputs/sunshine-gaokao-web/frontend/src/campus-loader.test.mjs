import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadCampusImage} from './campus-loader.js';
const factory=behaviors=>()=>({naturalWidth:800,removeAttribute(){clearTimeout(this.timer)},set src(v){if(behaviors[v]==='ok')this.timer=setTimeout(()=>this.onload?.(),2);if(behaviors[v]==='error')this.timer=setTimeout(()=>this.onerror?.(),2)}});
test('a stalled primary starts backup without waiting for browser error',async()=>{assert.equal(await loadCampusImage(['slow','backup'],{hedgeMs:5,timeoutMs:100,makeImage:factory({backup:'ok'})}),'backup');});
test('a successful primary wins without requiring backup',async()=>{assert.equal(await loadCampusImage(['primary','backup'],{hedgeMs:50,timeoutMs:100,makeImage:factory({primary:'ok'})}),'primary');});
test('all stalled or failed sources terminate instead of remaining blank forever',async()=>{await assert.rejects(loadCampusImage(['slow','error'],{hedgeMs:5,timeoutMs:20,makeImage:factory({error:'error'})}),/All image sources failed/);});
test('leaving a page aborts outstanding loaders',async()=>{const controller=new AbortController();const loading=loadCampusImage(['slow'],{signal:controller.signal,makeImage:factory({})});controller.abort();await assert.rejects(loading,{name:'AbortError'});});
