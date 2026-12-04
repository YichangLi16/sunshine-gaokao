"""Complete the baseline inventory: official multi-row sheets, policy text, images and ZIPs.

Run after prepare_data.py. Originals are never changed. Archive members are content
addressed; no archive path is used as an extraction destination. Documents are data,
never executable instructions. OCR is retained as transcription, not policy rules.
"""
from pathlib import Path
from collections import Counter
from xml.etree import ElementTree as ET
import hashlib, io, json, re, os, zipfile
import openpyxl

PROJECT = Path(__file__).resolve().parents[1]
OUT = PROJECT / '.local/import'
ROOT = Path(os.environ.get('GK_SOURCE_ROOT', r'D:\BaiduNetdiskDownload'))
NS = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
SUPPORTED = {'.xlsx', '.docx', '.pdf', '.jpg', '.jpeg', '.png', '.txt', '.csv', '.zip'}

def digest(data): return hashlib.sha256(data).hexdigest()
def clean(v): return re.sub(r'\s+', '', str(v)) if v is not None else ''
def year_of(title):
    years = re.findall(r'(?<!\d)(20\d{2})(?!\d)', title)
    return int(years[0]) if years and len(set(years)) == 1 else None
def subject_of(title):
    return '物理类' if '物理' in title else '历史类' if '历史' in title else ''
def batch_of(title):
    level = '高职（专科）' if '专科' in title or '高职' in title else '本科' if '本科' in title else ''
    return level + ('提前批' if '提前批' in title else '批') if level else ''
def liaison_row(raw):
    # Generic 省份 / 所在省 can mean university location: never filter on those.
    for key in ('生源地', '生源省份', '考生省份', '招生省份', '报考省份'):
        if raw.get(key) is not None and clean(raw[key]):
            if clean(raw[key]) not in ('辽宁', '辽宁省', 'L辽宁', '21', '210000'): return False
    return True
def record(asset, sheet, number, raw, **fields):
    return dict(sha256=asset['sha256'], kind=asset['kind'], sheet=sheet, row=number,
                year=fields.pop('year', year_of(asset['title'])), subject=fields.pop('subject', ''),
                batch=fields.pop('batch', ''), schoolCode=fields.pop('schoolCode', None),
                schoolName=fields.pop('schoolName', None), majorCode=fields.pop('majorCode', None),
                majorName=fields.pop('majorName', None), issue=fields.pop('issue', None), raw=raw, **fields)

def layout_rows(asset, data):
    book = openpyxl.load_workbook(io.BytesIO(data), read_only=False, data_only=True)
    result, notes, failures, empty = [], [], [], []
    try:
        for sheet in book:
            rows = list(sheet.iter_rows(values_only=True))
            merged_values={}
            for region in sheet.merged_cells.ranges:
                # Forward-fill only explicitly merged school/code cells, never guessed blanks.
                if region.min_col==region.max_col and region.min_col<=2:
                    value=sheet.cell(region.min_row,region.min_col).value
                    for row_num in range(region.min_row+1,region.max_row+1):
                        merged_values[(row_num,region.min_col-1)]=value
            if not any(any(clean(c) for c in row) for row in rows): empty.append(sheet.title); continue
            header = None
            for i, row in enumerate(rows[:15]):
                keys = [clean(v) for v in row]
                if ('院校编号' in keys and '招生院校' in keys) or ('分数' in keys and '累计人数' in keys):
                    header, keys = i, keys; break
            if header is None: failures.append(sheet.title); continue
            score = '累计人数' in keys
            dtype = 'SCORE_SEGMENT' if score else 'PROGRAM_PLACEMENT' if '招生专业' in keys else 'INSTITUTION_RECORD'
            asset['kind'] = dtype
            y = year_of(asset['title'])
            if y is None: failures.append(sheet.title + ': 无唯一内容年份'); continue
            # Official sheets have three header rows. Capture tie-break fields verbatim.
            if not score:
                for j in range(len(keys)):
                    if j >= 5:
                        parts = [clean(rows[k][j]) for k in range(header, min(header+3,len(rows))) if j < len(rows[k]) and clean(rows[k][j])]
                        keys[j] = '/'.join(parts) or f'列{j+1}'
            note = {'sheet':sheet.title, 'headerRow':header+1,
                    'titleAndNotes': [' | '.join(str(v) for v in row if v is not None) for row in rows[:header]],
                    'headers':keys, 'yearBasis':'文件标题', 'batchBasis':'文件标题'}
            notes.append(note)
            for number, original_row in enumerate(rows[header+1:],header+2):
                row=list(original_row)
                filled={}
                for j in range(min(2,len(row))):
                    if row[j] is None and (number,j) in merged_values:
                        row[j]=merged_values[(number,j)];filled[keys[j]]=row[j]
                if not row or not clean(row[0]): continue
                if score:
                    if not re.fullmatch(r'\d+(?:\.0)?(?:[-—～]\d+)?',clean(row[0])): continue
                elif not re.fullmatch(r'[A-Za-z0-9]{1,8}(?:\.0)?',clean(row[0])): continue
                raw = {keys[j] or f'列{j+1}': v for j,v in enumerate(row) if j < len(keys)}
                if filled:raw['_合并单元格继承']=filled
                if not liaison_row(raw): continue
                if score:
                    raw['本段人数'] = int(raw['人数']) if isinstance(raw.get('人数'),(int,float)) else raw.get('人数')
                    for key in ('分数','累计人数'):
                        if isinstance(raw.get(key),(int,float)) and float(raw[key]).is_integer(): raw[key]=int(raw[key])
                raw['_范围'] = '辽宁'; raw['_年份依据'] = asset['title']
                result.append(record(asset,sheet.title,number,raw,year=y,subject=subject_of(asset['title']),
                    batch=batch_of(asset['title']),schoolCode=clean(raw.get('院校编号')) or None,
                    schoolName=raw.get('招生院校'),majorCode=clean(raw.get('专业编号')) or None,majorName=raw.get('招生专业')))
    finally: book.close()
    return result, dict(sheetMetadata=notes, emptySheets=empty, unsupportedSheets=failures)

_ocr = None
def score_pdf_rows(asset, reader):
    """Parse the official multi-column culture-score table, with cumulative validation."""
    texts=[page.extract_text() or '' for page in reader.pages]
    title=next((line.strip() for line in texts[0].splitlines() if '普通高校招生考试成绩统计表' in line),'')
    if not title or '辽宁省' not in title: return None
    year=year_of(title);subject=subject_of(title)
    if year is None or not subject: raise ValueError('成绩统计表缺少唯一年度或科类')
    category='体育类' if '体育' in title else '艺术类' if '艺术' in title else '普通类'
    asset['kind']='SCORE_SEGMENT' if category=='普通类' else 'SPECIAL_SCORE_SEGMENT'
    result=[]
    for page,text in enumerate(texts,1):
        for number,line in enumerate(text.splitlines(),1):
            m=re.fullmatch(r'\s*(\d{1,3})(及以上)?\s+([\d,]+)\s+([\d,]+)(及以上)?\s*',line)
            if not m: continue
            score,count,cumulative=int(m[1]),int(m[3].replace(',','')),int(m[4].replace(',',''))
            upper=750 if m[2] or m[5] else score
            raw={'分数':f'{score}-{upper}' if upper!=score else score,'本段人数':count,'累计人数':cumulative,
                 '类别':category,'统计口径':'文化课总分与政策加分之和','原文行':line,'PDF页码':page,'原标题':title}
            result.append(record(asset,f'第{page}页',number,raw,year=year,subject=subject))
    previous=0;last_score=751
    for row in sorted(result,key=lambda r:int(str(r['raw']['分数']).split('-')[0]),reverse=True):
        raw=row['raw'];low=int(str(raw['分数']).split('-')[0]);count=raw['本段人数'];total=raw['累计人数']
        if not 0<=low<last_score or count<0 or total-previous!=count:
            raise ValueError(f'成绩表分段/累计不一致: {title} {raw}')
        previous=total;last_score=low
    if not result: raise ValueError('成绩统计表无有效数据行')
    return result,dict(category=category,pages=len(texts),tableTitle=title,totalCandidates=previous,cumulativeValidated=True)

def ocr(data):
    global _ocr
    cache = OUT/'ocr'; cache.mkdir(exist_ok=True)
    target = cache/(digest(data)+'.json')
    if target.exists(): return json.loads(target.read_text(encoding='utf8'))
    from rapidocr_onnxruntime import RapidOCR
    from PIL import Image
    import numpy as np
    if _ocr is None: _ocr = RapidOCR(intra_op_num_threads=2, inter_op_num_threads=2)
    arr=np.array(Image.open(io.BytesIO(data)).convert('RGB'))[:,:,::-1].copy()
    lines,_ = _ocr(arr)
    value = [{'text':x[1], 'confidence':float(x[2]),'box':x[0]} for x in (lines or [])]
    target.write_text(json.dumps(value,ensure_ascii=False),encoding='utf8')
    return value

def document_rows(asset, data):
    ext = asset['fileType']; rows=[]; links=[]; media=[]
    if ext == 'docx':
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            xml = ET.fromstring(z.read('word/document.xml'))
            # XML traversal also handles broken external relationships and table cells.
            for i,p in enumerate(xml.findall('.//w:p',NS),1):
                value=''.join(p.itertext()).strip()
                if value: rows.append(record(asset,'正文段落',i,{'正文':value,'段落':i,'提取方式':'DOCX XML'}))
            for name in z.namelist():
                if name.endswith('.rels'):
                    for r in ET.fromstring(z.read(name)):
                        if r.get('TargetMode')=='External' and r.get('Target','').startswith(('http://','https://')):
                            links.append(r.get('Target'))
                if name.startswith('word/media/') and Path(name).suffix.lower() in ('.png','.jpg','.jpeg'):
                    picture=z.read(name); transcription=ocr(picture)
                    media.append({'part':name,'sha256':digest(picture),'bytes':len(picture),'ocrLines':len(transcription)})
                    rows.append(record(asset,'内嵌图片',len(media),{'文档内路径':name,'文字识别':transcription,'性质':'附件图像转录，非结构化招生规则'}))
            for i,link in enumerate(sorted(set(links)),1): rows.append(record(asset,'文档链接',i,{'链接':link}))
    elif ext == 'pdf':
        from pypdf import PdfReader
        reader=PdfReader(io.BytesIO(data))
        score_result=score_pdf_rows(asset,reader)
        if score_result is not None: return score_result
        for i,page in enumerate(reader.pages,1):
            value=(page.extract_text() or '').strip()
            if not value: raise ValueError(f'第{i}页需要扫描件OCR')
            rows.append(record(asset,'PDF页面',i,{'正文':value,'页码':i,'提取方式':'PDF文本层'}))
    elif ext in ('jpg','jpeg','png'):
        transcription=ocr(data)
        if not transcription: raise ValueError('未识别到图片正文')
        rows.append(record(asset,'图片文字',1,{'文字识别':transcription,'性质':'参考图文，不作为录取保证或正式算法参数'}))
    elif ext == 'txt':
        try: value=data.decode('utf-8-sig')
        except UnicodeDecodeError: value=data.decode('gb18030')
        for i,line in enumerate(value.splitlines(),1):
            if line.strip(): rows.append(record(asset,'正文',i,{'正文':line}))
    else: raise ValueError('暂不支持该格式的正文解析')
    return rows, dict(embeddedImages=media,externalLinks=sorted(set(links)))

def archive_name(info):
    if info.flag_bits & 0x800: return info.filename
    try: return info.filename.encode('cp437').decode('gb18030')
    except (UnicodeError,LookupError): return info.filename

def main():
    manifest=json.loads((OUT/'manifest.json').read_text(encoding='utf8'))
    coverage=json.loads((OUT/'coverage.json').read_text(encoding='utf8'))
    known={a['sha256'] for a in manifest}; completed={a['sha256'] for a in coverage['imports']}
    archived_bytes={}; archive_summaries=[]; archive_records=[]
    # Expand only Liaoning-scoped archives; archive member suffixes never execute.
    for asset in list(manifest):
        if asset['fileType']!='zip': continue
        inventory=[]
        with zipfile.ZipFile(asset['path']) as z:
            for info in z.infolist():
                if info.is_dir(): continue
                name=archive_name(info)
                if Path(name).suffix.lower() not in SUPPORTED: continue
                if info.file_size>300*1024*1024: raise ValueError('压缩成员超过300MB，请单独展开检查: '+name)
                data=z.read(info);h=digest(data); duplicate=h in known
                entry={'path':asset['path']+'!/'+name,'title':Path(name).stem,'fileType':Path(name).suffix[1:].lower(),
                       'bytes':len(data),'sha256':h,'kind':'POLICY' if Path(name).suffix.lower() in ('.docx','.pdf') else 'REFERENCE_DOCUMENT',
                       'selected':False,'filenameYears':sorted(set(re.findall(r'20\d{2}',Path(name).name)))}
                manifest.append(entry);inventory.append({'path':name,'sha256':h,'bytes':len(data),'duplicate':duplicate})
                if not duplicate: archived_bytes[h]=data;known.add(h)
        asset.update(selected=True,kind='ARCHIVE_INDEX',parserVersion='archive-v1')
        archive_records.extend(record(asset,'压缩包目录',i,entry,year=None) for i,entry in enumerate(inventory,1))
        archive_summaries.append({'title':asset['title'],'members':len(inventory),'duplicates':sum(x['duplicate'] for x in inventory)})
        coverage['imports'].append({'title':asset['title'],'sha256':asset['sha256'],'kind':asset['kind'],'rows':len(inventory),'years':{},'subjects':{},'issues':{},'parserVersion':'archive-v1'})
        completed.add(asset['sha256'])
    failures=[]; seen=set(completed); added=0
    with (OUT/'rows.jsonl').open('a',encoding='utf8') as dest:
        for r in archive_records: dest.write(json.dumps(r,ensure_ascii=False,default=str)+'\n')
        for asset in manifest:
            h=asset['sha256']
            if h in seen: continue
            seen.add(h)
            try:
                data=archived_bytes.get(h)
                if data is None: data=Path(asset['path']).read_bytes()
                if asset['fileType']=='xlsx':
                    rows,metadata=layout_rows(asset,data);version='xlsx-layout-v2'
                else:
                    asset['kind']='POLICY' if asset['fileType'] in ('docx','pdf') and '文件使用方法' not in asset['title'] else 'REFERENCE_DOCUMENT'
                    rows,metadata=document_rows(asset,data);version='document-v1'
                if not rows or metadata.get('unsupportedSheets'): raise ValueError('未完整解析: '+str(metadata))
                asset.update(selected=True,parserVersion=version)
                for row in rows: dest.write(json.dumps(row,ensure_ascii=False,default=str)+'\n')
                counts=Counter(str(r['year']) for r in rows if r['year']);subjects=Counter(r['subject'] for r in rows if r['subject'])
                coverage['imports'].append(dict(title=asset['title'],sha256=h,kind=asset['kind'],rows=len(rows),years=dict(counts),subjects=dict(subjects),issues={},parserVersion=version,**metadata))
                completed.add(h);added+=len(rows)
                print(json.dumps({'title':asset['title'],'kind':asset['kind'],'rows':len(rows)},ensure_ascii=False),flush=True)
            except Exception as e:
                failures.append({'path':asset['path'],'reason':str(e)})
    coverage.update(files=len(manifest),uniqueFiles=len(known),duplicateLocations=len(manifest)-len(known),
                    unparsed=failures,archives=archive_summaries,additionalRows=added+len(archive_records),
                    originalFileLocations=sum('!/' not in a['path'] for a in manifest),
                    archiveFileLocations=sum('!/' in a['path'] for a in manifest),
                    contentYears=sorted({int(y) for r in coverage['imports'] for y in r.get('years',{}) if y!='None'}))
    selected_paths={a['path'] for a in manifest}
    coverage['excludedFiles']=[{'path':str(p),'reason':'不在辽宁资料范围内'} for p in sorted(ROOT.rglob('*')) if p.is_file() and str(p) not in selected_paths and not p.name.endswith('.source.json')]
    (OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False),encoding='utf8')
    (OUT/'coverage.json').write_text(json.dumps(coverage,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps({'uniqueFiles':len(known),'parsedFiles':len(completed),'additionalRows':coverage['additionalRows'],'unparsed':failures,'archives':archive_summaries},ensure_ascii=False))
    if failures: raise SystemExit('仍有未完整解析的资料；已写入 coverage.json，不自动宣布全量导入成功。')

if __name__=='__main__': main()
