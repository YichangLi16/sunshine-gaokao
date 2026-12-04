package cn.liaoning.gaokao;

import cn.liaoning.gaokao.mapper.Store;
import cn.liaoning.gaokao.service.Generator;
import cn.liaoning.gaokao.service.PlanningData;
import cn.liaoning.gaokao.service.Plans;
import cn.liaoning.gaokao.service.Profiles;
import cn.liaoning.gaokao.service.PreferenceExpansion;
import cn.liaoning.gaokao.service.HybridRanker;
import cn.liaoning.gaokao.web.Api;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import javax.sql.DataSource;
import java.lang.reflect.Proxy;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/** Isolated review fixtures: no database, credentials, network or paid-model access. */
class PlanningReviewTest {
 private static final ObjectMapper JSON = new ObjectMapper();

 @Test void budgetMustRejectNonFiniteTuition() throws Exception {
  var fixture = new Fixture(List.of(candidate(1L, "NaN", "物理,化学", "辽宁", "计算机科学与技术")));
  var failure = assertThrows(Api.Failure.class, () -> fixture.generate(10_000, "辽宁", "计算机"));
  assertEquals("NO_CANDIDATES", failure.code);
 }

 @Test void generatorPreservesAllExplicitHardFilters() throws Exception {
  var fixture = new Fixture(List.of(
   candidate(1L, "5000", "物理,化学", "辽宁", "计算机科学与技术"),
   candidate(2L, "5000", "历史", "辽宁", "计算机科学与技术"),
   candidate(3L, "5000", "物理,化学", "吉林", "计算机科学与技术"),
   candidate(4L, "5000", "物理,化学", "辽宁", "临床医学"),
   candidate(5L, "10001", "物理,化学", "辽宁", "计算机科学与技术"),
   candidate(6L, "详见章程", "物理,化学", "辽宁", "计算机科学与技术")));
  fixture.generate(10_000, "辽宁", "计算机");
  assertEquals(List.of(1L), fixture.savedIds);
 }

 @Test void generatorUsesHistoricalYearsAndDropsUnselectedDetails() throws Exception {
  var fixture = new Fixture(List.of(candidate(1L, "5000", "物理,化学", "辽宁", "计算机科学与技术")));
  fixture.generate(10_000, "辽宁", "计算机");
  var analysis = JSON.readTree(fixture.analysis);
  assertEquals(1, analysis.path("generated").asInt());
  assertFalse(analysis.path("items").get(0).has("details"));
  var years = new HashSet<Integer>();
  for (var history : analysis.path("items").get(0).path("history")) years.add(history.path("year").asInt());
  assertEquals(Set.of(2023, 2024), years);
  assertFalse(fixture.analysis.contains("target-year-outcome"));
 }

 @Test void invalidGenerationControlsFailBeforeReadingAnyProfile() {
  var fixture = new Fixture(List.of());
  for (var input : List.of(
   new Generator.Input(5, "BALANCED", "", "", null),
   new Generator.Input(61, "BALANCED", "", "", null),
   new Generator.Input(12, "UNKNOWN", "", "", null),
   new Generator.Input(12, null, "", "", null),
   new Generator.Input(12, "SAFE", "", "", -1))) {
   var failure = assertThrows(Api.Failure.class, () -> fixture.generator.generate(1L, input, "review"));
   assertEquals("INVALID_GENERATION", failure.code);
  }
  assertEquals(0, fixture.profileReads);
 }

 @Test void fills112WithoutRepeatingOrInventingCandidates() throws Exception {
  var rows=new ArrayList<Map<String,Object>>();for(long i=1;i<=150;i++)rows.add(candidate(i,"5000","物理,化学","辽宁","计算机科学与技术"));
  var fixture=new Fixture(rows);fixture.generate(10000,"辽宁","计算机");
  assertEquals(112,fixture.savedIds.size());assertEquals(112,new HashSet<>(fixture.savedIds).size());
  assertEquals(0,JSON.readTree(fixture.analysis).path("vacancies").asInt());
 }
 @Test void only2026CanGenerate() {
  var fixture=new Fixture(List.of());var failure=assertThrows(Api.Failure.class,()->fixture.generator.generate(1,new Generator.Input(112,"BALANCED","","",null,2025,true,true),"test"));
  assertEquals("INVALID_YEAR",failure.code);assertEquals(0,fixture.profileReads);
 }
 @Test void aiOrderingCannotChangeEligibilityOrTier() throws Exception {
  var fixture=new Fixture(List.of(candidate(1,"5000","物理,化学","辽宁","计算机科学与技术"),candidate(2,"5000","历史","辽宁","计算机科学与技术"),candidate(3,"5000","物理,化学","辽宁","计算机科学与技术")));
  var hybrid=new cn.liaoning.gaokao.service.HybridRanker(JSON){@Override public Map<String,Object> rank(String m,String r,List<Map<String,Object>> rows){assertEquals(List.of(1L,3L),rows.stream().map(x->x.get("id")).toList());return Map.of("status","APPLIED","order",List.of(3L,1L));}};
  var field=Generator.class.getDeclaredField("hybrid");field.setAccessible(true);field.set(fixture.generator,hybrid);
  fixture.generator.generate(1,new Generator.Input(112,"BALANCED","计算机","辽宁",10000,2026,false,false,true,false),"test");
  assertEquals(List.of(3L,1L),fixture.savedIds);assertEquals(110,JSON.readTree(fixture.analysis).path("vacancies").asInt());
  for(var item:JSON.readTree(fixture.analysis).path("items"))assertEquals("稳",item.path("level").asText());
 }
 @Test void aiExpansionIsAppliedBeforePreferenceFilteringButAfterHardEligibility() throws Exception {
  var rows=List.of(candidate(1,"5000","物理,化学","北京","临床医学"),candidate(2,"5000","物理,化学","河北","口腔医学"),
   candidate(3,"5000","历史","河北","口腔医学"),candidate(4,"50000","物理,化学","河北","口腔医学"),
   candidate(5,"5000","物理,化学","河北","口腔医学"),candidate(6,"5000","物理,化学","河北","护理学"));
  rows.get(1).put("city","廊坊");rows.get(4).put("city","石家庄");rows.get(5).put("city","廊坊");
  var fixture=new Fixture(rows);
  var hybrid=new HybridRanker(JSON){
   @Override public PreferenceExpansion.Proposal expand(String m,String r,boolean a,boolean b,List<Map<String,Object>> eligible){
    assertEquals(List.of(1L,2L,5L,6L),eligible.stream().map(c->c.get("id")).toList());
    return new PreferenceExpansion.Proposal("APPLIED","测试","fixture",List.of(new PreferenceExpansion.Major("口腔医学","共享医学基础课程")),List.of(new PreferenceExpansion.Region("河北","廊坊","与北京相邻")));
   }
   @Override public Map<String,Object> rank(String m,String r,List<Map<String,Object>> candidates){return Map.of("status","APPLIED","order",List.of(2L,1L));}
  };
  var field=Generator.class.getDeclaredField("hybrid");field.setAccessible(true);field.set(fixture.generator,hybrid);
  fixture.generator.generate(1,new Generator.Input(112,"BALANCED","临床医学","北京",10000,2026,true,true,true,false),"test");
  assertEquals(List.of(1L,2L),fixture.savedIds); // Original preference wins even when AI wants the reverse.
  var result=JSON.readTree(fixture.analysis);
  assertEquals("APPLIED",result.path("expansion").path("status").asText());
  assertTrue(result.path("items").get(1).path("reason").asText().contains("与北京相邻"));
  assertTrue(result.path("items").get(1).path("reason").asText().contains("共享医学基础课程"));
 }
 @Test void aiFailureKeepsDirectMatchesWithoutSilentPresetExpansion() throws Exception {
  var fixture=new Fixture(List.of(candidate(1,"5000","物理,化学","北京","计算机科学与技术"),candidate(2,"5000","物理,化学","天津","软件工程")));
  var hybrid=new HybridRanker(JSON){
   @Override public PreferenceExpansion.Proposal expand(String m,String r,boolean a,boolean b,List<Map<String,Object>> candidates){return PreferenceExpansion.unavailable("RULE_ONLY","AI暂不可用");}
   @Override public Map<String,Object> rank(String m,String r,List<Map<String,Object>> candidates){return Map.of("status","RULE_ONLY");}
  };
  var field=Generator.class.getDeclaredField("hybrid");field.setAccessible(true);field.set(fixture.generator,hybrid);
  fixture.generator.generate(1,new Generator.Input(112,"BALANCED","计算机","北京",10000,2026,true,true,true,false),"test");
  assertEquals(List.of(1L),fixture.savedIds);
  assertEquals("RULE_ONLY",JSON.readTree(fixture.analysis).path("expansion").path("status").asText());
 }
 @Test void fillUsesRelevantMajorsNationwideThenAlternatesAndKeepsDistanceOrder() throws Exception {
  var rows=new ArrayList<Map<String,Object>>();
  for(int i=0;i<130;i++){
   String province=i<10?"北京":i<15?"天津":i<55?"山东":i<100?"广东":"陕西";
   String city=i<10?"海淀区":i<15?"南开区":i<55?"济南":i<100?"广州":"西安";
   var row=candidate(i+1,"5000","物理,化学",province,i<100?"计算机科学与技术":"临床医学");row.put("city",city);rows.add(row);
  }
  var fixture=new Fixture(rows);
  var hybrid=new HybridRanker(JSON){
   @Override public Map<String,Object> rank(String m,String r,List<Map<String,Object>> candidates){var reversed=new ArrayList<>(candidates.stream().map(c->((Number)c.get("id")).longValue()).toList());Collections.reverse(reversed);return Map.of("status","APPLIED","order",reversed);}
  };
  var field=Generator.class.getDeclaredField("hybrid");field.setAccessible(true);field.set(fixture.generator,hybrid);
  fixture.generator.generate(1,new Generator.Input(112,"BALANCED","计算机","北京",10000,2026,false,false,true,true),"test");
  assertEquals(112,fixture.savedIds.size());assertEquals(112,new HashSet<>(fixture.savedIds).size());
  for(long id=1;id<=100;id++)assertTrue(fixture.savedIds.contains(id));
  var analysis=JSON.readTree(fixture.analysis);assertEquals(12,analysis.path("filling").path("alternateMajors").asInt());
  double previous=-1;for(var item:analysis.path("items")){double distance=item.path("geoDistanceKm").asDouble();assertTrue(distance>=previous);previous=distance;}
  assertEquals(0,analysis.path("items").get(0).path("geoDistanceKm").asDouble());
 }
 @Test void switchingPriorityChangesWithinTierSelectionWithoutChangingBudgetOrRefillRules() throws Exception {
  // All comparable choices are in the same tier; 111 seats are equally attractive under both priorities.
  var rows=new ArrayList<Map<String,Object>>();
  for(int id=1;id<=111;id++)rows.add(candidate(id,"5000","物理","北京","计算机科学与技术"));
  rows.add(candidate(112,"5000","物理","北京","网络空间安全"));
  var far=candidate(113,"5000","物理","广东","计算机科学与技术");far.put("city","广州");rows.add(far);
  rows.add(candidate(114,"5000","物理","北京","法学"));
  rows.add(candidate(115,"15000","物理","北京","计算机科学与技术"));
  var fixture=new Fixture(rows);
  var hybrid=new HybridRanker(JSON){
   @Override public PreferenceExpansion.Proposal expand(String m,String r,boolean a,boolean b,List<Map<String,Object>> c){
    return new PreferenceExpansion.Proposal("APPLIED","测试","fixture",List.of(new PreferenceExpansion.Major("网络空间安全","相关方向")),List.of());
   }
   @Override public Map<String,Object> rank(String m,String r,List<Map<String,Object>> c){return Map.of("status","DISABLED");}
  };
  var field=Generator.class.getDeclaredField("hybrid");field.setAccessible(true);field.set(fixture.generator,hybrid);
  for(String priority:Arrays.asList(null,"REGION_FIRST","MAJOR_FIRST")){
   fixture.generator.generate(1,new Generator.Input(112,"BALANCED","计算机","北京",8000,2026,true,true,true,true,priority),"test");
   boolean majorFirst="MAJOR_FIRST".equals(priority);
   assertEquals(112,fixture.savedIds.size());assertEquals(majorFirst?113L:112L,fixture.savedIds.get(111));
   assertFalse(fixture.savedIds.contains(114L));assertFalse(fixture.savedIds.contains(115L));
   var filling=JSON.readTree(fixture.analysis).path("filling");assertEquals(majorFirst?"MAJOR_FIRST":"REGION_FIRST",filling.path("sortPriority").asText());
  }
 }
 @Test void invalidPriorityDoesNotCreateAPlan(){
  var fixture=new Fixture(List.of());
  assertEquals("INVALID_SORT_PRIORITY",assertThrows(Api.Failure.class,()->fixture.generator.generate(1,new Generator.Input(112,"BALANCED","","",8000,2026,false,false,false,true,"UNKNOWN"),"test")).code);
  assertEquals(0,fixture.plansCreated);
 }
 @Test void fillNeverBypassesSubjectTuitionMissingHistoryOrExcessiveReach() throws Exception {
  var rows=new ArrayList<Map<String,Object>>();for(int i=1;i<=130;i++){var c=candidate(i,"5000","物理,化学","广东","软件工程");c.put("city","广州");rows.add(c);}
  rows.get(0).put("requirement","历史");rows.get(1).put("tuition","10001");rows.get(2).put("noHistory",true);rows.get(3).put("historyRank",1000);rows.get(4).put("details","{\"planCategory\":\"地方专项\"}");
  var fixture=new Fixture(rows);fixture.generator.generate(1,new Generator.Input(112,"BALANCED","计算机","北京",10000,2026,false,false,false,true),"test");
  assertEquals(112,fixture.savedIds.size());for(long id=1;id<=5;id++)assertFalse(fixture.savedIds.contains(id));
 }
 @Test void fullModeDoesNotPersistAnIncompletePlan() {
  var rows=new ArrayList<Map<String,Object>>();for(int i=1;i<=111;i++)rows.add(candidate(i,"5000","物理,化学","北京","计算机科学与技术"));
  var fixture=new Fixture(rows);
  var error=assertThrows(Api.Failure.class,()->fixture.generator.generate(1,new Generator.Input(112,"BALANCED","计算机","北京",10000,2026,false,false,false),"test"));
  assertEquals("INSUFFICIENT_ELIGIBLE_OPTIONS",error.code);assertEquals(0,fixture.plansCreated);
 }
 @Test void generatorUsesCurrentPlacementAndRetainsItInSavedAnalysis()throws Exception{
  var row=candidate(1,"5000","物理,化学","北京","计算机科学与技术");row.put("noHistory",true);
  var fixture=new Fixture(List.of(row));fixture.currentPlacements.put("0001|物理类|01",Map.of("year",2026,"score",586,"rankLow",9900,"rankHigh",10000));
  var stages=new ArrayList<Integer>();fixture.generator.generate(1,new Generator.Input(112,"BALANCED","计算机","北京",10000,2026,false,false,false,false),"test",(done,label)->stages.add(done));
  assertEquals(List.of(1L),fixture.savedIds);var item=JSON.readTree(fixture.analysis).path("items").get(0);assertEquals("CURRENT_PLACEMENT",item.path("reference").path("kind").asText());assertEquals(2026,item.path("placement").path("year").asInt());assertEquals(9900,item.path("baseline").asInt());assertEquals(List.of(1,2,3,4,5),stages);
 }
 private static Map<String, Object> candidate(long id, String tuition, String requirement, String province, String major) {
  var result = new LinkedHashMap<String, Object>();
  result.put("id", id); result.put("schoolCode","0001");result.put("majorCode",String.format("%02d",id));result.put("school", "院校" + id); result.put("major", major);
  result.put("requirement", requirement); result.put("tuition", tuition); result.put("province", province);
  result.put("details", "{\"2025最低位次\":\"target-year-outcome\"}");
  return result;
 }

 private static class Fixture {
  final List<Map<String, Object>> candidates;
  final Generator generator;
  final Map<String,Map<String,Object>> currentPlacements=new HashMap<>();
  List<Long> savedIds = List.of();
  String analysis;
  int profileReads;
  int plansCreated;

  Fixture(List<Map<String, Object>> candidates) {
   this.candidates = candidates;
   var jdbc = new JdbcTemplate() {
    @Override public List<Map<String, Object>> queryForList(String sql, Object... args) {
     if (!sql.contains("FROM admission_option")) throw new AssertionError(sql);
     return Fixture.this.candidates.stream().map(row -> (Map<String, Object>)new LinkedHashMap<>(row)).toList();
    }
    @Override public List<Map<String, Object>> queryForList(String sql) {
     assertTrue(sql.contains("history_year >= 2023 AND history_year < 2026"));
     var result = new ArrayList<Map<String, Object>>();
     for (var row : Fixture.this.candidates) if(!Boolean.TRUE.equals(row.get("noHistory"))) for (int year : List.of(2023, 2024))
      result.add(new LinkedHashMap<>(Map.of("id", row.get("id"), "year", year, "rank", row.getOrDefault("historyRank",10_000))));
     return result;
    }
    @Override public int update(String sql, Object... args) {
     assertTrue(sql.contains("SET generation_json=?")); analysis = String.valueOf(args[0]); return 1;
    }
   };
   var ds = (DataSource)Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{DataSource.class},
    (proxy, method, args) -> { throw new AssertionError("Database access is forbidden in isolated fixture"); });
   var data = new PlanningData(ds, JSON) {
    @Override public JdbcTemplate jdbc() { return jdbc; }
    @Override public Map<String,Map<String,Object>> placements(int year,String subject){return currentPlacements;}
    @Override public List<Map<String, Object>> scores(String subject, int year) {
     return List.of(Map.of("low", 586, "high", 586, "rankLow", 9900, "rankHigh", 10_000));
    }
   };
   var profiles = new Profiles(null, JSON) {
    @Override public Map<String, Object> get(long user, int year) {
     profileReads++;
     return Map.of("score", 586, "first", "物理", "seconds", List.of("化学", "生物"), "rank", 10_000);
    }
   };
   var plans = new Plans(null, profiles, JSON) {
    @Override public Map<String, Object> create(long user, Plans.Create input, String rid) {
     plansCreated++; return Map.of("id", "review-only-plan", "name", input.name(), "version", 1);
    }
    @Override public Map<String, Object> save(String id, long user, Plans.Edit input, String rid) {
     savedIds = input.items().stream().map(Plans.Item::id).toList();
     return Map.of("id", id, "version", 2);
    }
   };
   var store = (Store)Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{Store.class},
    (proxy, method, args) -> { if (method.getName().equals("audit")) return null; throw new AssertionError(method); });
   generator = new Generator(data, plans, profiles, store, JSON);
  }

  Map<String, Object> generate(Integer budget, String provinces, String majors) throws Exception {
   return generator.generate(1L, new Generator.Input(112, "BALANCED", majors, provinces, budget,2026,false,false,false,false), "review");
  }
 }
}
