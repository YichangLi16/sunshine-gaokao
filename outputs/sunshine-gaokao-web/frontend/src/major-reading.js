// Programme names in the imported plans sometimes carry the complete admissions note.
// Extract literal clauses only; an absent note must not be converted into a yes/no claim.
const cn = new Intl.NumberFormat('zh-CN');
export function specified(value) {
  if(value == null)return '';
  const text=String(value).trim();
  return /^(?:null|undefined|—|-|nan)$/i.test(text)?'':text;
}
export const titleOf=o=>specified(o.major).split(/[（(]/)[0].trim()||specified(o.major)||'未列专业名称';
export const optionKey=o=>String(o.id);
export const feeOf=v=>{
  const text=specified(v);
  return /^\d+(?:\.\d+)?$/.test(text)?cn.format(Number(text))+' 元/年':text;
};
function noteClips(o) {
  const full=specified(o.major),note=specified(o.note);
  const suffix=full.slice(titleOf(o).length);
  return [...new Set([suffix,note].flatMap(s=>s.split(/[；;。\n]|[）)]\s*[（(]/u)).map(s=>s.trim().replace(/^[（(]+|[）)]+$/gu,'').trim()).filter(Boolean))];
}
const pick=(bits,pattern)=>bits.filter(s=>pattern.test(s)).join('；');
const training=/中外合作|合作办学|联合培养|联合办学|双学位|本硕|本博|贯通|培养模式|校企|订单班|实验班|试验班|培养方向|专业方向|全[英外]文|[2-5][+＋][1-4]/;
export function readMajor(o){
  const bits=noteClips(o);
  const years=specified(o.duration);
  return {
    path:[specified(o.year)&&o.year+' 年',o.subject,o.batch].filter(Boolean).join(' · '),
    id:[specified(o.schoolCode),specified(o.majorCode)].filter(Boolean).join(' / '),
    count:specified(o.count)?cn.format(Number(o.count))+' 人':'',
    requirement:specified(o.requirement),tuition:feeOf(o.tuition),duration:/^\d+(?:\.\d+)?$/.test(years)?years+' 年':years,
    campus:pick(bits,/校区|办学地点|办学地址|教学点|就读地点|就读地|学习地点/),
    teaching:pick([titleOf(o),...bits],training),
    streams:pick(bits,/分流|按类招生|大类招生|大类培养|分专业|专业分配|专业分设|包含专业|含.{0,4}专业|入学后.{0,12}选择/),
    feesNote:pick(bits,/学费|收费标准|收费办法|元[／/]学年|元[／/]年/),
    constraints:pick(bits,/限招|不招|不宜|体检|色盲|色弱|语种|单科|外语成绩|口语|须面试/),
    raw:specified(o.note)
  };
}
export const READING_ROWS=[
 ['path','年度和科类'],['id','院校 / 专业代码'],['count','招生计划'],['requirement','选科要求'],['tuition','学费'],['duration','学制'],['campus','就读校区'],['teaching','培养方式'],['streams','专业分流'],['feesNote','收费说明'],['constraints','报考条件备注']
];
export const isDifferent=values=>new Set(values.map(v=>specified(v))).size>1;
