"""Audit every displayed school and collect public, school-specific gallery URLs.

No full-size photographs are retained or published by this collector. Small QA
thumbnails live in .local. Existing curated assets are preserved. Run --publish
only after reviewing candidates and the contact sheets. HTTPS checks stay on.
"""
import argparse
import concurrent.futures as futures
import hashlib
import json
import math
import re
import time
import urllib.parse
import urllib.request
from datetime import date
from io import BytesIO
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / '.local/media-bulk'
MANIFEST = ROOT / 'frontend/src/campus-images.json'
ORIGIN = 'https://static-data.gaokao.cn'

def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))

def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + '.tmp')
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    tmp.replace(path)

def normalize(name):
    return re.sub(r'\s+', '', name).replace('（', '(').replace('）', ')')

def fetch(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'SunshineGaokao-MediaAudit/1.0'})
    with urllib.request.urlopen(req, timeout=18) as r:
        data = r.read(12 * 1024 * 1024 + 1)
        if len(data) > 12 * 1024 * 1024:
            raise ValueError('oversized response')
        return data, r.headers.get('Content-Type', ''), r.geturl()

def cached_json(url, path):
    if path.exists():
        return read(path)
    raw, _, _ = fetch(url)
    value = json.loads(raw)
    write(path, value)
    return value

def quality(item):
    title = item.get('title', '')
    score = 0
    if re.search('全景|鸟瞰|航拍|校门|校园|风光|风景|图书馆|教学楼|主楼', title): score += 30
    if re.search('宿舍|食堂|实验室|寝室|课堂|学生|活动|晚会|典礼|宣传|海报|校徽|标志|招生|logo', title, re.I): score -= 50
    return score

def safe_image_url(raw):
    url = urllib.parse.urljoin(ORIGIN, raw)
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != 'https' or parsed.hostname not in {'static-data.gaokao.cn', 'static-data.eol.cn'}:
        raise ValueError('gallery URL outside approved image hosts')
    return url

def collect(school, match):
    name = school['school']
    sid = match['school_id']
    result = {'school': name, 'code': school['code'], 'platformId': sid, 'platformName': match['name']}
    try:
        info = cached_json(f'{ORIGIN}/www/2.0/school/{sid}/info.json', WORK / 'info' / f'{sid}.json')['data']
        if str(info.get('school_id')) != str(sid): raise ValueError('metadata school ID mismatch')
        result['website'] = (info.get('school_site') or info.get('site') or '').split(',')[0].strip()
        gallery = cached_json(f'{ORIGIN}/www/2.0/school/image/{sid}.json', WORK / 'gallery' / f'{sid}.json')['data']
        candidates = [i for i in gallery.get('schoolImg', []) if str(i.get('school_id')) == str(sid) and i.get('url')]
        candidates.sort(key=quality, reverse=True)
        result['candidates'] = []
        for item in candidates:
            if quality(item) < 0: continue
            try:
                url = safe_image_url(item.get('m_url') or item['url'])
                if any(x['src'] == url for x in result['candidates']): continue
                raw, mime, final = fetch(url)
                if not mime.startswith('image/'): raise ValueError('non-image response')
                with Image.open(BytesIO(raw)) as img:
                    img.load()
                    img = ImageOps.exif_transpose(img).convert('RGB')
                    w, h = img.size
                    if min(w, h) < 150 or w / h > 4 or w / h < .8: continue
                    candidate = {'src': url, 'alt': name + ' · ' + (item.get('title') or '校园风光'),
                                 'title': item.get('title', ''), 'width': w, 'height': h,
                                 'bytes': len(raw), 'sha256': hashlib.sha256(raw).hexdigest()}
                    result['candidates'].append(candidate)
                    if len(result['candidates']) == 1:
                        img.thumbnail((256, 180))
                        img.save(WORK / 'thumbnails' / f'{school["code"]}.webp', 'WEBP', quality=75)
                if len(result['candidates']) >= 2: break
            except Exception as exc:
                result.setdefault('imageErrors', []).append(str(exc)[:180])
        result['status'] = 'ready' if result['candidates'] else 'no_gallery_photo'
    except Exception as exc:
        result['status'], result['error'] = 'error', str(exc)[:200]
    return result

def contact_sheets(results):
    ready = [x for x in results if x['status'] == 'ready']
    font = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 13)
    for page in range(math.ceil(len(ready) / 64)):
        chunk = ready[page*64:(page+1)*64]
        canvas = Image.new('RGB', (1600, 8*132), 'white'); draw = ImageDraw.Draw(canvas)
        for n, row in enumerate(chunk):
            x, y = n % 8 * 200, n // 8 * 132
            with Image.open(WORK / 'thumbnails' / f'{row["code"]}.webp') as im:
                im.thumbnail((194, 100));canvas.paste(im, (x+(194-im.width)//2, y))
            label = row['code'] + ' ' + row['school']
            draw.text((x+2, y+100), label[:14], font=font, fill='black')
            if len(label)>14: draw.text((x+2, y+115), label[14:28], font=font, fill='black')
        canvas.save(WORK / f'contact-{page+1:02}.jpg', quality=86)
    print(f'contact sheets: {math.ceil(len(ready)/64)}', flush=True)

def main():
    parser = argparse.ArgumentParser(); parser.add_argument('--publish', action='store_true'); parser.add_argument('--retry', action='store_true')
    args = parser.parse_args()
    WORK.mkdir(parents=True, exist_ok=True); (WORK/'thumbnails').mkdir(exist_ok=True)
    existing = read(MANIFEST)
    schools = read(WORK/'schools.json')
    if args.publish:
        results = read(WORK/'results.json')
        for result in results:
            if result['status'] != 'ready' or result['school'] in existing: continue
            photo = result['candidates'][0]
            existing[result['school']] = {
                'id': 'platform-' + result['platformId'], 'src': photo['src'], 'heroSrc': photo['src'], 'thumbSrc': photo['src'],
                'alt': photo['alt'], 'website': result['website'], 'credit': result.get('credit', '教育在线·掌上高考校园图库'),
                'page': result.get('sourcePage') or 'https://m.gaokao.cn/school/' + result['platformId'],
                'galleryEndpoint': result.get('galleryEndpoint', f'{ORIGIN}/www/2.0/school/image/{result["platformId"]}.json'),
                'platformSchool': result['platformName'], 'retrieved': str(date.today()),
                'original': photo['src'], 'sha256': photo['sha256'], 'remote': True,
                'cardWidth': photo['width'], 'cardHeight': photo['height'],
                'fallbackSrcs': [x['src'] for x in result['candidates'][1:]],
            }
        write(MANIFEST, existing)
        print(json.dumps({'mapped': len(existing), 'coveredCurrentSchools':sum(s['school'] in existing for s in schools)},ensure_ascii=False))
        return
    index = read(WORK/'platform.txt')['data']
    names = {normalize(x['name']): x for x in index}
    old_names = {}
    for item in index:
        for old in re.split('[,，;；]', item.get('old_name') or ''):
            if old: old_names.setdefault(normalize(old), []).append(item)
    results = read(WORK/'results.json') if (WORK/'results.json').exists() else []
    done = {x['school']:x for x in results}
    todo=[]
    for school in schools:
        name=school['school']
        if name in existing: continue
        if name in done and (not args.retry or done[name]['status']=='ready'): continue
        match=names.get(normalize(name))
        if not match and len(old_names.get(normalize(name), [])) == 1: match=old_names[normalize(name)][0]
        if not match:
            done[name]={'school':name,'code':school['code'],'status':'unmatched_name'};continue
        todo.append((school,match))
    with futures.ThreadPoolExecutor(max_workers=4) as pool:
        jobs={pool.submit(collect,*item):item for item in todo}
        for n, job in enumerate(futures.as_completed(jobs),1):
            result=job.result();done[result['school']]=result
            if n%25==0 or n==len(todo):
                write(WORK/'results.json',list(done.values()))
                print(f'{n}/{len(todo)} collected; {sum(r["status"]=="ready" for r in done.values())} ready',flush=True)
    results=sorted(done.values(),key=lambda x:x['code']);write(WORK/'results.json',results)
    contact_sheets(results)
    print(json.dumps({s:sum(r['status']==s for r in results) for s in sorted({r['status'] for r in results})}))

if __name__=='__main__': main()
