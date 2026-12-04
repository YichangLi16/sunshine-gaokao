from pathlib import Path
import json,re,shutil,hashlib,xml.etree.ElementTree as ET
from collections import Counter
import openpyxl
from PIL import Image

B=Path(__file__).parent; ROOT=B.parent.parent; WEB=ROOT/'outputs/sunshine-gaokao-web'; AND=ROOT/'outputs/sunshine-gaokao-android'
old=json.loads((B.parent/'test-report-20261109/report-data.json').read_text(encoding='utf8'))
matrix=json.loads((B.parent/'rtm-20261109/matrix-data.json').read_text(encoding='utf8'))
cases=old['cases']; rows=matrix['rows']; by={r[0]:r for r in rows}
E=B/'evidence'; E.mkdir(exist_ok=True)
# Preserve prior evidence and append dated, immutable result copies. No product data is changed.
shutil.copytree(ROOT/'outputs/gaokao-test-report-20261109/evidence',E,dirs_exist_ok=True)
for name in ['desktop-data-verification.json','current2026-results.json','placement2026-verification.json','desktop-ai-verification.json','media-full-audit.json']:
    shutil.copy2(WEB/'docs'/name,E/name)
shutil.copytree(AND/'docs/test-results-20261110-media',E/'android-20261110',dirs_exist_ok=True)
shutil.copytree(WEB/'backend/target/surefire-reports',E/'java-20261110',dirs_exist_ok=True)
for name in ['parser-current.log','web-media-current.log']:shutil.copy2(B/name,E/name)
shutil.copy2(WEB/'docs/campus-media-preview.png',E/'campus-media-20261110.png')
for c in cases:c['date']='2026-11-09' if c['status'] in ['OK','NG'] else None

java={}
for p in (E/'java-20261110').glob('TEST-*.xml'):
    t=ET.parse(p).getroot(); assert int(t.attrib['failures'])+int(t.attrib['errors'])==0
    for x in t.findall('testcase'):java[x.attrib['name']]=p.name
assert len(java)==27
for c in cases[:23]:
    name=c['proof'].rsplit('.',1)[-1];assert name in java
    c.update(date='2026-11-10',proof='J02 / '+name)
    c['actual']='2026-11-10 JUnit 留存结果通过。'+c['expected']

def change(n,**kw):cases[n-1].update(kw)
change(71,expected='按2026普通本科招生代码分组，返回974个学校。',actual='2026-11-10结果为974个学校；与当前计划目录一致。',date='2026-11-10',proof='H05-01 / current2026-results.json')
change(72,expected='2026专业关联历史，历史年份均早于2026。',actual='历史包含2025且不混入2026投档结果；2026投档在独立字段展示。',date='2026-11-10',proof='H05-02；P02')
change(73,title='2026计划和分段就绪',expected='当年普通本科计划和同科类分段齐备时允许生成。',actual='已接入2026计划和分段，canGenerate=true；旧的缺计划阻塞已解除。',date='2026-11-10',proof='H05-03')
change(74,date='2026-11-10',proof='H05-04')
change(75,date='2026-11-10',proof='H05-05')
change(76,title='2026真实数据生成112项',steps='前置：2026普通物理类档案和实际当年计划。\n1. 使用规则模型生成112位置。\n2. 核对选项不重复、当年位次区间和往年历史。',expected='保存112个互不重复的2026选项，历史早于2026。',actual='112个不同招生ID生成成功；使用2026成绩定位和2023—2025历史。附加资格全面验收仍列GAP-05。',date='2026-11-10',proof='H05-06；A01 / LiveJavaTest',refs=['FR-M4-02','FR-M5-06','DR-05'])
change(77,date='2026-11-10',proof='H05-10')
change(78,date='2026-11-10',proof='H05-11')
change(97,title='缺计划时的提示（11月9日历史场景）',actual=cases[96]['actual']+' 本例保留11月9日执行结果；当前数据阻塞已解除，缺项组件另见A01语义测试。')
change(102,title='Android真机与弱网验收',steps='前置：已完成Android 0.1.2构建和Java联调，连接真机。\n1. 安装并验证软键盘、系统文件选择器、字体缩放及进程恢复。\n2. 弱网、断网和重试下检查同账号数据。',actual='18项JVM/HTTP/Compose测试已通过；本机没有在线设备，真机与弱网验收尚未执行。',proof='A01；A02；剩余设备验收暂无证据')
change(105,actual='974院校学校官网与照片已齐；院系目录、公告维护和发布流程仍未完成。',proof='M01；其余验收暂无完整证据')
change(107,title='2026普通本科112项生成与编辑闭环',steps='前置：实际2026普通本科计划、成绩表与隔离测试档案。\n1. 物理及历史科类各生成112项。\n2. 修改、排序、移除、保存、导出并删除。\n3. 检查跨年、归属及旧版本保护。',expected='当年有效候选充足时填满112项并可编辑；不重复或借用旧年选项。',actual='H05验证两科类真实112项生成、编辑导出及删除通过。原BLOCK-01数据阻塞关闭；体检/语种等附加资格、预览和锁定重生成仍分别见GAP-05/06。',status='OK',date='2026-11-10',issue='BLOCK-01 已关闭',proof='H05-06/07/09/10/11；A01 / LiveJavaTest',layer='真实Java接口',refs=['FR-M4-02','FR-M5-01','FR-M5-02','FR-M5-05','FR-M5-06','DR-05'])
change(113,actual='模型白名单及真实辅助排序成功已有记录；超时、配额和熔断故障注入尚未完成。',proof='J02；AI02；故障专项暂无完整证据')
change(125,actual='权限、CSRF和Android地址安全有子项通过；Debug APK与Lint通过，正式签名、生产HTTPS及完整安全隐私专项尚未执行。',proof='J02；A01；A02；专项验收待完成')
change(126,actual='Web桌面有历史复测，Android有7项JVM界面语义检查；多浏览器、读屏、真机渲染和字体缩放未完成。',proof='U01；A01；设备专项待完成')
change(128,actual='新表23646条明确关联历史及内容年份解析已验证；复杂更名、跨制度映射审核和全路径缺失状态未完成。',proof='D02；P02；P03；通用映射验收待完成')
change(130,actual=cases[129]['actual']+' 此为11月9日截图缺陷，本轮文档更新未复验该画面，继续保留未关闭状态。')

def add(title,steps,expect,actual,refs,proof,layer='接口',status='OK',issue='—'):
    c=dict(id=f'TC-{len(cases)+1:03}',title=title,steps=steps,expected=expect,actual=actual,refs=refs.split(),proof=proof,status=status,issue=issue,layer=layer,date='2026-11-10' if status in ['OK','NG'] else None)
    cases.append(c);return c['id']

newjava=[
('restrictedPlanCategoriesNeedSeparateEligibility','专项招生独立资格','比较普通、专项、民族班和高水平运动队等招生项。','缺独立资格规则的特殊招生保留查询但不进入普通自动候选。','FR-M3-02 FR-M4-02 DR-05'),
('preservesScoreBandInsteadOfInventingAnExactRank','投档位次保留区间','将投档分匹配当年同科类分段。','保留rankLow/rankHigh，不捏造精确位次。','FR-M6-01 DR-02'),
('missingOrInvalidScoresAreNotZeroRank','空缺及非法投档分','输入空分及非法分值。','缺项不转换为零位次。','FR-M6-01 DR-02'),
('missingBandStillAllowsScoreDisplay','有投档分无分段','提供有效分数但无对应统计分段。','只显示分数，不捏造位次或趋势点。','FR-M6-01 DR-02')]
for name,title,steps,expect,refs in newjava:
    assert name in java;add(title,steps,expect,'27项JUnit中的该项断言通过。'+expect,refs,'J02 / '+name,'Java单元')

parser=[
('计划与录取按年份分别取值','多层表头中混合2026计划、2025/2024录取及2026预估位次。','计划30与历史录取25/22分开；预估99仅原始保留。','FR-M8-01 FR-M11-01 DR-01'),
('生源地限定辽宁','北京大学辽宁招生及河北招生各一条。','辽宁生源保留，河北生源排除，不以学校所在省过滤。','FR-M8-01 DR-01'),
('内容年份冲突拒绝','2026计划标题与2025行年份冲突。','抛出ValueError，不自动猜测年份。','FR-M8-01 DR-03'),
('数值与前导零解析','解析学校1、专业01、位次8,439、分数618。','学校代码0001、位次8439、分数618，专业01保留。','FR-M8-02 DR-03')]
for title,step,expect,refs in parser:add(title,step,expect,'本次重跑4项解析回归通过。'+expect,refs,'P03 / parser-current.log','资料解析')

data_checks=[
('新增资料去重及完整入库','核对新增6份独立内容的批次和行数。','每份一个完整批次，总146923条。','6批次与146923条逐项一致。','FR-M8-01 FR-M8-02'),
('2026普通本科计划全量核对','逐条比较当年生源、科类、代码、人数及地区。','15274选项、974院校代码、115937计划名额。','全量记录匹配；物理11717项，历史3557项。','FR-M2-01 FR-M2-02 DR-01'),
('历史记录与预测值隔离','对照新表明确关联的2024/2025历史。','23646条历史匹配，2026预估值不进历史。','23646条历史值与原表一致。','FR-M6-01 FR-M8-02 DR-04'),
('普通计划池隔离','核对单校部分计划、艺术与投档结果。','不得误作普通本科正式计划补入。','隔离检查通过，其他批次只入资料库。','FR-M10-01 DR-01 DR-05'),
('旧年度目录保留','核对2025选项目录。','原有14464条选项仍保留。','旧目录保持完整；2026生成不使用旧选项。','FR-M11-01 FR-M8-01')]
for i,(title,step,expect,actual,refs) in enumerate(data_checks,1):add(title,step,expect,actual,refs,f'D02-{i:02} / desktop-data-verification.json','数据核对')
placements=[
('安徽财经大学2026投档展示','查询安徽财经大学03专业。','当年最低分与位次区间正确，往年录取独立。','样本检查通过。','FR-M2-02 FR-M6-01 UI-04'),
('沈阳工业大学2026投档展示','查询0142物理类A1专业。','2026最低分571，同分位次区间23442—23787。','API及Android实际客户端断言通过；无精确rank字段。','FR-M6-01 UI-04 DR-02'),
('投档跨年度隔离','查询2025招生选项。','2026投档不得挂在2025选项上。','年度隔离通过。','FR-M11-01 DR-01'),
('无投档数据不填估计值','查询缺记录专业。','不以预估位次填充缺项。','缺项保持缺失；样本310匹配、1缺失。','FR-M6-01 DR-02')]
for i,(title,step,expect,actual,refs)in enumerate(placements,1):add(title,step,expect,actual,refs,f'P02-{i:02} / placement2026-verification.json')
add('相关专业和邻近地区真实生成','以计算机及北京偏好生成，启用两个扩展开关。','可纳入相关计算机专业及邻近省份，不用无关候选填缺位。','真实接口用例通过；候选不足时保留缺位。','FR-M1-04 FR-M4-05 FR-M5-06','H05-08')
add('历史科类112项真实生成','使用2026历史类档案和该科类分段生成。','返回112个历史类当年选项。','112项生成通过，未借物理类成绩表。','FR-M4-01 FR-M4-02 FR-M5-06','H05-09')
add('DeepSeek真实辅助排序','在规则筛选后的候选池调用模型排序。','只改变合格候选顺序，不改选科资格和冲稳保。','已保存一次status=APPLIED、generated=33的真实结果；112是容量，候选不足不凑数。本次编制未新增付费调用。','FR-M4-05 FR-M7-04 NFR-S03','AI02 / desktop-ai-verification.json','真实模型接口')

android_defs={
'explicitCsrfRejectionRetriesOnceWithFreshSession':('CSRF拒绝的单次重试','模拟显式CSRF拒绝并更新会话。','仅在明确拒绝时刷新并重试一次。','FR-M1-01 NFR-S01 NFR-C01'),
'conflictsAreSurfacedAndNeverRetried':('旧版本冲突不盲目重试','模拟409版本冲突。','冲突上报，客户端不自动重写。','FR-M5-04 NFR-C01'),
'cookiesAndRotatedCsrfReachJavaContract':('会话与CSRF轮换','检查登录后的Cookie及CSRF请求头。','请求携带正确会话和轮换令牌。','FR-M1-01 NFR-S01'),
'releaseRejectsCleartextAndCredentialUrls':('正式配置地址安全','校验明文和含凭据的服务地址。','正式配置拒绝不安全地址。','NFR-S02 NFR-T01'),
'mergedScoreBandsRemainIntervals':('顶分合并段区间','传入合并分数段。','保留区间，不变成精确名次。','FR-M4-01 DR-02 UI-02'),
'payloadOnlyContainsEditableIdsAndLocks':('方案提交字段白名单','构造包含服务端字段的方案。','请求只保留可编辑ID和锁定字段。','FR-M5-02 FR-M5-04 NFR-S02'),
'exportPreservesRawSnapshot':('Android快照不丢字段','导出含附加字段的原始JSON快照。','完整保留快照内容。','FR-M5-05 UI-07'),
'publicIndexRefreshSupportsChunkedResponseWithoutAccountHeaders':('公共图片索引刷新','分块返回媒体索引并检查请求头。','正常解析，公共请求无Cookie和Authorization。','FR-M2-02 UI-03 NFR-I01'),
'invalidRemoteIndexIsRejectedInsteadOfReplacingBundledIndex':('坏索引保留内置兜底','模拟无效远程媒体索引。','拒绝替换现有有效内置索引。','FR-M2-02 UI-03 NFR-U01'),
'imageCandidatesRejectUnsafeUrlsAndPreserveBackupOrder':('Android同校备用图顺序','输入重复与不安全图片地址。','去重、拒绝危险地址并保留候选顺序。','FR-M2-02 UI-03 NFR-S02'),
'currentPlacementShowsIntervalAndKeepsHistoricalSelection':('Android当年投档与历史切换','选择当年投档和往年节点。','2026区间与往年精确位次分别显示。','FR-M6-01 UI-04 DR-02'),
'historyShowsActualYearsAndSupportsSelection':('Android历史节点交互','选择不同历史年份。','展示实际年份和对应数值。','FR-M6-01 UI-04'),
'deletionNeedsExplicitConfirmation':('Android删除确认及取消','点击删除并分别选择取消和确认。','取消保留，确认才提交删除。','FR-M5-01 UI-06 NFR-I02'),
'otherYearPlacementDoesNotEnterCurrentChart':('Android其他年投档隔离','输入其他年份的投档字段。','不混入当年图表。','FR-M11-01 UI-04 DR-01'),
'scoreOnlyPlacementDoesNotInventRankPoint':('Android缺位次只展示分数','提供最低分但无位次段。','不虚构位次点。','FR-M6-01 UI-04 DR-02'),
'missingPlanDisablesGenerationRatherThanSimulatingSuccess':('Android缺计划按钮状态','构造缺计划可用性返回。','禁用生成并明确缺项。','FR-M5-06 UI-05 DR-05'),
'loginRequiresCredentialsAndCanSwitchToRegister':('Android登录注册交互','检查空凭据按钮与注册切换。','空凭据不可提交，注册可切换。','FR-M1-01 UI-01'),
'androidAndWebShareProfilesPlansAndConflictChecks':('Android与Java真实联调','实际ApiClient注册登录，双会话档案与方案读写，制造409，生成112项，导出删除退出。','同账号共享，陈旧写入拒绝，112项方案一致可读，退出401。','FR-M1-01 FR-M1-03 FR-M5-01 FR-M5-04 FR-M5-05 FR-M5-06 NFR-C01')}
android_count=0
for p in sorted((E/'android-20261110').glob('TEST-*.xml')):
    tree=ET.parse(p).getroot();assert all(int(tree.attrib[k])==0 for k in ['errors','failures','skipped'])
    for t in tree.findall('testcase'):
        name=t.attrib['name'];title,step,expect,refs=android_defs[name]
        actual='JUnit记录断言通过。'+expect
        if 'Compose' in p.name:actual+=' 仅Robolectric语义检查，未做真机渲染验收。'
        if 'Live' in p.name:actual+=' 第二会话代表Web接口访问，没有操作浏览器或真机。'
        add(title,step,expect,actual,refs,'A01 / '+name,'Android自动化');android_count+=1
assert android_count==18
webmedia=[('Web图片规格与备用顺序','按hero规格生成候选，含重复备用地址。','优先目标规格，再按同校备用顺序去重。'),('Web危险图片地址拒绝','测试协议、凭据和目录穿越地址。','不发起不安全请求，仅保留安全候选。'),('Web CDN仅转换本地资源','配置CDN前缀并混合外链。','仅本地资源加CDN前缀，远程图片地址保持不变。')]
for title,step,expect in webmedia:add(title,step,expect,'本次3项Node测试通过。'+expect,'FR-M2-02 UI-03 NFR-S02','M02 / web-media-current.log','Web媒体单元')
audit=json.loads((E/'media-full-audit.json').read_text(encoding='utf8'));s=audit['summary'];assert s['currentSchools']==s['covered']==974 and not s['errors'] and not s['missingWebsites']
add('全量院校图片及官网覆盖','对照当前974个学校代码与媒体清单逐项核对。','每个代码有同校图片及学校官网链接。','974/974覆盖，缺官网0；37原本地资源、937新增远程主图。','FR-M2-02 FR-M7-02 UI-03','M01 / media-full-audit.json','媒体全量核对')
add('全量主图响应和解码','检查全量主图下载、文件解码和尺寸报告。','所有974主图可解码，无错误。','报告errors为空，主图全部可解码；新远程主图最大880964字节。仅代表核验时状态。','FR-M2-02 UI-03 NFR-U01','M01 / media-full-audit.json','媒体全量核对')
add('同校备用图覆盖','统计有备用照片的学校并检查已留存结果。','备用图为同校素材，不混用其他学校照片。','934校有备用图；其余40校仍有主图。外链未来可失效，保留重试与兜底。','FR-M2-02 UI-03','M01 / media-full-audit.json','媒体全量核对')
add('Android构建与Lint','核对0.1.2 APK产物、测试与Lint记录。','APK生成，静态检查无问题。','APK存在18309886字节，18测试通过；lint-results-debug.txt为No issues found。真机安装未执行。','NFR-T01 NFR-U01','A02 / APK与lint-results-debug.txt','构建及静态分析')

# Update current implementation notes, keeping the original requirement text and requirement IDs.
updates={
'FR-M1-01':('Web与原生Android注册、登录、退出已接入同一Java会话；客户端契约与真实同账号联调通过。','真机安装、进程恢复、完整会话时效与异常状态验收待完成。','E13、E16'),
'FR-M1-03':('2026普通类档案、成绩选科、分段定位及版本保存已接入Web和Android；双会话可读同一档案，旧版本409。','多类别成绩、完整位次冲突交互及真机表单验收待完成。','E12、E13'),
'FR-M1-04':('直接专业优先，相关专业和邻近省份可选扩展；计算机与京津冀真实数据生成已验证。','所有偏好字段持久化、重置及Android全字段对齐仍待完成。','E12、E16'),
'FR-M2-01':('按2026年974个院校代码分组，15274个普通本科招生选项可查询，Web与Android共用接口。','完整发布版本筛选、全部类别条件及跨浏览器验收待完善。','E12、E13'),
'FR-M2-02':('2026计划15274项、115937个名额已接入；显示学费、学制、选科和历史。974所院校均有照片及官网；2026投档独立展示。','章程、院系与院校概况全覆盖，以及完整附加报考条件尚待补齐。','E12、E13、E14'),
'FR-M4-01':('2026物理和历史分段已用于真实生成；Android保留顶分合并段及同分位次区间。','完整档案冲突交互、艺术体育等路径验收待完成。','E12、E13'),
'FR-M4-02':('真实2026计划、选科与预算过滤后匹配2023—2025历史；物理和历史两科各生成112个不重复选项。','体检、语种及其他附加资格规则未覆盖完整；特殊资格项当前排除自动生成。','E12、E16'),
'FR-M4-04':('生成保存参与年份、位次基准、层级与理由；2026投档结果不参与2026推荐计算。','计划变化解释、完整资格证据、参数版本和Excel数值一致性待补。','E12、E16'),
'FR-M4-05':('相关专业、邻近地区真实候选匹配通过；DeepSeek在合格ID内辅助排序，已有一次APPLIED留存记录。','偏好全量重置、AI排序稳定重现和参数版本化待完善。','E12、E16'),
'FR-M5-01':('个人方案创建、命名、读取、编辑及按归属/版本删除均有接口证据；Android含删除确认。','复制、归档等完整生命周期与真机验收待完成。','E12、E13'),
'FR-M5-02':('2026生成方案可排序、移除并保存；内容/位置锁有后端规则和Android请求字段。','完整锁定UI、重生成继承锁定与其他志愿结构待完成。','E12、E13、E16'),
'FR-M5-04':('Android实际ApiClient与第二HTTP会话共享Java/MySQL数据；档案和方案409冲突、重载、删除可见性均通过。','真机弱网、离线恢复、差异比较和另存副本待验收。','E13'),
'FR-M5-05':('Web和Android JSON快照保留完整字段；真实方案编辑保存导出已通过，历史快照保留。','Excel导出、差异刷新及真机系统文件选择器待完成。','E12、E13'),
'FR-M5-06':('当年实际计划已到位；两科类真实112项生成、修改、导出和删除通过；AI可辅助排序，候选不足保留缺位。','先预览后确认、锁定项继承重生成、更多资格规则及多批次仍待完善。','E12、E13、E16'),
'FR-M6-01':('新表23646条明确关联历史已接入曲线；2026投档分单独显示同分位次区间，Web和Android不伪造精确名次。','计划数趋势、复杂更名合并及跨制度比较仍待完善。','E12、E13'),
'FR-M7-02':('当前974院校均配学校官网链接和校园主图，934校有同校备用图；Android使用共享图片索引。','院系官网目录、更多导航分类及维护流程待完成。','E13、E14'),
'FR-M7-04':('服务端DeepSeek接口及Android入口已连接；真实排序有一次APPLIED，模型输出白名单有单元测试。','配额、熔断、超时与上游异常专项测试及完整降级规则待验收。','E12、E13、E16'),
'FR-M8-01':('桌面新增6份内容146923条已入库；累计100解析批次985530条，哈希去重及原始来源保留。','Web上传、字段映射和人工纠错闭环待补。','E12、E15'),
'FR-M8-02':('前导零、多层表头、内容年份和生源地过滤已验证；15274计划及23646历史逐条核对通过。','复杂校区、更名和冲突的人工处理及审核界面待完善。','E12、E15'),
'FR-M10-01':('普通本科已具备2026计划与分段并可真实生成；其他类别批次资料保留在后台，与普通候选隔离。','艺术、体育、专科、提前批及征集的独立规则和完整适用矩阵未完成。','E12'),
'FR-M11-01':('推荐仅使用2026计划与2026成绩定位，历史仅2023—2025；2026投档只作事后展示，不进入当年推荐。','精确发布时间、修订时点和跨版本时间证据尚未齐全。','E12、E13、E16'),
'NFR-S01':('服务端归属、CSRF和会话鉴权保留；Android令牌轮换、退出401及409不重试已有证据。','新增管理写接口、跨账号缓存隔离及全量权限回归待完成。','E13、E16'),
'NFR-S03':('密钥仅后端加载；真实辅助排序只发送候选及偏好，不发送账号姓名分数位次；Android不持有模型密钥。','源码、所有发布包与日志的完整密钥扫描及最小化专项仍待验收。','E12、E13'),
'NFR-C01':('Web与Android实际接口共享版本；档案和方案旧版本409，明确CSRF拒绝仅重试一次，导出与删除可见性通过。','真机断网超时、偏好冲突策略、收藏幂等及更广并发场景待完成。','E13'),
'NFR-T01':('React、传统SSM、MySQL/Flyway及Kotlin/Compose工程可构建；Android0.1.2 Debug包与Lint通过。','Redis、干净机器独立构建、正式签名和生产部署待验收。','E13、E16'),
'NFR-U01':('Web桌面核心流程有现场记录；Android最低API26、目标35，Robolectric API34语义检查18测试中的7项通过。','真实Android设备与系统版本矩阵、浏览器双主版本、动画和字体缩放仍未验收。','E13、E14'),
'NFR-I01':('账号退出会话失效；Android公共图片索引请求不带Cookie/Authorization，私有会话加密保存。','注销与双端私有缓存完整清理、进程恢复和最小化专项待验收。','E13'),
'DR-01':('2026计划、2024/2025历史和2026投档各按内容年份及类型处理；辽宁生源筛选不排除外省高校。','全类别招生类型、特殊路径和跨制度比较规则待完善。','E12、E15'),
'DR-02':('顶分段、投档同分段保留区间；缺投档或分段不填零、不编造精确位次；Web和Android相关断言通过。','多类别通用缺失状态和完整交互验收待完成。','E12、E13、E16'),
'DR-04':('新表明确关联23646条历史；其他来源按校码/专业码/科类/专业全名匹配，冲突不自动拼接。','复杂更名合并、校区和合作办学映射审核流程待完善。','E12'),
'DR-05':('当年15274计划已接入，真实生成不用旧计划或投档冒充；选科、预算等已检查，特殊资格未齐项排除生成。','完整体检、语种及附加资格规则发布后继续联验。','E12、E16'),
'UI-01':('Web与Android注册登录和退出已接线；Android空凭据及注册切换语义通过。','改密、找回、注销及真机会话恢复待验收。','E13'),
'UI-02':('Web成绩曲线和输入联动保留；Android档案与区间定位已接后端。','完整偏好字段、字体缩放和真机输入交互待完成。','E13'),
'UI-03':('先学校后专业，2026统一目录974校，照片与官网覆盖974校；Android共享公共图片索引。','正式发布链路、更多类别筛选及Android真实图片渲染待验收。','E12、E13、E14'),
'UI-04':('专业页显示当年计划、历史曲线及2026投档区间；Android历史节点与投档切换语义通过。','收藏对比、完整附加条件及真机视觉验收待完成。','E12、E13'),
'UI-05':('2026真实112项规则生成已通过，支持相关专业/周边地区与AI排序。','草案预览、完整资格解释和参数版本展示待完善。','E12、E13'),
'UI-06':('Web和Android方案列表、排序移除、保存冲突与删除已接后端；Android删除需确认。','完整锁定按钮、预览确认、层级编辑与真机操作待完善。','E12、E13'),
'UI-07':('双端可获取JSON冻结快照，Android导出字段保留测试通过。','Excel、版本差异刷新及Android系统文件保存待验收。','E13'),
'UI-08':('Web与Android有AI顾问入口，974院校学校官网链接已补齐。','政策RAG、引用核验和院系导航仍待完成。','E13、E14')}
for rid,(state,pending,ev) in updates.items():
    r=by[rid];head=r[4].split('现状：',1)[0]
    tail='界面/实现' if rid.startswith('UI') else '实现'
    oldimpl=re.search(r'(?:界面/实现|实现)：([^；\n]+)',r[4]); impl=oldimpl.group(1) if oldimpl else '沿用原工程实现'
    r[4]=head+'现状：'+state+'\n待完成：'+pending+'\n'+tail+'：'+impl+'；验证：'+ev+'。'
    if rid.startswith('UI') or rid in ['FR-M1-01','FR-M1-03','FR-M5-01','FR-M5-02','FR-M5-04','FR-M5-05','FR-M6-01']:
        names=r[8].split('、')
        if '隋铠良' not in names:names.insert(-1,'隋铠良')
        r[8]='、'.join(names)

gaps=old['gaps']
for gap in gaps:
    if gap[0]=='GAP-01':gap[2]='原生Android0.1.2与Java联调及18项测试通过；真机安装、弱网、系统导出和进程恢复未执行。'
    if gap[0]=='BLOCK-01':gap[2]='2026普通本科15274选项已接入，两科各112项真实生成、编辑导出删除通过。附加资格与预览仍归GAP-05/06。';gap[3]='已关闭'
    if gap[0]=='GAP-04':gap[2]='974院校学校官网与照片已齐；院系目录、公告维护与发布流程尚未完成。'
    if gap[0]=='GAP-11':gap[2]='真实DeepSeek辅助排序已有一次APPLIED；配额、熔断、上游异常和政策问答内容未完成专项验收。'
    if gap[0]=='GAP-23':gap[2]='Android Debug包与Lint通过；正式签名、生产HTTPS、完整安全和隐私专项尚未完成。'
    if gap[0]=='GAP-24':gap[2]='Web桌面既有复测，Android18项中7项为JVM语义测试；多浏览器、读屏与真机渲染未验收。'
    if gap[0]=='BUG-01':gap[2]+=' 本轮未复验该截图位置，仍待关闭。'

traces=[]
for r in rows:
    related=[c for c in cases if r[0] in c['refs']]
    ok='、'.join(c['id'] for c in related if c['status']=='OK') or '—'
    pending='、'.join(c['id'] for c in related if c['status']!='OK') or '—'
    m=re.search(r'待完成：(.*?)(?:\n|界面/实现：|实现：|验证：|$)',r[4]); note=m.group(1).strip() if m else '按需求定义书继续完成整项验收。'
    traces.append([r[0],r[3],ok,pending,'部分验证' if ok!='—' else '未验证',note])

clean=[]
for typ,p in [('rtm',ROOT/'outputs/gaokao-rtm-20261109/阳光高考志愿智能填报系统_需求跟踪矩阵_2026-11-09.xlsx'),('test',ROOT/'outputs/gaokao-test-report-20261109/阳光高考志愿智能填报系统_测试成绩书_2026-11-09.xlsx')]:
    w=openpyxl.load_workbook(p)
    for s in w:
        for row in s:
            for c in row:
                if isinstance(c.value,str) and 'codex' in c.value.lower():
                    clean.append([typ,s.title,c.coordinate,re.sub('codex','',c.value,flags=re.I)])

assert len(rows)==90 and len({r[0] for r in rows})==90
assert all(r in by for c in cases for r in c['refs'])
data=dict(date='2026-11-10',cases=cases,rows=rows,traces=traces,gaps=gaps,clean=clean,counts=dict(Counter(c['status'] for c in cases)),changedRequirements=len(updates),members=matrix['members'])
photo=Image.open(E/'campus-media-20261110.png');data['photo']={'width':photo.width,'height':photo.height,'mime':Image.MIME[photo.format]}
(B/'update-data.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
manifest=[{'file':str(p.relative_to(E)).replace('\\','/'),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in E.rglob('*') if p.is_file() and p.suffix in ['.json','.xml','.png','.log','.txt']]
(E/'manifest-20261110.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps({'cases':len(cases),'counts':data['counts'],'requirements':len(rows),'updatedRequirements':len(updates),'androidTests':android_count},ensure_ascii=False))
