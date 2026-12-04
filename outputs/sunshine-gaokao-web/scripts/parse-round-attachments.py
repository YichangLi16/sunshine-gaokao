"""Build the read-only, dated collection of vacancies used by the catalog API."""
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

import openpyxl
import pdfplumber

ROOT = Path(__file__).resolve().parents[1]
RESOURCE = ROOT / "backend/src/main/resources/catalog"
CACHE = ROOT / ".local/track-materials"

HEADERS = {"院校编号": "schoolCode", "院校名称": "school", "专业编号": "majorCode", "专业代号": "majorCode",
           "专业名称": "major", "再选科目": "requirement", "选考科目要求": "requirement", "计划数量": "count",
           "剩余计划数": "count", "专业备注": "note", "学费": "tuition"}


def clean(value):
    return "" if value is None else str(value).strip().replace("\r", "").replace("\n", "")


def rows(table, location):
    header = [HEADERS.get(clean(cell)) for cell in table[0]]
    if not {"schoolCode", "school", "majorCode", "major", "count"}.issubset(header):
        raise ValueError(f"Unrecognized columns at {location}")
    for n, cells in enumerate(table[1:], 1):
        if not any(clean(cell) for cell in cells):
            continue
        item = {key: clean(value) for key, value in zip(header, cells) if key}
        if not all(item.get(key) for key in ("schoolCode", "school", "majorCode", "major")) or not item["count"].isdigit():
            raise ValueError(f"Incomplete row in {location}, offset {n}: {item}")
        item["count"] = int(item["count"])
        yield item


def subject_of(text):
    return next((subject for word, subject in [("物理学科类", "物理类"), ("历史学科类", "历史类")] if word in text), None)


def read_attachment(file, label):
    if file.suffix.lower() == ".xlsx":
        book = openpyxl.load_workbook(file, read_only=True, data_only=True)
        try:
            for sheet in book:
                table = list(sheet.values)
                caption = "".join(clean(c) for c in table[0])
                if subject_of(caption) != subject_of(label):
                    raise ValueError("Different subjects in bulletin and attachment: " + file.name)
                yield from rows(table[1:], file.name)
        finally:
            book.close()
    else:
        with pdfplumber.open(file) as book:
            for page in book.pages:
                # Use horizontal text from table cells, excluding diagonal print watermarks.
                page = page.filter(lambda o: o["object_type"] != "char" or abs(o["matrix"][1]) < .001)
                if page.page_number == 1 and subject_of(page.extract_text()) != subject_of(label):
                    raise ValueError("Different subjects in PDF and bulletin: " + file.name)
                table = page.extract_table()
                if not table:
                    raise ValueError(f"Missing table {file.name} p.{page.page_number}")
                yield from rows(table, f"{file.name} p.{page.page_number}")


def main():
    notices = json.loads((RESOURCE / "liaoning-rounds-2026.json").read_text("utf-8"))
    result = []
    for notice in notices:
        for attachment in notice["attachments"]:
            file = CACHE / Path(urlsplit(attachment["url"]).path).name
            if sha256(file.read_bytes()).hexdigest() != attachment["sha256"]:
                raise ValueError("Hash mismatch " + file.name)
            label = attachment["label"]
            subject = subject_of(label)
            match = re.search(r"(普通类|艺术类|体育类)(.+?)(?:（(?:物理|历史)学科类）)", label)
            if not subject or not match:
                raise ValueError("Missing category, subject or batch " + label)
            batch = match[1] + match[2]
            items = list(read_attachment(file, label))
            if not items:
                raise ValueError("Empty attachment " + file.name)
            result.append({"notice": notice["id"], "category": notice["category"], "subject": subject,
                           "batch": batch, "attachment": attachment["url"], "sha256": attachment["sha256"], "items": items})
    target = RESOURCE / "remaining-places-2026.json.gz"
    tmp = target.with_suffix(".tmp")
    data = json.dumps(result, ensure_ascii=False, separators=(",", ":")).encode()
    tmp.write_bytes(gzip.compress(data, mtime=0))
    tmp.replace(target)
    print(len(result), "attachments,", sum(len(group["items"]) for group in result), "dated rows")


if __name__ == "__main__":
    main()
