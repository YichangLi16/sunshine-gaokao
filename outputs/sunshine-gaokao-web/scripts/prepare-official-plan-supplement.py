"""Importable, explicitly partial 2026 Liaoning plans from two university pages.

This package is deliberately ENROLLMENT_PLAN_PARTIAL: a few university pages
must not unlock province-wide recommendation or masquerade as a complete plan.
Run with --source-dir pointing to the downloaded original HTML files. Only the
Liaoning tables are parsed; other-province tables are excluded by schema/scope.
"""
from pathlib import Path
from collections import Counter, defaultdict
from datetime import datetime, timezone
import argparse
import hashlib
import json
import re
from lxml import html

ROOT = Path(__file__).resolve().parents[1]
KIND = 'ENROLLMENT_PLAN_PARTIAL'
PARSER = 'official-html-partial-v1'
SOURCES = [
    ('陕西国际商贸学院2026在辽宁招生计划', '陕西国际商贸学院',
     'https://zs.csiic.com/2026/0617/c3253a135354/page.htm'),
    ('辽宁传媒学院2026报考指南', '辽宁传媒学院',
     'https://www.lncu.edu.cn/zhaosheng/24222.html'),
]


def compact(text):
    return re.sub(r'\s+', '', text or '')


def expand_table(table):
    """Expand explicit HTML rowspan/colspan; never forward-fill empty cells."""
    grid = {}
    trs = table.xpath('./tr|./thead/tr|./tbody/tr|./tfoot/tr')
    for row_index, tr in enumerate(trs):
        column = 0
        for cell in tr.xpath('./td|./th'):
            while (row_index, column) in grid:
                column += 1
            value = compact(cell.text_content())
            rowspan = int(cell.get('rowspan', '1'))
            colspan = int(cell.get('colspan', '1'))
            for dr in range(rowspan):
                for dc in range(colspan):
                    key = (row_index + dr, column + dc)
                    if key in grid:
                        raise ValueError('Overlapping HTML cells')
                    grid[key] = value
            column += colspan
    width = max((column for _, column in grid), default=-1) + 1
    return [[grid.get((r, c), '') for c in range(width)] for r in range(len(trs))]


def parse(data, school):
    document = html.fromstring(data.decode('utf-8'))
    text = compact(document.text_content())
    if '2026' not in text or '辽宁' not in text:
        raise ValueError('Missing year/province scope')
    records = []
    for table_number, table in enumerate(document.xpath('//table'), 1):
        grid = expand_table(table)
        if school == '陕西国际商贸学院':
            header_index = next((i for i, r in enumerate(grid) if r[0] == '省份代码'), None)
            if header_index is None:
                continue
            headers = grid[header_index]
        else:
            # The fifth table is about other provinces and must not be imported.
            header_index = 0
            headers = grid[0]
            if headers != ['专业报考代码', '专业名称', '科类', '学制', '计划', '批次']:
                continue
            if '辽宁省报考代码：3957' not in text and '辽宁省报考代码3957' not in text:
                # Allow punctuation used in the page, but never infer from 2025.
                if not re.search(r'辽宁.{0,20}3957', text):
                    raise ValueError('Liaoning school code no longer present')
        for row_index, values in enumerate(grid[header_index + 1:], header_index + 2):
            if len(values) != len(headers):
                raise ValueError('Unexpected column count')
            original = dict(zip(headers, values))
            if school == '陕西国际商贸学院':
                if original['省份'] != '辽宁' or original['省份代码'] != '21':
                    raise ValueError('Non-Liaoning row in source table')
                code = original['院校代号']
                major_code = original['专业代号']
                subject = original['科类名称']
                batch = original['批次名称']
                count = original['计划数']
                requirement = original['选考科目']
                tuition = original['学费（元/年）']
            else:
                code = '3957'
                major_code = original['专业报考代码']
                subject = original['科类'] + '类'
                batch = original['批次']
                count = original['计划']
                requirement = tuition = None
            if subject not in ('物理类', '历史类') or not count.isdigit():
                raise ValueError('Unexpected subject/plan count')
            missing = [key for key, value in [('requirementText', requirement), ('tuitionText', tuition)] if value is None]
            record = dict(kind=KIND, sheet=f'辽宁计划表{table_number}', row=row_index,
                          year=2026, subject=subject, batch=batch, schoolCode=code,
                          schoolName=school, majorCode=major_code, majorName=original['专业名称'],
                          issue='INCOMPLETE_FIELDS' if missing else None,
                          raw=dict(original=original, province='辽宁', provinceCode='21',
                                   planCount=int(count), requirementText=requirement, tuitionText=tuition,
                                   duration=original['学制'], scope='UNIVERSITY_ONLY',
                                   category='艺术类' if batch.startswith('艺术') else '普通类',
                                   missingFields=missing))
            records.append(record)
    by_key = defaultdict(list)
    for record in records:
        by_key[(record['subject'], record['batch'], record['majorCode'])].append(record)
    for group in by_key.values():
        if len(group) > 1:
            for record in group:
                record['issue'] = 'CONFLICTING_MAJOR_CODE'
                record['raw']['conflictingNames'] = [r['majorName'] for r in group]
    expected = 13 if school == '陕西国际商贸学院' else 55
    if len(records) != expected:
        raise ValueError(f'{school}: source changed; expected {expected}, found {len(records)}')
    return records


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')


def main():
    args = argparse.ArgumentParser()
    args.add_argument('--source-dir', type=Path, required=True)
    args.add_argument('--archive-dir', type=Path, default=Path('D:/BaiduNetdiskDownload/辽宁官网资料/2026/高校单校计划'))
    args.add_argument('--output', type=Path, default=ROOT / '.local/official-plan-supplement-2026')
    opts = args.parse_args()
    # Parse all sources before writing or importing anything.
    parsed = []
    for title, school, url in SOURCES:
        data = (opts.source_dir / (title + '.html')).read_bytes()
        records = parse(data, school)
        parsed.append((title, school, url, data, records))
    opts.archive_dir.mkdir(parents=True, exist_ok=True)
    opts.output.mkdir(parents=True, exist_ok=True)
    manifest, imports, rows = [], [], []
    for title, school, url, data, records in parsed:
        sha = hashlib.sha256(data).hexdigest()
        archive = opts.archive_dir / (title + '.html')
        if archive.exists() and archive.read_bytes() != data:
            raise ValueError(f'Existing archive differs; preserve it and use a dated directory: {archive}')
        archive.write_bytes(data)
        metadata = dict(officialUrl=url, sha256=sha, school=school, year=2026,
                        province='辽宁', scope='UNIVERSITY_ONLY', downloadedAt=datetime.now(timezone.utc).isoformat())
        sidecar = archive.with_suffix('.html.source.json')
        if not sidecar.exists():
            write_json(sidecar, metadata)
        manifest.append(dict(path=str(archive), title=title, fileType='html', bytes=len(data),
                             sha256=sha, kind=KIND, selected=True, parserVersion=PARSER, officialUrl=url))
        for record in records:
            record['sha256'] = sha
            rows.append(record)
        imports.append(dict(sha256=sha, school=school, year=2026, province='辽宁', sourceUrl=url,
                            scope='UNIVERSITY_ONLY', rows=len(records),
                            planCount=sum(r['raw']['planCount'] for r in records),
                            byBatch=dict(Counter(r['batch'] for r in records)),
                            issues=dict(Counter(r['issue'] or 'NONE' for r in records))))
    coverage = dict(year=2026, province='辽宁', completeProvincePlan=False,
                    publishableForGeneration=False, schools=len(imports), rows=len(rows), imports=imports,
                    reason='单校公开计划补充；不代表全省全部招生计划；未发布到推荐候选库')
    write_json(opts.output / 'manifest.json', manifest)
    write_json(opts.output / 'coverage.json', coverage)
    (opts.output / 'rows.jsonl').write_text(''.join(json.dumps(r, ensure_ascii=False) + '\n' for r in rows), encoding='utf-8')
    print(json.dumps(coverage, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
