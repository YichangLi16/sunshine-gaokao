from pathlib import Path
import openpyxl, json
root=Path(r'D:\BaiduNetdiskDownload\06、辽宁-2026志愿填报资料【先保存才能用】\06、辽宁-2026志愿填报资料【永久更新】\2、辽宁录取录取22-25【持续更新】')
for name in ['22-25年全国高校在辽宁的专业录取分数.xlsx','22-25年全国高校在辽宁的招生计划.xlsx','一分一段/辽宁2025年的一分一段表.xlsx']:
    book=openpyxl.load_workbook(root/name,read_only=True,data_only=True)
    print(name,book.sheetnames)
    for sheet in book:
        print('SHEET',sheet.title,'rows',sheet.max_row,'cols',sheet.max_column)
        for row in sheet.iter_rows(min_row=1,max_row=6,values_only=True): print(json.dumps(row,ensure_ascii=False,default=str))
    book.close()
