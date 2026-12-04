package cn.liaoning.gaokao.service;

import java.util.*;

/** Shared decision for a single published option; never converts a narrative medical condition to a verdict. */
final class PlanChecks {
 record Issue(String severity,String code,String message){}
 final Map<?,?> prefs;final Map<String,Object> profile;final Boundaries.Policy rules;final Number budget;
 final List<String> preferredMajors,preferredRegions;
 static Map<?,?> map(Object o){return o instanceof Map<?,?> m?m:Map.of();}
 PlanChecks(Map<String,Object> plan,Map<String,Object> profile){
  this.profile=profile;var gen=map(plan.get("generation"));prefs=map(gen.get("preferences"));
  var pf=profile==null?Map.of():map(profile.get("preferences"));
  rules=Boundaries.compile(Boundaries.read(map(prefs.get("boundaries"))));
  var b=prefs.containsKey("budget")?prefs.get("budget"):pf.get("budget");budget=b instanceof Number n?n:null;
  preferredMajors=Boundaries.words(Boundaries.value(prefs.containsKey("majors")?prefs:pf,"majors"));
  preferredRegions=Boundaries.words(Boundaries.value(prefs,"provinces"));
 }
 static boolean flag(Object f){return Boolean.TRUE.equals(f)||f instanceof Number n&&n.intValue()!=0;}
 static boolean locked(Map<String,Object> o){return flag(o.get("lockedContent"))||flag(o.get("lockedPosition"));}
 Map<String,Object> report(List<Map<String,Object>> items,int version){
  var counts=new LinkedHashMap<String,Integer>();
  for(String severity:List.of("BLOCK","REVIEW","PREFERENCE"))counts.put(severity,0);
  var findings=new ArrayList<Map<String,Object>>();
  for(var item:items){
   var counted=new HashSet<String>();
   for(var issue:issues(item,true)){
    if(counted.add(issue.severity()))counts.merge(issue.severity(),1,Integer::sum);
    findings.add(Map.of("id",item.get("id"),"position",item.get("position"),"school",item.get("school"),
     "major",item.get("major"),"severity",issue.severity(),"code",issue.code(),"message",issue.message(),"locked",locked(item)));
   }
  }
  return Map.of("version",version,"profileVersion",profile==null?0:profile.getOrDefault("version",0),
   "total",items.size(),"profileAvailable",profile!=null,"counts",counts,"issues",findings);
 }
 static Issue block(String code,String text){return new Issue("BLOCK",code,text);}
 static Issue review(String code,String text){return new Issue("REVIEW",code,text);}
 static String required(String req,String first,List<String> seconds){
  var selected=new HashSet<>(seconds);selected.add(first);
  var cleaned=req.replace("首选","").replace("再选","").replace("科目","").replace("：","").replace(":","").replace(" ","").replace("+",",").replace("和",",");
  var missing=new ArrayList<String>();for(String term:cleaned.split("[,，;；、]")){
   if(Set.of("不限","不提要求","不提选考要求").contains(term))continue;
   var names=Arrays.stream(term.split("或")).map(x->x.equals("政治")?"思想政治":x).toList();
   if(!Set.of("物理","化学","生物","地理","历史","思想政治").containsAll(names))return "";
   if(names.stream().noneMatch(selected::contains))missing.add(String.join("或",names));
  }
  return String.join("、",missing);
 }
 List<Issue> issues(Map<String,Object> o,boolean details){
  var found=new ArrayList<Issue>();
  var status=Boundaries.value(o,"editionStatus");
  if(!status.isEmpty()&&!Set.of("REFERENCE","PUBLISHED").contains(status))found.add(block("DATA_WITHDRAWN","该招生选项的数据版本已不再对外提供。"));
  if(o.get("count") instanceof Number n&&n.intValue()<=0)found.add(block("NO_SEATS","此项招生计划人数不大于零。"));
  if(!Generator.ordinaryEligibility(Boundaries.value(o,"planCategory")))found.add(review("SPECIAL_PATH","涉及专项或特殊路径，普通本科匹配不能代替其资格审核。"));
  String req=Boundaries.value(o,"requirement");
  if(profile==null)found.add(review("PROFILE_REQUIRED","尚未建立本年度档案，无法核对选科及位次。"));
  else {
   var first=Boundaries.value(profile,"first");var seconds=(List<String>)profile.get("seconds");
   if(!Boundaries.value(o,"subject").equals(first+"类"))found.add(block("SUBJECT_TRACK","该项为"+o.get("subject")+"，当前档案为"+first+"类。"));
   if(!Generator.subjects(req,first,seconds)){
    var missing=required(req,first,seconds);
    if(missing.isBlank())found.add(review("REQUIREMENT_UNKNOWN","选科要求缺失或无法解析，请核对原文："+(req.isBlank()?"未提供":req)));
    else found.add(block("SUBJECT_MISSING","专业要求「"+req+"」，当前选科缺少："+missing+"。"));
   }
  }
  if(budget!=null){double fee;try{fee=Double.parseDouble(Boundaries.value(o,"tuition"));}catch(Exception e){fee=Double.NaN;}
   if(!Double.isFinite(fee)||fee<0)found.add(review("TUITION_UNKNOWN","未提供可比较的年学费，暂不能确认是否满足预算。"));
   else if(fee>budget.doubleValue())found.add(block("BUDGET_EXCEEDED","年学费 "+o.get("tuition")+" 元，超过上限 "+budget.intValue()+" 元。"));
  }
  var hit=rules.conflict(o);if(hit!=null)found.add(block("HARD_BOUNDARY",hit));
  if(details){
   String note=Boundaries.value(o,"note"),major=Boundaries.value(o,"major");
   if(List.of("体检","色盲","色弱","视力","身高","语种","英语单科","口试","单科成绩","只招","只收").stream().anyMatch(w->(note+major).contains(w))){
    String source=note.isBlank()?major:note;found.add(review("ADDITIONAL_REQUIREMENT","人工核对招生说明："+source));
   }
   if(!preferredMajors.isEmpty()&&preferredMajors.stream().noneMatch(major::contains))found.add(new Issue("PREFERENCE","MAJOR_PREFERENCE","专业名称未直接命中意向关键词："+String.join("、",preferredMajors)+"。"));
   if(!preferredRegions.isEmpty()&&preferredRegions.stream().noneMatch(s->Boundaries.region(s,Boundaries.value(o,"province"),Boundaries.value(o,"city"))))found.add(new Issue("PREFERENCE","REGION_PREFERENCE","办学地未直接命中意向地区："+String.join("、",preferredRegions)+"。"));
  }
  return found;
 }
}
