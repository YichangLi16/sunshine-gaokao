"""第 4 章。物理表、列、索引和外键均从交付版 SQL 读取。"""

from pathlib import Path
import re


GROUPS = (
    (0, 5, "账号、档案与偏好"),
    (5, 12, "院校、招生与录取"),
    (12, 19, "规则、数据来源与历史映射"),
    (19, 25, "导入发布、推荐与志愿方案"),
    (25, 28, "问答、审计与公告"),
    (28, 41, "关联表与工程支撑表"),
)

PURPOSES = (
    "统一两端登录标识、角色与账号状态。", "记录考生档案各版本及其归属。",
    "逐项记录考试、方向、成绩分量和位次。", "登记档案在指定路径下的资格与证据。",
    "区分筛选偏好与收藏的招生选项。", "保存院校业务标识、官方代码和版本。",
    "保存专业原始名称、代码和版本。", "区分年度、科类、批次及轮次，记录填报窗口。",
    "按路径、院校、专业和版本定位当年选项。", "按选项与轮次记录计划数和征集剩余数。",
    "保留投档或录取口径、原始粒度和来源。", "按年、科类及模型保存分段人数和位次区间。",
    "登记选科、结构、准入和时间规则。", "保存分数公式、满分、舍入和同分规则。",
    "按版本登记可兼报、互斥和条件兼报规则。", "保存推荐窗口、风险分层和整数分配参数。",
    "记录原始证据、发布与获取时点。", "维护院校、院系站点及其核验依据。",
    "给历史院校、专业及选项建立可追溯的映射。", "追踪文件导入、暂存校验与质量报告。",
    "组织发布清单、活动版本和撤回信息。", "冻结推荐时点、输入、结果及所用版本。",
    "保存方案归属、当前版本和预览状态。", "维护父子条目、同层顺序和锁定状态。",
    "组织报考场景、同时采用集合及互斥备选集合。", "记录问答内容摘要及调用计量。",
    "登记操作者、请求标识及关键变更。", "按年度、路径和有效期维护公告。",
    "每行关联档案与一个再选科目。", "每行关联一条偏好与一个地区。",
    "每行关联一条偏好与一个专业关键词。", "记录偏好中明确排除的招生选项。",
    "记录筛选时采用的院校属性。", "为指定院校版本保存历史名与别名。",
    "记录发布包包含的导入批次。", "记录发布包所依据的来源。",
    "记录场景校验所用的兼报规则。", "列出一条问答引用的来源。",
    "登记同一来源原件的存放位置。", "保留原始行、工作表、行号及校验问题。",
    "按方案和保存版本定位冻结快照。",
)


def _names(raw):
    return re.findall(r"`([a-z0-9_]+)`", raw)


def _physical_schema(path, tables):
    sql = path.read_text(encoding="utf-8-sig")
    blocks = re.findall(r"CREATE TABLE `(\w+)` \(\n(.*?)\n\) ENGINE=", sql, re.S)
    if [name for name, _ in blocks] != [table["name"] for table in tables]:
        raise ValueError("设计包建表顺序与数据字典不一致")
    schemas = {}
    for (name, block), table in zip(blocks, tables):
        columns = re.findall(r"^  `(\w+)` (.+?) COMMENT '((?:''|[^'])*)',?$", block, re.M)
        column_specs = {}
        if [c[0] for c in columns] != [c["name"] for c in table["columns"]]:
            raise ValueError(f"{name} 的字段与 SQL 不一致")
        for (key, ddl, comment), field in zip(columns, table["columns"]):
            sql_type = field["type"]
            if not ddl.startswith(sql_type + " "):
                raise ValueError(f"{name}.{key} 的类型与 SQL 不一致")
            column_specs[key] = (ddl[len(sql_type) + 1:], comment.replace("''", "'"))
        pk = _names(re.search(r"PRIMARY KEY \(([^)]+)\)", block)[1])
        indexes = [
            (bool(unique), index_name, _names(cols))
            for unique, index_name, cols in re.findall(
                r"^  (UNIQUE )?KEY `(\w+)` \(([^)]+)\)", block, re.M
            )
        ]
        if (pk != table["pk"] or [c for u, _, c in indexes if u] != table["unique"]
                or [c for u, _, c in indexes if not u] != table["indexes"]):
            raise ValueError(f"{name} 的主键或索引与 SQL 不一致")
        checks = re.findall(r"^  CONSTRAINT `(\w+)` CHECK \((.*)\),?$", block, re.M)
        if [expr for _, expr in checks] != table["checks"]:
            raise ValueError(f"{name} 的 CHECK 与 SQL 不一致")
        schemas[name] = dict(columns=column_specs, indexes=indexes, checks=checks, fks=[])

    matches = re.findall(
        r"ALTER TABLE `(\w+)` ADD CONSTRAINT `(\w+)` FOREIGN KEY \(([^)]+)\) "
        r"REFERENCES `(\w+)` \(([^)]+)\) ON DELETE (\w+) ON UPDATE (\w+);", sql
    )
    for child, constraint, cols, parent, refs, delete, update in matches:
        if (delete, update) != ("RESTRICT", "RESTRICT"):
            raise ValueError("设计包外键动作已变更")
        schemas[child]["fks"].append(dict(name=constraint, cols=_names(cols), table=parent, refs=_names(refs)))
    for table in tables:
        if table["fks"] != schemas[table["name"]]["fks"]:
            raise ValueError(f"{table['name']} 的外键与 SQL 不一致")
    counts = (len(blocks), sum(len(s["columns"]) for s in schemas.values()), len(matches),
              sum(len(s["checks"]) for s in schemas.values()))
    if counts != (41, 487, 110, 72):
        raise ValueError(f"数据库交付基线发生变更 {counts}")
    return schemas


def _key_role(table, column):
    roles = []
    if column in table["pk"]:
        roles.append("PK")
    if any(column in fk["cols"] for fk in table["fks"]):
        roles.append("FK")
    if any(column in uk for uk in table["unique"]):
        roles.append("UK")
    return "/".join(roles) or "—"


def _cardinality(table, fk):
    cols = set(fk["cols"])
    optional = any(c["nullable"] for c in table["columns"] if c["name"] in cols)
    unique = any(set(key) <= cols for key in [table["pk"], *table["unique"]])
    return ("0..1" if optional else "1") + " ∶ " + ("0..1" if unique else "0..N")


def _constraint_text(spec):
    if spec.startswith("GENERATED ALWAYS AS"):
        return "存储生成列"
    parts = []
    parts.append("非空" if spec.startswith("NOT NULL") else "可空")
    if "AUTO_INCREMENT" in spec:
        parts.append("自增")
    if " DEFAULT " in spec:
        parts.append("默认 " + spec.split(" DEFAULT ", 1)[1])
    return "，".join(parts)


def _index_text(index):
    _, name, cols = index
    return name + "（" + "，".join(cols) + "）"


def _plan_er():
    from PIL import Image, ImageDraw, ImageFont

    pic = Image.new("RGB", (1540, 566), "white")
    draw = ImageDraw.Draw(pic)
    fonts = {
        size: ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", size)
        for size in (27, 30, 34)
    }
    ink, line, fill = "#1C2F42", "#405E74", "#EEF3F7"
    lefts = (8, 567, 1126)
    tops = (12, 354)
    width, height = 406, 198

    def entity(col, row, title, name, key1, key2):
        x, y = lefts[col], tops[row]
        draw.rectangle((x, y, x + width, y + height), fill="white", outline=line, width=3)
        draw.rectangle((x + 2, y + 2, x + width - 2, y + 96), fill=fill)
        draw.line((x, y + 97, x + width, y + 97), fill=line, width=2)
        for dy, tx, fs in [(25, title, 34), (69, name, 30), (126, key1, 27), (167, key2, 27)]:
            draw.text((x + width / 2, y + dy), tx, font=fonts[fs], anchor="mm", fill=ink)

    def arrow(start, end, caption, label_pos):
        draw.line((start, end), fill=line, width=4)
        x, y = end
        dx = (x > start[0]) - (x < start[0])
        dy = (y > start[1]) - (y < start[1])
        draw.polygon([(x, y), (x - 18 * dx + 8 * dy, y - 18 * dy - 8 * dx),
                      (x - 18 * dx - 8 * dy, y - 18 * dy + 8 * dx)], fill=line)
        draw.text(label_pos, caption, font=fonts[27], anchor="mm", fill=ink)

    entity(0, 0, "用户账号", "sys_user", "PK  user_id", "UK  login_name")
    entity(1, 0, "志愿方案", "volunteer_plan", "PK  plan_id", "FK  owner_id / path_id")
    entity(2, 0, "方案条目", "plan_item", "PK  item_id", "FK  plan_id / option_id")
    entity(0, 1, "档案版本", "applicant_profile", "PK  profile_id", "FK  user_id")
    entity(1, 1, "招生路径", "admission_path", "PK  path_id", "FK  data_version_id")
    entity(2, 1, "招生选项", "admission_option", "PK  option_id", "FK  path_id, data_version_id")
    arrow((414, 113), (564, 113), "fk_23_01", (488, 84))
    arrow((973, 113), (1123, 113), "fk_24_01", (1048, 84))
    arrow((211, 211), (211, 351), "fk_02_01", (302, 282))
    arrow((770, 353), (770, 213), "fk_23_02", (862, 282))
    arrow((1329, 353), (1329, 213), "fk_24_02", (1421, 282))
    arrow((973, 453), (1123, 453), "fk_09_04", (1048, 424))
    path = Path(__file__).with_name("er-plan.png")
    pic.save(path)
    return path


def database(ns):
    heading, paragraph, grid, fig, cap, tables = (
        ns[k] for k in ("heading", "paragraph", "grid", "fig", "cap", "tables")
    )
    sql_name = "阳光高考志愿智能填报系统_数据库.sql"
    design_folder = Path.home() / "Desktop" / "阳光高考志愿智能填报系统_数据库设计"
    schemas = _physical_schema(design_folder / sql_name, tables)
    heading(1, "数据库设计", True)
    paragraph("本章以数据库设计包的建表脚本为依据。第 4.3 节列出各表之间的主外键关系，第 4.5 节按表说明字段和约束，第 4.7 节给出配套脚本及执行方法。")
    heading(2, "数据库引擎概述")
    paragraph("独立设计库 sunshine_gaokao_design 面向 MySQL 8.4，采用 InnoDB、utf8mb4 字符集和 utf8mb4_0900_ai_ci 排序规则。建库会话设为 UTC。数据库以主键、唯一索引、外键及 CHECK 维护结构约束，Java 服务负责账号授权、资格校验和业务状态流转。")
    paragraph("设计库涵盖需求书第 4.2 节的 28 个核心实体，另设 10 张关联表及 3 张支撑表，共 41 张表、487 个字段、110 条外键和 72 条 CHECK。它覆盖普通类、艺术类、体育类、提前批及征集等路径的目标结构。")
    paragraph("当前 Web 和 Android 共用的运行库为 liaoning_gaokao_dev。V001 至 V003 迁移脚本定义 16 张业务表，Flyway 另设迁移记录表。运行库以 recommendation_snapshot 的方案号和版本号定位历史快照。独立设计库另设 plan_revision，若接入该设计，需先转换方案标识、调整持久层映射并核对历史版本。")

    heading(2, "命名规范")
    grid(["规范项", "约定", "说明"], [
        ["库名和表名", "小写英文与下划线", "独立设计库使用 sunshine_gaokao_design。年度路径和招生选项分别命名为 admission_path 和 admission_option。"],
        ["列名和标识", "snake_case，标识常用 *_id", "内部编号可用 BIGINT UNSIGNED。院校、专业等外部代码用字符型，保留前导零。"],
        ["约束与索引", "uk_、ix_、fk_、ck_", "前缀依次表示唯一索引、普通索引、外键和检查约束。后两段数字分别表示表序与表内约束序号。"],
        ["时间与版本", "*_at、*_version", "时间按 UTC 写入，两端按本地时区显示。plan_version 用于方案并发校验。"],
        ["计数与空值", "按业务口径独立命名", "planned_count、remaining_count、admitted_count 分别记录计划数、征集剩余数、实际录取人数。未知值用 NULL，真实零值保留 0。"],
    ], [2.6, 4.5, 7.1])

    heading(2, "实体关系与关联设计")
    paragraph("考生账号拥有档案和方案。方案条目引用当年招生选项，招生选项在同一发布版本中关联路径、院校及专业。方案保存版本连接方案和冻结快照，便于按保存时的输入及结果回看。")
    fig(_plan_er(), 14.2)
    cap("图 4-1  系统实体关系图（方案与招生选项的主要关系）")
    paragraph("箭头由主表指向从表。图中的六条外键都要求每条从记录引用一条主记录，每条主记录可被零至多条从记录引用。箭头上的编号可在下表核对。其中 fk_09_04 按路径和发布版本联合匹配。")
    paragraph("下表按引用关系的从表分组。外键字段与说明中的主表字段按位置一一对应。关联类型采用“父端 ∶ 子端”记法，例如 0..1 ∶ 0..N 表示从行可缺少该引用，同一主行可被多行引用。级联规则同时适用于删除和更新，RESTRICT 会阻止更改仍被引用的键。")
    ordinal = 0
    for start, stop, label in GROUPS:
        paragraph(label + "的外键", keep=True)
        rows = []
        for t in tables[start:stop]:
            for fk in schemas[t["name"]]["fks"]:
                ordinal += 1
                rows.append([ordinal, fk["table"], t["name"], ", ".join(fk["cols"]),
                             _cardinality(t, fk), "RESTRICT",
                             fk["name"] + "\n引用 " + ", ".join(fk["refs"])])
        grid(["序号", "主表", "从表", "外键字段", "关联类型", "级联规则", "说明"],
             rows, [0.85, 2.56, 2.56, 2.73, 1.30, 1.56, 2.64], 8)

    heading(2, "数据表清单")
    paragraph("序号沿用建表顺序。外键栏给出本表定义的约束编号，连续编号用起止范围表示。对应的引用列与被引用列可在第 4.3 节逐项查到。")
    for start, stop, label in GROUPS:
        paragraph(label, keep=True)
        rows = []
        for idx in range(start, stop):
            t = tables[idx]
            fks = t["fks"]
            fk_ids = "—" if not fks else fks[0]["name"]
            if len(fks) > 1:
                fk_ids += " 至 " + fks[-1]["name"]
            rows.append([idx + 1, t["name"], t["label"], PURPOSES[idx], ", ".join(t["pk"]), fk_ids])
        grid(["序号", "表名", "中文名", "用途简述", "主键", "外键"],
             rows, [0.85, 3.15, 2.0, 4.0, 2.35, 1.85], 8.5)

    heading(2, "数据表详细设计")
    paragraph("字段类型沿用 SQL。PK、FK、UK 分别标记主键、外键、唯一索引的成员列。复合键以整组字段生效。可空、非空、自增和默认值直接取自字段定义。存储生成列由数据库计算，索引及检查表达式列在相应表后。")
    for idx, t in enumerate(tables):
        schema = schemas[t["name"]]
        heading(3, t["label"] + "表（" + t["name"] + "）")
        paragraph(t["description"] if t["description"] != t["label"] else PURPOSES[idx], keep=True)
        paragraph("表字段设计", keep=True)
        rows = []
        for c in t["columns"]:
            spec, description = schema["columns"][c["name"]]
            rows.append([c["name"], c["type"], _constraint_text(spec), _key_role(t, c["name"]), description])
        grid(["字段", "类型", "约束", "键", "说明"], rows, [3.1, 2.45, 2.4, 1.15, 5.1], 8.5)
        for c in t["columns"]:
            if c.get("generated"):
                paragraph("生成表达式  " + c["name"] + " = " + c["generated"])
        for unique, label in [(True, "唯一索引"), (False, "普通索引")]:
            entries = [_index_text(i) for i in schema["indexes"] if i[0] == unique]
            for offset in range(0, len(entries), 3):
                paragraph(label + "  " + "、".join(entries[offset:offset + 3]) + "。")
        if schema["checks"]:
            checks = [code + "  " + expression.replace("`", "") for code, expression in schema["checks"]]
            for offset in range(0, len(checks), 2):
                paragraph("检查约束  " + "。 ".join(checks[offset:offset + 2]) + "。")

    heading(2, "状态机、索引与外键汇总")
    paragraph("档案与资格。档案初建为 DRAFT。输入齐全且通过校验后可标为 READY，有疑点进入 NEEDS_REVIEW，历史档案可标为 ARCHIVED。资格另用 ELIGIBLE、INELIGIBLE、UNKNOWN 表示。成绩、位次或依据有冲突时可保存草稿，由服务在生成前校验。")
    paragraph("导入与发布。批次从 UPLOADED 开始解析，原始行及问题存入 staging_record。校验通过后才能组装发布包。将 data_version 置为活动版本须已发布、具有发布人和发布时间，撤回状态须为 NORMAL。活动范围生成列 active_scope_key 上的唯一索引限制同一范围同时只有一个活动版本。")
    paragraph("方案与快照。生成任务先产生预览，确认保存时服务在同一事务内校验归属和方案版本、更新条目并写入快照及 plan_revision。冲突、取消或失败的预览保留原保存版本。方案版本和生成版本分开计数，历史读取按 plan_id 与 plan_version 定位。")
    n_unique = sum(len(t["unique"]) for t in tables)
    n_indexes = sum(len(t["indexes"]) for t in tables)
    paragraph(f"索引。41 张表各有主键，SQL 另显式建立 {n_unique} 个唯一索引与 {n_indexes} 个普通索引。按考生检索方案使用 volunteer_plan（owner_id，updated_at），按院校和路径查招生选项使用 admission_option（institution_id，path_id）。字段顺序与索引名见第 4.5 节。")
    paragraph("外键。110 条外键统一采用 ON DELETE RESTRICT、ON UPDATE RESTRICT。档案与方案、来源与发布包可通过外键追溯。方案快照采用含账号、档案、路径的复合引用，使快照与方案上下文一致。资格条件、场景树无环、条目容量和允许的状态变更由服务层另行校验。")

    heading(2, "建库建表 SQL")
    paragraph("配套文件《" + sql_name + "》位于数据库设计包内。脚本在空的独立目标库 sunshine_gaokao_design 中依次设置字符集和时区、创建 41 张表及索引和检查约束，再通过 ALTER TABLE 添加全部外键，以处理表间相互引用。")
    paragraph("执行时从数据库设计包目录启动 MySQL 客户端，连接具有该设计库建表权限的实例，在 mysql> 提示符中执行下行命令。脚本用于新建结构，已有同名表时须改用空的独立验证环境。")
    paragraph("SOURCE " + sql_name)
    paragraph("可用下列查询复核当前设计库的表数、列数、外键数及 CHECK 数，预期结果依次为 41、487、110、72。")
    paragraph("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE';")
    paragraph("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE();")
    paragraph("SELECT constraint_type, COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema = DATABASE() AND constraint_type IN ('FOREIGN KEY', 'CHECK') GROUP BY constraint_type;")
    paragraph("设计包的 2026 年 11 月 13 日验证记录显示，独立 MySQL 8.4.13 验证库建表成功，33 项合成数据约束测试通过。测试涵盖重复登录名、跨账号引用、同分区间和方案快照等情形。")
