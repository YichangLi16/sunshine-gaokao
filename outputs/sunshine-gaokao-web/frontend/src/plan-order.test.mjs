import test from 'node:test';
import assert from 'node:assert/strict';
import {captureLocks,changeLock,lockMode,orderEdit} from './plan-order.js';

const original=[{id:11},{id:22,lockedContent:1},{id:33,lockedContent:true,lockedPosition:1},{id:44}];
const saved=captureLocks(original);
test('仅锁志愿允许换位，不能删除；换位不改变原数组',()=>{
 assert.deepEqual(orderEdit(original,saved,1,'up').items.map(item=>item.id),[22,11,33,44]);
 assert.equal(original[1].id,22);
 assert.match(orderEdit(original,saved,1,'remove').reason,/第 2 项/);
});
test('锁定位置时，防止直接移位、邻位交换和前序删除',()=>{
 for(const [index,action] of [[2,'down'],[3,'up'],[1,'down'],[0,'remove'],[2,'remove']])
  assert.match(orderEdit(original,saved,index,action).reason,/第 3 项/);
 assert.deepEqual(orderEdit(original,saved,3,'remove').items.map(item=>item.id),[11,22,33]);
});
test('已存位置锁必须显式解锁并保存后才允许其他项挤占位置',()=>{
 const adjusted=changeLock(original,2,'content');
 assert.equal(lockMode(adjusted[2]),'content');
 assert.match(orderEdit(adjusted,saved,1,'down').reason,/第 3 项/);
 const afterSave=captureLocks(adjusted);
 assert.deepEqual(orderEdit(adjusted,afterSave,1,'down').items.map(item=>item.id),[11,33,22,44]);
 assert.match(orderEdit(adjusted,afterSave,2,'remove').reason,/锁定/);
});
test('未保存的锁可以撤回，已保存内容锁不能靠删行绕开',()=>{
 const adjusted=changeLock(original,3,'position');
 assert.equal(adjusted[3].lockedContent,true);
 assert.match(orderEdit(adjusted,saved,3,'remove').reason,/第 4 项/);
 assert.equal(orderEdit(changeLock(adjusted,3,'none'),saved,3,'remove').items.length,3);
 const lastLocked=[{id:1,lockedContent:true}];
 const unlocked=changeLock(lastLocked,0,'none');
 assert.match(orderEdit(unlocked,captureLocks(lastLocked),0,'remove').reason,/保存/);
 assert.deepEqual(orderEdit(unlocked,captureLocks(unlocked),0,'remove').items,[]);
});
