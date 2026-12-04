package cn.liaoning.gaokao.service;

import cn.liaoning.gaokao.web.Api;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import static org.junit.jupiter.api.Assertions.*;

class TrackQualificationTest {
    private final TrackQualification service=new TrackQualification(null,new TrackComposite());
    private static final TrackQualification.Facts PHYSICS=new TrackQualification.Facts("物理",List.of("化学","地理"),100,"passed",450,null,null);
    private static Map<String,Object> option(String track,String req,String note) {
        return Map.of("track",track,"batch",switch(track){case "art" -> "艺术类本科批";case "sport" -> "体育类本科批";default -> "普通类本科提前批A段";},
            "subject","物理类","major","测试专业","note",note,"requirement",req);
    }
    @SuppressWarnings("unchecked")
    private static List<TrackQualification.Check> checks(Map<String,Object> result) {
        return (List<TrackQualification.Check>)result.get("checks");
    }
    private static TrackQualification.Check find(Map<String,Object> result,String key) {
        return checks(result).stream().filter(c->c.key().equals(key)).findFirst().orElseThrow();
    }
    private static TrackQualification.Facts exam(String dir,Integer culture,String pro) {
        return new TrackQualification.Facts("物理",List.of("生物","化学"),null,null,culture,pro==null?null:new BigDecimal(pro),dir);
    }

    @Test void separatesInsufficientFactsFromKnownConflictsAndManualChecks() {
        var row=option("early","化学和生物学","(须面试政审合格。只招应届生。)");
        var incomplete=service.evaluate(row,new TrackQualification.Facts("物理",List.of("化学"),null,null,null,null,null));
        assertEquals("NEEDS_INFO",incomplete.get("status"));
        assertEquals("MISSING",find(incomplete,"subjects").status());
        assertEquals("MISSING",find(incomplete,"interview").status());
        var conflict=service.evaluate(row,PHYSICS);
        assertEquals("MISMATCH",conflict.get("status"));
        assertEquals("FAIL",find(conflict,"subjects").status());
        assertEquals("PASS",find(conflict,"interview").status());
        assertTrue(find(conflict,"note").evidence().contains("应届生"));
        assertEquals("REVIEW",find(conflict,"note").status());
        assertEquals("PASS",find(service.evaluate(option("ordinary","化学或生物学",""),PHYSICS),"subjects").status());
        assertEquals("REVIEW",find(service.evaluate(option("ordinary","",""),PHYSICS),"subjects").status());
    }

    @Test void checksStandaloneEnglishAndInterviewRequirementsWithoutGeneralizingConditionalNotes() {
        var explicit=option("early","不限","(要求英语语种,且英语单科成绩达到100分及以上)(须面试合格)");
        assertEquals("PASS",find(service.evaluate(explicit,PHYSICS),"english").status());
        var failed=service.evaluate(explicit,new TrackQualification.Facts("物理",null,99,"failed",null,null,null));
        assertEquals("FAIL",find(failed,"english").status());
        assertEquals("FAIL",find(failed,"interview").status());
        for (String note:List.of("(开设英语教学)","(建议英语成绩不低于100分)","(如为英语考生,英语成绩不低于100分)",
            "(英语成绩不低于100分或参加校测)","(面试安排另行通知)")) {
            var out=service.evaluate(option("early","不限",note),PHYSICS);
            assertEquals("REVIEW",out.get("status"));
            assertTrue(checks(out).stream().noneMatch(c->c.key().equals("english")||c.key().equals("interview")));
        }
        var limited=service.evaluate(option("early","不限","(英语成绩不低于100分)"),PHYSICS);
        assertEquals("MATCHED_LISTED",limited.get("status"));
    }

    @Test void refusesToApplyCandidateSelectedDirectionWithoutOptionEvidence() {
        var ambiguous=service.evaluate(option("art","不限",""),exam("design",500,"235"));
        assertEquals("REVIEW",ambiguous.get("status"));
        assertTrue(checks(ambiguous).stream().noneMatch(c->c.key().equals("professional")));
        var external=service.evaluate(option("art","不限","(戏曲类联考)"),exam("design",500,"235"));
        assertEquals("REVIEW",find(external,"exam").status());
        var partial=service.evaluate(option("art","不限","(现代舞)"),exam("dance",500,"235"));
        assertEquals("PASS",find(partial,"direction").status());
        assertEquals("REVIEW",find(partial,"note").status());
    }

    @Test void verifiesPublishedLevelsAndKeepsIndependentFailuresWhenAnotherScoreIsMissing() {
        var art=option("art","不限","(美术与设计类)(专业省统考成绩不低于240分)");
        var ok=service.evaluate(art,exam("design",258,"240.0"));
        assertEquals("MATCHED_LISTED",ok.get("status"));
        assertNotNull(ok.get("examSources"));
        var below=service.evaluate(art,exam("design",null,"239.9"));
        assertEquals("MISMATCH",below.get("status"));
        assertEquals("FAIL",find(below,"optionExam").status());
        assertEquals("PASS",find(below,"professional").status());
        assertEquals("MISSING",find(below,"culture").status());
        var otherDirection=service.evaluate(art,exam("musicEducation",450,"240"));
        assertEquals("FAIL",find(otherDirection,"direction").status());
        assertTrue(checks(otherDirection).stream().noneMatch(c->c.key().equals("professional")));
        var sport=option("sport","不限","");
        assertEquals("FAIL",find(service.evaluate(sport,exam("sport",150,"44.4")),"professional").status());
        assertEquals("PASS",find(service.evaluate(sport,exam("sport",150,"44.5")),"professional").status());
    }

    @Test void rejectsInvalidInputInsteadOfRoundingToAQualifyingScore() throws Exception {
        var json=new ObjectMapper();
        assertThrows(com.fasterxml.jackson.core.JsonProcessingException.class,
            ()->json.readValue("{\"englishScore\":100.9}",TrackQualification.Facts.class));
        assertEquals(100,json.readValue("{\"englishScore\":100}",TrackQualification.Facts.class).englishScore());
        assertNull(json.readValue("{}",TrackQualification.Facts.class).englishScore());
        for(var facts:List.of(exam("sport",150,"101"),exam("design",258,"239.99"),exam("invalid",250,"220"),
            new TrackQualification.Facts("物理",List.of("化学","化学"),null,null,null,null,null),
            new TrackQualification.Facts("历史",null,151,null,null,null,null))) {
            assertEquals(422,assertThrows(Api.Failure.class,()->service.evaluate(option("art","不限",""),facts)).status);
        }
    }

    @Test @SuppressWarnings("unchecked")
    void realBulletinEntriesResolveUnambiguouslyAcrossViewsAndStaleReferencesReturnGone() throws Exception {
        // Read the packaged public bulletins without connecting to the first-round database.
        var catalog=new TrackCatalog(new DriverManagerDataSource(),new ObjectMapper());
        var publicChecks=new TrackQualification(catalog,new TrackComposite());
        var bulletin=catalog.search("art","collection","","","",1);
        String id=(String)bulletin.get("noticeId");
        var art=(List<Map<String,Object>>)bulletin.get("items");
        var all=(List<Map<String,Object>>)catalog.search("collection","collection","",id,"",1).get("items");
        assertFalse(art.isEmpty());
        assertEquals(art,all);
        Set<String> refs=new HashSet<>();
        for (var row:art) {
            String ref=(String)row.get("optionRef");
            assertTrue(refs.add(ref)); assertTrue(ref.length()<=320);
            assertEquals(row,catalog.resolve(ref)); assertEquals("art",row.get("track")); assertEquals(id,row.get("noticeId"));
            var out=publicChecks.check(ref,null);
            assertEquals("NEEDS_INFO",out.get("status"));
            assertEquals("REVIEW",find(out,"bulletin").status());
            assertEquals(row.get("bulletinTitle"),find(out,"bulletin").evidence());
            assertEquals(410,assertThrows(Api.Failure.class,()->catalog.resolve(ref+"9")).status);
        }
        assertEquals("TRACK_OPTION_GONE",assertThrows(Api.Failure.class,()->catalog.resolve("p:old:1")).code);
    }
}
