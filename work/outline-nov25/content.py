# 每个接口依次列出函数名、实现文件、入口、输入、输出、行为、边界。
modules = [
    (
        "账号与报考档案", "M1",
        "考生先建立会话并登录，再按报考年度读取档案。首次保存提交版本 0，后续修改携带刚读到的版本。服务端从会话取得考生身份，在同一事务写入一版档案、成绩和审计记录。档案保存专业偏好与预算，意向地区在生成方案时填写。改密、找回和账户注销属于后续设计。",
        ["考生登录或编辑档案", "Endpoints", "Users / Profiles", "Store 与 MySQL"],
        [("Endpoints", "login() / saveProfile()"), ("Users", "login() / id()"), ("Profiles", "get() / save()")],
        [
            ("session", "Endpoints.java", "GET /auth/session", "会话 Cookie（如有）", "user、csrfToken", "初始化会话并取得写请求所需令牌。", "访客的 user 为 null。"),
            ("register / login", "Endpoints.java", "POST /auth/register 或 /auth/login", "username、password", "user、csrfToken", "注册考生账号或验证凭据。成功后更新会话标识和令牌。", "重名 409，凭据错误 401，尝试过频 429。"),
            ("profile / saveProfile", "Endpoints.java", "GET 或 PUT /me/profile", "读传 year。写传 year、version、displayName、first、seconds、rankSource 等。", "年度档案，含保存后的版本号", "按用户和年度读取最新版。保存前校验首选科目及两门不同的再选科目。", "未建档读取返回 null。旧版本返回 409 PROFILE_CONFLICT。"),
            ("logout", "Endpoints.java", "POST /auth/logout", "已登录会话、CSRF 令牌", "loggedOut", "记录退出并使服务端会话失效。", "会话失效后，再读本人资源须重新登录。"),
        ],
    ),
    (
        "院校与招生查询", "M2",
        "考生可用校名、院校代码或专业名检索，选择科类后按学校分页。进入学校后再选专业，核对招生计划、选科、学费、历年录取与本年投档。探索页返回实际资料年度，供考生确认是否适用于当前草案。收藏、多校对比与政策公告是需求书中的扩展功能。",
        ["按学校或专业检索", "PlanningEndpoints", "PlanningData", "计划、录取与投档记录"],
        [("PlanningData", "explore() / exploreOptions()"), ("JdbcTemplate", "queryForList() / queryForObject()"), ("ObjectMapper", "readValue()")],
        [
            ("explore", "PlanningEndpoints.java", "GET /explore/schools", "q、subject、page", "items、total、page、size、referenceYear", "按院校代码归并招生选项，每页最多九所院校。", "年度取库中不晚于 2026 的最近可查询年度。"),
            ("exploreOptions", "PlanningEndpoints.java", "GET /explore/schools/{code}/options", "路径 code，可选 subject", "items，含专业、年度、计划与历史记录", "以字符型院校代码查专业，匹配到本年投档时另附投档记录。", "无符合条件的选项时返回空列表。"),
        ],
    ),
    (
        "年度路径与资格", "M3、M10、M11",
        "生成前先确认报考年度、科类及成绩分段覆盖，再按本科批、有招生名额、计划类别、选科等条件筛选。设置预算时，学费须有可比较的数值且在上限以内。当前支持 2026 年辽宁普通本科。艺术、体育、提前批和征集需各自的资格、计分方式、志愿单元与填报窗口。历史回放还需按推荐时点筛选当时已公开的资料。",
        ["选择年度与科类", "PlanningEndpoints", "Generator", "PlanningData"],
        [("PlanningEndpoints", "availability() / generate()"), ("PlanningData", "availability()"), ("Generator", "generate()")],
        [
            ("availability", "PlanningEndpoints.java", "GET /planning/availability", "year、subject", "planOptions、scoreSegments、canGenerate 等", "按年度和科类统计本科招生选项及分段记录。", "canGenerate 表示两类资料均有记录，个人资格仍需逐项校验。"),
            ("subjects", "Generator.java", "服务内部方法", "选科要求、首选科目、再选科目列表", "boolean", "逐项判断招生选项的科目要求，供生成器筛选候选。", "专项资格、体检及政策举证须另行核对。"),
        ],
    ),
    (
        "分数匹配与风险分析", "M4、M6",
        "输入文化成绩后，按年度、科类定位同分位次区间。本人提供的位次须在区间内，缺少个人位次时以区间末位计算。已公布的本年投档分可用于事后分析，采用对应区间的前沿作基准。若无本年有效区间，取前三年可用最低位次的中位数。考生可在方案中查看每项的参照来源和冲稳保解释。",
        ["成绩与选科档案", "Generator", "计算位次参照和分层", "生成带依据的候选项"],
        [("Generator", "generate() / band()"), ("AdmissionReference", "choose() / snapshot()"), ("PlanComposer", "order() / select()")],
        [
            ("scores", "PlanningEndpoints.java", "GET /scores/distribution", "year、subject", "items、year、subject", "返回每段分数范围、人数及两个位次端点。", "无记录返回空列表。年度或科类越界返回 422。"),
            ("choose", "AdmissionReference.java", "服务内部方法", "目标年度、历年录取行、本年投档记录", "参照类型、年度、基准及说明，或 null", "优先取本年有效投档区间，否则计算历史最低位次中位数。", "两类参照均缺失时跳过该项。冲稳保为规则分层。"),
        ],
    ),
    (
        "志愿方案与双端同步", "M5",
        "考生可建空草案手工编排，也可按策略生成。默认要求填满 112 项，只有关闭填满选项才允许返回较短草案。双端共用方案版本，编辑时可以锁定内容或位置。沙盘以当前已保存版本为基准，按地域优先或专业优先试算，比较新增、退出、换位和原位保留项。确认后另存为独立方案，原方案保留。",
        ["Web / Android 编辑器", "方案及沙盘接口", "Plans / PlanSandbox", "方案、条目与冻结快照"],
        [("SandboxEndpoints", "preview() / save()"), ("PlanSandbox", "preview() / save()"), ("Users", "id()")],
        [
            ("create", "Endpoints.java", "POST /me/plans", "name、year、subject", "新方案及初始版本", "创建本人的普通本科空方案，同时冻结首版。", "名称、年度或科类无效返回 422。"),
            ("planList / plan", "Endpoints.java", "GET /me/plans 或 /me/plans/{id}", "已登录会话，详情另传 id", "本人方案列表或含条目的详情", "列表载入可用方案，详情含当前版本和条目顺序。", "他人、已删除或不存在的方案详情返回 404。"),
            ("save", "Endpoints.java", "PUT /me/plans/{id}", "version、name、items（id 及两类锁）", "方案、递增版本及当前条目", "核对归属、路径、重复和锁，按传入顺序写条目并冻结快照。", "移除锁定项须先解锁保存。版本冲突返回 409。"),
            ("delete", "Endpoints.java", "DELETE /me/plans/{id}?version={v}", "id、当前版本号 version", "deleted、id", "按归属和版本将方案标记为已删除，并写入审计。", "版本过期返回 409，删除后常规读取返回 404。"),
            ("generate", "PlanningEndpoints.java", "POST /me/plans/generate", "count=112、strategy、year、偏好，可选查询参数 progressId", "已保存的生成方案", "从有效候选中分层、排序并保存。有进度标识时可查询六个阶段。", "要求填满且合格项不足时返回 422，可调整预算或关闭填满。"),
            ("versions / planVersion", "Endpoints.java", "GET /me/plans/{id}/versions 或其 /{version}", "id、page、size 或指定版本号", "历史列表或指定版本快照", "分页读取版本目录，查看保存时的方案与档案。", "未找到指定快照返回 404。"),
            ("export", "Endpoints.java", "GET /me/plans/{id}/export", "id，可选 version", "JSON 附件", "导出指定版本，省略版本号时导出最新保存版。", "版本须为正整数。附件为个人志愿草案。"),
            ("preview", "SandboxEndpoints.java", "POST /me/plans/{id}/sandbox/preview", "sourceVersion、priority、preferences", "token、expiresAt、items、profileBasis 等", "从已保存版本取档案，缺档时取本年当前档案，保留可兼容的锁定项。", "来源已更新返回 409，锁定项与试算条件冲突返回 422。"),
            ("save（沙盘）", "SandboxEndpoints.java", "POST /me/plans/{id}/sandbox/save", "token、name", "独立的新方案", "核对令牌、归属和来源版本。有效期内重用同一令牌可取回已存副本。", "令牌最长有效 15 分钟。过期或依赖的当前档案发生变更返回 409。"),
        ],
    ),
    (
        "智能问答与官网导航", "M7",
        "考生在顾问页提交问题和近期对话，由 Java 服务转交 DeepSeek。学校官网及已收录的院系、招生章程入口从资料目录展示。聊天仅返回答复。生成器的可选 AI 辅助是另一条调用链，模型建议须对应合格候选。面向政策的逐条引文验证及检索证据链属于目标设计。",
        ["顾问页提交问题", "PlanningEndpoints", "Assistant", "DeepSeek 对话接口"],
        [("PlanningEndpoints", "chat() / assistantStatus()"), ("Users", "id()"), ("Assistant", "answer() / status()")],
        [
            ("assistantStatus", "PlanningEndpoints.java", "GET /assistant/status", "无业务参数", "configured、provider、model", "告知客户端模型是否已配置及服务商名称。", "响应不含密钥。"),
            ("chat", "PlanningEndpoints.java", "POST /assistant/chat", "message、可选 history", "answer、provider、model", "按登录用户计量，每分钟最多六次。单问最多 1500 字，上下文最多八条。", "过频 429，服务不可用 503，上游超时 504。"),
        ],
    ),
    (
        "导入与数据版本", "M8",
        "操作人员在本机指定标准导入目录。导入器按清单登记文件哈希与路径，按来源及解析器版本识别批次，保存工作表、行号、原值与问题码。管理员在 Web 后台复核批次及暂存行。人工审批、发布活动版本、回滚及政策参数维护列入完整设计。",
        ["本地导入命令", "Main / Importer", "来源、批次、暂存行", "管理员复核"],
        [("Endpoints", "imports() / staged()"), ("Users", "admin()"), ("Store", "imports() / staged()")],
        [
            ("run", "Importer.java", "本机命令 --import <目录>", "manifest.json、coverage.json、rows.jsonl", "来源、导入批次、暂存行及报告", "登记来源和解析器版本。重复导入跳过已完成批次，分批提交暂存行。", "导入命令完成后，发布状态由独立流程管理。"),
            ("imports / staged", "Endpoints.java", "GET /admin/imports 或 /admin/imports/{id}/rows", "管理员会话。查行另传 id、page、size。", "批次报告或分页暂存行", "查看解析报告，按工作表、源行号、问题码回查输入。", "普通考生访问返回 403，非法分页返回 422。"),
        ],
    ),
    (
        "运行监测与审计", "M9",
        "运维人员通过健康端点检查服务能否查询数据库。管理员登录后可查看概况和最近的操作记录。API 请求携带响应头 X-Request-ID，便于定位错误。保存方案等业务操作记录操作者、动作、对象及关联标识。告警、缓存失效联动与备份恢复演练列入目标运维设计。",
        ["运维检查或后台查询", "Endpoints", "Store", "运行统计与审计表"],
        [("Endpoints", "health() / audit()"), ("Users", "admin()"), ("Store", "stats() / audits()")],
        [
            ("health", "Endpoints.java", "GET /health", "无业务参数", "status、scope、backend、database", "先查询数据库统计，成功后返回 UP 和组件标识。", "数据库资源不可用时可返回 503 DATA_UNAVAILABLE。"),
            ("audit", "Endpoints.java", "GET /admin/audit", "管理员会话", "id、action、entityType、entityId、createdAt", "按记录编号倒序返回最近一百条操作摘要。", "未登录返回 401，普通考生返回 403。"),
        ],
    ),
]

components = {
    "账号与报考档案": [
        ("frontend/src/main.jsx", "登录、退出和档案表单共用一个会话，保存后更新页面上的档案版本。"),
        ("cn.liaoning.gaokao.web.Endpoints", "接收账户与档案请求，从当前会话取得用户编号。"),
        ("cn.liaoning.gaokao.service.Users", "校验凭据和角色，控制登录频率，登录成功后更换会话标识。"),
        ("cn.liaoning.gaokao.service.Profiles", "按用户和年度读取档案，在事务内核对版本，写入成绩与档案。"),
    ],
    "院校与招生查询": [
        ("frontend/src/Schools.jsx", "按学校检索及分页，显示校内专业、计划人数、选科与学费。"),
        ("cn.liaoning.gaokao.web.PlanningEndpoints", "接收检索关键词、科类、页码与院校代码。"),
        ("cn.liaoning.gaokao.service.PlanningData", "汇总院校，按资料年度取专业计划，关联历年录取及当年投档。"),
        ("frontend/src/RankTrend.jsx", "在专业详情中展示历年录取位次与当年投档分对应区间。"),
    ],
    "年度路径与资格": [
        ("frontend/src/Planner.jsx", "展示生成条件和当前资料可用情况，由考生发起生成。"),
        ("cn.liaoning.gaokao.web.PlanningEndpoints", "提供年度资料检查与本人生成入口。"),
        ("cn.liaoning.gaokao.service.PlanningData", "按指定年度和物理类、历史类统计计划与一分一段记录。"),
        ("cn.liaoning.gaokao.service.Generator", "校验目标年度、档案与成绩覆盖，筛选科目、计划类别、名额和学费。"),
    ],
    "分数匹配与风险分析": [
        ("frontend/src/ScoreDistribution.jsx", "绘制成绩分布，展示选中分段的同分人数和位次区间。"),
        ("cn.liaoning.gaokao.service.Generator", "检查个人位次与分段是否相容，并按个人位次与参照基准的比值分层。"),
        ("cn.liaoning.gaokao.service.AdmissionReference", "选择本年投档区间或历史中位数，保留基准值及来源说明。"),
        ("cn.liaoning.gaokao.service.PlanComposer", "在各风险层内排序，按策略配额选取，缺项时从其他层补足。"),
    ],
    "志愿方案与双端同步": [
        ("frontend/src/PlanSandbox.jsx", "读已保存版本，提交试算，按新增、退出、换位和原位保留显示差异。"),
        ("cn.liaoning.gaokao.android（PlanSandbox.kt）", "在 Android 提供试算对照、调整条件及另存入口。"),
        ("cn.liaoning.gaokao.service.Plans", "校验条目、锁及版本，保存有序条目和冻结快照，支持版本化删除。"),
        ("cn.liaoning.gaokao.service.PlanSandbox", "缓存试算，核对用户、源版本和档案，复用生成器另存新方案。"),
    ],
    "智能问答与官网导航": [
        ("frontend/src/AssistantView.jsx", "显示模型状态，提交问题和近期对话，呈现答复或错误。"),
        ("cn.liaoning.gaokao.web.PlanningEndpoints", "提供模型配置状态和登录用户的问答接口。"),
        ("cn.liaoning.gaokao.service.Assistant", "校验消息和额度，设置调用时限，将上游故障映射为业务错误。"),
        ("frontend/src/CampusPhoto.jsx", "从已收录的校园资料提取学校官网入口，供考生跳转核实。"),
    ],
    "导入与数据版本": [
        ("cn.liaoning.gaokao.Main", "识别本机导入命令，将资料目录传入导入服务。"),
        ("cn.liaoning.gaokao.service.Importer", "登记来源和批次，分批写入原始行，统计行数、问题数和解析状态。"),
        ("cn.liaoning.gaokao.web.Endpoints", "对资料目录、批次报告和暂存行查询实施管理员权限检查。"),
        ("cn.liaoning.gaokao.mapper.Store", "读取批次报告、来源清单及带原始行号的暂存记录。"),
    ],
    "运行监测与审计": [
        ("cn.liaoning.gaokao.web.SecurityFilter", "为 API 请求分配请求号，校验写请求来源及会话令牌。"),
        ("cn.liaoning.gaokao.web.Endpoints", "提供健康、后台概况和审计查询入口。"),
        ("cn.liaoning.gaokao.service.Users", "管理员接口先验证活动登录会话，再验证 ADMIN 角色。"),
        ("cn.liaoning.gaokao.mapper.Store", "提供运行统计查询，写入关键操作，按编号倒序提取审计摘要。"),
    ],
}
