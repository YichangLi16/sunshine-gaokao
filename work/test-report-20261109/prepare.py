from pathlib import Path
import json,re,hashlib
from collections import Counter
from PIL import Image
B=Path(__file__).parent; E=B/'evidence'
s=json.loads((B/'requirements.json').read_text(encoding='utf8')); t=s['tables']
rtm=json.loads((B.parent/'rtm-20261109/matrix-data.json').read_text(encoding='utf8'))
cases=[]
def add(title,steps,expect,actual,refs,proof,status='OK',issue='—',layer='接口'):
    cases.append(dict(id=f'TC-{len(cases)+1:03}',title=title,steps=steps,expected=expect,actual=actual,refs=refs.split(),proof=proof,status=status,issue=issue,layer=layer))
unit_defs='''
hashIsSaltedAndVerifiable|密码散列与校验|同一长密码散列两次，再输入正确、错误密码及损坏散列。|两次散列不同；正确匹配，错误及损坏值拒绝。|FR-M1-01 NFR-S02
invalidCredentialsAreRejected|账号密码边界|输入含SQL字符账号、短密码和合法账号长密码。|非法输入拒绝，合法输入可校验。|FR-M1-01 NFR-S02
cultureScoreBoundaries|文化成绩上下界|分别校验0、750、751和-1分档案。|0与750可接受；751与-1拒绝。|FR-M1-03
incompleteGradesCanRemainDraft|缺成绩档案|用空文化成绩、合法选科校验草稿。|草稿允许保留空成绩。|FR-M1-03
duplicateAndUnknownSubjectsRejected|非法再选科目|分别提交两次化学、英语加生物。|重复或非再选科目被拒绝。|FR-M1-03 FR-M3-02
planNameBounds|方案名称长度|校验空白、121字符及正常名称。|前两种拒绝，正常名称允许。|FR-M5-01
contentLockPreventsRemoval|内容锁定|构造锁定内容条目，尝试删除与保留后重排。|删除拒绝；保留原内容的重排允许。|FR-M5-02
positionLockRequiresExplicitUnlock|位置锁定|构造位置锁定条目，先保持锁定移动，再显式解锁移动。|保持位置锁时移动拒绝；显式解锁后允许。|FR-M5-02
riskBoundariesAreUnambiguous|冲稳保边界|校验比值1.25、1.25001、1.05、0.85、0.8499、0.60、0.59。|按当前代码阈值唯一分档，超出范围返回空；不是批准阈值验收。|FR-M4-03 DR-02
subjectRequirementsAreConjunctive|多科目同时要求|物化生同时满足、缺生物及首选不符分别校验。|同时满足通过，缺科及首选不符拒绝。|FR-M3-02
politicalAliasAndMissingRequirements|政治别名与缺要求|输入政治/思想政治、空或null选科要求。|政治别名对应；缺要求不确认符合。|FR-M3-02 DR-03
subjectWordingPreservesAndOrRequirements|选科和或关系|输入首选物理再选化学、化学或生物、历史再选不限及条件未提供。|和/或与首选分别判定，条件未知拒绝。|FR-M3-02
relatedMajorsAreOptInAndExactRanksFirst|相关专业扩展|比较计算机、软件工程、网络空间安全、信息安全及临床医学，切换扩展开关。|计算机直接优先；软件等仅开启时扩展；医学不扩展。|FR-M1-04 FR-M4-05
nearbyRegionsRespectTheSwitchAndCityNames|周边地域扩展|北京偏好匹配北京、天津、河北、广东，并切换开关；另校验成都。|直接优先；天津河北仅开启时扩展；广东排除。|FR-M1-04 FR-M4-05
currentYearProfileCanBeSavedWithoutBorrowingOlderScores|2026档案年份|校验2026档案及1900年份。|2026允许；非法年份拒绝，不借旧年分段。|FR-M1-03 FR-M11-01
budgetMustRejectNonFiniteTuition|非有限学费值|候选学费为NaN，预算10000，运行隔离生成器。|NO_CANDIDATES，不将NaN当作预算内。|FR-M4-02 DR-03
generatorPreservesAllExplicitHardFilters|推荐硬过滤|混合合法、错选科、错地区、错专业、超预算、学费未知六项候选。|仅符合全部硬条件的候选ID被保存。|FR-M4-02 FR-M3-02
generatorUsesHistoricalYearsAndDropsUnselectedDetails|历史年份过滤|隔离候选含目标年结果字样，历史夹具为2023/2024；运行2026生成。|分析仅保留可用历史，不泄漏目标年结果或未选择字段。|FR-M11-01 FR-M11-03
invalidGenerationControlsFailBeforeReadingAnyProfile|生成参数前置校验|输入非112数量、未知/空策略、负预算。|INVALID_GENERATION且未读取档案。|FR-M5-06 FR-M3-03
fills112WithoutRepeatingOrInventingCandidates|候选充足填满112|提供150个合法合成候选，按2026普通本科生成。|保存112个不同ID，缺位0；无真实数据库和付费AI。|FR-M5-06 FR-M3-03
only2026CanGenerate|仅2026生成|目标年设为2025并生成。|INVALID_YEAR，档案读取次数0。|FR-M11-01 FR-M5-06
aiOrderingCannotChangeEligibilityOrTier|AI辅助重排边界|合格ID1、3和错选科ID2；模型替身返回3、1。|仅1、3进入AI；按3、1保存，层级不变，缺110位。|FR-M4-05 FR-M5-06
modelMayOnlyPermuteEligibleIds|模型输出白名单|输入合法排列及新增ID、重复ID、缺ID、小数ID、非JSON。|仅完整合法排列可接受，其余抛错；不调用真实模型。|FR-M4-05 FR-M7-04 NFR-S03
'''
u={r[0]:r[1:] for r in (x.split('|') for x in unit_defs.strip().splitlines())}
for r in json.loads((E/'junit.json').read_text(encoding='utf8')):
    title,step,exp,refs=u[r['id'].split('.')[-1]]
    add(title,'前置：隔离JUnit夹具。\n1. '+step+'\n2. 执行对应测试并核对断言。',exp,'本次断言全部通过。'+exp,refs,'J01 / '+r['id'],r['status'],layer='Java单元')
parser_defs='''
test_official_score_pdf_top_band|PDF顶分合并段|解析708分及以上、707、706示例并核对累计人数。|顶分保留708–750；累计人数16。|FR-M4-01 FR-M8-01 DR-02
test_art_culture_scores_cannot_enter_ordinary_pool|艺术分段隔离|解析艺术历史类成绩PDF。|标记SPECIAL_SCORE_SEGMENT，不进入普通分段。|FR-M10-02 FR-M10-09 DR-01
test_pdf_cumulative_mismatch_is_rejected|累计人数错误|解析单段人数与累计不一致的PDF。|抛ValueError阻止接受错误统计。|FR-M8-01 DR-03
test_pdf_duplicate_scores_are_rejected|重复分数拒绝|解析含两个708分行的PDF。|抛ValueError。|FR-M8-01 DR-03
test_multirow_placement_preserves_tiebreaks|多层表头与同分字段|解析多行投档表头、专业01和语数同分值260。|保留代码01和同分排序字段；分类为投档结果。|FR-M8-01 FR-M8-02 DR-01
test_score_top_interval_and_numeric_counts|Excel顶分区间|解析675–750合并段及浮点形式人数。|保留区间、历史类2021年和本段10人。|FR-M4-01 DR-02
test_school_location_not_candidate_scope|辽宁生源范围|北京院校在辽宁招生、辽宁院校在河北招生分别过滤。|前者保留，后者排除。|FR-M8-01 DR-01
test_merged_school_code_preserves_directed_programs|合并院校代码|解析两条定向记录共享院校0001的合并单元格。|第二条继承0001并保留继承标记。|FR-M8-02 DR-03
test_year_not_inferred_from_parent_directory|内容年份识别|输入无年份标题和2025标题。|分别返回空、2025；不从父目录推定2026。|FR-M8-01 FR-M11-01
test_early_batch_and_non_numeric_composite_score|提前批非数值成绩|解析高职提前批P018及综合评价成绩文字。|保留提前批分类和原字符串。|FR-M8-01 FR-M10-05 DR-01
test_docx_text_tables_and_links_without_relationship_resolution|Word正文表格|解析合成DOCX正文和表格XML。|两类正文片段均保留；不解析外部关系。|FR-M8-01
'''
pd={r[0]:r[1:] for r in (x.split('|') for x in parser_defs.strip().splitlines())}
for r in json.loads((E/'parser.json').read_text(encoding='utf8')):
    title,step,exp,refs=pd[r['id']];add(title,'前置：合成文件夹具。\n1. '+step+'\n2. 调用对应解析测试核对字段或异常。',exp,'本次断言通过。'+exp,refs,'P01 / '+r['id'],r['status'],layer='资料解析')
http_refs=[
'FR-M9-03 NFR-T01','FR-M1-01 NFR-S01','FR-M1-02 NFR-S02','FR-M1-01 NFR-S02','FR-M1-01 FR-M1-02','FR-M1-01','FR-M1-01','FR-M1-02 NFR-S01',
'FR-M1-03','FR-M1-03','FR-M1-03 NFR-C01','FR-M1-03 NFR-C01','FR-M1-02 NFR-S01',
'FR-M5-01 FR-M5-05','FR-M1-02','FR-M1-02','FR-M1-02','FR-M5-01','FR-M5-03','FR-M5-01 FR-M5-04','FR-M5-04 NFR-C01','FR-M5-05 FR-M11-03',
'FR-M2-01','FR-M2-01','FR-M2-01 NFR-M02','FR-M7-04 NFR-S03','FR-M7-01 NFR-S01','FR-M5-01 NFR-S01','FR-M5-04','FR-M5-01 NFR-I02','FR-M5-01','FR-M5-01','FR-M1-01 NFR-I01','FR-M1-01','FR-M9-02','FR-M8-03 DR-05']
http=json.loads((E/'http-current.json').read_text(encoding='utf8'));assert len(http)==len(http_refs)
for i,(r,refs) in enumerate(zip(http,http_refs),1):
    add(r['title'],'前置：本机8081服务、独立QA账号；2026普通类。\n1. 执行 collect.py 对应“'+r['title']+'”请求。\n2. 核对HTTP状态及响应字段。',r['expected'],r['actual'],refs,f'H01-{i:02} / collect.py',r['status'])
current=[
('统一院校浏览','GET /explore/schools','共951个学校分组，不因2026缺计划而清空。','FR-M2-01 UI-03'),
('专业统一历史','GET /explore/schools/0140/options','存在2025历史且所有历史年小于2026。','FR-M6-01 FR-M11-01 UI-04'),
('历史浏览与当年生成隔离','GET /planning/availability?year=2026','canGenerate=false。','DR-05 FR-M10-01'),
('过去年度拒绝生成','提交year=2025的生成请求','422 INVALID_YEAR。','FR-M11-01'),
('自定义数量拒绝','提交count=12的2026生成请求','422 INVALID_GENERATION。','FR-M3-03 FR-M5-06'),
('缺2026计划拒绝真实生成','保存586分档案后提交112项AI辅助生成','422 YEAR_PLAN_MISSING，尚未进入付费AI调用。','FR-M4-02 FR-M5-06 DR-05'),
('旧年条目不能加入2026方案','新建2026方案，添加历史学校详情的选项ID','422，不能把2025选项伪装为2026。','FR-M3-03 DR-05'),
('删除归属版本与不可再读','以他人、旧版本、本人当前版本依次删除方案并再读','依次404、409、成功，再读404。','FR-M5-01 FR-M5-04')]
for i,(title,step,exp,refs) in enumerate(current,1):add(title,'前置：独立yearqa账号，现有资料。\n1. '+step+'。\n2. 核对预期状态。',exp,'本次 current2026.py 通过。'+exp,refs,f'H02-{i:02} / current2026.py')
for i,(title,exp,refs) in enumerate([
('2026物理成绩表','558段、141691人；最高708–750段10人；586分位次18246–18580；计划0。','FR-M4-01 FR-M10-01 DR-01'),
('2026历史成绩表','518段、52453人；最高672–750段12人；586分位次3213–3292；计划0。','FR-M4-01 FR-M10-01 DR-01'),
('官网下载附件完整性','8个附件SHA-256与source.json一致，officialUrl在辽宁考试官网2026目录。','FR-M8-01 FR-M8-05 NFR-D01')],1):add(title,'前置：已下载原件与2026分段接口。\n1. 执行 official2026.py。\n2. 比较接口统计、顶分段、分数位次和原件哈希。',exp,'本次核对一致。'+exp,refs,f'H03-{i:02} / official2026.py')
import_cases=[('导入总量','92独立来源、92批次、838539原始记录；coverage无未解析文件。','FR-M8-01 NFR-D01'),('逐来源行数','全部批次行数与离线coverage逐一相等。','FR-M8-01 DR-03'),('2026政策正文','艺术统考政策正文和实际2026年份保留。','FR-M8-05 FR-M10-03'),('参考图OCR','文字识别结果、置信度和来源定位保留。','FR-M8-01'),('投档分独立分类','PROGRAM_PLACEMENT保留投档最低分字段。','DR-01 FR-M8-02'),('定向合并单元格','专科提前定向记录保留继承院校代码。','FR-M8-02'),('原有目录保留','学校目录仍为951组。','FR-M2-01'),('2021分段可查询','2021历史类分段超过400条。','FR-M4-01'),('政策不能冒充完整计划','2026 canGenerate=false。','DR-05 FR-M8-03')]
for i,(title,exp,refs) in enumerate(import_cases,1):add(title,'前置：管理员只读权限、现有coverage。\n1. 执行 import_inventory.py。\n2. 将后台统计或原始行与解析报告比对。',exp,'本次比对通过。'+exp,refs,f'H04-{i:02} / import_inventory.py')
ui=json.loads((E/'ui.json').read_text(encoding='utf8'))
ui_refs=['UI-03 NFR-U01','FR-M2-01 UI-03','FR-M2-02 FR-M6-01 UI-04','UI-03','FR-M1-01 UI-01','FR-M4-01 UI-02 NFR-U02','FR-M5-06 UI-05','FR-M5-01 UI-06','FR-M5-01 UI-06','FR-M7-01 UI-08','NFR-U01 NFR-M02']
pics=['ui-home','ui-schools','ui-history','ui-schools','ui-home','ui-score','ui-planner','ui-delete','ui-delete','ui-ai','ui-home']
for i,(r,refs,pic) in enumerate(zip(ui['checks'],ui_refs,pics),1):
    add(r['title'],'前置：Chrome 1440×1000、独立UI测试账号。\n1. 按 ui.mjs 执行“'+r['title']+'”页面操作。\n2. 校验页面状态并截图。',r['actual'],r['actual'],refs,f'U01-{i:02} / {pic}.png',r['status'],layer='Web交互')
assert len(cases)==101
# Remaining acceptance scenarios stay explicit and cannot be counted as passes.
gaps='''
GAP-01|Android同账号与弱网|FR-M1-01 FR-M5-04 NFR-C01 NFR-U01 NFR-T01 UI-01 UI-02 UI-06|双端登录、并发修改、离线重试、退出清缓存，核对用户ID、版本及幂等。|Android按当前约定后置，本轮未执行实机测试。|未执行
GAP-02|账号找回改密注销|FR-M1-05 FR-M9-01 NFR-I01 NFR-I02 UI-01 UI-11|验证找回一次性凭证、改密旧会话失效、账号停用及注销后的数据清理。|相关入口和完整生命周期未实现。|未执行
GAP-03|收藏与对比|FR-M2-03 UI-04|重复收藏、跨账号隔离及同口径院校专业对比。|尚无成熟Web收藏持久化与对比实现。|未执行
GAP-04|政策公告与官网目录|FR-M2-04 FR-M7-02 FR-M8-05 UI-08 UI-11|验证适用年度、过期置顶、官方机构关系与失效链接。|当前仅部分学校官网和院系素材；公告维护、机构核验未完成。|未执行
GAP-05|年度规则与三态资格|FR-M3-01 FR-M3-02 FR-M3-03 FR-M3-04 FR-M10-01 UI-05 DR-03|建立年度规则版本；测试符合、不符、未知，控制线、体检语种及原因证据。|已测选科子集；完整资格服务和规则配置缺失。|未执行
BLOCK-01|2026真实112方案闭环|FR-M4-02 FR-M4-03 FR-M4-04 FR-M4-05 FR-M5-06 UI-05 UI-06 DR-05|导入2026完整计划和合格档案，按偏好生成112位置，再检查资格、数量、理由及修改保存。|完整2026招生计划缺失；实际返回YEAR_PLAN_MISSING。隔离夹具112项成功不能替代此验收。|阻塞
GAP-06|生成预览、锁定与重生成|FR-M5-02 FR-M5-06 UI-06|预览取消不改变原方案；确认保存；继承内容锁与位置锁，冲突明确报错。|当前生成直接保存；预览确认和锁定UI、继承锁定重生成未完成。|未执行
GAP-07|方案生命周期与冲突恢复|FR-M5-01 FR-M5-04 UI-06|方案复制、归档、状态转换；两端冲突比较差异并另存副本。|已有CRUD和409重载；复制归档及差异恢复未完成。|未执行
GAP-08|Excel导出与快照刷新|FR-M5-05 FR-M11-03 UI-07 NFR-D02|导出Excel和JSON逐项对账；数据更正后旧快照不变，主动刷新产生新版本。|已测JSON及档案冻结；Excel、版本差异和主动刷新未完成。|未执行
GAP-09|方案诊断与历史波动|FR-M5-03 FR-M6-01 FR-M6-02 FR-M6-03 UI-04 DR-04|检查重复、资格、集中度、波动极差与计划变化；更名校区跨年映射及缺年处理。|当前基础数量与位次曲线已有；集中度、复杂映射及完整波动诊断未完成。|未执行
GAP-10|政策RAG与引用核验|FR-M7-01 FR-M7-02 FR-M7-03 NFR-S04 UI-08|已知问题返回可定位政策证据；未知问题不造数；恶意网页、私网和仿冒域名被隔离。|现有聊天无RAG、网页检索和引用核验。|未执行
GAP-11|模型故障及配额熔断|FR-M7-04 NFR-P03 NFR-S03 UI-12|注入超时、429、额度耗尽和恶意模型返回；验证核心功能可用、有限信息外发及日志无密钥。|本次仅测ID排列、匿名拒绝及状态脱敏；未实做配额熔断故障注入，真实问答未复测。|未执行
GAP-12|Web导入映射与纠错|FR-M8-01 FR-M8-02 DR-03 UI-09|上传新旧文件、映射字段、重复导入、修正错误并核对审计。|CLI导入已验证；Web上传、映射与人工纠错闭环未完成。|未执行
GAP-13|原子发布与回滚|FR-M8-03 FR-M8-04 NFR-D01 DR-05 UI-10|数据及规则草稿校验、审批发布、活动版本切换与回滚；读者不能读半发布状态。|尚无完整发布回滚服务和管理页面。|未执行
GAP-14|管理审计与运行监测|FR-M9-01 FR-M9-02 FR-M9-03 UI-11 UI-12|操作账号停用恢复；按审计条件分页检索；查看任务、模型额度及缓存健康。|目前审计健康有API；账号操作及运行面板待开发。|未执行
GAP-15|多类别档案与成绩|FR-M1-03 FR-M10-02 UI-02 UI-13|分别维护普通、艺术、体育专业成绩、资格、加分和年度满分。|普通类已测；多类别档案及专业成绩未实现。|未执行
GAP-16|艺术招生路径|FR-M10-03 FR-M10-09 UI-13|按艺术方向分别验证文化专业门槛、综合分公式、舍入与同分排序；不得套普通位次。|艺术资料已入库，专门计算及推荐未实现。|未执行
GAP-17|体育招生路径|FR-M10-04 FR-M10-09 UI-13|相同成绩分别验证体育本科和专科公式、门槛、综合排序与未知资格。|体育资料已入库，专门业务模型未实现。|未执行
GAP-18|提前批与嵌套志愿|FR-M10-05 FR-M10-06 UI-13|测试面试体检、定向专项资格、院校内专业顺序和是否服从调剂。|提前批专门资格和院校下多专业结构未完成。|未执行
GAP-19|征集、窗口与兼报|FR-M10-07 FR-M10-08 FR-M10-10 UI-13|每轮征集独立剩余计划、时间边界及互斥路径冲突定位。|有部分资料，无独立征集业务、窗口配置或兼报规则。|未执行
GAP-20|历史时间点无泄漏|FR-M11-01 FR-M11-02 FR-M11-03 NFR-D03|固定报考年及时点注入未来记录和事后更正，验证过去结果不变及来源可重现。|已验证年份隔离；精确公布时点、修订与历史推荐回放未完成，回放按当前约定后置。|未执行
GAP-21|查询推荐压力测试|NFR-P01 NFR-P02|按批准环境100并发混合查询与多类别推荐，计算P95及非预期错误率并保留原始数据。|未做负载压测，不将单次运行耗时当P95。|未执行
GAP-22|缓存故障与灾备恢复|NFR-A01 NFR-A02 FR-M9-03 NFR-T01|注入Redis故障；执行计划备份、隔离恢复，核对账号、方案与版本关系。|Redis尚未接入，未取得备份恢复报告。|未执行
GAP-23|安全与发布包专项|NFR-S01 NFR-S02 NFR-S03 NFR-S04 NFR-I01 NFR-I02|检查HTTPS、注入XSS、敏感数据最小化、全包密钥扫描、保留期与注销清理。|本轮部分权限与CSRF通过；完整安全和隐私专项未执行。|未执行
GAP-24|兼容与可访问性|NFR-U01 NFR-U02 UI-01 UI-02 UI-03 UI-04 UI-05 UI-06 UI-07 UI-08|覆盖要求浏览器版本、键盘、读屏、对比度与缩放；分别检查正常/空/失败状态。|仅Chrome桌面主流程复测；动画在减少动态效果设置下跳过，多浏览器与读屏未执行。|未执行
GAP-25|可维护性与全量契约|NFR-M01 NFR-M02 NFR-D02|增加新批次配置验证策略扩展；核对全量接口契约、requestId、配置版本与确定性重算。|已有分层与错误码；参数签认、全契约和版本重现证据未齐。|未执行
GAP-26|数据缺失与跨年映射|DR-01 DR-02 DR-03 DR-04 NFR-D01|覆盖全部上下文维度、缺失原因枚举、重复冲突、校区更名与办学性质映射审核。|部分解析及隔离已测；通用缺失状态和复杂人工映射尚不完整。|未执行
GAP-27|偏好全量持久化|FR-M1-04 FR-M4-05 NFR-C01 UI-02|保存地区专业预算，退出重登及双端读取，清空偏好并重生成，对比无偏好基线。|相关专业和周边匹配单元通过；所有偏好持久化与跨端重置尚未完成。|未执行
'''
gaprows=[]
for line in gaps.strip().splitlines():
    issue,title,refs,steps,actual,status=line.split('|');gaprows.append([issue,title,actual,status])
    add(title,'前置：补齐该项实现与所需数据。\n1. '+steps+'\n2. 按关联需求逐条验收并留证。',steps,actual,refs,'需求书与源码走查；暂无完整执行证据',status,issue,'待验收')
visual_actual='1440×1000 Chrome截图中，大连理工大学计算机类详情的学费98000被拆为9800和0两行；列表显示98,000元。可误读金额，待刘俊锋修复并复核。'
add('专业详情金额可读性','前置：本轮ui-history.png原始截图。\n1. 进入大连理工大学计算机类详情。\n2. 对比列表学费与详情金额的排版。','98000或98,000元应完整显示，金额内部不得断行。',visual_actual,'UI-04 NFR-U01','V01 / ui-history.png','NG','BUG-01','截图视觉复核')
gaprows.append(['BUG-01','专业详情学费断行（一般）',visual_actual,'NG'])
(E/'visual-review.json').write_text(json.dumps({'date':'2026-11-09','reviewer':'Codex视觉检查','case':'TC-130','issue':'BUG-01','status':'NG','evidence':'ui-history.png','actual':visual_actual},ensure_ascii=False,indent=2),encoding='utf8')
# Trace every SRS requirement exactly once, separate atomic test success from whole-item acceptance.
traces=[]
for r in rtm['rows']:
    rid=r[0]; linked=[c for c in cases if rid in c['refs']];assert linked,rid
    good=[c['id'] for c in linked if c['status']=='OK'];pending=[c['id'] for c in linked if c['status']!='OK']
    gap=r[4].split('待完成：',1)[-1].split('\n',1)[0]
    state='存在未修复缺陷' if any(c['status']=='NG' for c in linked) else '阻塞' if any(c['status']=='阻塞' for c in linked) else '部分验证' if good else '未完整执行'
    if any(c['status']=='NG' for c in linked):gap='BUG-01：详情学费数字断行，待修复复测。'+gap
    traces.append([rid,r[3],'、'.join(good) or '—','、'.join(pending) or '—',state,gap])
figdefs=[('ui-home','桌面首页与固定2026上下文','首页正常加载，当前产品范围为辽宁普通类。'),('ui-schools','学校分组与检索','按学校检索后再进入专业，学校图片仅代表本次所见页面。'),('ui-score','成绩分布与位次定位','586分显示2026物理类18,246—18,580名；键盘滑块联动另由断言验证。'),('ui-history','具体专业历年录取详情','缺历史年份不补0；图中专业只有2025可比记录，单点图不是跨年趋势充分性证明。'),('ui-planner','112位置与缺计划状态','固定112位置，缺完整2026计划时禁止生成；不把该防护成功算作真实方案已生成。'),('ui-delete','方案删除确认','取消保留和确认移除已通过专用QA方案验证。'),('ui-ai','AI顾问页面','入口可打开。本次未向付费模型发送问答，未验证真实上游回答。')]
figs=[]
for file,title,note in figdefs:
    with Image.open(E/(file+'.png')) as im:w,h=im.size
    refs='、'.join(c['id'] for c in cases if file+'.png' in c['proof'])
    figs.append(dict(file=file+'.png',title=title,note=note,width=w,height=h,refs=refs))
result={'date':'2026-11-09','cases':cases,'traces':traces,'gaps':gaprows,'figures':figs,'counts':dict(Counter(c['status'] for c in cases)),'layers':dict(Counter(c['layer'] for c in cases)),'env':json.loads((E/'environment.json').read_text(encoding='utf8')),'browser':ui['browser'],'members':t[116][1:],'sources':{'srs':str(Path('C:/Users/ROG/Desktop/阳光高考志愿智能填报系统_需求定义书_李祎畅_刘俊锋_郑济坤_隋铠良_方羽林.docx')),'template':'C:/Users/ROG/Desktop/第xx小组_xxx项目_测试成绩书.xlsx'}}
(B/'report-data.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps({'cases':len(cases),'counts':result['counts'],'layers':result['layers'],'requirements':len(traces)},ensure_ascii=False))
