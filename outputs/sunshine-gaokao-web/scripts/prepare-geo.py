"""Keep only administrative centers from the public DataV education dataset."""
import argparse
import json
from pathlib import Path
from urllib.request import urlopen

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--use-cache', action='store_true')
args = parser.parse_args()
base = 'https://geo.datav.aliyun.com/areas_v3/bound/'
cache = root / '.local/geo-download'
cache.mkdir(parents=True, exist_ok=True)
rows = {}
for name in ['100000_full.json', '100000_full_city.json']:
    file = cache / name
    if args.use_cache and file.exists():
        data = json.loads(file.read_text(encoding='utf-8'))
    else:
        with urlopen(base + name, timeout=30) as response:
            data = json.load(response)
        file.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
    for feature in data['features']:
        props = feature['properties']
        center = props.get('center')
        code = props.get('adcode')
        if not isinstance(code, int) or not props.get('name') or not center or len(center) != 2:
            continue
        rows[code] = dict(code=code, name=props['name'], level=props['level'],
                          provinceCode=int(str(code)[:2] + '0000'), longitude=center[0], latitude=center[1])
output = root / 'backend/src/main/resources/geo/centers.json'
output.parent.mkdir(parents=True, exist_ok=True)
output.write_text(json.dumps(dict(
    source='https://datav.aliyun.com/portal/school/atlas/area_selector',
    sourceFiles=[base + '100000_full.json', base + '100000_full_city.json'],
    sourceVersion='areas_v3 / 2021-05',
    usage='Local educational project; approximate administrative-center distances, not campus or travel distances.',
    centers=list(rows.values())), ensure_ascii=False, indent=2), encoding='utf-8')
print(f'Saved {len(rows)} administrative centers; {output.stat().st_size} bytes')
