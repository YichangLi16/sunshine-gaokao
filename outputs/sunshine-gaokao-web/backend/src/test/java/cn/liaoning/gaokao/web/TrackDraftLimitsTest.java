package cn.liaoning.gaokao.web;

import static org.junit.jupiter.api.Assertions.*;
import java.util.*;
import org.junit.jupiter.api.Test;

class TrackDraftLimitsTest {
    @Test void collegeChoicesKeepSeparateOrderedMajorsAndAnExplicitAdjustment() {
        var a=BatchRules2026.forLabel("普通类本科提前批A段");
        TrackDrafts.limits(a,List.of("0101","0101","0102"),Map.of("0101",false));
        assertThrows(Api.Failure.class,()->TrackDrafts.limits(a,List.of("0101","0102","0101"),Map.of()));
        assertThrows(Api.Failure.class,()->TrackDrafts.limits(a,List.of("0101"),Map.of("9999",true)));
    }
    @Test void separatelyCountArtAndSportVacanciesWithOfficialAliases() {
        var art=BatchRules2026.forLabel("艺术类专科批");
        assertEquals(30,art.slots());
        assertEquals(art,BatchRules2026.forLabel("艺术类高职（专科）批"));
        var sport=BatchRules2026.forLabel("体育类本科批");
        TrackDrafts.limits(sport,Collections.nCopies(50,"0101"),Map.of());
        assertThrows(Api.Failure.class,()->TrackDrafts.limits(sport,Collections.nCopies(51,"0101"),Map.of()));
        assertThrows(Api.Failure.class,()->TrackDrafts.limits(art,List.of("0101"),Map.of("0101",true)));
        assertThrows(Api.Failure.class,()->BatchRules2026.forLabel("其他批次"));
    }
}
