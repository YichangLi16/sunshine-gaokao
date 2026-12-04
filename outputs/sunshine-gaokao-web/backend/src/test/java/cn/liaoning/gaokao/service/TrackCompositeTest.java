package cn.liaoning.gaokao.service;

import cn.liaoning.gaokao.web.Api;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class TrackCompositeTest {
 final TrackComposite service=new TrackComposite();
 Map<String,Object> art(String dir,String sub,String batch,int culture,String professional){
  return service.calculate("art",dir,sub,batch,culture,professional);
 }
 @Test void subjectAndProgramDetermineTheCultureControlLine(){
  for(String dir:List.of("design","calligraphy","directing","broadcasting","musicEducation")){
   assertEquals(331,art(dir,"历史类","undergrad",330,"200").get("cultureLine"));
   assertEquals(false,art(dir,"物理类","undergrad",257,"200").get("culturePassed"));
   assertEquals(true,art(dir,"物理类","undergrad",258,"200").get("culturePassed"));
  }
  for(String dir:List.of("musicPerformance","acting","fashion","dance")){
   assertEquals(250,art(dir,"物理类","undergrad",250,"200").get("cultureLine"));
   assertEquals(true,art(dir,"历史类","undergrad",250,"200").get("culturePassed"));
   assertFalse(art(dir,"历史类","undergrad",249,"200").containsKey("composite"));
  }
  assertEquals(150,art("design","历史类","vocational",150,"200").get("cultureLine"));
 }
 @Test void formulasApplyWeightsOnceAndRoundTheFinalNumber(){
  assertFalse(art("design","历史类","undergrad",600,"120").containsKey("composite"));
  assertEquals("72.0",art("design","历史类","undergrad",600,"180").get("composite"));
  assertEquals("74.0",art("directing","历史类","undergrad",600,"180").get("composite"));
  assertEquals("70.0",art("musicEducation","历史类","undergrad",600,"180").get("composite"));
  assertEquals("49.2",art("directing","历史类","undergrad",333,"180.7").get("composite")); // exact 49.15
  assertEquals("100.0",art("calligraphy","历史类","undergrad",750,"300").get("composite"));
  assertEquals("101.6",art("design","历史类","undergrad",770,"300").get("composite"));
 }
 @Test void sportsVaryByBatchAndUseThePublishedPointFiveBoundary(){
  var low=service.calculate("sport","sport","物理类","undergrad",450,"44.4");
  assertEquals("BELOW_LINES",low.get("status"));assertFalse(low.containsKey("composite"));
  assertEquals("104.5",service.calculate("sport","sport","物理类","undergrad",450,"44.5").get("composite"));
  assertEquals("134.5",service.calculate("sport","sport","历史类","vocational",450,"44.5").get("composite"));
  assertEquals(false,service.calculate("sport","sport","历史类","vocational",149,"100").get("culturePassed"));
  assertEquals(false,art("dance","历史类","undergrad",250,"179.4").get("professionalPassed"));
  assertEquals(true,art("dance","历史类","undergrad",250,"179.5").get("professionalPassed"));
 }
 @Test void unimplementedDirectionsAndNonOfficialScorePrecisionsAreRejected(){
  assertThrows(Api.Failure.class,()->art("opera","历史类","undergrad",500,"250"));
  assertThrows(Api.Failure.class,()->art("dance","物理类","early",500,"250"));
  assertThrows(Api.Failure.class,()->art("dance","物理类","undergrad",500,"179.45"));
  assertThrows(Api.Failure.class,()->art("dance","物理类","undergrad",771,"250"));
  assertThrows(Api.Failure.class,()->art("dance","物理类","undergrad",500,"301"));
  assertThrows(Api.Failure.class,()->service.calculate("sport","sport","物理类","undergrad",500,"101"));
 }
}
