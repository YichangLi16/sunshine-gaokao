import test from 'node:test';
import assert from 'node:assert/strict';
import {compareScenario} from '../frontend/src/scenario-diff.js';
test('same school and major names can represent distinct programs; positions are one-based',()=>{
  const a={id:31,school:'同一所大学',major:'软件工程'}, b={...a,id:32}, c={...a,id:33}, d={...a,id:34};
  const diff=compareScenario([a,b,c],[{...c,id:'33'},b,d]);
  assert.deepEqual(diff.added,[{item:d,beforePosition:null,afterPosition:3}]);
  assert.deepEqual(diff.removed,[{item:a,beforePosition:1,afterPosition:null}]);
  assert.deepEqual(diff.moved.map(x=>[x.beforePosition,x.afterPosition]),[[3,1]]);
  assert.equal(diff.retained,2);assert.equal(diff.unchanged[0].item,b);
});
test('absolute position changes count even when an earlier option simply exits',()=>{
  const a={id:1},b={id:2};const diff=compareScenario([a,b],[b]);
  assert.equal(diff.moved.length,1);assert.equal(compareScenario([],[]).retained,0);
  assert.equal(compareScenario([],[a,b]).added.length,2);
});
