package cn.liaoning.gaokao.service;

import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class PlanEvidenceTest {
 private Map<String,Object> option(int id,String school){
  return Map.of("id",id,"year",2026,"schoolCode",school,"majorCode","01","school","示例院校","major","信息工程","tuition","5000");
 }
 @Test void comparisonOnlyReportsAffectedPositionsAndHandlesUnknowns(){
  var saved=List.of(option(1,"1001"),option(2,"1002"),option(3,"1003"),option(4,"1004"));
  var newer=new HashMap<>(saved.get(1));newer.put("tuition","6000");newer.put("id",72);
  var result=PlanDataChanges.compare(saved,List.of(saved.get(0),newer,saved.get(3),saved.get(3)));
  assertEquals(List.of(2,3,4),result.stream().map(x->x.get("position")).toList());
  assertEquals(List.of("CHANGED","NOT_LISTED","AMBIGUOUS"),result.stream().map(x->x.get("status")).toList());
  assertEquals(List.of(Map.of("field","学费","before","5000","after","6000")),result.get(0).get("changes"));
 }
 @Test void laterResultsCannotChangeTheReplaySelection(){
  List<Map<String,Object>> options=List.of(Map.of("id",9,"subject","物理类","requirement","物理,化学"));
  Map<String,Object> past=Map.of("year",2024,"rank",5300);
  var expected=RankReplay.select(options,Map.of(9L,List.of(past)),"物理",5000);
  assertEquals(1,expected.size());
  assertEquals(expected,RankReplay.select(options,Map.of(9L,List.of(past,Map.of("year",2025,"rank",100),Map.of("year",2026,"rank",90000))),"物理",5000));
  assertTrue(RankReplay.select(options,Map.of(9L,List.of(Map.of("year",2025,"rank",5300))),"物理",5000).isEmpty());
 }
}
