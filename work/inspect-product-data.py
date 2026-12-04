from pathlib import Path
import openpyxl,json
roots=[Path(r'D:\BaiduNetdiskDownload\25分数线与招生计划'),Path(r'D:\BaiduNetdiskDownload\一分一段表')]
for root in roots:
 for file in root.glob('*.xlsx'):
  book=openpyxl.load_workbook(file,read_only=True,data_only=True)
  print(json.dumps({'file':str(file),'sheets':[{'name':s.title,'rows':s.max_row,'cols':s.max_column,'head':list(s.iter_rows(max_row=3,values_only=True))} for s in book]},ensure_ascii=False,default=str))
  book.close()
