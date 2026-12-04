"""校验交付的概要设计说明书。只读 DOCX、SQL、模型、需求书以及可选的 PDF。"""

import argparse
from collections import Counter
import json
from pathlib import Path
import re
import sys
from zipfile import ZipFile

from lxml import etree as ET


HERE = Path(__file__).resolve().parent
DESKTOP = Path.home() / "Desktop"
NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
W = "{" + NS["w"] + "}"
FR = re.compile(r"FR-M\d+-\d{2}(?!\d)")
SQL_ID = re.compile(r"[A-Za-z_][A-Za-z_0-9]*")
CHAPTERS = ["文档概述", "系统结构图", "模块详细概述", "数据库设计", "接口设计", "修订说明"]
HEADERS = {
    "修订": ("修改编号", "版本", "修改条款及内容", "修改日期"),
    "术语": ("序号", "术语/缩略语", "说明"),
    "参考": ("序号", "文档名", "作者", "时间", "版本"),
    "功能": ("序号", "功能点", "功能点详细说明"),
    "结构": ("组件（包路径）", "职责说明"),
    "接口": ("序号", "模块名称", "接口函数", "函数说明"),
    "命名": ("规范项", "约定", "说明"),
    "关系": ("序号", "主表", "从表", "外键字段", "关联类型", "级联规则", "说明"),
    "清单": ("序号", "表名", "中文名", "用途简述", "主键", "外键"),
    "字段": ("字段", "类型", "约束", "键", "说明"),
    "常量": ("常量", "取值", "说明"),
}
FUNCTION_ROWS = ("函数名", "文件名", "功能概要", "参数", "返回值", "详细说明", "使用注意事项", "//")
SAMPLE_TEXT = ("TRAIN-SHOWCASE", "实训基地优秀项目", "DDS-02", "创新实践基地",
               "项目图片表", "审核留痕表", "ProjectController.java", "AuditController.java")


def xp(node, path):
    return node.xpath(path, namespaces=NS)


def text(node):
    parts = []
    for item in node.iter():
        if item.tag == W + "t":
            parts.append(item.text or "")
        elif item.tag in (W + "tab", W + "br"):
            parts.append(" ")
    return "".join(parts).translate({0x200B: None, 0x00AD: None, 0xFEFF: None}).strip()


def compact(value):
    return re.sub(r"\s+", "", value)


def table_rows(table):
    return [tuple(text(c) for c in xp(row, "w:tc")) for row in xp(table, "w:tr")]


class Word:
    def __init__(self, path):
        with ZipFile(path) as zip_file:
            self.doc = ET.fromstring(zip_file.read("word/document.xml"))
            styles = ET.fromstring(zip_file.read("word/styles.xml"))
            self.all_text = "\n".join(
                text(ET.fromstring(zip_file.read(name))) for name in zip_file.namelist()
                if re.fullmatch(r"word/(?:document|header\d+|footer\d+)\.xml", name)
            )
        self.styles = {s.get(W + "styleId"): s.find(W + "name").get(W + "val")
                       for s in xp(styles, "w:style[w:name]")}
        self.body = self.doc.find(W + "body")
        self.tables = [table_rows(t) for t in xp(self.body, ".//w:tbl[not(ancestor::w:tbl)]")]
        self.by_header = {name: [t for t in self.tables if t and t[0] == header]
                          for name, header in HEADERS.items()}
        self.headings = []
        self.toc = []
        for p in xp(self.body, ".//w:p[not(ancestor::w:tbl)]"):
            pstyle = p.find("w:pPr/w:pStyle", NS)
            if pstyle is None:
                continue
            style = self.styles.get(pstyle.get(W + "val"), "").lower()
            heading = re.fullmatch(r"(?:heading|标题)\s*([123])", style)
            toc = re.fullmatch(r"(?:toc|目录)\s*([123])", style)
            if heading:
                self.headings.append((int(heading[1]), text(p)))
            elif toc:
                self.toc.append((int(toc[1]), text(p)))

    def data(self, category):
        return [row for table in self.by_header[category] for row in table[1:]]

    def within(self, chapter):
        idx = self.headings.index((1, chapter)) + 1
        end = next((i for i in range(idx, len(self.headings)) if self.headings[i][0] == 1),
                   len(self.headings))
        return self.headings[idx:end]


def load_reqs(path):
    req = Word(path)
    master = next(t for t in req.tables if t and t[0][:4] == ("需求编号", "模块", "模块名称", "功能名称"))
    return {r[0]: r[3] for r in master[1:] if FR.fullmatch(r[0])}


def sql_data(path):
    sql = path.read_text(encoding="utf-8-sig")
    blocks = re.findall(r"CREATE TABLE `(\w+)` \(\n(.*?)\n\) ENGINE=", sql, re.S)
    fields = {name: re.findall(r"^  `(\w+)` (.+?) COMMENT '((?:''|[^'])*)',?$", block, re.M)
              for name, block in blocks}
    fks = {}
    for child, key, cols, parent, refs, delete, update in re.findall(
        r"ALTER TABLE `(\w+)` ADD CONSTRAINT `(\w+)` FOREIGN KEY \(([^)]+)\) "
        r"REFERENCES `(\w+)` \(([^)]+)\) ON DELETE (\w+) ON UPDATE (\w+)", sql
    ):
        fks[key] = (parent, child, SQL_ID.findall(cols), SQL_ID.findall(refs), delete, update)
    return fields, fks


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("docx", type=Path, nargs="?", default=HERE / "outline.docx")
    parser.add_argument("--template", type=Path, default=DESKTOP / "概要设计说明书.docx")
    parser.add_argument("--requirements", type=Path)
    parser.add_argument("--sql", type=Path)
    parser.add_argument("--model", type=Path, default=HERE.parent / "database-review/model.json")
    parser.add_argument("--pdf", type=Path, help="对照最终总页数与目录页码范围")
    parser.add_argument("--before-fields", action="store_true", help="暂不要求 Word 已填入页数和目录条目")
    args = parser.parse_args()
    document = Word(args.docx)
    template = Word(args.template)
    reqs = load_reqs(args.requirements or next(DESKTOP.glob("阳光*需求定义书*.docx")))
    fields, fks = sql_data(args.sql or next((HERE.parents[1] / "outputs").glob("gaokao-database-design-*/*.sql")))
    model = json.loads(args.model.read_text(encoding="utf-8-sig"))["tables"]
    errors = []

    def check(condition, message):
        if not condition:
            errors.append(message)

    headings = document.headings
    chapter_titles = [title for level, title in headings if level == 1]
    check(chapter_titles == CHAPTERS, "六章名称/顺序有差异 " + repr(chapter_titles))
    for title in ("文档概述", "数据库设计", "接口设计"):
        if title in chapter_titles:
            expected = [s for n, s in template.within(title) if n == 2]
            check([s for n, s in document.within(title) if n == 2] == expected, title + "的二级标题与模板不符")
    modules = []
    if "模块详细概述" in chapter_titles:
        subs = document.within("模块详细概述")
        modules = [s for n, s in subs if n == 2]
        check(len(set(modules)) == len(modules) == 8, "设计模块数量/唯一性异常")
        for i, (n, name) in enumerate(subs):
            if n == 2:
                actual = subs[i + 1:i + 4]
                check([n for n, _ in actual] == [3, 3, 3] and all(
                    txt.endswith(suffix) for (_, txt), suffix in zip(actual, ("功能定义", "模块结构", "类图"))
                ), name + "缺少或错序功能定义、结构或类图三级标题")
    if "接口设计" in chapter_titles:
        check([s for n, s in document.within("接口设计") if n == 3] == modules, "接口设计模块与第3章不对应")

    for tag in HEADERS:
        check(bool(template.by_header[tag]), "参考模板缺少预期表头 " + tag)
        check(bool(document.by_header[tag]), "交付稿缺少模板表头 " + tag + repr(HEADERS[tag]))
    for tag in ("功能", "结构", "接口"):
        check(len(document.by_header[tag]) == 8, "八个模块的" + tag + "表不齐")
    for t in document.by_header["结构"] + document.by_header["接口"]:
        check(len(t) > 1 and all(all(r) for r in t[1:]), "模块表缺少内容 " + repr(t[:2]))
    fr_counts = Counter()
    for row in document.data("功能"):
        ids = FR.findall(" ".join(row))
        fr_counts.update(ids)
        for code in ids:
            if code in reqs:
                check(compact(reqs[code]) in compact(" ".join(row)), code + " 功能名称与需求主表不符")
        check(bool(row[-1]), "功能定义空白 " + repr(row))
    check(len(reqs) == 52 and fr_counts == Counter(reqs.keys()), "功能编号缺失/多余/重复 "
          + repr((sorted(set(reqs) - fr_counts.keys()), sorted(fr_counts.keys() - set(reqs)),
                  [code for code, number in fr_counts.items() if number > 1])))
    matrices = [t for t in document.tables if t and t[0][0] == "函数名"]
    check(len(matrices) >= 8, "接口矩阵不足8张")
    for t in matrices:
        check(tuple(r[0] for r in t) == FUNCTION_ROWS, "接口矩阵模板行名有误 " + repr(t[0]))
        check(len(t[0]) > 1 and all(len(r) == len(t[0]) for r in t), "接口矩阵列数异常 " + repr(t[0]))

    catalog = document.data("清单")
    check([r[1] for r in catalog] == list(fields), "清单表名/顺序与 SQL 不符")
    check([m["name"] for m in model] == list(fields), "数据字典与 SQL 表名/顺序不一致")
    for r, m in zip(catalog, model):
        check(all(r) and SQL_ID.findall(r[4]) == m["pk"], m["name"] + "清单行的用途、外键或主键不完整")
    field_tables = document.by_header["字段"]
    check(len(field_tables) == len(fields) == 41, "字段表数量有误")
    count_fields = sum(len(t) - 1 for t in field_tables)
    check(count_fields == sum(map(len, fields.values())) == 487, "字段总数有误")
    if "数据库设计" in chapter_titles:
        db_headings = [s for n, s in document.within("数据库设计") if n == 3]
        check(len(db_headings) == 41 and all(m["name"] in h for m, h in zip(model, db_headings)),
              "逐表三级标题与设计库不对应")
    for t, m in zip(field_tables, model):
        name = m["name"]
        if name not in fields:
            continue
        expected = fields[name]
        check([r[0] for r in t[1:]] == [c[0] for c in expected], name + " 字段名/顺序不符")
        for r, (field, ddl, comment), meta in zip(t[1:], expected, m["columns"]):
            check(all(r) and compact(r[1]) == compact(meta["type"]) and ddl.startswith(meta["type"] + " ")
                  and compact(r[4]) == compact(comment.replace("''", "'")), name + "." + field + " 类型/说明/完整性异常")

    relations = document.data("关系")
    fk_seen = Counter()
    for r in relations:
        codes = re.findall(r"\bfk_\d+_\d+\b", r[-1])
        if len(codes) != 1 or codes[0] not in fks:
            errors.append("关系表外键编号有误 " + repr(r))
            continue
        key = codes[0]
        fk_seen[key] += 1
        parent, child, cols, refs, delete, update = fks[key]
        check(r[1] == parent and r[2] == child and SQL_ID.findall(r[3]) == cols and bool(r[4])
              and delete in r[5] and update in r[5] and SQL_ID.findall(r[-1].replace(key, "")) == refs,
              key + " 的父/子表、字段、基数、引用列或级联规则不符")
    check(len(fks) == len(relations) == 110 and fk_seen == Counter(fks.keys()), "110条 SQL 外键未逐项完整映射")

    cover = document.tables[0]
    check(len(cover) == 2 and cover[0][::2] == ("总页数", "正文", "附录", "生效日期")
          and cover[1][::2] == ("编制", "批准"), "封面签署表布局不符")
    revisions = [r for r in document.data("修订") if any(r)]
    check(len(revisions) >= 2 and all(all(r) for r in revisions), "修订控制缺少完整的前版及本版记录")
    version = revisions[-1][1] if revisions else ""
    def date_parts(s):
        return [int(i) for i in re.findall(r"\d+", s)]
    if revisions and len(cover[0]) == 8:
        check(date_parts(revisions[-1][-1]) == date_parts(cover[0][-1]) == [2026, 11, 25],
              "封面与本次修订日期应为 2026-11-25")
        before_table = " ".join(text(node) for node in document.body[:list(document.body).index(xp(document.body, 'w:tbl')[0])])
        check("阳光高考志愿智能填报系统" in before_table and version in before_table, "封面项目名/版本与修订表不符")
    residuals = [sample for sample in SAMPLE_TEXT if sample in document.all_text]
    check(not residuals, "检测到模板项目内容 " + repr(residuals))
    instructions = " ".join(xp(document.doc, "//w:instrText/text() | //w:fldSimple/@w:instr"))
    check(re.search(r'\bTOC\b[^{}]*?\\o\s*["“]1-3["”]', instructions, re.I) is not None,
          "缺少覆盖 1–3 级的自动目录域")
    if not args.before_fields:
        seen = Counter()
        page_refs = []
        for level, row in document.toc:
            m = re.match(r"^\s*(?:\d+(?:\.\d+)*[.、]?\s*)?(.*?)\s+(\d+)\s*$", row)
            if m:
                seen[(level, compact(m[1]))] += 1
                page_refs.append(int(m[2]))
        need = Counter((level, compact(name)) for level, name in headings)
        check(seen == need, "目录未更新或缺条目 " + repr(list((need - seen).elements())[:8]))
        check(page_refs == sorted(page_refs), "目录页码非单调递增")
        if len(cover[0]) == 8 and all(cover[0][i].isdigit() for i in (1, 3, 5)):
            total, body, appendix = (int(cover[0][i]) for i in (1, 3, 5))
            check(total > 0 and body > 0 and body + appendix <= total and all(0 < n <= total for n in page_refs),
                  "封面页数与目录页码不一致")
            if args.pdf:
                from pypdf import PdfReader
                check(len(PdfReader(args.pdf).pages) == total, "封面总页数与实际 PDF 不符")
        else:
            errors.append("封面缺少更新后的页数")
    print(f"{len(chapter_titles)}章，{len(modules)}模块，{len(fr_counts)}项FR，"
          f"{len(field_tables)}张字段表，{count_fields}字段，{len(fk_seen)}条外键，"
          f"{len(matrices)}张接口矩阵，{len(document.toc)}项目录")
    for message in errors:
        print("FAIL", message, file=sys.stderr)
    return int(bool(errors))


if __name__ == "__main__":
    raise SystemExit(main())
