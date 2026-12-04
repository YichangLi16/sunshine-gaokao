import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {parseArgs, isDeepStrictEqual} from 'node:util';

const {values} = parseArgs({options: {
  site: {type: 'string', default: 'http://127.0.0.1:8081'},
  release: {type: 'string'}, evidence: {type: 'string'}, report: {type: 'string'}, 'round-audit': {type: 'string'}
}});
const site = new URL(values.site);
if (!['https:', 'http:'].includes(site.protocol) || site.username || site.password || site.href !== site.origin + '/')
  throw Error('--site 需要完整的 HTTP 或 HTTPS 站点来源');
const tracks = {ordinary:'普通类', art:'艺术类', sport:'体育类', early:'提前批', collection:'征集志愿'};
const stages = {query:'实际查询', data:'全量数据对账', rules:'资格规则', workflow:'业务流程', sync:'Web / Android 联测'};
const dataProof = {
  ordinary:'辽宁普通本科物理类、历史类正式首轮全省清单和逐专业对账明细',
  art:'艺术类各科类、批段和专业方向的正式首轮全省清单及逐行对账明细',
  sport:'体育类正式首轮全省计划原件、两科类专业选项及逐行对账明细',
  early:'辽宁本科提前批 A 段、B 段及专科提前批的正式首轮全省清单和逐行对账',
  collection:'省级完整征集公告清单及各批次、轮次、日期、附件与剩余专业的逐行对账'
};
const ruleProof = {
  ordinary:'选科、科类和普通本科志愿容量',
  art:'艺术成绩、专业方向、统考或校考资格和对应批段容量',
  sport:'体育成绩、专业资格和对应批段容量',
  early:'各提前批段、院校或专项条件及志愿结构',
  collection:'所选征集轮次的适用资格、时间范围、剩余计划和本轮容量'
};
function missingEvidence(track,stage) {
  const label=tracks[track];
  const checks={
    data:[dataProof[track],'官方原件、按范围计算的独立预期数、缺行/多行/重复行对账'],
    rules:[ruleProof[track],'含政策文号和规则版本的通过、拒绝、缺资格信息和容量边界实测'],
    workflow:[label+'档案、按本批次生成、编辑、保存、导出','当次生成返回的方案和版本、修改后的内容、实际导出文件'],
    sync:[label+'同一测试方案的 Web 保存、Android 读取修改、Web 再读和导出','两端构建版本、同一方案 ID 及服务端版本变化的原始联测记录']
  };
  return {file:byTrackFile(track,stage),required:checks[stage]};
}
const fail = reason => { throw Error(reason); };
const requireThat = (condition, reason) => { if (!condition) fail(reason); };
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const positive = value => Number.isSafeInteger(value) && value > 0;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const goodHash = value => /^[0-9a-f]{64}$/.test(value);
const validDate = value => /^2026-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0,10) === value;

async function measured(check) {
  try { return {passed:true, message:await check()}; }
  catch (error) { return {passed:false, message:error.message}; }
}
async function api(route) {
  const response = await fetch(new URL('/api/' + route,site),{redirect:'error',signal:AbortSignal.timeout(20000)});
  requireThat(response.ok, '接口 ' + route.split('?')[0] + ' 返回 HTTP ' + response.status);
  return (await response.json()).data;
}
async function probe(track) {
  if (track === 'ordinary') {
    const subjects = await Promise.all(['物理类','历史类'].map(async subject => {
      const status = await api('planning/availability?' + new URLSearchParams({year:'2026',subject}));
      requireThat(status.year === 2026 && status.subject === subject && positive(status.planOptions) && positive(status.scoreSegments),
        subject + '缺少当年计划或分段表');
      return {subject, options:status.planOptions, segments:status.scoreSegments};
    }));
    return {total:subjects.reduce((s,r)=>s+r.options,0),subjects};
  }
  const data = await api('explore/tracks?' + new URLSearchParams({track}));
  requireThat(data?.year===2026 && data.track===track && data.phase===(track==='collection'?'collection':'first') &&
    Number.isSafeInteger(data.total) && data.total >= 0 && Array.isArray(data.items) && Array.isArray(data.notices),
    '专项查询响应缺少总数、记录或公告');
  if(track==='collection') {
    const rounds = [];
    for(const notice of data.notices) {
      requireThat(nonempty(notice.id) && validDate(notice.date) && !rounds.some(r=>r.id===notice.id), '征集公告标识或日期无效');
      const scoped = notice.id===data.noticeId ? data : await api('explore/tracks?' + new URLSearchParams({track,phase:'collection',bulletin:notice.id}));
      requireThat(scoped.year===2026 && scoped.phase==='collection' && scoped.noticeId===notice.id &&
        Number.isSafeInteger(scoped.total) && scoped.total>=0 && Array.isArray(scoped.items) &&
        (scoped.total===0 || scoped.items.length>0), '征集记录未限定到选中的公告');
      requireThat(notice.attachments?.length && notice.attachments.every(a=>goodHash(a.sha256)), '征集公告缺少有摘要的正式附件');
      rounds.push({id:notice.id,date:notice.date,total:scoped.total,returned:scoped.items.length,
        attachments:notice.attachments.length,hashes:notice.attachments.map(a=>a.sha256)});
    }
    return {rounds,total:rounds.reduce((s,r)=>s+r.total,0),notices:rounds.length,
      attachments:rounds.reduce((s,r)=>s+r.attachments,0),returned:rounds.reduce((s,r)=>s+r.returned,0)};
  }
  const subjects=await Promise.all(['物理类','历史类'].map(async subject=>{
    const part=await api('explore/tracks?'+new URLSearchParams({track,phase:'first',subject}));
    requireThat(part.year===2026 && part.phase==='first' && part.track===track && Number.isSafeInteger(part.total) && part.total>=0,
      '首轮分科类查询失败');
    return {subject,options:part.total};
  }));
  requireThat(subjects.reduce((n,row)=>n+row.options,0)===data.total,'首轮科类之和与查询合计不一致');
  return {total:data.total, notices:data.notices.length,subjects, returned:data.items.length};
}
function confinedFile(root, relative) {
  requireThat(nonempty(relative) && !path.isAbsolute(relative) && !relative.split(/[\\/]/).includes('..'), '证据文件路径须在证据目录内');
  const file = fs.realpathSync(path.join(root,relative));
  const rel = path.relative(fs.realpathSync(root),file);
  requireThat(rel && !path.isAbsolute(rel) && !rel.startsWith('..' + path.sep) && fs.statSync(file).isFile(), '证据文件必须是目录内的普通文件');
  return file;
}
function verifyArtifact(ref) {
  requireThat(ref && goodHash(ref.sha256), '缺少实测附件 SHA-256');
  const file = confinedFile(values.evidence,ref.file);
  const data = fs.readFileSync(file);
  requireThat(data.length > 0 && sha(data) === ref.sha256, '附件为空或摘要不符');
}
const byTrackFile = (track,stage) => track + '/' + stage + '.json';
function evidence(track,stage) {
  requireThat(values.evidence, '缺少实测证据目录 --evidence');
  const file = byTrackFile(track,stage);
  requireThat(fs.existsSync(path.join(values.evidence,file)), '缺少 ' + file);
  const doc = JSON.parse(fs.readFileSync(confinedFile(values.evidence,file),'utf8'));
  requireThat(doc.year === 2026 && doc.provinceCode === '21' && doc.track === track && doc.stage === stage, '年度、辽宁范围、类别或验收维度不符');
  requireThat(nonempty(doc.checkedBy) && nonempty(doc.checkedAt) && /(?:Z|[+-]\d\d:\d\d)$/.test(doc.checkedAt) && Number.isFinite(Date.parse(doc.checkedAt)) &&
    Date.parse(doc.checkedAt) <= Date.now() + 300000, '缺少实际验收人或有效的执行时间');
  requireThat(releaseHash && doc.releaseSha256 === releaseHash && doc.origin === site.origin, '与本次发布包或验收站点不一致');
  requireThat(doc.result === 'PASS' && Array.isArray(doc.artifacts) && doc.artifacts.length > 0, '缺少通过记录或原始实测附件');
  doc.artifacts.forEach(verifyArtifact);
  return doc;
}
function verifyCases(doc, expected) {
  requireThat(Array.isArray(doc.cases), '缺少用例结果');
  for(const id of expected) requireThat(doc.cases.some(c => c.id === id), '缺少用例 ' + id);
  const ids = new Set();
  for(const c of doc.cases) {
    requireThat(nonempty(c.id) && !ids.has(c.id), '用例标识缺失或重复');
    ids.add(c.id);
    requireThat(Object.hasOwn(c,'expected') && c.expected !== null && Object.hasOwn(c,'actual') &&
      isDeepStrictEqual(c.expected,c.actual) && c.result === 'PASS', '用例未通过 ' + c.id);
  }
  return doc.cases.length + ' 个有预期和实测结果的用例';
}
function verifyData(track,doc,live,rounds) {
  const kind = track === 'collection' ? 'DATED_REMAINING_PLACES' : 'FIRST_ROUND_PLAN';
  requireThat(doc.kind === kind && doc.coverage === 'PROVINCE_WIDE', '缺少省级完整范围或资料类型不符');
  requireThat(Array.isArray(doc.sources) && doc.sources.length > 0 && Array.isArray(doc.groups) && doc.groups.length > 0,
    '缺少官方资料或逐范围对账');
  const references = new Map();
  const remainingHashes = new Set(rounds.flatMap(r=>r.hashes));
  for(const source of doc.sources) {
    requireThat(nonempty(source.id) && !references.has(source.id) && nonempty(source.publisher) && nonempty(source.reference) && source.kind === kind,
      '官方原件的标识、发布单位、文号/公告地址或资料类型不符');
    verifyArtifact(source);
    if(track!=='collection') requireThat(!remainingHashes.has(source.sha256),'征集公告附件不能用作首轮计划原件');
    references.set(source.id,source.sha256);
  }
  const groups = new Set(), roundTotals = new Map(), subjectTotals = new Map(), usedSources = new Map();
  let count = 0;
  for(const g of doc.groups) {
    requireThat(nonempty(g.id) && !groups.has(g.id) && references.has(g.sourceId), '对账分组重复或无法对应原件');
    groups.add(g.id);
    requireThat(Number.isSafeInteger(g.expected) && g.expected >= 0 && g.expected === g.matched &&
      g.missing === 0 && g.unexpected === 0 && g.duplicates === 0, '专业选项对账差异 ' + g.id);
    if(track === 'collection') {
      requireThat(validDate(g.date) && nonempty(g.round) && nonempty(g.noticeId), '缺少征集轮次、日期或公告标识');
      const liveRound=live?.rounds?.find(r=>r.id===g.noticeId);
      requireThat(liveRound && liveRound.date===g.date, '公告日期与服务记录不符');
      const sourceHash=references.get(g.sourceId);
      requireThat(liveRound.hashes.includes(sourceHash),'征集原件摘要与对应公告不符');
      if(!usedSources.has(g.noticeId)) usedSources.set(g.noticeId,new Set());
      usedSources.get(g.noticeId).add(sourceHash);
      roundTotals.set(g.noticeId,(roundTotals.get(g.noticeId)||0)+g.matched);
    } else {
      requireThat(['物理类','历史类'].includes(g.subject),'首轮对账分组缺少对应科类');
      subjectTotals.set(g.subject,(subjectTotals.get(g.subject)||0)+g.matched);
    }
    count += g.matched;
  }
  requireThat(live && positive(count) && count === live.total, '正式完整清单与运行服务的专业选项合计不符');
  if(track === 'collection') requireThat(live.rounds.length>0 &&
    live.rounds.every(round=>roundTotals.get(round.id)===round.total && round.hashes.every(h=>usedSources.get(round.id)?.has(h))),
    '逐轮对账行数或所用附件与对应公告不符');
  else requireThat(live.subjects.every(s=>(subjectTotals.get(s.subject)??0)===s.options),'分科类对账与服务不符');
  return count + ' 条与省级清单对账一致';
}
function verifySync(doc) {
  requireThat(nonempty(doc.androidBuild) && nonempty(doc.webBuild) && nonempty(doc.planId), '缺少双端版本或同一测试方案标识');
  const result = verifyCases(doc,['web-save','android-read','android-edit','web-read-updated','web-export']);
  for(const c of doc.cases) requireThat(c.planId === doc.planId, '双端记录未使用同一方案');
  return result;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const releaseDir = values.release || here;
let releaseHash = null;
const identity = {manifestSha256:null,expectedServerJarSha256:null,runningServerJarSha256:null,webEntryMatches:null,serverJarMatches:null};
const release = await measured(async () => {
  const manifest = path.join(releaseDir,'SHA256SUMS');
  requireThat(fs.existsSync(manifest), '未提供已解压的候选安装包 --release');
  const bytes = fs.readFileSync(manifest);
  const entries = new Map();
  for(const line of bytes.toString('utf8').trimEnd().split(/\r?\n/)) {
    const m = /^([0-9a-f]{64})  (.+)$/.exec(line);
    requireThat(m && !entries.has(m[2]), '发布清单格式或条目异常');
    requireThat(sha(fs.readFileSync(confinedFile(releaseDir,m[2]))) === m[1], '安装包文件与清单不符 ' + m[2]);
    entries.set(m[2],m[1]);
  }
  requireThat(entries.has('web/index.html') && entries.has('server.jar'), '清单缺少 Web 或后端');
  identity.manifestSha256=sha(bytes);
  identity.expectedServerJarSha256=entries.get('server.jar');
  const page = await fetch(site,{redirect:'error',signal:AbortSignal.timeout(15000)});
  identity.webEntryMatches=page.ok && sha(Buffer.from(await page.arrayBuffer())) === entries.get('web/index.html');
  requireThat(identity.webEntryMatches,'在线首页与候选包不符');
  const ready=await api('health/ready');
  requireThat(ready.status==='READY' && ready.year===2026,'生产服务未就绪');
  identity.runningServerJarSha256=goodHash(ready.serverJarSha256)?ready.serverJarSha256:null;
  identity.serverJarMatches=identity.expectedServerJarSha256===identity.runningServerJarSha256;
  requireThat(identity.serverJarMatches,'运行中的 Java JAR 与候选包不符或未提供摘要');
  releaseHash = identity.manifestSha256;
  requireThat(site.protocol==='https:','正式发布验收需使用目标 HTTPS 站点');
  return releaseHash;
});
const rows = {};
await Promise.all(Object.keys(tracks).map(async track => {
  let snapshot;
  const query = await measured(async () => {
    snapshot = await probe(track);
    requireThat(positive(snapshot.total) && (track === 'ordinary' || snapshot.returned > 0),
      '可查询计划 0 条' + (snapshot.notices ? '，另有 ' + snapshot.notices + ' 份关联公告' : ''));
    return '可查询 ' + snapshot.total + ' 条' + (snapshot.notices ? '，关联公告 ' + snapshot.notices + ' 份' : '');
  });
  rows[track]={query,snapshot};
}));
const rounds=rows.collection.snapshot?.rounds || [];
for(const track of Object.keys(tracks)) {
  const {query,snapshot}=rows[track];
  const data = await measured(()=>verifyData(track,evidence(track,'data'),snapshot,rounds));
  const rules = await measured(()=>{
    const d=evidence(track,'rules');
    requireThat(nonempty(d.ruleVersion) && nonempty(d.policyReference), '缺少规则版本或适用政策');
    return verifyCases(d,['eligible','ineligible','missing-qualification','capacity-boundary']);
  });
  const workflow = await measured(()=>verifyCases(evidence(track,'workflow'),['profile','generate','edit','save','export']));
  const sync = await measured(()=>verifySync(evidence(track,'sync')));
  const gaps={};
  for(const [stage,outcome] of Object.entries({data,rules,workflow,sync})) if(!outcome.passed) gaps[stage]=missingEvidence(track,stage);
  rows[track]={query,data,rules,workflow,sync,snapshot,gaps};
}
const overall = release.passed && Object.values(rows).every(row=>Object.keys(stages).every(key=>row[key].passed));
const report={targetYear:2026,provinceCode:'21',origin:site.origin,time:new Date().toISOString(),passed:overall,release,identity,tracks:rows};
if(values['round-audit']) {
  const audit = await measured(()=>{
    const bytes=fs.readFileSync(values['round-audit']);
    const record=JSON.parse(bytes);
    const live=rows.collection.snapshot;
    requireThat(live && record.site===site.origin && nonempty(record.checkedAt) && Array.isArray(record.groups) &&
      record.notices===live.notices && record.rows===live.total && record.groups.length===live.attachments,
      '既有逐行核对记录与当前征集公告范围不同');
    const keys=new Set();
    let matched=0;
    for(const g of record.groups) {
      const round=rounds.find(r=>r.date===g.date && r.hashes.includes(g.sha256));
      const key=round?.id + '/' + g.sha256;
      requireThat(round && !keys.has(key) && g.missing===0 && g.unexpected===0 && Number.isSafeInteger(g.matched) && g.matched>=0,
        '既有逐行记录的原件、日期或差异项未对应');
      keys.add(key);matched+=g.matched;
    }
    requireThat(matched===live.total,'既有附件核对条数有差异');
    return {scope:'已收录附件的逐行比对',checkedAt:record.checkedAt,artifactSha256:sha(bytes),notices:live.notices,
      attachments:keys.size,rows:matched,fields:record.fields};
  });
  report.tracks.collection.priorAttachmentComparison={appliesToReleaseDecision:false,...audit};
}
console.log('2026 辽宁五类首发验收 · ' + (overall?'通过':'暂缓发布'));
console.log('目标安装包 ' + (release.passed?'通过 ':'缺项 ') + release.message);
for(const [track,label] of Object.entries(tracks)) {
  console.log('\n' + label);
  for(const [key,stage] of Object.entries(stages)) console.log('  ' + stage + ' · ' + (rows[track][key].passed?'通过':'未通过') + ' · ' + rows[track][key].message);
}
if(values.report) fs.writeFileSync(values.report,JSON.stringify(report,null,2)+'\n');
process.exitCode=overall?0:1;
