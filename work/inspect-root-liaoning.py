from pathlib import Path
import openpyxl,hashlib,json
p=Path(r'D:\BaiduNetdiskDownload\辽宁.xlsx');book=openpyxl.load_workbook(p,read_only=True,data_only=True)
print(json.dumps({'title':p.name,'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'sheets':[{'name':s.title,'rows':s.max_row,'cols':s.max_column,'headers':list(s.iter_rows(max_row=2,values_only=True))} for s in book]},ensure_ascii=False,default=str))
book.close()
