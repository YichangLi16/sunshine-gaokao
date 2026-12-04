import sys, io, unittest, zipfile
from pathlib import Path
import openpyxl
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from supplement_data import layout_rows, liaison_row, document_rows, year_of, score_pdf_rows
from types import SimpleNamespace

def workbook(rows):
    b=openpyxl.Workbook();s=b.active
    for r in rows:s.append(r)
    b.create_sheet('空白表');f=io.BytesIO();b.save(f);return f.getvalue()
def asset(title,typ='xlsx'): return dict(title=title,fileType=typ,sha256='test',kind='OTHER')

class ImportLayouts(unittest.TestCase):
    def score_reader(self,title,lines):
        return SimpleNamespace(pages=[SimpleNamespace(extract_text=lambda:title+'\n分数 人数 累计\n'+lines)])
    def test_official_score_pdf_top_band(self):
        a=asset('辽宁省2026年普通高校招生考试成绩统计表(物理学科类)','pdf')
        rows,meta=score_pdf_rows(a,self.score_reader(a['title'],'708 10 10及以上\n707 4 14\n706 2 16'))
        self.assertEqual(rows[0]['raw']['分数'],'708-750');self.assertEqual(meta['totalCandidates'],16)
        self.assertEqual(a['kind'],'SCORE_SEGMENT')
    def test_art_culture_scores_cannot_enter_ordinary_pool(self):
        a=asset('辽宁省2026年普通高校招生考试成绩统计表(艺术﹒历史学科类)','pdf')
        rows,_=score_pdf_rows(a,self.score_reader(a['title'],'610 2 2\n605 3 5'))
        self.assertEqual(a['kind'],'SPECIAL_SCORE_SEGMENT');self.assertEqual(rows[0]['raw']['类别'],'艺术类')
    def test_pdf_cumulative_mismatch_is_rejected(self):
        a=asset('辽宁省2026年普通高校招生考试成绩统计表(物理学科类)','pdf')
        with self.assertRaises(ValueError):score_pdf_rows(a,self.score_reader(a['title'],'708 10 10\n707 4 17'))
    def test_pdf_duplicate_scores_are_rejected(self):
        a=asset('辽宁省2026年普通高校招生考试成绩统计表(物理学科类)','pdf')
        with self.assertRaises(ValueError):score_pdf_rows(a,self.score_reader(a['title'],'708 10 10\n708 4 14'))
    def test_multirow_placement_preserves_tiebreaks(self):
        a=asset('2025年辽宁省本科批（物理学科类）投档最低分')
        rows,meta=layout_rows(a,workbook([['2025年投档最低分'],['说明：同分排序'],['院校\n编号','招生院校','专业\n编号','招生专业','投档\n最低分','同分排序'],[None]*5+['（一）'],[None]*5+['语数成绩'],['0001','北京大学','01','计算机',690,260]]))
        self.assertEqual(len(rows),1);r=rows[0]
        self.assertEqual(r['year'],2025);self.assertEqual(r['majorCode'],'01')
        self.assertEqual(r['kind'],'PROGRAM_PLACEMENT');self.assertEqual(r['raw']['同分排序/（一）/语数成绩'],260)
        self.assertEqual(meta['emptySheets'],['空白表'])
    def test_score_top_interval_and_numeric_counts(self):
        rows,_=layout_rows(asset('2021年辽宁省（历史类）一分一段表'),workbook([['分数','人数','累计人数'],['675-750',10.,10.],[674,2,12]]))
        self.assertEqual(rows[0]['raw']['分数'],'675-750');self.assertEqual(rows[0]['raw']['本段人数'],10)
        self.assertEqual(rows[0]['subject'],'历史类');self.assertEqual(rows[0]['year'],2021)
    def test_school_location_not_candidate_scope(self):
        self.assertTrue(liaison_row({'省份':'北京','生源地':'辽宁'}))
        self.assertFalse(liaison_row({'学校':'辽宁大学','招生省份':'河北'}))
    def test_merged_school_code_preserves_directed_programs(self):
        b=openpyxl.Workbook();s=b.active;s.append(['院校编号','招生院校','录取最低分']);s.append(['0001','某校定向A',450]);s.append([None,'某校定向B',440]);s.merge_cells('A2:A3')
        f=io.BytesIO();b.save(f)
        rows,_=layout_rows(asset('2025年辽宁专科提前批物理类'),f.getvalue())
        self.assertEqual(len(rows),2);self.assertEqual(rows[1]['schoolCode'],'0001')
        self.assertIn('_合并单元格继承',rows[1]['raw'])
    def test_year_not_inferred_from_parent_directory(self):
        self.assertIsNone(year_of('普通高校说明'));self.assertEqual(year_of('2025年辽宁分数'),2025)
    def test_early_batch_and_non_numeric_composite_score(self):
        rows,_=layout_rows(asset('2023年辽宁高职（专科）提前批（物理类）录取最低分'),workbook([['院校编号','招生院校','录取最低分'],['P018','某大学','综合评价成绩613.8']]))
        self.assertEqual(rows[0]['batch'],'高职（专科）提前批');self.assertEqual(rows[0]['raw']['录取最低分'],'综合评价成绩613.8')
    def test_docx_text_tables_and_links_without_relationship_resolution(self):
        f=io.BytesIO()
        with zipfile.ZipFile(f,'w') as z:
            z.writestr('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>政策正文</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>表格内容</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>')
        rows,_=document_rows(asset('辽宁2026年政策','docx'),f.getvalue())
        self.assertEqual([r['raw']['正文'] for r in rows],['政策正文','表格内容'])

if __name__=='__main__':unittest.main()
