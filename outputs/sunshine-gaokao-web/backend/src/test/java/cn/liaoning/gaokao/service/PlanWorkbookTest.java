package cn.liaoning.gaokao.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;
import java.util.zip.ZipFile;
import javax.xml.parsers.DocumentBuilderFactory;
import static org.junit.jupiter.api.Assertions.*;

class PlanWorkbookTest {
    @TempDir Path directory;
    private Map<String, Document> parts(String snapshot) throws Exception {
        var factory = DocumentBuilderFactory.newInstance();
        factory.setNamespaceAware(true);
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        var parser = factory.newDocumentBuilder();
        var bytes = PlanWorkbook.write(new ObjectMapper().readTree(snapshot));
        var parts = new HashMap<String, Document>();
        Path file = Files.write(directory.resolve("plan.xlsx"), bytes);
        try (var zip = new ZipFile(file.toFile())) {
            for (var entry : zip.stream().toList()) {
                if (entry.getName().endsWith(".xml")) {
                    try (var xml = zip.getInputStream(entry)) { parts.put(entry.getName(), parser.parse(xml)); }
                }
            }
        }
        return parts;
    }

    private Element cell(Document worksheet, String address) {
        var cells = worksheet.getElementsByTagNameNS("*", "c");
        for (int i = 0; i < cells.getLength(); i++) {
            var cell = (Element) cells.item(i);
            if (address.equals(cell.getAttribute("r"))) return cell;
        }
        return fail("Missing cell " + address);
    }

    @Test void frozenRowsRetainOrderTextCodesAndFactsWithoutTreatingTextAsAFormula() throws Exception {
        var workbook = parts("""
          {"plan":{"name":"=团体 <A>&","year":2026,"version":4,
           "context":{"subject":"物理类","batch":"本科批"},
           "items":[{"id":8,"school":"甲大学","major":"专业乙","schoolCode":"0008","majorCode":"01",
              "tuition":"免收学费","count":0,"riskLevel":"保","reason":"保存时的替换理由","lockedPosition":true},
              {"id":6,"school":"甲大学","major":"=1+2","schoolCode":"0008","majorCode":"0A",
              "tuition":"5200","note":"文字 & 说明","lockedPosition":false}],
           "generation":{"items":[{"id":6,"level":"冲","reason":"旧格式理由"},{"id":8,"level":"稳","reason":"过时理由"}]}}}
          """);
        Document plan = workbook.get("xl/worksheets/sheet1.xml");
        Document reasons = workbook.get("xl/worksheets/sheet2.xml");
        assertEquals("0008",cell(plan,"B5").getTextContent());
        assertEquals("inlineStr",cell(plan,"B5").getAttribute("t"));
        assertEquals("01",cell(plan,"D5").getTextContent());
        assertEquals("0A",cell(plan,"D6").getTextContent());
        assertEquals("=1+2",cell(plan,"E6").getTextContent());
        assertEquals(0,plan.getElementsByTagNameNS("*","f").getLength());
        assertEquals(0d,Double.parseDouble(cell(plan,"G5").getTextContent()));
        assertEquals("免收学费",cell(plan,"H5").getTextContent());
        assertEquals("—",cell(plan,"G6").getTextContent());
        assertEquals(5200d,Double.parseDouble(cell(plan,"H6").getTextContent()));
        assertEquals("保",cell(plan,"I5").getTextContent());
        assertEquals("冲",cell(plan,"I6").getTextContent());
        assertEquals("位置锁定",cell(plan,"J5").getTextContent());
        assertEquals("保存时的替换理由",cell(reasons,"C5").getTextContent());
        assertEquals("旧格式理由",cell(reasons,"C6").getTextContent());
        assertEquals("文字 & 说明",cell(reasons,"D6").getTextContent());
        assertTrue(cell(plan,"A2").getTextContent().contains("=团体 <A>&"));
    }

    @Test void emptyVersionHasPrintableHeadingsAndExplicitEmptyState() throws Exception {
        var workbook = parts("""
          {"plan":{"name":"空白计划","version":1,"items":[]},"savedAt":"2026-11-30T10:11:12+08:00"}
          """);
        var defined = workbook.get("xl/workbook.xml").getElementsByTagNameNS("*","definedName");
        assertEquals(2,defined.getLength());
        assertTrue(cell(workbook.get("xl/worksheets/sheet2.xml"),"A3").getTextContent().contains("此版本未记录核对结果"));
        for (String entry : new String[]{"xl/worksheets/sheet1.xml","xl/worksheets/sheet2.xml"}) {
            var sheet = workbook.get(entry);
            assertTrue(cell(sheet,"A2").getTextContent().contains("第 1 版"));
            assertTrue(cell(sheet,"A2").getTextContent().contains("2026-11-30 10:11"));
            assertEquals("此版本尚未添加志愿。",cell(sheet,"A5").getTextContent());
            var page = (Element)sheet.getElementsByTagNameNS("*","pageSetup").item(0);
            assertEquals("1",page.getAttribute("fitToWidth"));
            assertEquals("landscape",page.getAttribute("orientation"));
            var pane = (Element)sheet.getElementsByTagNameNS("*","pane").item(0);
            assertEquals("frozen",pane.getAttribute("state"));
            assertEquals(4d,Double.parseDouble(pane.getAttribute("ySplit")));
        }
    }

    @Test void savedChecksFollowOptionIdsAndCountAnOptionInBothSeverities() throws Exception {
        var sheet = parts("""
          {"plan":{"name":"人工草案","version":2,"items":[{"id":72},{"id":71}]},
           "review":{"counts":{"BLOCK":1,"REVIEW":1},"issues":[
             {"id":71,"severity":"BLOCK","message":"缺少化学"},
             {"id":71,"severity":"REVIEW","message":"需核对外语要求"},
             {"id":72,"severity":"PREFERENCE","message":"地区偏好"}]}}
          """).get("xl/worksheets/sheet2.xml");
        assertTrue(cell(sheet,"A3").getTextContent().contains("冲突 1 项，需核对 1 项"));
        assertEquals("无冲突或核对提醒",cell(sheet,"F5").getTextContent());
        assertEquals("冲突 · 缺少化学\n需核对 · 需核对外语要求",cell(sheet,"F6").getTextContent());
    }
}
