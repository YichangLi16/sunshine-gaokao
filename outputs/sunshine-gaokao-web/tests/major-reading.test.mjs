import assert from 'node:assert/strict';
import test from 'node:test';
import {feeOf,isDifferent,optionKey,readMajor} from '../frontend/src/major-reading.js';

test('extract clauses verbatim from full names and remarks, deduplicating repeated text',()=>{
  const note='(联合培养)(按类招生,第一学年内进行专业分流。不招色盲考生)(第一学年在新校区就读)';
  const result=readMajor({major:'软件工程'+note,note});
  assert.equal(result.campus,'第一学年在新校区就读');
  assert.equal(result.teaching,'联合培养');
  assert.equal(result.streams,'按类招生,第一学年内进行专业分流');
  assert.equal(result.constraints,'不招色盲考生');
  assert.equal(result.raw,note);
});
test('city, general subject or absent remarks cannot establish a campus or a training route',()=>{
  const result=readMajor({major:'软件工程',city:'天津',discipline:'工学',note:'null',duration:'4年'});
  assert.deepEqual([result.campus,result.teaching,result.streams,result.raw],['','','','']);
  assert.equal(result.duration,'4年');
  assert.equal(readMajor({major:'医学本硕贯通班'}).teaching,'医学本硕贯通班');
});
test('keep free, unknown and text-based fees distinct and same-name admissions options separate',()=>{
  assert.equal(feeOf(0),'0 元/年');
  assert.equal(feeOf('待定'),'待定');
  assert.equal(feeOf(null),'');
  assert.equal(feeOf(6200),'6,200 元/年');
  assert.equal(isDifferent(['','','']),false);
  assert.equal(isDifferent(['','天津校区']),true);
  assert.notEqual(optionKey({major:'法学',id:13}),optionKey({major:'法学',id:14}));
});
