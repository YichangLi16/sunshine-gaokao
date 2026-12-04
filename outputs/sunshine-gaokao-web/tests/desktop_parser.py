"""Regression cases for year-grouped fields, province scope, and predicted ranks."""
import importlib.util, unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('desktop_parser',Path(__file__).resolve().parents[1]/'scripts/prepare-desktop-supplement.py')
p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)

class ParserTest(unittest.TestCase):
    def fixture(self, province='辽宁'):
        return [
            ['2026年招生计划',None,None,None,None,None,None,None,None,None,'2026年专业数据','2025年专业录取数据',None,None,'2024年专业录取数据',None,None,'院校基础信息'],
            ['年份','生源地','批次','科类','院校代码','院校名称','专业代码','专业全称','计划人数','选科要求','26年预估位次','录取人数','最低分','最低位次','录取人数','最低分','最低位次','所在省'],
            [2026,province,'普通类本科批','物理','0001','北京大学','48','理科试验班类',30,'化学',99,25,695,58,22,702,47,'北京']]
    def parse(self, rows):
        return list(p.parse_sheet('Sheet1',rows,'sha',{'sheets':[],'outsideLiaoning':0}))
    def test_plan_counts_and_observations_keep_their_years(self):
        row=self.parse(self.fixture())[0];d=row['raw']
        self.assertEqual((row['year'],row['kind'],row['batch']),(2026,'ENROLLMENT_PLAN','本科批'))
        self.assertEqual(d['计划人数'],30)
        self.assertEqual((d['2025录取人数'],d['2024录取人数']),(25,22))
        self.assertEqual((d['2025最低位次'],d['2024最低位次']),(58,47))
        self.assertNotIn('2026最低位次',d)
        self.assertEqual(d['_原始字段']['2026年专业数据/26年预估位次'],99)
    def test_university_location_does_not_exclude_liaoning_applicants(self):
        self.assertEqual(len(self.parse(self.fixture())),1)
        self.assertEqual(self.parse(self.fixture('河北')),[])
    def test_conflicting_content_year_fails(self):
        rows=self.fixture();rows[-1][0]=2025
        with self.assertRaises(ValueError):self.parse(rows)
    def test_numeric_historical_text_and_codes(self):
        rows=[['年份','院校代码','院校名称','专业代码','专业','科类','批次','最低位次','最低分数'],[2025,1,'北京大学','01','计算机','物理类','本科批','8,439','618']]
        row=self.parse(rows)[0]
        self.assertEqual(row['raw']['最低位次'],8439)
        self.assertEqual(row['raw']['最低分数'],618)
        self.assertEqual(row['schoolCode'],'0001')

if __name__=='__main__':unittest.main()
