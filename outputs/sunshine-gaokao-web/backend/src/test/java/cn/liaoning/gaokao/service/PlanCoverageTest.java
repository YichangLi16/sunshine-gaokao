package cn.liaoning.gaokao.service;

import org.junit.jupiter.api.Test;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class PlanCoverageTest {
 @Test void singleVariableAddsTermsAndRetainsAllOtherRestrictions(){
  var prefs=Map.of("majors","计算机","provinces","北京","budget",8000,"fillToCapacity",false,"boundaries",Map.of("excludedRegions","天津"));
  Map<String,Object> plan=Map.of("generation",Map.of("preferences",prefs));
  var original=new PlanChecks(plan,null);var state=new PlanHealth.State(plan,null,List.of(),2026,3,0,original);
  var changed=PlanCoverage.adjustedChecks(state,new PlanCoverage.Adjustment("REGION",List.of("天津","河北","河北")));
  assertEquals(List.of("北京","天津","河北"),changed.preferredRegions);assertEquals(List.of("北京"),original.preferredRegions);
  assertEquals(original.preferredMajors,changed.preferredMajors);assertEquals(original.rules,changed.rules);
  assertEquals(original.budget,changed.budget);assertEquals(false,changed.prefs.get("fillToCapacity"));
  assertNotNull(changed.rules.conflict(Map.of("province","天津")));
  var major=PlanCoverage.adjustedChecks(state,new PlanCoverage.Adjustment("MAJOR",List.of("软件工程")));
  assertEquals(List.of("计算机","软件工程"),major.preferredMajors);assertEquals(original.preferredRegions,major.preferredRegions);
  for(var bad:List.of(new PlanCoverage.Adjustment("BUDGET",List.of("9000")),new PlanCoverage.Adjustment("REGION",List.of("北京")),
     new PlanCoverage.Adjustment("REGION",List.of("天津、河北")),new PlanCoverage.Adjustment("REGION",List.of()))){
   assertEquals(422,assertThrows(cn.liaoning.gaokao.web.Api.Failure.class,()->PlanCoverage.adjustedChecks(state,bad)).status);
  }
  var unrestricted=new PlanHealth.State(Map.of(),null,List.of(),2026,3,0,new PlanChecks(Map.of(),null));
  assertEquals("UNRESTRICTED_PREFERENCE",assertThrows(cn.liaoning.gaokao.web.Api.Failure.class,()->PlanCoverage.adjustedChecks(unrestricted,new PlanCoverage.Adjustment("REGION",List.of("天津")))).code);
 }
 @Test void reasonsDistinguishDirectAssociatedAndOutsidePreferencesAndOmitUnsetDimensions(){
  var checks=new PlanChecks(Map.of("generation",Map.of("preferences",Map.of("majors","计算机","provinces","北京","fillToCapacity",true))),null);
  var outsideMajor=PlanCoverage.reason(choice(1,"保",true,2,0),checks);
  assertTrue(outsideMajor.contains("专业偏好「计算机」：超出意向及关联范围，属于填满模式备选"));
  assertTrue(outsideMajor.contains("地区偏好「北京」：直接匹配"));
  String associated=PlanCoverage.reason(choice(2,"保",true,1,1),checks);
  assertTrue(associated.contains("匹配原方案保存的关联专业"));assertTrue(associated.contains("匹配原方案保存的关联地区"));
  var onlyMajor=new PlanChecks(Map.of("generation",Map.of("preferences",Map.of("majors","计算机"))),null);
  String one=PlanCoverage.reason(choice(3,"保",true,0,0),onlyMajor);
  assertTrue(one.contains("专业偏好「计算机」：直接匹配"));assertFalse(one.contains("地区偏好"));
  assertFalse(PlanCoverage.reason(choice(4,"保",true,0,0),new PlanChecks(Map.of(),null)).contains("偏好"));
 }
 @Test void scopeAcceptsBothRegularBatchNamesButRejectsOtherPaths(){
  var normal=Map.of("province","21","category","普通类","level","本科","round","首轮","batch","本科批","subject","物理类");
  assertDoesNotThrow(()->PlanCoverage.requireSupportedContext(2026,normal));
  var legacy=new HashMap<>(normal);legacy.put("batch","常规批");legacy.put("subject","历史类");
  assertDoesNotThrow(()->PlanCoverage.requireSupportedContext(2026,legacy));
  for(var other:Map.of("category","艺术类","level","专科","round","第一次征集","batch","提前批","subject","综合","province","13").entrySet()){
   var context=new HashMap<>(normal);context.put(other.getKey(),other.getValue());
   var error=assertThrows(cn.liaoning.gaokao.web.Api.Failure.class,()->PlanCoverage.requireSupportedContext(2026,context));
   assertEquals(422,error.status);assertEquals("COVERAGE_SCOPE_UNSUPPORTED",error.code);
  }
  assertEquals("INVALID_YEAR",assertThrows(cn.liaoning.gaokao.web.Api.Failure.class,
    ()->PlanCoverage.requireSupportedContext(2025,normal)).code);
 }
 @Test void retryAfterSoftDeleteUsesPersistentReceiptEvenWithEmptyPreviewCache(){
  var store=(cn.liaoning.gaokao.mapper.Store)java.lang.reflect.Proxy.newProxyInstance(getClass().getClassLoader(),
   new Class<?>[]{cn.liaoning.gaokao.mapper.Store.class},(proxy,method,args)->switch(method.getName()){
    case "lockUser" -> 1L;
    case "lockPlanVersion" -> 3;
    case "coverageReceipt" -> Map.of("id","deletedCopy","status","DELETED");
    default -> throw new AssertionError("Unexpected call "+method.getName());
   });
  var coverage=new PlanCoverage(null,null,null,store,new com.fasterxml.jackson.databind.ObjectMapper());
  var error=assertThrows(cn.liaoning.gaokao.web.Api.Failure.class,()->coverage.save(1,"source",new PlanCoverage.Save("savedToken","重试"),"req"));
  assertEquals(409,error.status);assertEquals("COVERAGE_COPY_DELETED",error.code);
 }
 @Test void limitedPlansRequireAMatchInBothDimensionsIncludingPreviouslyResolvedRelations(){
  assertTrue(PlanCoverage.permitsReplacement(false,0,0));assertTrue(PlanCoverage.permitsReplacement(false,1,1));
  assertFalse(PlanCoverage.permitsReplacement(false,-1,0));assertFalse(PlanCoverage.permitsReplacement(false,1,-1));
  assertTrue(PlanCoverage.permitsReplacement(true,-1,-1));
 }
 private PlanCoverage.Choice choice(long id,String tier,boolean eligible,int major,int region){
  return new PlanCoverage.Choice(Map.of("id",id),eligible,tier,major,region,0d,0d,null);
 }
 @Test void keepsLocksAndEarlierPreferredSlotsAndUsesDistinctEligibleIds(){
  var best=choice(1,"冲",true,0,0);
  var weak=choice(2,"稳",true,2,2);
  var locked=choice(3,"冲",true,2,2);
  var existingSafe=choice(4,"保",true,2,2);
  var slots=List.of(new PlanCoverage.Slot(0,best,false),new PlanCoverage.Slot(1,weak,false),
   new PlanCoverage.Slot(2,locked,true),new PlanCoverage.Slot(3,existingSafe,false));
  var local=choice(5,"保",true,2,0);var direct=choice(6,"保",true,0,2);
  var candidates=List.of(local,local,direct,existingSafe,choice(7,"保",false,0,0),choice(8,"冲",true,0,0));
  var result=PlanCoverage.choose(slots,candidates,2,true);
  assertEquals(1,result.swaps().size());assertEquals(1,result.swaps().get(0).from().index());
  assertSame(direct,result.swaps().get(0).to());assertEquals(2,result.after().get("保"));assertEquals(1,result.lockedNonSafe());
  var regional=PlanCoverage.choose(slots,candidates,2,false);assertSame(local,regional.swaps().get(0).to());
  var full=PlanCoverage.choose(slots,candidates,4,false);
  assertEquals(3,full.after().get("保"));assertEquals(2,full.swaps().size());
 }
 @Test void lockedInvalidRowIsNeverCountedAsSafeAndPreventsSaving(){
  var invalid=choice(1,"未分档",false,0,0);
  var result=PlanCoverage.choose(List.of(new PlanCoverage.Slot(0,invalid,true)),List.of(choice(2,"保",true,0,0)),1,true);
  assertEquals(1,result.blockedRemaining());assertEquals(0,result.before().get("保"));assertTrue(result.swaps().isEmpty());
 }
 @Test void stopsAtTargetAndIdentifiesEligibleRepairOfInvalidOldRow(){
  var safe=choice(1,"保",true,0,0);var invalid=choice(2,"未分档",false,0,0);var weakest=choice(3,"冲",true,2,2);
  var slots=List.of(new PlanCoverage.Slot(0,safe,false),new PlanCoverage.Slot(1,invalid,false),new PlanCoverage.Slot(2,weakest,false));
  var candidates=List.of(choice(4,"保",true,0,0));
  assertTrue(PlanCoverage.choose(slots,candidates,1,true).swaps().isEmpty());
  var result=PlanCoverage.choose(slots,candidates,2,true);
  assertEquals(1,result.swaps().get(0).from().index());assertEquals(0,result.blockedRemaining());
 }
}
