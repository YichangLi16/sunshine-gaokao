from pathlib import Path
import openpyxl,json,hashlib
root=Path(r'D:\BaiduNetdiskDownload\06、辽宁-2026志愿填报资料【先保存才能用】\06、辽宁-2026志愿填报资料【永久更新】\2、辽宁录取录取22-25【持续更新】')
dest=Path('outputs/sunshine-gaokao-prototype/src')
schools=['东北大学','大连理工大学','大连海事大学','辽宁大学','沈阳航空航天大学','沈阳工业大学','大连交通大学','辽宁科技大学','沈阳理工大学','辽宁工程技术大学','沈阳建筑大学','沈阳师范大学']
records={}; selected=[]; allrows=[]
file=root/'22-25年全国高校在辽宁的专业录取分数.xlsx'
book=openpyxl.load_workbook(file,read_only=True,data_only=True)
for n,row in enumerate(book.active.iter_rows(min_row=2,values_only=True),2):
    year,school,code,subject,batch,major,mcode,_,note,req,admitted,score,rank,region,kind,*_=row
    if school not in schools or subject!='物理类' or batch!='本科批':continue
    records.setdefault((school,major),[]).append({'year':int(year),'score':score,'rank':rank,'row':n,'requirement':req})
    if str(year)=='2025' and any(x in major for x in ['计算机','软件工程','电子信息','自动化']):
        allrows.append({'school':school,'code':str(code),'subject':subject,'batch':batch,'major':major,'majorCode':str(mcode),'requirement':req,'score2025':score,'rank2025':rank,'region':region,'kind':kind,'sourceRow':n,'note':note})
book.close()
for school in schools:
    choices=[x for x in allrows if x['school']==school]
    choices.sort(key=lambda x:(len(x['major']),x['major']))
    selected+=choices[:2]
plans={}
planfile=root/'22-25年全国高校在辽宁的招生计划.xlsx'
book=openpyxl.load_workbook(planfile,read_only=True,data_only=True)
for n,r in enumerate(book.active.iter_rows(min_row=2,values_only=True),2):
    if r[1] in schools and r[3]=='物理类' and r[4]=='本科批':
        plans[(str(r[0]),r[1],r[6])]={'count':r[11],'fee':r[13],'requirement':r[10],'row':n,'type':r[5]}
book.close()
for i,item in enumerate(selected):
    item['id']=f'LN-{item["code"]}-{item["majorCode"]}'
    item['history']=sorted(records[(item['school'],item['major'])],key=lambda x:x['year'])
    item['plan']=plans.get(('2025',item['school'],item['major']),{})
    item['source']='22-25年全国高校在辽宁的专业录取分数.xlsx'
segments=[]
book=openpyxl.load_workbook(root/'一分一段/辽宁2025年的一分一段表.xlsx',read_only=True,data_only=True)
for n,r in enumerate(book.active.iter_rows(min_row=2,values_only=True),2):
    if r[1]=='物理类' and str(r[4]).isdigit():segments.append({'score':int(r[4]),'count':r[5],'cumulative':r[6],'interval':r[7],'row':n})
book.close()
payload={'items':selected,'segments':segments,'provenance':{'sourceDirectory':str(root),'recordsFile':file.name,'planFile':planfile.name,'recordSha256':hashlib.sha256(file.read_bytes()).hexdigest(),'planSha256':hashlib.sha256(planfile.read_bytes()).hexdigest(),'sheet':'Sheet1','status':'用户提供的本地资料，尚未完成官方核验；历史可比性及可用时间未核验。','sampleCount':len(selected)}}
(dest/'local-data.json').write_text(json.dumps(payload,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'samples':len(selected),'schools':[x['school'] for x in selected],'segments':len(segments)},ensure_ascii=False))
