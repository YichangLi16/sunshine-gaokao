import {instance} from './diagram-tools/node_modules/@viz-js/viz/dist/viz.js';
const viz=await instance();
const result=viz.renderJSON('digraph G {graph [rankdir=LR]; node [shape=box,fixedsize=true,width=3,height=2,label=""]; a -> b [label="1 : 0..N"];}', {engine:'dot'});
console.log(JSON.stringify(result,null,2));
