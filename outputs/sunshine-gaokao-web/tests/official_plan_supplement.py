"""Verify imported single-school plans and keep incomplete coverage out of generation.

Pass the existing local administrator credentials as JSON via stdin, not arguments.
"""
import http.cookiejar
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
coverage = json.loads((ROOT / '.local/official-plan-supplement-2026/coverage.json').read_text(encoding='utf-8'))
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
csrf = ''


def call(path, body=None):
    global csrf
    request = urllib.request.Request('http://127.0.0.1:8081/api' + path,
        data=None if body is None else json.dumps(body).encode(),
        headers={'Content-Type': 'application/json', 'X-CSRF-Token': csrf})
    with opener.open(request, timeout=30) as response:
        data = json.load(response)['data']
    if isinstance(data, dict) and data.get('csrfToken'):
        csrf = data['csrfToken']
    return data


checks = []
call('/auth/session')
call('/auth/login', json.load(sys.stdin))
imports = call('/admin/imports')
all_rows = []
for expected in coverage['imports']:
    batches = [b for b in imports if b.get('report', {}).get('sha256') == expected['sha256']]
    assert len(batches) == 1, 'Duplicate or missing supplement batch'
    batch = batches[0]
    assert batch['kind'] == 'ENROLLMENT_PLAN_PARTIAL' and batch['status'] == 'PARSED'
    assert batch['rowCount'] == expected['rows']
    rows = call('/admin/imports/' + batch['id'] + '/rows?size=100')['items']
    assert len(rows) == expected['rows']
    assert all(r['year'] == 2026 and r['raw']['provinceCode'] == '21' for r in rows)
    assert sum(r['raw']['planCount'] for r in rows) == expected['planCount']
    all_rows.extend(rows)
    checks.append(expected['school'] + ': row count, province, year and plan totals match source')

shaanxi = [r for r in all_rows if r['school'] == '陕西国际商贸学院']
assert all(r['schoolCode'] == '3123' and r['batch'] == '普通类本科批' for r in shaanxi)
assert next(r for r in shaanxi if r['majorCode'] == '13')['raw']['planCount'] == 2
assert next(r for r in shaanxi if r['majorCode'] == '28')['raw']['planCount'] == 2
checks.append('HTML merged school/province/batch cells retained through first and last rows')

lncu = [r for r in all_rows if r['school'] == '辽宁传媒学院']
assert all(r['raw']['requirementText'] is None and r['raw']['tuitionText'] is None for r in lncu)
conflicts = [r for r in lncu if r.get('issue') == 'CONFLICTING_MAJOR_CODE']
assert {r['major'] for r in conflicts} == {'大数据管理与应用', '新媒体技术'}
assert all(r['majorCode'] == '1C' and r['subject'] == '物理类' for r in conflicts)
checks.append('Source code conflict retained; missing tuition/subject requirements not inferred')

availability = {}
for subject, expected_segments in [('物理类', 558), ('历史类', 518)]:
    status = call('/planning/availability?year=2026&subject=' + urllib.parse.quote(subject))
    assert status['planOptions'] > 0 and status['canGenerate']
    assert status['scoreSegments'] == expected_segments
    availability[subject] = status
checks.append('Partial sources remain separate import batches; complete desktop plan and score tables are available')
report = dict(passed=len(checks), rows=len(all_rows), schools=2,
              completeProvincePlan=False, checks=checks, availability=availability)
(ROOT / 'docs/official-plan-supplement-verification.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
for check in checks:
    print('PASS', check)
