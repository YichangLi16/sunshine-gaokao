from pathlib import Path
import json,re
from collections import Counter
base=Path(__file__).parent
srs=json.loads((base/'requirements.json').read_text(encoding='utf-8'))
tables=srs['tables']
# Status is against the whole SRS item, not merely an implemented button.
# id | current | outstanding | implementation | verification | COD | UT
raw='''
FR-M1-01|Web注册、登录、退出、会话及失败限流已实现|Android同账号实机验收后置|Users / SecurityFilter / Auth|E1、E7|△|△
FR-M1-02|角色与资源归属在服务端校验，考生不能读取他人档案、方案或导出|补齐新增后台写接口及Android端的全量越权回归|Users / Plans / Profiles|E1|○|△
FR-M1-03|2026普通类档案、成绩、选科、位次来源及版本保存已实现|多类别档案、年度满分配置及档案内位次冲突完整提示待补|Profiles / ScoreDistribution|E1、E4、E7|△|△
FR-M1-04|专业、地域、学费筛选及相关专业、周边地区扩展开关已实现|地域等全部偏好持久化、跨端一致性待补|Preferences / Planner / Profiles|E3、E7|△|△
FR-M1-05|未发现改密、找回和注销业务入口|完成凭证、限流、旧会话失效与注销清理闭环|Users / Endpoints 核查|E10（未发现实现）|×|×
FR-M2-01|院校分组、关键字、科类、分页及统一浏览已实现|当前使用参考资料版本，正式发布过滤链路待补|PlanningData / Schools|E1、E2、E4|△|△
FR-M2-02|学校详情展示专业计划、选科、学费和历史信息|完整2026计划缺失；章程、院系与概况覆盖待补|Schools / PlanningData|E2、E4|△|△
FR-M2-03|未发现成熟Web的收藏持久化与多项对比功能|实现去重、用户隔离及同口径对比|Schools / Endpoints 核查|E10（未发现实现）|×|×
FR-M2-04|资料已保存来源链接，后台可查原始片段|考生政策公告、适用年筛选、置顶过期管理待实现|Importer / Admin|E6、E9|△|△
FR-M3-01|2026目标年度与计划可用性检查已接入|完整年度规则定位、不可变规则版本及多路径配置待补|Generator / PlanningData|E4、E7|△|△
FR-M3-02|首选与再选、和/或、政治别名及缺失要求拒绝有实现|通用选科表达式、三态资格及全文证据待完善|Generator.subjects|E7|△|△
FR-M3-03|普通本科112项上限、重复项及年度科类路径检查已实现|数量仍为代码常量；控制线和其他批次层级规则待补|Generator / Plans|E4、E7|△|△
FR-M3-04|推荐理由包含选科判断与附加条件提示|逐条件证据、未知资格及体检语种人工复核展示待补|Generator / Planner|E2、E10|△|△
FR-M4-01|2026物理历史一分一段已导入，保留同分区间与顶分段；冲突阻止生成|补齐档案页冲突交互及完整路径验收|PlanningData / ScoreDistribution|E4、E5、E7、E8|△|△
FR-M4-02|当年计划、选科、预算过滤后匹配前三年可比记录|2026完整计划缺失，无法进行真实当年候选集合验收|Generator / option_history|E4、E7|△|△
FR-M4-03|历史位次中位数与冲稳保阈值已编码，边界有单元测试|阈值评审、区间跨档处理及多模型分层待补|Generator.band / PlanningTest|E7|△|△
FR-M4-04|保存所用年份、基准、层级理由和生成依据|计划变化、资格证据、版本全链及Excel数值一致待补|Generator / Plans / RankTrend|E2、E7|△|△
FR-M4-05|直接偏好优先、相关专业与周边扩展；AI仅重排合格ID|偏好重置全量验收；AI重排可复现策略及参数版本待完善|Preferences / HybridRanker|E3、E7|△|△
FR-M5-01|新建、列表、读取、改名、删除及版本归属校验已实现|复制、归档、校验通过与需复核状态转换待补|Plans / MyPlans|E1、E3、E4|△|△
FR-M5-02|条目添加、删除、上下排序与服务端锁定约束已实现|锁定UI、父子专业层级与双端操作验收后续完成|Plans.enforceLocks / MyPlans|E1、E7|△|△
FR-M5-03|年度科类、重复、容量校验及冲稳保数量展示已实现|完整资格、集中度、证据过旧和问题清单导出待补|Plans / Generator / MyPlans|E1、E2、E7|△|△
FR-M5-04|MySQL事务、乐观版本冲突与重新加载已实现|差异对比、另存副本及Android弱网同步未完成|Plans / Profiles / main.jsx|E1、E4|△|△
FR-M5-05|保存不可变方案快照；JSON导出保留原档案与排序|Excel导出、版本差异、主动刷新及严重撤回约束待补|Plans.freeze / export|E1、E2|△|△
FR-M5-06|规则模型生成112位置，候选不足留缺口；可选DeepSeek偏好排序|2026完整计划缺失；先预览再确认及继承锁定项重生成待补|Generator / HybridRanker / Planner|E4、E7；E2为旧版记录|△|△
FR-M6-01|具体学校专业集中显示历年位次曲线与明细，缺年不补0|计划数趋势、复杂更名和跨制度映射证据待补|RankTrend / PlanningData|E2、E3、E4|△|△
FR-M6-02|历史可用年份、中位数用于规则，详情保留缺失值|有效年数、极差、计划变化与正式波动指标展示待实现|PlanningData / Generator|E2、E10|△|△
FR-M6-03|人工编辑后冲稳保数量重算，保留原生成记录|院校专业集中度、未知资格诊断与替换建议待补|Plans.get / MyPlans|E2|△|△
FR-M7-01|DeepSeek后端问答代理与对话界面已接通|未接RAG及本地政策检索；证据问答尚未完成|Assistant / AssistantView|E2、E10|△|△
FR-M7-02|学校卡片有学校官网入口及部分院系素材映射|机构关系审核、同名仿冒与失效链接核验待补|Schools / campus-images / faculty-media|E10、E11|△|△
FR-M7-03|尚无网页获取与引用核验链路|建立证据片段定位、网页隔离、重定向及私网防护|Assistant 核查|E10（未发现实现）|×|×
FR-M7-04|鉴权、输入限制、频次限制、超时错误和规则排序降级已实现|预算配额、熔断及故障注入待补；聊天45秒、排序35秒与15秒建议有偏差|Assistant / HybridRanker|E2、E7、E10|△|△
FR-M8-01|本地扫描、哈希去重、暂存解析、批次和原始行预览已实现|Web上传、字段映射交互及错误修正闭环待补|prepare_data / supplement_data / Importer / Admin|E6、E8、E9|△|△
FR-M8-02|前导零、多行表头、重复来源与部分实体历史匹配已处理|复杂校区、更名与冲突人工处理界面待补|PlanningData / YearCatalog / Importer|E1、E8、E9|△|△
FR-M8-03|已有data_version与参考库分区基础|未完成管理员原子发布、活动指针切换及回滚|ReferenceCatalog / data_version|E1、E10|△|×
FR-M8-04|当前推荐规则有代码版本标识|规则草稿、校验、发布、停用与参数管理界面未实现|Generator.RULE|E10|△|×
FR-M8-05|原始来源、官网URL和资料所有者确认状态已保存|院系官网目录审核、公告维护与历史版本待补|source_record / Importer / Admin|E6、E9|△|△
FR-M9-01|登录和私有请求会检查ACTIVE账号状态|管理员停用恢复入口、二次确认及失效时限测试待补|Users.require|E1、E10|△|△
FR-M9-02|登录、档案、方案、生成和删除写入审计；有管理查询API|分页筛选UI、发布回滚与规则变更审计待补|Store.audit / admin/audit|E1、E10|△|△
FR-M9-03|提供SSM/MySQL健康接口和基础运行日志|Redis未接入；任务监测、缓存隔离及故障降级未验收|Endpoints.health / Main|E1、E10|△|△
FR-M10-01|2026普通本科计划、分段可用性独立展示|全部类别层次批次轮次适用矩阵待实现|PlanningData.availability|E4、E5|△|△
FR-M10-02|普通文化成绩档案及艺术体育资料暂存已建立|专业统考、校考、资格与加分档案未实现|Profiles / SPECIAL_SCORE_SEGMENT|E5、E9|△|×
FR-M10-03|艺术类文化一分一段已在资料层分类保存|艺术方向综合分、舍入同分与资格模型未编码|资料层已入库，业务模型未实现|E9（资料证据）|×|×
FR-M10-04|体育类文化一分一段已在资料层分类保存|本科专科各自综合分及文化专业门槛未编码|资料层已入库，业务模型未实现|E9（资料证据）|×|×
FR-M10-05|提前批及相关文档已入资料库|面试体检、专项资格与特殊路径校验未实现|资料库，未形成资格服务|E9（资料证据）|×|×
FR-M10-06|普通本科专业加学校平行列表已实现|院校下多专业、专业调剂及其他批次数量层级待实现|Plans / volunteer_item|E1、E10|△|△
FR-M10-07|部分征集资料已入库|独立剩余计划候选、轮次快照与资格方案未实现|资料库，未形成征集业务|E9（资料证据）|×|×
FR-M10-08|页面区分个人保存与官方提交|年度官方窗口配置、服务器时间边界和时间线未实现|main.jsx / Plans.notice|E10|△|×
FR-M10-09|普通类历史位次匹配已实现|艺术体育综合分、方向与模型的可比序列未实现|Generator / PlanningData|E7、E9|△|△
FR-M10-10|未发现跨类别批次轮次兼报规则|建立互斥版本、冲突定位与边界夹具|未发现兼报规则服务|E10（未发现实现）|×|×
FR-M11-01|推荐仅取目标年前历史；目标年结果和旧年计划不进入当年生成|精确到公布时点、未知发布时间和事后更正过滤未完成|Generator / PlanningData|E4、E7|△|△
FR-M11-02|按最新约定仅生成2026方案，学校专业内统一查询历年|历史推荐回放后置；全局年份切换已按用户要求移除|Schools / App / Generator|E4|△|△
FR-M11-03|方案快照保留原档案、生成参数、依据与版本|完整时间证据、映射版本、排除清单与精确重算审计待补|Plans.freeze / generation_json|E1、E2|△|△
'''
assess={}
for line in raw.strip().splitlines():
    a=line.split('|');assert len(a)==7,a
    assess[a[0]]=dict(zip(['current','gap','impl','evidence','cod','ut'],a[1:]))
extras='''
NFR-P01|已有分页查询；无100并发P95报告|开展固定环境混合查询压测|PlanningData / Endpoints|E1为功能测试|△|×
NFR-P02|确定性规则已实现；可选AI同步等待最多35秒|推荐分阶段计时与P95验收；AI异步化或明确分离|Generator / HybridRanker|E7为逻辑测试|△|×
NFR-P03|模型超时与并发限制存在|45/35秒超时不同于15秒建议；待配额熔断与故障压测|Assistant / HybridRanker|E10|△|×
NFR-S01|角色、资源归属、CSRF和会话鉴权已实现|新功能权限回归、Android及缓存隔离后续覆盖|Users / SecurityFilter / Plans|E1、E4|△|△
NFR-S02|密码加盐散列、参数化访问、错误封装与登录限流已实现|本地HTTP；上线HTTPS及完整注入、脚本攻击测试待补|Passwords / Store / Errors|E1、E7|△|△
NFR-S03|密钥由项目外加密配置在服务端载入；排序仅传有限候选字段|完整发布包日志扫描与Android安装包检查尚无证据|start.mjs / HybridRanker|E2、E7、E10|△|△
NFR-S04|未接入政策网页获取与引用流程|协议地址重定向限制、SSRF及提示注入专项测试待建|Assistant 核查|E10|×|×
NFR-A01|MySQL存储账号方案和版本为权威|Redis尚未接入，限流回源与缓存故障注入未验证|Store / DataConfig|E1、E10|△|×
NFR-A02|未见定时备份及隔离恢复验收报告|明确周期与保留期，实做备份恢复与数据核对|部署文档核查|E10（缺少证据）|×|×
NFR-C01|方案和档案乐观版本控制已实现|收藏幂等、偏好冲突策略、Android弱网重试待补|Profiles / Plans|E1、E4|△|△
NFR-M01|服务分层已建立，模型适配独立|规则参数仍部分硬编码；多路径配置及策略扩展待做|service包 / Generator|E7、E10|△|△
NFR-M02|接口分层、错误码与requestId已实现|完善全量契约、导入推荐保存版本链和监控|Api / Errors / docs接口说明|E1、E10|△|△
NFR-D01|来源哈希、批次覆盖及缺失状态已记录|正式发布门槛、人工解决冲突及全路径报告待补|Importer / data-coverage.json|E6、E8、E9|△|△
NFR-D02|规则理由与原生成参数可查，AI不能改资格和层级|正式参数签认、AI重排重现和完整版本冻结待补|Generator / HybridRanker / Plans|E2、E7|△|△
NFR-D03|目标年结果隔离和仅2026生成已验证|真实发布时间、事后修订和历史时点回放未实现|Generator / PlanningData|E4、E7|△|△
NFR-T01|React、传统SSM、MySQL和Flyway已落地|Redis与Android后置；干净机器独立构建待验收|pom.xml / package.json / migrations|E7、E10|△|△
NFR-U01|桌面Web主流程已有页面与历史截图|浏览器最近两主版本矩阵未验收；手机与Android按用户要求后置|frontend/src / docs截图|E11（历史留档）|△|△
NFR-U02|文字风险标签、图表明细、滑块键盘和弹窗语义已有实现|全路径读屏、对比度、键盘与移动字体专项待做|ScoreDistribution / RankTrend / Dialog|E10、E11|△|△
NFR-I01|当前采集普通类必要字段，退出使会话失效|注销及双端本地缓存清理、最小化全量检查待补|Users / main.jsx|E1|△|△
NFR-I02|删除方案采用逻辑删除并保留审计快照|明确保留期、清理任务、账号注销与删除申请流程|Plans.delete / Store|E3、E4|△|△
DR-01|按年度、科类、普通本科批次筛选，投档结果单列|完善招生类型、路径全维度及映射证据|PlanningData / Generator / YearCatalog|E4、E8|△|△
DR-02|数值缺失不补0，界面显示缺项；资料层独立存放|统一六类缺失状态编码与全链展示待完成|PlanningData / RankTrend|E4、E9|△|△
DR-03|分段累计、重复分数、哈希和部分关键键有校验|正式发布前的阻断错误门禁与通用选科解析待补|supplement_data / YearCatalog|E6、E8|△|△
DR-04|同招生代码、专业代码、专业全名匹配；未确认不强行拼接|更名、合并、校区、合作办学映射与审核流程待建|PlanningData / option_history|E2、E9|△|△
DR-05|2026缺计划时拒绝生成，不以选科目录、旧计划或投档结果替代|完整资格规则发布后进行真实候选联验|Generator / YearCatalog|E4、E7|△|△
'''
for line in extras.strip().splitlines():
    a=line.split('|'); assert len(a)==7,a
    assess[a[0]]=dict(zip(['current','gap','impl','evidence','cod','ut'],a[1:]))
ui_notes=[
('Web登录注册入口已有','改密找回注销、Android后置','Auth','E1、E11'),
('普通类档案、成绩分布滑动定位和偏好已有','多类别专业成绩与完整冲突提示待补','图1 / ScoreDistribution','E3、E5、E11'),
('先查学校再选专业，支持查询分页','正式发布链路与2026计划待补','图2 / Schools','E2、E4、E11'),
('专业详情含历年位次曲线和明细','收藏与同口径多项对比待做','图3 / RankTrend','E2、E4、E11'),
('规则匹配与理由代码已有，当前缺计划提示明确','完整资格解释、2026真实方案验收待补','图4 / Planner','E4、E7、E11'),
('方案列表、生成入口、排序、移除、删除和冲突已有','锁定按钮、预览确认、层级编辑及Android后置','图4 / MyPlans','E1、E4、E11'),
('JSON快照下载入口已有','Excel导出、版本差异与主动刷新待做','MyPlans / Plans.export','E1、E2'),
('DeepSeek聊天与学校官网链接已有','证据检索、引用核验与完整导航待做','图5 / AssistantView','E2、E11'),
('管理员可查导入批次、来源及原始行','Web上传、字段映射与错误修正待做','Admin','E6'),
('未发现数据规则发布管理页面','发布审核、版本切换、回滚与边界结果页面待建','Admin 核查','E10'),
('来源目录只读页面已有','账号状态操作、来源审核与公告管理待建','Admin','E6'),
('审计和健康有API','审计筛选、任务及模型配额运行面板待建','Endpoints','E1、E10'),
('固定2026普通类，显示计划与分段缺项','多路径轮次时间线与兼报冲突后续完成','Planner / availability','E4、E5')]
for i,(current,gap,impl,ev) in enumerate(ui_notes,1):
    assess[f'UI-{i:02}']={'current':current,'gap':gap,'impl':impl,'evidence':ev,'cod':'×' if i==10 else '△','ut':'×' if i==10 else '△'}
module_names={r[0]:r[2] for r in tables[5][1:]}
fr_info={dict(t[1:])['需求编号']:dict(t[1:]) for t in tables if len(t)>1 and t[1][0]=='需求编号'}
uc={}
for r in tables[59][1:]:
    for id in r[-1].split():uc.setdefault(id,[]).append(r[0])
owners={'M1':('郑济坤、刘俊锋、方羽林','郑济坤'),'M2':('刘俊锋、郑济坤、李祎畅','刘俊锋'),'M3':('郑济坤、李祎畅、方羽林','郑济坤'),'M4':('郑济坤、刘俊锋、方羽林','郑济坤'),'M5':('郑济坤、刘俊锋、隋铠良、方羽林','郑济坤'),'M6':('刘俊锋、郑济坤、方羽林','刘俊锋'),'M7':('郑济坤、刘俊锋、李祎畅','郑济坤'),'M8':('郑济坤、李祎畅、方羽林','郑济坤'),'M9':('郑济坤、方羽林','郑济坤'),'M10':('郑济坤、李祎畅、刘俊锋、方羽林','郑济坤'),'M11':('郑济坤、李祎畅、方羽林','郑济坤')}
special_tests={'FR-M1-02':'AT-11','FR-M3-03':'AT-01','FR-M4-01':'AT-07','FR-M4-03':'AT-07','FR-M5-02':'AT-14','FR-M5-04':'AT-08','FR-M5-05':'AT-09','FR-M5-06':'AT-14','FR-M7-03':'AT-10','FR-M7-04':'AT-10','FR-M8-03':'AT-09','FR-M9-03':'AT-12','FR-M10-01':'AT-13','FR-M10-03':'AT-02','FR-M10-04':'AT-03','FR-M10-05':'AT-04','FR-M10-06':'AT-04','FR-M10-07':'AT-05','FR-M10-10':'AT-05','FR-M11-01':'AT-06','FR-M11-02':'AT-06'}
ac_by_fr={r[0]:r[5] for r in tables[120][1:]}
rows=[]
for i,r in enumerate(tables[5][1:],1):
    id,mod,mname,name,priority,typ=r; a=assess[id]; info=fr_info[id]
    phase='后续范围' if mod=='M10' and a['cod']=='×' else 'Web当前阶段'
    detail=f"需求：{info['需求描述']}\n现状：{a['current']}。\n待完成：{a['gap']}。\n实现：{a['impl']}；验证：{a['evidence']}。"
    refs='\n'.join(x for x in [ac_by_fr[id],'、'.join(uc.get(id,[])),special_tests.get(id,'')] if x)
    rows.append([id,f'{mod} {mname}',f'{priority}优先级\n{phase}\n'+refs,name,detail,'△' if a['cod']!='×' else '×',a['cod'],a['ut'],*owners[mod]])
nfr_groups={'P':'性能','S':'安全权限','A':'可靠性','C':'一致性','M':'可维护性','D':'数据正确性','T':'技术部署','U':'兼容交互','I':'隐私管理'}
for t in tables[107:113]:
    for id,name,desc,method in t[1:]:
        a=assess[id]; letter=id[4]; owner='刘俊锋' if letter=='U' else '方羽林' if letter in ['P','I'] else '郑济坤'
        people='刘俊锋、隋铠良、方羽林' if letter=='U' else '郑济坤、方羽林、李祎畅'
        at={'P':'AT-12','S':'AT-10、11','A':'AT-12','C':'AT-08','M':'AT-13','D':'AT-06、07、09','T':'AT-12','U':'AT-12、13','I':'AT-11'}[letter]
        detail=f"需求：{desc}\n现状：{a['current']}。\n待完成：{a['gap']}。\n验证：{method}；{a['evidence']}；实现：{a['impl']}。"
        rows.append([id,'非功能要求',f'{nfr_groups[letter]}\n{at}',name,detail,'△' if a['cod']!='×' else '×',a['cod'],a['ut'],people,owner])
dr_names=['上下文与数据粒度','缺失状态透明','质量门禁与关键键','跨年实体映射','年度计划和资格双校验']
for i,p in enumerate([p for p in srs['paragraphs'] if re.match('DR-0[1-5]：',p)],1):
    id=f'DR-{i:02}';a=assess[id]
    rows.append([id,'数据质量要求','SRS 4.4\nAT-06、07、09',dr_names[i-1],f"需求：{p.split('：',1)[1]}\n现状：{a['current']}。\n待完成：{a['gap']}。\n实现：{a['impl']}；验证：{a['evidence']}。",'△',a['cod'],a['ut'],'郑济坤、李祎畅、方羽林','郑济坤'])
for id,name,typ,desc,related in tables[105][1:]:
    a=assess[id]; people='刘俊锋、方羽林' if '管理员' in typ else '刘俊锋、隋铠良、方羽林'
    rows.append([id,'界面与交互',typ+'\nSRS 5.2',name,f"需求：{desc}\n关联：{related}\n现状：{a['current']}。待完成：{a['gap']}。\n界面/实现：{a['impl']}；验证：{a['evidence']}。",'△' if a['cod']!='×' else '×',a['cod'],a['ut'],people,'刘俊锋'])
assert len(rows)==90 and len({r[0] for r in rows})==90
assert all(len(r)==10 for r in rows)
result={'rows':rows,'counts':{key:dict(Counter(r[i] for r in rows)) for key,i in [('PD',5),('COD',6),('UT',7)]},'sourceVersion':'SRS-YGGK-V1.0.0（封面）；附录B末条V0.9.3，版本标识存在差异，待统一','members':tables[116][1:]}
(base/'matrix-data.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'rows':len(rows),'counts':result['counts'],'maxDetail':max(len(r[4]) for r in rows)},ensure_ascii=False))
