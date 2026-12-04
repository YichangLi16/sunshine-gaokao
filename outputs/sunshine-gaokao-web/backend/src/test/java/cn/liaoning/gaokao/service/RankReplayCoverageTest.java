package cn.liaoning.gaokao.service;

import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class RankReplayCoverageTest {
 private static Map<String,Object> option(int id,String subject,String requirement,String path){
  return Map.of("id",id,"subject",subject,"requirement",requirement,"planCategory",path);
 }
 private static List<Map<String,Object>> rank(int year,int rank){return List.of(Map.of("year",year,"rank",rank));}

 @Test void eachExcludedOptionHasExactlyOneStageBeforeGrouping(){
  var options=List.of(
   option(1,"历史类","历史","专项"),option(2,"物理类","物理,地理","专项"),
   option(3,"物理类","物理,地理","普通"),option(4,"物理类","物理","普通"),
   option(5,"物理类","物理","普通"),option(6,"物理类","物理","普通"),
   option(7,"物理类","物理","普通"),option(8,"物理类","物理",""));
  var previous=Map.of(4L,rank(2025,1200),5L,rank(2024,600),6L,rank(2024,850),7L,rank(2024,1000),8L,rank(2024,1600));
  var result=RankReplay.screen(options,previous,"物理",1000);
  assertEquals(new RankReplay.Screening(1,1,1,1,1,1,1600.0),result.screening());
  assertEquals(Map.of("冲",1,"稳",1,"保",1),result.pool());
  assertEquals(3,result.selected().size());
 }

 @Test void missingAndOutOfRangeAreDistinctForAnEmptyPool(){
  var options=List.of(option(1,"历史类","历史","普通"));
  var noHistory=RankReplay.screen(options,Map.of(1L,rank(2025,800)),"历史",1000);
  assertEquals(1,noHistory.screening().historyMissing());
  assertNull(noHistory.screening().largestReferenceRank());
  var outside=RankReplay.screen(options,Map.of(1L,rank(2024,700)),"历史",1000);
  assertEquals(1,outside.screening().outsideBand());
  assertEquals(700.0,outside.screening().largestReferenceRank());
  assertTrue(outside.selected().isEmpty());
  assertEquals(Map.of("冲",0,"稳",0,"保",0),outside.pool());
 }
}
