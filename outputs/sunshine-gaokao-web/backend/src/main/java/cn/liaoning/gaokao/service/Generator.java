package cn.liaoning.gaokao.service;
import cn.liaoning.gaokao.mapper.Store;
import cn.liaoning.gaokao.web.Api;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;

@Service public class Generator {
 public record Input(int count,String strategy,String majors,String provinces,Integer budget,Integer year,Boolean relatedMajors,Boolean nearbyRegions,Boolean aiAssisted,Boolean fillToCapacity,String sortPriority,Boundaries boundaries){
  public Input(int count,String strategy,String majors,String provinces,Integer budget,Integer year,Boolean relatedMajors,Boolean nearbyRegions,Boolean aiAssisted,Boolean fillToCapacity,String sortPriority){this(count,strategy,majors,provinces,budget,year,relatedMajors,nearbyRegions,aiAssisted,fillToCapacity,sortPriority,null);}
  public Input(int count,String strategy,String majors,String provinces,Integer budget,Integer year,Boolean relatedMajors,Boolean nearbyRegions,Boolean aiAssisted,Boolean fillToCapacity){this(count,strategy,majors,provinces,budget,year,relatedMajors,nearbyRegions,aiAssisted,fillToCapacity,null);}
  public Input(int count,String strategy,String majors,String provinces,Integer budget,Integer year,Boolean relatedMajors,Boolean nearbyRegions,Boolean aiAssisted){this(count,strategy,majors,provinces,budget,year,relatedMajors,nearbyRegions,aiAssisted,true);}
  public Input(int count,String strategy,String majors,String provinces,Integer budget,Integer year,Boolean relatedMajors,Boolean nearbyRegions){this(count,strategy,majors,provinces,budget,year,relatedMajors,nearbyRegions,false);}
  public Input(int count,String strategy,String majors,String provinces,Integer budget){this(count,strategy,majors,provinces,budget,2026,false,false,false);}
 }
 private final PlanningData data;private final Plans plans;private final Profiles profiles;private final Store store;private final ObjectMapper json;private final Geography geography;
 public Generator(PlanningData data,Plans plans,Profiles profiles,Store store,ObjectMapper json){this.data=data;this.plans=plans;this.profiles=profiles;this.store=store;this.json=json;this.geography=new Geography(json);}
 @org.springframework.beans.factory.annotation.Autowired(required=false) private HybridRanker hybrid;
 public static final int CAPACITY=112;
 public static final String RULE="HYBRID-2026-4";
 public static boolean ordinaryEligibility(String category){return category==null||(!category.contains("专项")&&!category.contains("民族班")&&!category.contains("高水平运动队"));}
 public static String band(double ratio){return ratio>1.05&&ratio<=1.25?"冲":ratio>=.85&&ratio<=1.05?"稳":ratio>=.60&&ratio<.85?"保":null;}
 public static String fullBand(double ratio){return Double.isFinite(ratio)&&ratio>0&&ratio<.85?"保":band(ratio);}
 static double tierTarget(String tier){return switch(tier){case "冲" -> 1.12; case "稳" -> .95; case "保" -> .75; default -> throw new IllegalArgumentException("Unknown tier");};}
 static Map<String,Integer> quotas(String strategy,int count){
  int reach=(int)Math.round(count*(strategy.equals("SAFE")?.2:strategy.equals("REACH")?.4:.3));
  int safe=(int)Math.round(count*(strategy.equals("SAFE")?.4:strategy.equals("REACH")?.2:.3));
  return Map.of("冲",reach,"稳",count-reach-safe,"保",safe);
 }
 public static boolean subjects(String requirement,String first,List<String> seconds){
  if(requirement==null||requirement.isBlank())return false;var chosen=new HashSet<>(seconds);chosen.add(first);
  String clean=requirement.replace("首选","").replace("再选","").replace("科目","").replace("：","").replace(":","").replace(" ","").replace("+",",").replace("和",",");
  for(String group:clean.split("[,，;；、]")){if(group.equals("不限")||group.equals("不提要求")||group.equals("不提选考要求"))continue;boolean any=false;
   for(String part:group.split("或")){String subject=part.equals("政治")?"思想政治":part;if(chosen.contains(subject))any=true;}
   if(!any)return false;
  }return true;
 }
 private List<String> terms(String text){if(text==null||text.isBlank())return List.of();if(text.length()>500)throw Api.fail(422,"INVALID_PREFERENCES","偏好内容过长");return Arrays.stream(text.split("[，,、;；\\s]+")).filter(s->!s.isBlank()).toList();}
 @Transactional public Map<String,Object> generate(long user,Input input,String rid)throws Exception{return generate(user,input,rid,(completed,stage)->{});}
 @Transactional public Map<String,Object> generate(long user,Input input,String rid,java.util.function.BiConsumer<Integer,String> progress)throws Exception{
  var result=calculate(user,input,progress,null,List.of());
  progress.accept(5,"保存方案与参考数据");
  return persist(user,result,((Number)result.get("year")).intValue()+" 我的冲稳保方案",rid);
 }
 Map<String,Object> calculate(long user,Input input,java.util.function.BiConsumer<Integer,String> progress,
                               Map<String,Object> fixedProfile,List<Map<String,Object>> sourceItems)throws Exception{
  if(input.count!=CAPACITY||!Set.of("BALANCED","SAFE","REACH").contains(input.strategy==null?"":input.strategy)||input.budget!=null&&input.budget<0)throw Api.fail(422,"INVALID_GENERATION","普通本科方案固定112个位置，请选择有效策略和学费范围");
  var sortPriority=PlanComposer.SortPriority.resolve(input.sortPriority);
  int year=input.year==null?2026:input.year;if(year!=2026)throw Api.fail(422,"INVALID_YEAR","当前仅生成2026年方案");
  var profile=fixedProfile!=null?fixedProfile:profiles.get(user,year);if(profile==null||profile.get("score")==null)throw Api.fail(422,"PROFILE_REQUIRED","请先保存成绩与选科档案");
  int score=((Number)profile.get("score")).intValue();String first=String.valueOf(profile.get("first")),subject=first+"类";
  var segment=data.scores(subject,year).stream().filter(s->score>=((Number)s.get("low")).intValue()&&score<=((Number)s.get("high")).intValue()).findFirst().orElseThrow(()->Api.fail(422,"SCORE_NOT_COVERED","该年度及科类缺少此成绩的一分一段记录，不能用往年位次代替"));
  int low=((Number)segment.get("rankLow")).intValue(),high=((Number)segment.get("rankHigh")).intValue(),rank=profile.get("rank") instanceof Number n?n.intValue():high;
  if(rank<low||rank>high)throw Api.fail(422,"RANK_CONFLICT","个人位次与该成绩对应的区间不一致，请先核对档案");
  var hard=Boundaries.compile(input.boundaries);var majors=terms(input.majors);var provinces=terms(input.provinces);var seconds=(List<String>)profile.get("seconds");
  boolean fill=!Boolean.FALSE.equals(input.fillToCapacity);var targets=geography.targets(provinces);
  progress.accept(1,"读取2026招生与投档资料");
  var candidates=data.jdbc().queryForList("SELECT o.id,o.school_code AS schoolCode,o.major_code AS majorCode,o.school_name AS school,o.major_name AS major,o.requirement_text AS requirement,o.tuition_text AS tuition,c.province,c.city,o.details_json AS details FROM admission_option o JOIN data_version v ON v.id=o.data_version_id LEFT JOIN option_context c ON c.option_id=o.id WHERE v.status IN ('REFERENCE','PUBLISHED') AND o.target_year=? AND o.batch_code='本科批' AND o.plan_count>0 AND o.subject=?",year,subject);
  if(candidates.isEmpty())throw Api.fail(422,"YEAR_PLAN_MISSING",year+"年该科类招生计划尚未导入，请导入当年计划");
  var history=new HashMap<Long,List<Map<String,Object>>>();for(var h:data.jdbc().queryForList("SELECT option_id AS id,history_year AS year,lowest_score AS score,lowest_rank AS `rank` FROM option_history WHERE history_year >= "+(year-3)+" AND history_year < "+year+" ORDER BY history_year"))history.computeIfAbsent(((Number)h.get("id")).longValue(),x->new ArrayList<>()).add(h);
  var placements=data.placements(year,subject);
  var groups=new LinkedHashMap<String,List<Map<String,Object>>>();for(String s:List.of("冲","稳","保"))groups.put(s,new ArrayList<>());
  int subjectRejected=0,historyMissing=0,boundaryRejected=0;
  var eligible=new ArrayList<Map<String,Object>>();
  for(var c:candidates){
   if(c.get("details")!=null){var detail=json.readValue(String.valueOf(c.get("details")),Map.class);c.put("planCategory",detail.get("planCategory"));c.put("note",detail.get("note"));if(!ordinaryEligibility((String)detail.get("planCategory")))continue;}
   if(!subjects((String)c.get("requirement"),first,seconds)){subjectRejected++;continue;}
   if(input.budget!=null){try{double tuition=Double.parseDouble(String.valueOf(c.get("tuition")));if(!Double.isFinite(tuition)||tuition<0||tuition>input.budget)continue;}catch(Exception e){continue;}}
   if(hard.conflict(c)!=null){boundaryRejected++;continue;}
   eligible.add(c);
  }
  progress.accept(2,Boolean.TRUE.equals(input.aiAssisted)?"DeepSeek 分析专业与地区偏好":"整理专业与地区偏好");
  var proposal=PreferenceExpansion.unavailable("DISABLED","未启用AI关联分析，本次仅按原始偏好匹配");
  if(Boolean.TRUE.equals(input.aiAssisted)&&hybrid!=null)proposal=hybrid.expand(input.majors,input.provinces,Boolean.TRUE.equals(input.relatedMajors),Boolean.TRUE.equals(input.nearbyRegions),eligible);
  if(fill&&!"APPLIED".equals(proposal.status()))proposal=PreferenceExpansion.unavailable(proposal.status(),"未采用 AI 关联扩展；按已选偏好和排序侧重生成，不足时再补齐");
  var expansion=proposal.resolve(eligible,majors,provinces);
  progress.accept(3,"按2026投档参考分层与补齐");
  for(var c:eligible){
   long id=((Number)c.get("id")).longValue();
   int majorMatch=Preferences.majorMatch(id,String.valueOf(c.get("major")),majors,Boolean.TRUE.equals(input.relatedMajors),expansion);if(majorMatch<0){if(!fill)continue;majorMatch=2;}
   int regionMatch=Preferences.regionMatch(id,String.valueOf(c.get("province")),String.valueOf(c.get("city")),provinces,Boolean.TRUE.equals(input.nearbyRegions),expansion);if(regionMatch<0){if(!fill)continue;regionMatch=2;}
   var hs=history.getOrDefault(id,List.of());
   var placement=placements.get(PlanningData.placementKey(c.get("schoolCode"),subject,c.get("majorCode")));
   var reference=AdmissionReference.choose(year,hs,placement);if(reference==null){historyMissing++;continue;}
   double baseline=reference.baseline();String level=fill?fullBand(rank/baseline):band(rank/baseline);if(level==null)continue;
   c.put("placement",placement);c.put("reference",reference.snapshot());
   var geo=geography.distance((String)c.get("province"),(String)c.get("city"),targets);
   c.remove("details");c.put("preferencePenalty",majorMatch+regionMatch);c.put("majorPenalty",majorMatch);c.put("geoDistanceKm",geo.km());c.put("geoTarget",geo.target());c.put("geoBasis",geo.basis());
   c.put("fillReason",majorMatch==2?"补齐备选专业":regionMatch==2?"向更远地区补齐":fill&&rank/baseline<.6?"扩大保档范围":"");
   c.put("majorMatch",majorMatch==2?"补齐备选专业":majorMatch==1?"相关专业":majors.isEmpty()?"不限":"直接匹配");c.put("regionMatch",regionMatch==2?"距离扩展":regionMatch==1?"周边地区":provinces.isEmpty()?"不限":"直接匹配");c.put("level",level);c.put("baseline",baseline);c.put("history",hs);c.put("distance",Math.abs(rank/baseline-tierTarget(level)));
   c.put("reason",reference.description()+"；往年趋势："+String.join("、",hs.stream().map(x->x.get("year")+"年最低位次 "+x.get("rank")).toList())+"；符合选科；专业："+c.get("majorMatch")+(majorMatch==1?"（AI关联："+expansion.majorIds().get(id)+"）":"")+"；地域："+c.get("regionMatch")+"（"+c.get("province")+"·"+c.get("city")+"）"+(regionMatch==1?"；AI地域建议："+expansion.regionIds().get(id):""));groups.get(level).add(c);
  }
  progress.accept(4,Boolean.TRUE.equals(input.aiAssisted)?"DeepSeek 辅助排序":"按偏好与距离排序");
  var aiOrder=new HashMap<Long,Integer>();
  var order=PlanComposer.order(aiOrder,sortPriority);
  for(var g:groups.values())g.sort(order);
  boolean aiRequested=Boolean.TRUE.equals(input.aiAssisted)&&hybrid!=null;
  boolean expansionFailed=aiRequested&&"RULE_ONLY".equals(proposal.status());
  var aiResult=expansionFailed?Map.<String,Object>of("status","RULE_ONLY","reason","AI关联分析未完成，已直接按本地规则排序。"):Map.<String,Object>of("status","DISABLED");
  if(aiRequested&&!expansionFailed){
   var shortlist=new ArrayList<Map<String,Object>>();for(var g:groups.values())shortlist.addAll(g.stream().limit(112).toList());
   aiResult=hybrid.rank(input.majors,input.provinces,shortlist);
   if("APPLIED".equals(aiResult.get("status"))){var ids=(List<Long>)aiResult.get("order");for(int i=0;i<ids.size();i++)aiOrder.put(ids.get(i),i);
    for(var g:groups.values())g.sort(order);
   }
  }
  var quotas=quotas(input.strategy,input.count);
  var chosen=PlanComposer.select(groups,quotas,CAPACITY);var distribution=new LinkedHashMap<String,Integer>();for(String group:groups.keySet())distribution.put(group,0);
  chosen.sort(Comparator.<Map<String,Object>>comparingInt(c->List.of("冲","稳","保").indexOf(c.get("level"))).thenComparing(order));
  if(!sourceItems.isEmpty())chosen=SandboxLocks.preserve(sourceItems,chosen,groups);
  for(var c:chosen){c.remove("distance");distribution.merge((String)c.get("level"),1,Integer::sum);String locationReason=targets.isEmpty()?"":c.get("geoDistanceKm")==null?"；缺少城市坐标，无法估算距离":((Number)c.get("geoDistanceKm")).doubleValue()==0?"；位于意向地区内":"；距"+c.get("geoTarget")+"城市中心约 "+Math.round(((Number)c.get("geoDistanceKm")).doubleValue())+" 公里（直线距离）";c.put("reason",c.get("reason")+locationReason+(String.valueOf(c.get("fillReason")).isEmpty()?"":"；"+c.get("fillReason")));}
  if(fill&&chosen.size()<CAPACITY&&hard.active()&&boundaryRejected>0)throw Api.fail(422,"BOUNDARIES_LIMIT","硬性偏好筛除了 "+boundaryRejected+" 个通过选科及学费筛选的选项；综合所有条件，本次可入选 "+chosen.size()+" 项。可关闭填满或主动调整条件。");
  if(chosen.isEmpty())throw Api.fail(422,"NO_CANDIDATES","当前偏好没有符合条件的匹配项。"+("RULE_ONLY".equals(proposal.status())?proposal.reason()+"。":"")+"请调整专业、地域或学费条件后再生成");
  if(fill&&chosen.size()<CAPACITY)throw Api.fail(422,"INSUFFICIENT_ELIGIBLE_OPTIONS","已扩展到全国及其他专业，符合当年招生、选科、学费和投档参考条件的选项仍只有 "+chosen.size()+" 项，无法组成112项完整方案。请调整学费上限，或关闭“优先填满112项”生成限定偏好方案。");
  var analysis=new LinkedHashMap<String,Object>();analysis.put("year",year);analysis.put("ai",aiResult);analysis.put("vacancies",CAPACITY-chosen.size());analysis.put("capacityPolicy","LN-2026-ORDINARY-UNDERGRAD-112");analysis.put("historyWindow",List.of(year-3,year-1));analysis.put("profile",new LinkedHashMap<>(profile));analysis.put("rule",RULE);analysis.put("strategy",input.strategy);analysis.put("requested",input.count);analysis.put("generated",chosen.size());analysis.put("distribution",distribution);analysis.put("rank",rank);analysis.put("rankSource",profile.get("rank")==null?"同分区间末位":"个人提供");analysis.put("rankInterval",List.of(low,high));analysis.put("preferences",input);analysis.put("items",chosen);analysis.put("subjectRejected",subjectRejected);analysis.put("historyMissing",historyMissing);analysis.put("method","优先使用2026招生计划、2026投档最低分及同年同科类一分一段表；投档分对应位次为同分区间，按区间前沿分层。缺少2026投档区间的专业才回退往年最低位次中位数。此为已公布数据辅助对照，冲稳保不代表录取概率；体检及语种等附加要求见专业备注");
  analysis.put("referencePolicy",Map.of("mode","PUBLISHED_2026_REVIEW","preferredYear",year,"currentPlacementCount",chosen.stream().filter(c->"CURRENT_PLACEMENT".equals(((Map<?,?>)c.get("reference")).get("kind"))).count(),"historicalFallbackCount",chosen.stream().filter(c->"HISTORICAL_FALLBACK".equals(((Map<?,?>)c.get("reference")).get("kind"))).count()));
  analysis.put("boundaryRejected",boundaryRejected);analysis.put("expansion",expansion.summary());
  analysis.put("filling",Map.of("enabled",fill,"target",CAPACITY,"outsideRegions",chosen.stream().filter(c->"距离扩展".equals(c.get("regionMatch"))).count(),"alternateMajors",chosen.stream().filter(c->((Number)c.get("majorPenalty")).intValue()==2).count(),"unknownLocations",chosen.stream().filter(c->c.get("geoDistanceKm")==null).count(),"sortPriority",sortPriority.name(),"ordering",sortPriority.description+"省份偏好在省外以省级中心估算距离。"));
  return analysis;
 }
 Map<String,Object> persist(long user,Map<String,Object> analysis,String name,String rid)throws Exception{
  int year=((Number)analysis.get("year")).intValue();String subject=((Map<?,?>)analysis.get("profile")).get("first")+"类";
  var chosen=(List<Map<String,Object>>)analysis.get("items");
  var p=plans.create(user,new Plans.Create(name,year,subject),rid);String id=(String)p.get("id");data.jdbc().update("UPDATE volunteer_plan SET generation_json=? WHERE id=?",json.writeValueAsString(analysis),id);
  var saved=plans.save(id,user,new Plans.Edit((String)p.get("name"),1,chosen.stream().map(c->new Plans.Item(((Number)c.get("id")).longValue(),Boolean.TRUE.equals(c.get("lockedContent")),Boolean.TRUE.equals(c.get("lockedPosition")))).toList()),rid);store.audit(user,"GENERATE_PLAN","PLAN",id,rid);return saved;
 }
}
