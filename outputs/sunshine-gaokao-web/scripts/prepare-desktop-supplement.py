"""Incrementally stage Liaoning desktop sources without modifying the originals.

Content years and merged section headings, never directory names, determine data
meaning. Estimated ranks are retained for inspection but never become observations.
"""
from pathlib import Path
from collections import Counter
from xml.etree import ElementTree as ET
import argparse, hashlib, json, re, zipfile
import openpyxl

PROJECT = Path(__file__).resolve().parents[1]
PARSER = 'desktop-sections-v1'

def clean(v):
    return str(v).strip() if v is not None else ''

def number(v):
    s = clean(v).replace(',', '')
    if not re.fullmatch(r'\d+(?:\.\d+)?', s): return None
    n = float(s)
    return int(n) if n.is_integer() else n

def code(v, width):
    s = clean(v)
    if re.fullmatch(r'\d+\.0', s): s = s[:-2]
    return s.zfill(width) if s.isdigit() else s or None

def subject(v):
    return {'物理': '物理类', '历史': '历史类'}.get(clean(v), clean(v))

def batch(v):
    return {'普通类本科批': '本科批'}.get(clean(v), clean(v))

def liaoning(raw):
    # 所在省 is university location; a Beijing university can recruit in Liaoning.
    return all(clean(raw.get(k)) in ('', '辽宁', '辽宁省', '21', '210000')
               for k in ('生源地', '生源省份', '招生省份', '报考省份'))

def parse_sheet(sheet, values, sha, stats):
    it = iter(values)
    prefix = []
    header = None
    for row in it:
        prefix.append(row)
        labels = [clean(c) for c in row]
        if '年份' in labels and ('院校代码' in labels or '学校' in labels):
            header = labels
            break
        if len(prefix) >= 12: break
    if header is None: raise ValueError('Unsupported table header: ' + sheet)
    expert = '生源地' in header and '专业全称' in header
    arts = '专业控线(分)' in header
    groups = []
    current = ''
    above = prefix[-2] if expert and len(prefix) > 1 else []
    for i in range(len(header)):
        if i < len(above) and clean(above[i]): current = clean(above[i])
        groups.append(current)
    stats['sheets'].append({'name': sheet, 'headerRow': len(prefix), 'headers': header,
                            'sections': groups})
    for row_no, row in enumerate(it, len(prefix) + 1):
        if not any(v is not None for v in row): continue
        sections = {}
        original = {}
        for i, label in enumerate(header):
            if not label: label = '列' + str(i + 1)
            value = row[i] if i < len(row) else None
            section = groups[i] if expert else ''
            key = (section + '/' if section else '') + label
            if key in original: key += '@' + str(i + 1)
            original[key] = value
            sections.setdefault(section, {})[label] = value
        if expert:
            plan_sections = [k for k in sections if re.fullmatch(r'20\d{2}年招生计划', k)]
            if len(plan_sections) != 1: raise ValueError('Ambiguous plan year section')
            raw = dict(sections[plan_sections[0]])
            year = number(raw.get('年份'))
            if year != int(plan_sections[0][:4]): raise ValueError('Plan section/year conflict')
            if not liaoning(raw): stats['outsideLiaoning'] += 1; continue
            raw.update(sections.get('院校基础信息', {}))
            raw.update(sections.get('专业基础信息', {}))
            raw['计划人数'] = number(raw.get('计划人数'))
            raw['招生类型'] = '普通类' if clean(raw.get('科类')) in ('物理', '历史', '物理类', '历史类') else ''
            for name, fields in sections.items():
                match = re.fullmatch(r'(20\d{2})年专业录取数据', name)
                if not match: continue  # excludes 26年预估位次 and future estimates
                history_year = int(match[1])
                historical = {re.sub(r'\d+$', '', k): v for k, v in fields.items()}
                old_batch = clean(historical.get('老批次'))
                raw[str(history_year) + '历史批次'] = old_batch or raw.get('批次')
                for field in ('最低分', '最低位次', '录取人数'):
                    raw[str(history_year) + field] = number(historical.get(field))
            raw['_historyMapping'] = 'SOURCE_ROW_GROUPED_YEAR'
            kind = 'ENROLLMENT_PLAN' if year >= 2026 else 'COMPOSITE_PLAN_HISTORY'
            # First subject is selected by catalogue context. Preserve all other requirements.
            req = clean(raw.get('选科要求'))
            raw['选科要求'] = req.replace('不提科目要求', '不限')
            raw['专业全称'] = clean(raw.get('专业全称'))
            major = raw['专业全称']
        else:
            raw = dict(sections[''])
            if not liaoning(raw): stats['outsideLiaoning'] += 1; continue
            year = number(raw.get('年份'))
            kind = 'ART_PROGRAM_RECORD' if arts else 'PROGRAM_RECORD'
            for field in ('最低位次', '最低分数', '最低分', '录取人数'):
                if field in raw: raw[field] = number(raw[field])
            major = clean(raw.get('专业', raw.get('专业名称')))
        raw['_原始字段'] = original
        raw['_范围'] = '辽宁考生'
        issue = None
        if not isinstance(year, int) or not 2000 <= year <= 2035: issue = 'INVALID_YEAR'; year = None
        if expert and (not isinstance(raw['计划人数'], int) or raw['计划人数'] < 0): issue = 'INVALID_PLAN_COUNT'
        item = dict(sha256=sha, kind=kind, sheet=sheet, row=row_no, year=year,
                    subject=subject(raw.get('科类')), batch=batch(raw.get('批次')),
                    schoolCode=code(raw.get('院校代码'), 4),
                    schoolName=clean(raw.get('院校名称', raw.get('学校'))),
                    majorCode=code(raw.get('专业代码'), 2), majorName=major, issue=issue, raw=raw)
        yield item

def parse_file(asset, stats):
    p = Path(asset['path'])
    if p.suffix.lower() == '.docx':
        # Reference instructions are text, not commands or admission rules.
        with zipfile.ZipFile(p) as z:
            tree = ET.fromstring(z.read('word/document.xml'))
        ns = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
        for i, para in enumerate(tree.findall('.//w:p', ns), 1):
            text = ''.join(t.text or '' for t in para.findall('.//w:t', ns)).strip()
            if text:
                yield dict(sha256=asset['sha256'], kind='REFERENCE_DOCUMENT', sheet='正文', row=i,
                           year=None, subject=None, batch=None, schoolCode=None, schoolName=None,
                           majorCode=None, majorName=None, issue=None, raw={'text': text, 'role': '使用说明'})
        return
    if p.suffix.lower() != '.xlsx': raise ValueError('Unsupported new file: ' + str(p))
    book = openpyxl.load_workbook(p, read_only=True, data_only=True)
    try:
        for sheet in book:
            yield from parse_sheet(sheet.title, sheet.iter_rows(values_only=True), asset['sha256'], stats)
    finally: book.close()

def prepare(source_root, output):
    output.mkdir(parents=True, exist_ok=True)
    known = {}
    # This package must remain reproducible on reruns; exclude its own manifest.
    for manifest in (PROJECT / '.local').glob('*/manifest.json'):
        if manifest.parent.resolve() == output.resolve(): continue
        entries = json.loads(manifest.read_text(encoding='utf-8-sig'))
        if isinstance(entries, list):
            for entry in entries:
                if entry.get('sha256') and entry.get('selected'):
                    known[entry['sha256']] = entry.get('kind', 'KNOWN_SOURCE')
    manifest, reports, seen = [], [], set()
    with (output / 'rows.jsonl').open('w', encoding='utf-8') as sink:
        for path in sorted(source_root.rglob('*')):
            if not path.is_file() or path.name.startswith('~$'): continue
            with path.open('rb') as file:
                digest = hashlib.file_digest(file, 'sha256').hexdigest()
            asset = dict(path=str(path), title=path.name, fileType=path.suffix[1:].upper(),
                         bytes=path.stat().st_size, sha256=digest, selected=digest not in known and digest not in seen,
                         kind=known.get(digest, 'DUPLICATE'), parserVersion=PARSER)
            seen.add(digest)
            manifest.append(asset)
            if not asset['selected']: continue
            stats = dict(sha256=digest, title=path.name, rows=0, outsideLiaoning=0, sheets=[])
            years, batches, subjects, issues, kinds = Counter(), Counter(), Counter(), Counter(), set()
            ordinary_keys, schools = set(), set()
            seats = 0
            for row in parse_file(asset, stats):
                kinds.add(row['kind'])
                sink.write(json.dumps(row, ensure_ascii=False, default=str) + '\n')
                stats['rows'] += 1
                years[str(row['year'])] += 1; batches[str(row['batch'])] += 1
                subjects[str(row['subject'])] += 1; issues[str(row['issue'])] += 1
                if row['kind'] == 'ENROLLMENT_PLAN' and row['batch'] == '本科批':
                    k = (row['year'], row['subject'], row['schoolCode'], row['majorCode'])
                    if k in ordinary_keys: raise ValueError('Duplicate ordinary plan key: ' + str(k))
                    ordinary_keys.add(k); schools.add(row['schoolCode'])
                    if isinstance(row['raw']['计划人数'], int): seats += row['raw']['计划人数']
            if len(kinds) != 1: raise ValueError('Mixed/empty dataset in ' + path.name)
            asset['kind'] = next(iter(kinds))
            stats.update(kind=asset['kind'], years=years, batches=batches, subjects=subjects,
                         issues=issues, ordinaryOptions=len(ordinary_keys), ordinarySchools=len(schools), ordinarySeats=seats)
            reports.append(stats)
            print(json.dumps({k: stats[k] for k in ('title', 'kind', 'rows', 'years', 'ordinaryOptions')}, ensure_ascii=False), flush=True)
    (output / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    coverage = dict(sourceRoot=str(source_root), parser=PARSER, sourceLocations=len(manifest),
                    newContents=len(reports), duplicateOrKnownLocations=sum(not a['selected'] for a in manifest),
                    rows=sum(r['rows'] for r in reports), imports=reports)
    (output / 'coverage.json').write_text(json.dumps(coverage, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({k: v for k, v in coverage.items() if k != 'imports'}, ensure_ascii=False), flush=True)

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--source-root', type=Path, default=Path.home() / 'Desktop/辽宁-2026志愿填报资料')
    ap.add_argument('--output', type=Path, default=PROJECT / '.local/desktop-supplement-20261110')
    args = ap.parse_args()
    if not args.source_root.is_dir(): raise SystemExit('Source directory not found: ' + str(args.source_root))
    prepare(args.source_root, args.output)
