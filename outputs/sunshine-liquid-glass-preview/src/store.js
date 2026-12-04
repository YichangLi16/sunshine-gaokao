import {INITIAL_PROFILE,INITIAL_CONTEXT,makePlan,clone} from './domain';
export const STORAGE_KEY='sunshine-liquid-glass-preview-v1';
export function freshModel(){return {profile:{...clone(INITIAL_PROFILE),rank:18300},plans:[],dataVersion:'LOCAL-2025.01',ruleVersion:'DEMO-R1',audit:[{id:'TRACE-0001',action:'原型初始化',time:new Date().toISOString(),detail:'本地样例与模拟规则；无后端连接'}],sources:[],accountEnabled:true,announcement:'2025 年样例资料可供查询，推荐仅作交互演示。'};}
export function loadModel(){try {const x=JSON.parse(localStorage.getItem(STORAGE_KEY));return x?.profile&&Array.isArray(x.plans)?x:freshModel();}catch{return freshModel();}}
export function persist(model){localStorage.setItem(STORAGE_KEY,JSON.stringify(model));}
export function readLatest(){return loadModel();}
