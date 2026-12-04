package cn.liaoning.gaokao.service;

import cn.liaoning.gaokao.web.Api;
import org.junit.jupiter.api.Test;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class PlanSandboxTest {
 static Map<String,Object> row(long id,String tier){return new HashMap<>(Map.of("id",id,"level",tier,"school","甲大学","major","甲专业"));}
 static Map<String,List<Map<String,Object>>> pools(List<Map<String,Object>> rows){
  var p=new HashMap<String,List<Map<String,Object>>>();for(var tier:List.of("冲","稳","保"))p.put(tier,rows.stream().filter(r->tier.equals(r.get("level"))).toList());return p;
 }
 @Test void positionsAndRetainedChoicesSurviveEvenWhenNotInitiallySelected(){
  var near=row(1,"冲");var medium=row(2,"稳");var alternate=row(3,"保");var fixed=row(4,"稳");var locked=row(5,"保");
  var old=List.of(Map.<String,Object>of("id",4,"lockedPosition",1),Map.<String,Object>of("id",5,"lockedContent",true));
  var r=SandboxLocks.preserve(old,List.of(near,medium,alternate),pools(List.of(near,medium,alternate,fixed,locked)));
  assertEquals(List.of(4L,1L,5L),r.stream().map(t->t.get("id")).toList());
  assertEquals(true,r.get(0).get("lockedPosition"));assertEquals(true,r.get(2).get("lockedContent"));
 }
 @Test void incompatibleLockNeverReintroducesRowFromOutsideCandidatePool(){
  var only=row(1,"稳");var excluded=row(2,"冲");excluded.put("lockedContent",true);
  var err=assertThrows(Api.Failure.class,()->SandboxLocks.preserve(List.of(excluded),List.of(only),pools(List.of(only))));
  assertEquals("SANDBOX_LOCK_CONFLICT",err.code);
 }
 @Test void shorterProposalCannotRelocateAPinToAnEarlierPosition(){
  var one=row(1,"保");var last=row(2,"稳");last.put("lockedPosition",true);
  assertThrows(Api.Failure.class,()->SandboxLocks.preserve(List.of(one,last),List.of(last),pools(List.of(last))));
 }
 @Test void aPreviewCannotBeReusedAcrossAccountsOrSourcePlans(){
  var cache=new PlanSandbox.Cache(Clock.systemUTC());var t=cache.put(1,"a",4,Map.of(),"SAVED_SNAPSHOT");
  assertSame(t,cache.get(t.token(),1,"a"));
  assertThrows(Api.Failure.class,()->cache.get(t.token(),2,"a"));
  assertThrows(Api.Failure.class,()->cache.get(t.token(),1,"b"));
 }
 @Test void perAccountCapacityDoesNotDiscardOtherUsersPreviews(){
  var cache=new PlanSandbox.Cache(Clock.systemUTC());var other=cache.put(2,"x",3,Map.of(),"CURRENT_PROFILE");
  var first=cache.put(1,"y",1,Map.of(),"SAVED_SNAPSHOT");
  for(int i=0;i<4;i++)cache.put(1,"y",1,Map.of(),"SAVED_SNAPSHOT");
  assertThrows(Api.Failure.class,()->cache.get(first.token(),1,"y"));assertSame(other,cache.get(other.token(),2,"x"));
 }
 @Test void tokenExpiresAtTheBoundary(){
  class MutableClock extends Clock{Instant now=Instant.EPOCH;public Instant instant(){return now;}public ZoneId getZone(){return ZoneOffset.UTC;}public Clock withZone(ZoneId z){return this;}}
  var c=new MutableClock();var cache=new PlanSandbox.Cache(c);var t=cache.put(1,"a",1,Map.of(),"CURRENT_PROFILE");
  c.now=t.expiry().minusMillis(1);assertSame(t,cache.get(t.token(),1,"a"));c.now=t.expiry();
  assertThrows(Api.Failure.class,()->cache.get(t.token(),1,"a"));
 }
}
