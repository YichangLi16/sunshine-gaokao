package cn.liaoning.gaokao.service;

import cn.liaoning.gaokao.mapper.Store;
import cn.liaoning.gaokao.web.Api;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.security.MessageDigest;
import java.time.Clock;
import java.util.*;

/** Increase safe-tier coverage in an independent plan, retaining every other slot and lock. */
@Service
public class PlanCoverage {
 public record Adjustment(String dimension,List<String> terms){}
 public record Preview(int version,Integer targetSafe,Adjustment adjustment){
  public Preview(int version,Integer targetSafe){this(version,targetSafe,null);}
 }
 public record Save(String token,String name){}
 private static final String UNKNOWN="未分档";
 private final PlanHealth health;
 private final Generator generator;
 private final Plans plans;
 private final Store store;
 private final Geography geography;
 private final ObjectMapper canonical;
 private final PlanSandbox.Cache cache=new PlanSandbox.Cache(Clock.systemUTC());

 public PlanCoverage(PlanHealth health,Generator generator,Plans plans,Store store,ObjectMapper json){
  this.health=health;this.generator=generator;this.plans=plans;this.store=store;
  this.geography=new Geography(json);this.canonical=json.copy().enable(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS);
 }
 private static long id(Map<String,Object> o){return ((Number)o.get("id")).longValue();}
 private static String value(Map<?,?> o,String key){return Boundaries.value(o,key);}
 private static List<?> list(Object o){return o instanceof List<?> rows?rows:List.of();}
 static boolean permitsReplacement(boolean fill,int majorMatch,int regionMatch){
  return fill||(majorMatch>=0&&regionMatch>=0);
 }
 private static String restriction(String code){
  return switch(code){
   case "SUBJECT_MISSING","REQUIREMENT_UNKNOWN","SUBJECT_TRACK" -> "选科";
   case "BUDGET_EXCEEDED","TUITION_UNKNOWN" -> "学费";
   case "SPECIAL_PATH" -> "特殊招生资格";
   case "HARD_BOUNDARY" -> "必选或排除条件";
   default -> "招生计划状态";
  };
 }
 private static Map<String,Integer> counts(){
  var counts=new LinkedHashMap<String,Integer>();
  for(String key:List.of("冲","稳","保",UNKNOWN))counts.put(key,0);
  return counts;
 }
 record Choice(Map<String,Object> row,boolean eligible,String tier,int majorMatch,int regionMatch,
               double distance,double gap,AdmissionReference reference) {}
 record Slot(int index,Choice old,boolean locked){}
 record Swap(Slot from,Choice to){}
 record Assessment(List<Swap> swaps,Map<String,Integer> before,Map<String,Integer> after,int lockedNonSafe,int blockedRemaining){}
 static Assessment choose(List<Slot> slots,List<Choice> candidates,int target,boolean majorFirst) {
  Comparator<Choice> major=Comparator.comparingInt(Choice::majorMatch);
  Comparator<Choice> region=Comparator.comparingInt(Choice::regionMatch).thenComparingDouble(Choice::distance);
  var preference=majorFirst?major.thenComparing(region):region.thenComparing(major);
  var before=counts();
  var replaceable=new ArrayList<Slot>();
  Set<Long> existing=new HashSet<>();
  int lockedNonSafe=0;
  for(var slot:slots){
   existing.add(id(slot.old.row));before.merge(slot.old.tier,1,Integer::sum);
   if(!slot.old.tier.equals("保")){
    if(slot.locked)lockedNonSafe++;else replaceable.add(slot);
   }
  }
  // Repair ineligible slots first. Among equivalent matches, preserve the earlier personal choices.
  replaceable.sort(Comparator.<Slot,Boolean>comparing(s->s.old.eligible).thenComparing(Slot::old,preference.reversed())
    .thenComparing(Comparator.comparingInt(Slot::index).reversed()));
  var safe=candidates.stream().filter(c->c.eligible&&c.tier.equals("保")&&!existing.contains(id(c.row)))
    .sorted(preference.thenComparingDouble(Choice::gap).thenComparingLong(c->id(c.row))).toList();
  int needed=Math.max(0,target-before.get("保"));
  var seen=new HashSet<Long>();var swaps=new ArrayList<Swap>();var after=new LinkedHashMap<>(before);
  for(var candidate:safe){
   if(swaps.size()>=needed||swaps.size()>=replaceable.size())break;
   if(!seen.add(id(candidate.row)))continue;
   var slot=replaceable.get(swaps.size());swaps.add(new Swap(slot,candidate));
   after.merge(slot.old.tier,-1,Integer::sum);after.merge("保",1,Integer::sum);
  }
  int blockedRemaining=(int)slots.stream().filter(s->!s.old.eligible).count()-(int)swaps.stream().filter(s->!s.from.old.eligible).count();
  swaps.sort(Comparator.comparingInt(s->s.from.index));
  return new Assessment(swaps,before,after,lockedNonSafe,blockedRemaining);
 }

 private static PreferenceExpansion.Resolved expansion(Map<?,?> generation,List<Map<String,Object>> rows,PlanChecks checks){
  var snapshot=PlanChecks.map(generation.get("expansion"));
  if(!"APPLIED".equals(snapshot.get("status")))return new PreferenceExpansion.Resolved(Map.of(),Map.of(),Map.of());
  var majors=new ArrayList<PreferenceExpansion.Major>();var regions=new ArrayList<PreferenceExpansion.Region>();
  for(var item:list(snapshot.get("majors"))){var m=PlanChecks.map(item);majors.add(new PreferenceExpansion.Major(value(m,"name"),value(m,"reason")));}
  for(var item:list(snapshot.get("regions"))){var r=PlanChecks.map(item);regions.add(new PreferenceExpansion.Region(value(r,"province"),value(r,"city"),value(r,"reason")));}
  return new PreferenceExpansion.Proposal("SAVED","采用原方案中的关联方向","",majors,regions).resolve(rows,checks.preferredMajors,checks.preferredRegions);
 }
 private record Calculation(PlanHealth.State state,Map<String,Object> response,Map<String,Object> analysis,String fingerprint){}

 static void requireSupportedContext(int year,Map<?,?> context){
  if(year!=2026)throw Api.fail(422,"INVALID_YEAR","保档分析适用于2026年辽宁普通本科草案。");
  boolean supported="21".equals(value(context,"province"))&&"普通类".equals(value(context,"category"))
    &&"本科".equals(value(context,"level"))&&"首轮".equals(value(context,"round"))
    &&Set.of("本科批","常规批").contains(value(context,"batch"))
    &&Set.of("物理类","历史类").contains(value(context,"subject"));
  if(!supported)throw Api.fail(422,"COVERAGE_SCOPE_UNSUPPORTED","保档分析仅适用于辽宁普通类本科批首轮的物理类或历史类方案。");
 }
 static PlanChecks adjustedChecks(PlanHealth.State state,Adjustment adjustment){
  var original=state.checks();
  boolean region="REGION".equals(adjustment.dimension);
  if(!region&&!"MAJOR".equals(adjustment.dimension))throw Api.fail(422,"INVALID_ADJUSTMENT","请选择补充地区或补充专业。");
  var terms=new LinkedHashSet<>(region?original.preferredRegions:original.preferredMajors);
  if(terms.isEmpty())throw Api.fail(422,"UNRESTRICTED_PREFERENCE","该项原偏好已是不限，可选择另一项试算。");
  if(adjustment.terms==null||adjustment.terms.isEmpty()||adjustment.terms.size()>8)
   throw Api.fail(422,"INVALID_ADJUSTMENT","每次可补充 1 至 8 个意向。");
  int previousSize=terms.size();
  for(String term:adjustment.terms){
   if(term==null||term.isBlank()||term.length()>40||!Boundaries.words(term).equals(List.of(term.strip())))
    throw Api.fail(422,"INVALID_ADJUSTMENT","每个意向应是一个地区或专业名称，最长 40 字。");
   terms.add(term.strip());
  }
  if(terms.size()==previousSize)throw Api.fail(422,"DUPLICATE_ADJUSTMENT","这些意向已经在原偏好中。");
  var prefs=new LinkedHashMap<Object,Object>(original.prefs);
  prefs.put(region?"provinces":"majors",String.join("、",terms));
  return new PlanChecks(Map.of("generation",Map.of("preferences",prefs)),state.profile());
 }
 private Calculation calculate(PlanHealth.State state,String id,int version,Integer targetSafe,Adjustment adjustment)throws Exception{
  if(state.version()!=version)throw Api.fail(409,"PLAN_CONFLICT","原方案已更新，请重新分析。");
  requireSupportedContext(state.year(),PlanChecks.map(state.plan().get("context")));
  int total=state.items().size();
  if(total==0)throw Api.fail(422,"EMPTY_PLAN","请先在方案中加入志愿。");
  var orig=PlanChecks.map(state.plan().get("generation"));
  String strategy=Objects.toString(orig.get("strategy"),"BALANCED");
  int target=targetSafe==null?Math.max(1,Generator.quotas(strategy,total).get("保")):targetSafe;
  if(target<1||target>total)throw Api.fail(422,"INVALID_SAFE_TARGET","保档目标须在 1 至 "+total+" 项之间。");
  var checks=adjustment==null?state.checks():adjustedChecks(state,adjustment);
  var prefs=checks.prefs;
  var pool=health.loadPool(state);
  var linked=expansion(orig,pool.options(),state.checks());
  var scan=scan(state,pool,checks,linked,target);
  var slots=scan.slots;var result=scan.result;int qualifying=scan.safe.size();
  var reasons=new ArrayList<String>();
  if(!pool.fill()&&(Boolean.TRUE.equals(prefs.get("relatedMajors"))||Boolean.TRUE.equals(prefs.get("nearbyRegions")))&&
   !"APPLIED".equals(PlanChecks.map(orig.get("expansion")).get("status")))
   reasons.add("原方案未保存可用的关联分析；限定偏好只采用直接匹配的专业和地区。");
  if(result.before.get("保")>=target)reasons.add("按当前档案重新分档后，原方案已达到保档目标。");
  else{
   reasons.add("当前目录中另有 "+qualifying+" 个符合条件、尚未列入本方案的保档选项。");
   if(result.after.get("保")<target){
    if(qualifying<target-result.before.get("保")){
     var breakdown=scan.restrictions.entrySet().stream().map(e->e.getKey()+" "+e.getValue()+" 项").toList();
     String detail=breakdown.isEmpty()?"":"（按首个未通过条件计数："+String.join("、",breakdown)+"）";
     reasons.add("同科类目录中，"+scan.hardRejected+" 项未通过条件检查"+detail+"；其余未入选的选项中，"+scan.missingRank+" 项缺少位次参考，"+scan.outside+" 项位次不在保档范围。");
    }
    if(scan.limitedBySoft>0)reasons.add("限定意向范围外另有 "+scan.limitedBySoft+" 个保档选项。");
    if(result.lockedNonSafe>0)reasons.add("已有 "+result.lockedNonSafe+" 项非保档志愿锁定，保持原位。");
   }
  }
  if(result.blockedRemaining>0)reasons.add("另有 "+result.blockedRemaining+" 个原志愿未通过当前条件或缺少有效计划，请先在整表体检中处理后再另存。");
  var updates=new HashMap<Integer,Choice>();
  var changes=new ArrayList<Map<String,Object>>();
  for(var swap:result.swaps){
   updates.put(swap.from.index,swap.to);
   changes.add(Map.of("position",swap.from.index+1,"from",display(swap.from.old,checks),"to",display(swap.to,checks)));
  }
  if(!changes.isEmpty())reasons.add("保留未替换志愿的位置和两种锁。另存后可按个人填报意愿复核顺序。");
  var view=new LinkedHashMap<String,Object>();view.put("version",version);view.put("profileVersion",state.profileVersion());view.put("total",total);
  view.put("targetSafe",target);view.put("before",result.before);view.put("after",result.after);view.put("eligibleSafe",qualifying);
  view.put("lockedNonSafe",result.lockedNonSafe);view.put("remaining",Math.max(0,target-result.after.get("保")));view.put("changes",changes);view.put("reasons",reasons);view.put("token",null);
  var original=state.checks();
  view.put("originalPreferences",Map.of("REGION",original.preferredRegions,"MAJOR",original.preferredMajors));
  Map<String,Object> comparison=null;
  if(adjustment!=null){
   var baseline=scan(state,pool,original,linked,target);
   comparison=compare(baseline,scan,adjustment.dimension,original,checks);
   view.put("comparison",comparison);
  }
  if(changes.isEmpty()||result.blockedRemaining>0)return new Calculation(state,view,null,null);

  var items=new ArrayList<Map<String,Object>>();int current=0,historical=0;
  for(var slot:slots){
   var c=updates.getOrDefault(slot.index,slot.old);var row=new LinkedHashMap<>(c.row);
   var lock=state.items().get(slot.index);
   row.put("lockedContent",PlanChecks.flag(lock.get("lockedContent")));row.put("lockedPosition",PlanChecks.flag(lock.get("lockedPosition")));
   row.put("level",c.tier.equals(UNKNOWN)?null:c.tier);row.put("history",pool.historyOf(row));row.put("placement",pool.placement(row));
   row.put("reference",c.reference==null?null:c.reference.snapshot());row.put("reason",reason(c,checks));
   if(c.reference!=null){if("CURRENT_PLACEMENT".equals(c.reference.kind()))current++;else historical++;}
   items.add(row);
  }
  var analysis=new LinkedHashMap<String,Object>();analysis.put("year",state.year());analysis.put("rank",pool.rank());analysis.put("profile",state.profile());
  analysis.put("strategy",strategy);analysis.put("generated",total);analysis.put("requested",total);analysis.put("distribution",result.after);
  analysis.put("items",items);analysis.put("preferences",prefs);analysis.put("rule",Generator.RULE);analysis.put("ai",Map.of("status","DISABLED"));
  analysis.put("referencePolicy",Map.of("mode","PUBLISHED_2026_REVIEW","preferredYear",state.year(),"currentPlacementCount",current,"historicalFallbackCount",historical));
  if(orig.containsKey("expansion"))analysis.put("expansion",orig.get("expansion"));
  var origin=new LinkedHashMap<String,Object>();
  origin.put("sourceId",id);origin.put("sourceVersion",version);origin.put("targetSafe",target);
  origin.put("replaced",changes.size());origin.put("before",result.before);origin.put("after",result.after);
  if(comparison!=null)origin.put("adjustment",Map.of("dimension",comparison.get("dimension"),"terms",comparison.get("terms")));
  analysis.put("coverage",origin);
  // Confirm the precise displayed result, including its admissions reference and any source update.
  String digest=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(canonical.writeValueAsBytes(Map.of("preview",view,"copy",analysis))));
  return new Calculation(state,view,analysis,digest);
 }
 private record Scan(List<Slot> slots,List<Choice> safe,Assessment result,Map<String,Integer> restrictions,
                     int hardRejected,int missingRank,int outside,int limitedBySoft){}
 private Scan scan(PlanHealth.State state,PlanHealth.Pool pool,PlanChecks checks,PreferenceExpansion.Resolved linked,int target){
  var prefs=checks.prefs;
  var locations=geography.targets(checks.preferredRegions);
  var distances=new HashMap<List<String>,Geography.Distance>();
  var byId=new HashMap<Long,Choice>();var safe=new ArrayList<Choice>();
  Set<Long> included=new HashSet<>();for(var row:state.items())included.add(id(row));
  int hardRejected=0,missingRank=0,limitedBySoft=0,outside=0;
  var restrictions=new TreeMap<String,Integer>();
  for(var row:pool.options()){
   long key=id(row);var issues=checks.issues(row,false);boolean eligible=issues.isEmpty();
   if(!eligible){hardRejected++;restrictions.merge(restriction(issues.get(0).code()),1,Integer::sum);if(!included.contains(key))continue;}
   var reference=pool.reference(row);
   String tier=eligible?pool.tier(reference):null;
   if(!included.contains(key)&&eligible){
    if(reference==null)missingRank++;else if(!"保".equals(tier))outside++;
   }
   if(!included.contains(key)&&!"保".equals(tier))continue;
   String province=value(row,"province"),city=value(row,"city");
   int m=Preferences.majorMatch(key,value(row,"major"),checks.preferredMajors,Boolean.TRUE.equals(prefs.get("relatedMajors")),linked);
   int r=Preferences.regionMatch(key,province,city,checks.preferredRegions,Boolean.TRUE.equals(prefs.get("nearbyRegions")),linked);
   if(!included.contains(key)&&!permitsReplacement(pool.fill(),m,r)){limitedBySoft++;continue;}
   var geo=distances.computeIfAbsent(List.of(province,city),k->geography.distance(province,city,locations));
   var c=new Choice(row,eligible,tier==null?UNKNOWN:tier,m<0?2:m,r<0?2:r,
     geo.km()==null?Double.POSITIVE_INFINITY:geo.km(),reference==null?Double.POSITIVE_INFINITY:Math.abs(pool.rank()/reference.baseline()-Generator.tierTarget("保")),reference);
   if(included.contains(key))byId.put(key,c);else safe.add(c);
  }
  var slots=new ArrayList<Slot>();
  for(var row:state.items()){
   var unknown=new Choice(row,false,UNKNOWN,2,2,Double.POSITIVE_INFINITY,Double.POSITIVE_INFINITY,null);
   slots.add(new Slot(slots.size(),byId.getOrDefault(id(row),unknown),PlanChecks.locked(row)));
  }
  var result=choose(slots,safe,target,"MAJOR_FIRST".equals(prefs.get("sortPriority")));
  return new Scan(slots,safe,result,restrictions,hardRejected,missingRank,outside,limitedBySoft);
 }
 private static SortedMap<Long,Choice> matchingOptions(Scan scan){
  var matches=new TreeMap<Long,Choice>();
  for(var c:scan.safe)if(c.majorMatch<=1&&c.regionMatch<=1)matches.put(id(c.row),c);
  return matches;
 }
 private static Map<String,Object> compare(Scan baseline,Scan adjusted,String dimension,PlanChecks original,PlanChecks changed){
  var before=matchingOptions(baseline);var after=matchingOptions(adjusted);
  var added=after.entrySet().stream().filter(entry->!before.containsKey(entry.getKey())).map(Map.Entry::getValue).toList();
  var beforeSwaps=new HashSet<Long>();
  for(var swap:baseline.result.swaps)beforeSwaps.add(id(swap.to.row));
  var addedSwaps=adjusted.result.swaps.stream().filter(swap->!beforeSwaps.contains(id(swap.to.row))).toList();
  boolean region="REGION".equals(dimension);
  var orig=region?original.preferredRegions:original.preferredMajors;
  var terms=(region?changed.preferredRegions:changed.preferredMajors).stream().filter(t->!orig.contains(t)).toList();
  var result=new LinkedHashMap<String,Object>();
  result.put("dimension",dimension);result.put("terms",terms);result.put("originalTerms",orig);
  result.put("baselineMatchedSafe",before.size());result.put("adjustedMatchedSafe",after.size());
  result.put("baselineAfterSafe",baseline.result.after.get("保"));result.put("adjustedAfterSafe",adjusted.result.after.get("保"));
  result.put("newMatchedCount",added.size());result.put("newMatchedOptions",added.stream().limit(12).map(c->display(c,changed)).toList());
  result.put("newSwapCount",addedSwaps.size());return result;
 }
 static String reason(Choice c,PlanChecks checks){
  if(!c.eligible)return "当前档案、硬条件或有效计划无法支持该项，本次未分档。";
  String match=c.reference==null?"缺少可用的位次参考":c.reference.description();
  String tier=c.tier.equals(UNKNOWN)?"按当前档案未分档":"按当前档案位次归为「"+c.tier+"」";
  var parts=new ArrayList<>(List.of(match,tier));
  boolean fill=!Boolean.FALSE.equals(checks.prefs.get("fillToCapacity"));
  if(!checks.preferredMajors.isEmpty())parts.add(preferenceReason("专业",checks.preferredMajors,c.majorMatch,fill));
  if(!checks.preferredRegions.isEmpty())parts.add(preferenceReason("地区",checks.preferredRegions,c.regionMatch,fill));
  return String.join("；",parts)+"。";
 }
 private static String preferenceReason(String dimension,List<String> terms,int match,boolean fill){
  String label=switch(match){
   case 0 -> "直接匹配";
   case 1 -> "匹配原方案保存的关联"+dimension;
   default -> fill?"超出意向及关联范围，属于填满模式备选":"超出限定范围";
  };
  return dimension+"偏好「"+String.join("、",terms)+"」："+label;
 }
 private static Map<String,Object> display(Choice c,PlanChecks checks){
  var row=new LinkedHashMap<String,Object>();for(String k:List.of("id","school","major","province","city","tuition"))row.put(k,c.row.get(k));
  row.put("riskLevel",c.tier);row.put("reason",reason(c,checks));return row;
 }
 @Transactional(readOnly=true)
 public Map<String,Object> preview(long user,String id,Preview in)throws Exception{
  if(in==null)throw Api.fail(422,"INVALID_PREVIEW","需要提供方案版本。");
  var trial=calculate(health.read(user,id),id,in.version,in.targetSafe,in.adjustment);
  if(trial.analysis!=null){
   var data=new LinkedHashMap<String,Object>();
   data.put("targetSafe",trial.response.get("targetSafe"));data.put("profileVersion",trial.state.profileVersion());data.put("digest",trial.fingerprint);
   if(in.adjustment!=null)data.put("adjustment",in.adjustment);
   trial.response.put("token",cache.put(user,id,in.version,data,"COVERAGE").token());
  }
  return trial.response;
 }
 @Transactional(rollbackFor=Exception.class)
 public Map<String,Object> save(long user,String id,Save in,String rid)throws Exception{
  if(in==null||in.token==null)throw Api.fail(422,"PREVIEW_REQUIRED","请先预览补保方案。");
  Plans.name(in.name);store.lockUser(user);
  Integer version=store.lockPlanVersion(id,user);if(version==null)throw Api.fail(404,"PLAN_NOT_FOUND","方案不存在。");
  var receipt=store.coverageReceipt(user,id,in.token);
  if(receipt!=null){
   if("DELETED".equals(receipt.get("status")))throw Api.fail(409,"COVERAGE_COPY_DELETED","此预览已保存过，副本已删除。请重新预览。");
   return plans.get((String)receipt.get("id"),user);
  }
  var token=cache.get(in.token,user,id);
  var state=health.read(user,id);
  if(!Objects.equals(state.profileVersion(),token.analysis().get("profileVersion")))throw Api.fail(409,"PROFILE_CONFLICT","档案已更新，请重新预览。");
  var trial=calculate(state,id,token.version(),(Integer)token.analysis().get("targetSafe"),(Adjustment)token.analysis().get("adjustment"));
  if(!Objects.equals(trial.fingerprint,token.analysis().get("digest")))
   throw Api.fail(409,"COVERAGE_CHANGED","档案、招生资料或候选已变化，请重新预览。");
  var saved=generator.persist(user,trial.analysis,in.name,rid);store.audit(user,"SAVE_COVERAGE","PLAN",(String)saved.get("id"),in.token);
  return saved;
 }
}
