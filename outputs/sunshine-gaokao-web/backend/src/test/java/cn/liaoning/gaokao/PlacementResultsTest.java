package cn.liaoning.gaokao;
import cn.liaoning.gaokao.service.PlanningData;
import org.junit.jupiter.api.Test;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
class PlacementResultsTest {
 private final List<Map<String,Object>> segments=List.of(Map.of("low",586,"high",586,"rankLow",18246,"rankHigh",18580));
 @Test void preservesScoreBandInsteadOfInventingAnExactRank(){var result=PlanningData.placementResult(2026,586,segments);assertEquals(18246,result.get("rankLow"));assertEquals(18580,result.get("rankHigh"));assertFalse(result.containsKey("rank"));assertEquals("PLACEMENT_MINIMUM",result.get("type"));}
 @Test void missingBandStillAllowsScoreDisplay(){var result=PlanningData.placementResult(2026,"587",segments);assertEquals(587.0,result.get("score"));assertFalse(result.containsKey("rankLow"));}
 @Test void missingOrInvalidScoresAreNotZeroRank(){for(Object score:List.of("—",0,-1,751,"NaN","Infinity"))assertNull(PlanningData.placementResult(2026,score,segments));assertNull(PlanningData.placementResult(2026,null,segments));}
}
