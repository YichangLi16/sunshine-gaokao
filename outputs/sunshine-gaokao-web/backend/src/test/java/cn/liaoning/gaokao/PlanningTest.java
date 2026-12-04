package cn.liaoning.gaokao;
import cn.liaoning.gaokao.service.Generator;import org.junit.jupiter.api.Test;import java.util.List;import static org.junit.jupiter.api.Assertions.*;
class PlanningTest {
 @Test void restrictedPlanCategoriesNeedSeparateEligibility(){assertFalse(Generator.ordinaryEligibility("(师范类)(地方专项计划)"));assertFalse(Generator.ordinaryEligibility("(民族班)"));assertFalse(Generator.ordinaryEligibility("(高水平运动队)"));assertTrue(Generator.ordinaryEligibility("(师范类)"));assertTrue(Generator.ordinaryEligibility(null));}
 @Test void riskBoundariesAreUnambiguous(){assertEquals("冲",Generator.band(1.25));assertNull(Generator.band(1.25001));assertEquals("稳",Generator.band(1.05));assertEquals("稳",Generator.band(.85));assertEquals("保",Generator.band(.8499));assertEquals("保",Generator.band(.60));assertNull(Generator.band(.59));}
 @Test void subjectRequirementsAreConjunctive(){assertTrue(Generator.subjects("物理,化学,生物","物理",List.of("化学","生物")));assertFalse(Generator.subjects("物理,化学,生物","物理",List.of("化学","地理")));assertFalse(Generator.subjects("历史","物理",List.of("化学","生物")));}
 @Test void politicalAliasAndMissingRequirements(){assertTrue(Generator.subjects("历史,政治","历史",List.of("思想政治","地理")));assertFalse(Generator.subjects(null,"历史",List.of("思想政治","地理")));assertFalse(Generator.subjects("","历史",List.of("思想政治","地理")));}
}
