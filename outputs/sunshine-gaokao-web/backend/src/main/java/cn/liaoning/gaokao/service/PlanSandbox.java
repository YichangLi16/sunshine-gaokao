package cn.liaoning.gaokao.service;

import cn.liaoning.gaokao.mapper.Store;
import cn.liaoning.gaokao.web.Api;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.*;
import java.util.*;

/** Read-only trial; only the server decides which frozen choices can be saved. */
@Service public class PlanSandbox {
 public record Preview(int sourceVersion,String priority,Generator.Input preferences){}
 public record Save(String token,String name){}
 record Trial(String token,long user,String plan,int version,Instant expiry,Map<String,Object> analysis,String basis){}
 static final class Cache {
  private final LinkedHashMap<String,Trial> previews=new LinkedHashMap<>();
  private final Clock clock;Cache(Clock clock){this.clock=clock;}
  synchronized Trial put(long user,String plan,int version,Map<String,Object> analysis,String basis){
   var now=clock.instant();previews.values().removeIf(t->!now.isBefore(t.expiry()));
   var mine=previews.values().stream().filter(p->p.user()==user).toList();
   if(mine.size()>=4)previews.remove(mine.get(0).token());
   if(previews.size()>=48)previews.remove(previews.keySet().iterator().next());
   var t=new Trial(UUID.randomUUID().toString(),user,plan,version,now.plus(Duration.ofMinutes(15)),analysis,basis);
   previews.put(t.token(),t);return t;
  }
  synchronized Trial get(String token,long user,String plan){
   var t=previews.get(token);
   if(t==null||t.user()!=user||!t.plan().equals(plan)||!clock.instant().isBefore(t.expiry()))
    throw Api.fail(409,"SANDBOX_PREVIEW_EXPIRED","找不到可保存的试算，请重新试算。");
   return t;
  }
 }
 private final Generator generator;private final Plans plans;private final Profiles profiles;private final Store store;private final ObjectMapper json;
 private final Cache cache=new Cache(Clock.systemUTC());
 public PlanSandbox(Generator generator,Plans plans,Profiles profiles,Store store,ObjectMapper json){
  this.generator=generator;this.plans=plans;this.profiles=profiles;this.store=store;this.json=json;
 }
 @Transactional(readOnly=true) public Map<String,Object> preview(long user,String id,Preview in)throws Exception{
  if(in==null||in.preferences()==null||in.sourceVersion()<1||!Set.of("REGION_FIRST","MAJOR_FIRST").contains(Objects.toString(in.priority(),"")))
   throw Api.fail(422,"INVALID_SANDBOX","请选择试算偏好和优先级。");
  var base=plans.get(id,user);int ver=((Number)base.get("version")).intValue();checkVersion(ver,in.sourceVersion());
  int year=((Number)base.get("year")).intValue();var f=in.preferences();
  if(year!=2026||(f.year()!=null&&f.year()!=year))throw Api.fail(422,"INVALID_YEAR","沙盘仅支持2026年普通本科方案。");
  var bounds=f.boundaries();
  if(bounds==null&&base.get("generation") instanceof Map<?,?> g&&g.get("preferences") instanceof Map<?,?> pp&&pp.get("boundaries") instanceof Map<?,?> b)bounds=Boundaries.read(b);
  var input=new Generator.Input(f.count(),f.strategy(),f.majors(),f.provinces(),f.budget(),year,f.relatedMajors(),f.nearbyRegions(),f.aiAssisted(),f.fillToCapacity(),in.priority(),bounds);
  var original=plans.version(id,user,ver).path("profile");String basis=original.isObject()?"SAVED_SNAPSHOT":"CURRENT_PROFILE";
  Map<String,Object> profile=original.isObject()?json.convertValue(original,Map.class):profiles.get(user,year);
  if(profile==null||profile.get("score")==null)throw Api.fail(422,"PROFILE_REQUIRED","试算需要完整的成绩与选科档案。");
  if(!(profile.get("first")+"类").equals(((Map<?,?>)base.get("context")).get("subject")))throw Api.fail(422,"SANDBOX_SUBJECT_CONFLICT","成绩档案与此方案的科类不一致。");
  var analysis=generator.calculate(user,input,(n,s)->{},profile,(List<Map<String,Object>>)base.get("items"));
  analysis.put("scenario",Map.of("sourcePlanId",id,"sourceVersion",ver,"profileBasis",basis,"sortPriority",in.priority()));
  var t=cache.put(user,id,ver,analysis,basis);
  var view=new ArrayList<Map<String,Object>>();
  for(var row:(List<Map<String,Object>>)analysis.get("items")){
   var item=new LinkedHashMap<String,Object>();
   for(String key:List.of("id","school","major","schoolCode","majorCode","province","city","majorMatch","regionMatch","reason","geoDistanceKm","tuition","fillReason","geoBasis","geoTarget"))item.put(key,row.get(key));
   item.put("riskLevel",row.get("level"));item.put("lockedContent",Boolean.TRUE.equals(row.get("lockedContent")));item.put("lockedPosition",Boolean.TRUE.equals(row.get("lockedPosition")));view.add(item);
  }
  return Map.of("token",t.token(),"expiresAt",t.expiry().toString(),"sourceVersion",ver,"items",view,"priority",in.priority(),"profileBasis",basis,"profile",profile);
 }
 private static void checkVersion(Integer actual,int expected){
  if(actual==null)throw Api.fail(404,"PLAN_NOT_FOUND","方案不存在");
  if(actual!=expected)throw Api.fail(409,"SANDBOX_SOURCE_CHANGED","原方案已更新，请载入最新保存版本并重新试算。");
 }
 @Transactional(rollbackFor=Exception.class) public Map<String,Object> save(long user,String id,Save in,String rid)throws Exception{
  if(in==null||in.token()==null)throw Api.fail(422,"INVALID_SANDBOX","需要先试算，再另存。");
  Plans.name(in.name());store.lockUser(user);
  Integer actual=store.lockPlanVersion(id,user);if(actual==null)throw Api.fail(404,"PLAN_NOT_FOUND","方案不存在");
  var t=cache.get(in.token(),user,id);
  var existing=store.savedSandbox(user,t.token());if(existing!=null)return plans.get(existing,user);
  checkVersion(actual,t.version());
  if(t.basis().equals("CURRENT_PROFILE")){
   var live=profiles.get(user,2026);var frozen=(Map<?,?>)t.analysis().get("profile");
   if(live==null||!Objects.equals(String.valueOf(live.get("id")),String.valueOf(frozen.get("id"))))
    throw Api.fail(409,"SANDBOX_PROFILE_CHANGED","试算使用的当前档案已变更，请重新试算。");
  }
  var saved=generator.persist(user,t.analysis(),in.name(),rid);
  store.audit(user,"SAVE_SANDBOX","PLAN",(String)saved.get("id"),t.token());return saved;
 }
}
