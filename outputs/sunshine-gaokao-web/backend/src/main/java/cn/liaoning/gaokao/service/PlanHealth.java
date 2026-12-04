package cn.liaoning.gaokao.service;

import cn.liaoning.gaokao.mapper.Store;
import cn.liaoning.gaokao.web.Api;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;

@Service
public class PlanHealth {
 public record Replacement(int version,int profileVersion,long optionId,long replacementId){}
 record State(Map<String,Object> plan,Map<String,Object> profile,List<Map<String,Object>> items,
                      int year,int version,int profileVersion,PlanChecks checks){}
 private final Plans plans;
 private final Profiles profiles;
 private final PlanningData data;
 private final Store store;
 private final ObjectMapper json;
 public PlanHealth(Plans plans,Profiles profiles,PlanningData data,Store store,ObjectMapper json){
  this.plans=plans;this.profiles=profiles;this.data=data;this.store=store;this.json=json;
 }
 private static long id(Map<String,Object> row){return ((Number)row.get("id")).longValue();}
 private static int number(Map<String,Object> row,String key){return ((Number)row.get(key)).intValue();}
 State read(long user,String id){
  var plan=plans.get(id,user);
  int year=number(plan,"year");
  var profile=profiles.get(user,year);
  return new State(plan,profile,(List<Map<String,Object>>)plan.get("items"),year,number(plan,"version"),
   profile==null?0:number(profile,"version"),new PlanChecks(plan,profile));
 }
 @Transactional(readOnly=true)
 public Map<String,Object> checkup(long user,String id){
  State state=read(user,id);
  return state.checks.report(state.items,state.version);
 }
 private static Map<String,Object> target(State state,long optionId,int version){
  if(state.version!=version)throw Api.fail(409,"PLAN_CONFLICT","方案已有新版本，请重新载入后检查。");
  var target=state.items.stream().filter(i->id(i)==optionId).findFirst().orElseThrow(()->Api.fail(422,"OPTION_NOT_IN_PLAN","原选项已不在此方案中。"));
  if(PlanChecks.locked(target))throw Api.fail(422,"LOCKED_ITEM","请先解除该项的内容锁和位置锁，并保存。");
  return target;
 }
 private int currentRank(State state,String subject){
  var profile=state.profile;
  if(profile==null||!(profile.get("score") instanceof Number score))throw Api.fail(422,"PROFILE_REQUIRED","请先保存本年度成绩与选科档案。");
  if(!subject.equals(profile.get("first")+"类"))throw Api.fail(422,"SUBJECT_TRACK","方案科类与当前档案不一致，请先核对档案或新建方案。");
  var segment=data.scores(subject,state.year).stream().filter(s->score.intValue()>=number(s,"low")&&score.intValue()<=number(s,"high"))
   .findFirst().orElseThrow(()->Api.fail(422,"SCORE_NOT_COVERED","本年度一分一段表缺少该成绩。"));
  int rank=profile.get("rank") instanceof Number n?n.intValue():number(segment,"rankHigh");
  if(rank<number(segment,"rankLow")||rank>number(segment,"rankHigh"))throw Api.fail(422,"RANK_CONFLICT","个人位次与成绩区间不一致，请先核对档案。");
  return rank;
 }
 private record Ranked(Map<String,Object> option,int misses,double rankGap){}
 private static String level(double ratio,boolean fill){return fill?Generator.fullBand(ratio):Generator.band(ratio);}
 record Pool(int year,String subject,int rank,boolean fill,List<Map<String,Object>> options,
             Map<Long,List<Map<String,Object>>> history,Map<String,Map<String,Object>> placements){
  Map<String,Object> placement(Map<String,Object> option){
   return placements.get(PlanningData.placementKey(option.get("schoolCode"),subject,option.get("majorCode")));
  }
  List<Map<String,Object>> historyOf(Map<String,Object> option){return history.getOrDefault(id(option),List.of());}
  AdmissionReference reference(Map<String,Object> option){
   return AdmissionReference.choose(year,historyOf(option),placement(option));
  }
  String tier(AdmissionReference ref){return ref==null?null:level(rank/ref.baseline(),fill);}
 }
 Pool loadPool(State state){
  var ctx=PlanChecks.map(state.plan.get("context"));
  String subject=Boundaries.value(ctx,"subject");int rank=currentRank(state,subject);
  var history=new HashMap<Long,List<Map<String,Object>>>();
  for(var h:data.jdbc().queryForList("SELECT h.option_id AS id,h.history_year AS year,h.lowest_score AS score,h.lowest_rank AS `rank` FROM option_history h JOIN admission_option o ON o.id=h.option_id WHERE o.target_year=? AND o.subject=? AND h.history_year>=? AND h.history_year<? ORDER BY h.history_year",state.year,subject,state.year-3,state.year))
   history.computeIfAbsent(id(h),k->new ArrayList<>()).add(h);
  var batch=Objects.equals(ctx.get("batch"),"常规批")?"本科批":ctx.get("batch");
  var options=data.jdbc().queryForList("SELECT "+Store.OPTION_FIELDS+Store.OPTION_FROM+" WHERE "+Store.VISIBLE+
   " AND o.target_year=? AND o.subject=? AND o.category=? AND o.education_level=? AND o.round_code=? AND o.batch_code=? AND o.plan_count>0",
   state.year,subject,ctx.get("category"),ctx.get("level"),ctx.get("round"),batch);
  return new Pool(state.year,subject,rank,!Boolean.FALSE.equals(state.checks.prefs.get("fillToCapacity")),options,history,data.placements(state.year,subject));
 }
 private List<Map<String,Object>> candidates(State state,Map<String,Object> original){
  var pool=loadPool(state);var base=pool.reference(original);String tier=pool.tier(base);
  if(tier==null)return List.of();
  Set<Long> existing=new HashSet<>();for(var item:state.items)existing.add(id(item));
  var ranked=new ArrayList<Ranked>();
  for(var option:pool.options){
   long optionId=id(option);
   if(existing.contains(optionId)||!state.checks.issues(option,false).isEmpty())continue;
   var rows=pool.historyOf(option);var placement=pool.placement(option);var reference=pool.reference(option);
   if(!tier.equals(pool.tier(reference)))continue;
   String major=Boundaries.value(option,"major");
   boolean majorMiss=!state.checks.preferredMajors.isEmpty()&&state.checks.preferredMajors.stream().noneMatch(major::contains);
   boolean regionMiss=!state.checks.preferredRegions.isEmpty()&&state.checks.preferredRegions.stream().noneMatch(s->Boundaries.region(s,Boundaries.value(option,"province"),Boundaries.value(option,"city")));
   option.put("riskLevel",tier);option.put("reference",reference.snapshot());option.put("history",rows);option.put("placement",placement);
   option.put("reason","与原项同属「"+tier+"」档；"+reference.description()+"。符合选科、预算和已设置的硬性偏好。");
   ranked.add(new Ranked(option,(majorMiss?1:0)+(regionMiss?1:0),Math.abs(reference.baseline()-base.baseline())));
  }
  return ranked.stream().sorted(Comparator.comparingInt(Ranked::misses).thenComparingDouble(Ranked::rankGap)
   .thenComparingLong(r->id(r.option))).limit(6).map(Ranked::option).toList();
 }
 @Transactional(readOnly=true)
 public Map<String,Object> alternatives(long user,String id,long optionId,int version){
  var state=read(user,id);
  var options=candidates(state,target(state,optionId,version));
  return Map.of("version",state.version,"profileVersion",state.profileVersion,"items",options,"notice",
   options.isEmpty()?"未找到同一风险档且符合硬条件的新选项，请核对原项的位次参考及当前偏好。":"按直接命中的优先偏好数、与原项参考位次的差距排序。");
 }
 @Transactional(rollbackFor=Exception.class)
 public Map<String,Object> replace(long user,String id,Replacement in,String rid)throws Exception{
  store.lockUser(user);
  Integer version=store.lockPlanVersion(id,user);
  if(version==null)throw Api.fail(404,"PLAN_NOT_FOUND","方案不存在");
  if(version!=in.version)throw Api.fail(409,"PLAN_CONFLICT","方案已有新版本，请重新载入。");
  var state=read(user,id);
  if(in.profileVersion!=state.profileVersion)throw Api.fail(409,"PROFILE_CONFLICT","档案已有新版本，请重新获取候选。");
  var original=target(state,in.optionId,in.version);
  var replacement=candidates(state,original).stream().filter(o->id(o)==in.replacementId).findFirst()
   .orElseThrow(()->Api.fail(422,"CANDIDATE_CHANGED","此项已不在同档替换候选内，请重新获取候选。"));
  var items=new ArrayList<Plans.Item>();
  for(var row:state.items)items.add(new Plans.Item(id(row)==in.optionId?in.replacementId:id(row),PlanChecks.flag(row.get("lockedContent")),PlanChecks.flag(row.get("lockedPosition"))));
  var context=new LinkedHashMap<>((Map<String,Object>)state.plan.get("context"));
  var refs=new LinkedHashMap<>((Map<String,Object>)PlanChecks.map(context.get("replacementReferences")));
  refs.remove(String.valueOf(in.optionId));
  var detail=new LinkedHashMap<String,Object>();
  for(String k:List.of("riskLevel","reason","reference","history","placement"))detail.put(k,replacement.get(k));
  refs.put(String.valueOf(in.replacementId),detail);context.put("replacementReferences",refs);
  data.jdbc().update("UPDATE volunteer_plan SET context_json=? WHERE id=? AND user_id=? AND version=?",json.writeValueAsString(context),id,user,in.version);
  return plans.save(id,user,new Plans.Edit(Boundaries.value(state.plan,"name"),in.version,items),rid);
 }
}
