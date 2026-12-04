from pathlib import Path
root=Path('outputs/sunshine-gaokao-prototype')
p=root/'src/domain.js'
s=p.read_text(encoding='utf-8-sig').replace('errors.push(`第  行： 不可为空`)','errors.push(`第 ${r.行号} 行：${key} 不可为空`)')
p.write_text(s,encoding='utf-8')
p=root/'src/main.jsx';s=p.read_text(encoding='utf-8-sig')
s=s.replace('setDrafts({web:clone(saved),mobile:clone(saved)});setBaseVersions', 'saved.context=clone(next);setDrafts({web:clone(saved),mobile:clone(saved)});setBaseVersions')
p.write_text(s,encoding='utf-8')
p=root/'src/pages.jsx';s=p.read_text(encoding='utf-8-sig')
s=s.replace("[level,setLevel]=useState('全部'),[detail,setDetail]", "[level,setLevel]=useState('全部'),[usePreference,setUsePreference]=useState(false),[detail,setDetail]")
s=s.replace("const items=level==='全部'?valid:valid.filter(x=>x.result.label===level);return", "let items=level==='全部'?valid:valid.filter(x=>x.result.label===level);if(usePreference){const keywords=p.majorPreference.split(/[、，,\\s]+/).filter(Boolean);items=items.filter(x=>(!keywords.length||keywords.some(k=>x.item.major.includes(k)))&&x.item.plan.fee!=null&&Number(x.item.plan.fee)<=Number(p.budget));}return")
s=s.replace('<div className="level-tabs">{[\'全部\',\'冲\',\'稳\',\'保\',\'资料不足\']', '<label className="checkbox-label"><input type="checkbox" checked={usePreference} onChange={e=>setUsePreference(e.target.checked)}/>应用档案专业关键词与学费偏好（未知学费排除，可取消恢复）</label><div className="level-tabs">{[\'全部\',\'冲\',\'稳\',\'保\',\'资料不足\']')
s=s.replace("font={bold:true,color:{argb:'FF14200C'}}", "font={bold:true,color:{argb:'FF243C5D'}}")
s=s.replace("fgColor:{argb:'FFD3FC60'}", "fgColor:{argb:'FFEAF0FF'}")
p.write_text(s,encoding='utf-8')

lines=Path('work/requirements-extracted.txt').read_text(encoding='utf-8-sig').splitlines()
import re,json
fr=[]
for line in lines:
    match=re.match(r'(FR-M\d+-\d+)\s+(.+?)\s+——',line)
    if match:fr.append(match.groups())
assert len(fr)==52,len(fr)
modules={1:('账户、档案','UI-01 / UI-02','档案与表单校验可交互；身份认证和账户安全仅示意'),2:('院校查询、政策','UI-03 / UI-04 / UI-08','本地样例检索、分页、详情、收藏及对比；政策非实时'),3:('推荐、路径','UI-05 / UI-13','演示条件核对；不是官方资格认定'),4:('档案、推荐','UI-02 / UI-05','合成阈值、区间、理由与偏好；未校准真实推荐'),5:('方案、快照','UI-06 / UI-07','本地草案、锁定、排序、快照、冲突与导出交互'),6:('趋势、方案','UI-04 / UI-06','原始历史值、可读明细和演示风险；映射未官方核验'),7:('政策与问答','UI-08','本地脚本回答、来源说明、外跳确认及故障降级；未接模型'),8:('管理端','UI-09 / UI-10 / UI-11','CSV/XLSX本地解析，有限质量校验和模拟版本发布回滚'),9:('管理端','UI-11 / UI-12','账户状态、事件、依赖故障示意；非真实运维和权限系统'),10:('路径、档案、方案','UI-13 / UI-02 / UI-06','独立类别路径夹具、结构与缺口；非完整年度规则'),11:('路径、快照','UI-13 / UI-07','切换上下文与时间边界说明；不宣称严格历史回放')}
overrides={
'FR-M1-01':'仅交互示意；模拟注册/登录/退出，不保存密码，不建立真实认证',
'FR-M1-02':'仅边界说明；没有真实权限或跨用户数据隔离',
'FR-M1-04':'可保存专业关键词、地域、学费偏好；推荐可应用关键词和学费，地域样例目前均为辽宁',
'FR-M1-05':'受控找回、改密及注销为流程示意；无真实验证渠道，不重置真实凭据',
'FR-M2-02':'本地计划、选科、历史、源行号可查看；完整院校概况/正式章程未接入',
'FR-M2-04':'政策页面为预设说明；没有完整的真实公告库',
'FR-M3-02':'物理/历史和化学样例条件可演示；未实现任意选科表达式引擎',
'FR-M3-03':'按演示上下文限制数量/重复；2025统一演示容量12并显著标注非官方上限',
'FR-M5-04':'同浏览器Web/手机草稿及同源窗口使用localStorage模拟版本冲突；不是跨设备云同步',
'FR-M5-05':'Excel/JSON下载来自已保存快照；刷新保留旧快照副本；仍需人工处理未核验项',
'FR-M5-06':'普通本科样例池可生成部分/完整草案；锁定项不替换，目标不足显示缺口；均衡为交替选取，保守/进取为优先顺序，不是正式风险配比算法',
'FR-M6-01':'原始数值和明细可查看；同年同名多条记录不拼接成连续趋势',
'FR-M6-02':'对非歧义数值展示中位数与极差；计划跨年变化序列未完整提取',
'FR-M7-02':'公共官网入口外跳前确认；学校/院系链接待审核，不猜测域名',
'FR-M7-03':'展示本地来源与未核验状态；真实网页抓取、引用校验、注入防护未实施',
'FR-M8-01':'支持CSV与XLSX首表预览；不上传，不接真实暂存数据库',
'FR-M8-02':'表头映射、必填、非负整数、重复键可演示；完整实体映射/外键/官方覆盖审计未实现',
'FR-M8-03':'本地活动版本和修订人数、确认发布、回滚及旧快照提示；不是MySQL原子事务',
'FR-M8-04':'固定合成阈值边界夹具及规则版本发布示意；正式参数编辑/审批/停用状态机未完整实现',
'FR-M8-05':'来源候选新增和演示审核；公告编辑；无真实核验、有效期调度',
'FR-M9-02':'本地事件搜索，最多展示前30条；非不可篡改审计、无真实权限分页',
'FR-M9-03':'模拟依赖故障；MySQL/Redis/模型状态明确标未连接',
'FR-M10-01':'21个示例路径入口；不表示对所有组合有完备政策，艺术提前不设征集入口',
'FR-M10-03':'仅引用需求书2026示例公式，明确2025适用性与舍入待核验；无真实同分排序',
'FR-M10-04':'本科/专科用不同公式演示；2025适用性未核验，不提供真实分层',
'FR-M10-06':'专业平行无调剂；院校制有子专业排序与调剂；更复杂特殊结构和全部容量未正式核验',
'FR-M10-07':'征集独立上下文/草稿，使用合成剩余计划；无真实剩余计划',
'FR-M10-08':'时间线与待公布状态示意；无真实服务器时间和官方窗口版本',
'FR-M10-09':'艺术体育无同模型历史时显示缺失，不套用普通文化位次',
'FR-M10-10':'需求书2026互斥组样例的说明性冲突演示；2025完整兼报矩阵未核验',
'FR-M11-01':'排除目标年及以后的最终录取值；原表无可靠发布时间，不能做严格时点过滤',
'FR-M11-02':'2025/2026/2024/2020切换及独立方案，缺规则阻断；不复用2025计划冒充其他年度',
'FR-M11-03':'保存时间、版本与输入快照，本地审计可查看；不具备真实历史发布版本重算能力',
}
body=['# 原型需求覆盖检查','', '依据：用户提供的 SRS-YGGK-V0.9.1（2026-11-03）。本文件记录原型交互覆盖，不是正式功能验收。','', '13类UI均有页面或弹窗入口；52项FR逐条列出。标注“交互”不表示实现真实后端、官方规则、安全或运维能力。','', '|需求ID|功能|页面入口|原型实现与边界|','|---|---|---|---|']
for id,title in fr:
    module=int(re.search(r'M(\d+)',id).group(1));location,ui,note=modules[module]
    body.append(f'|{id}|{title}|{ui} · {location}|{overrides.get(id,note)}|')
body+=['','## 明确未覆盖的正式能力','', '- 真实账号认证、权限隔离、验证码/找回/注销、SSM服务端、MySQL、Redis、DeepSeek及原生Android。', '- 完整2025普通/艺术/体育/提前/征集政策、舍入同分规则、资格证据、官方时间窗和全部专业。', '- 生产推荐算法、正式风险配比、录取概率、真实历史回放、官方提交及代填。', '- 历史专业实体映射和全量数据审计、完整计划趋势、真实网页抓取和可验证引用。', '- 性能、安全、并发事务、备份恢复和真实设备验收。','', '这些内容保留在需求范围中，未因普通本科样例演示而视为已完成。']
(root/'docs/需求覆盖检查.md').write_text('\n'.join(body),encoding='utf-8')
print('Coverage: 52 FR rows generated')
