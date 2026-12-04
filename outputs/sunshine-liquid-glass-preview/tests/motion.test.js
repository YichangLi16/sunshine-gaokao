import test from 'node:test';
import assert from 'node:assert/strict';
import {damp,normalizedPoint} from '../src/motion.js';
test('阻尼朝目标收敛，不越界',()=>{let x=0;for(let i=0;i<120;i++)x=damp(x,100);assert.ok(x>99.99&&x<=100);});
test('不同刷新率下相同时间产生相近结果',()=>{let a=0,b=0;for(let i=0;i<60;i++)a=damp(a,100,16.67);for(let i=0;i<120;i++)b=damp(b,100,8.335);assert.ok(Math.abs(a-b)<1e-8);});
test('指针坐标限制在面板内，零宽度不导致无限值',()=>{assert.deepEqual(normalizedPoint(500,-40,{left:0,top:0,width:100,height:100}),{x:1,y:0});assert.ok(Number.isFinite(normalizedPoint(1,1,{left:0,top:0,width:0,height:0}).x));});
