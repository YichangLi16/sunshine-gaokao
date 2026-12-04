package cn.liaoning.gaokao.service;
import cn.liaoning.gaokao.mapper.Store;
import cn.liaoning.gaokao.web.Api;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;
@Service public class Plans {
 public record Create(String name,int year,String subject){}
 public record Item(long id,boolean lockedContent,boolean lockedPosition){}
 public record Edit(String name,int version,List<Item> items){}
 private final Store db;private final Profiles profiles;private final ObjectMapper json;
 public Plans(Store db,Profiles profiles,ObjectMapper json){this.db=db;this.profiles=profiles;this.json=json;}
 public List<Map<String,Object>> list(long user){var rows=new ArrayList<Map<String,Object>>();for(var row:db.plans(user)){var copy=new LinkedHashMap<>(row);context(copy);rows.add(copy);}return rows;}
 public Map<String,Object> get(String id,long user){var raw=db.plan(id,user);if(raw==null)throw Api.fail(404,"PLAN_NOT_FOUND","方案不存在");var p=new LinkedHashMap<>(raw);p.remove("owner");context(p);var items=new ArrayList<Map<String,Object>>();for(var row:db.planItems(id))items.add(new LinkedHashMap<>(row));if(p.get("generation") instanceof Map<?,?> g && g.get("items") instanceof List<?> generated){for(var item:items)for(var entry:generated)if(entry instanceof Map<?,?> e && Objects.equals(((Number)item.get("id")).longValue(),((Number)e.get("id")).longValue())){item.put("riskLevel",e.get("level"));item.put("reason",e.get("reason"));item.put("history",e.get("history"));for(String field:List.of("placement","reference","geoDistanceKm","geoTarget","geoBasis","fillReason","province","city","majorMatch","regionMatch"))if(e.containsKey(field)&&(!Set.of("city","province").contains(field)||item.get(field)==null))item.put(field,e.get(field));}}var exchanges=PlanChecks.map(PlanChecks.map(p.get("context")).get("replacementReferences"));for(var item:items){var saved=PlanChecks.map(exchanges.get(String.valueOf(item.get("id"))));for(String k:List.of("riskLevel","reason","reference","history","placement"))if(saved.containsKey(k))item.put(k,saved.get(k));}p.put("items",items);if(p.get("generation") instanceof Map<?,?> origin){var g=(Map<String,Object>)origin;var distribution=new LinkedHashMap<String,Integer>();for(String tier:List.of("冲","稳","保"))distribution.put(tier,0);for(var item:items){var level=item.get("riskLevel");if(level!=null)distribution.computeIfPresent(String.valueOf(level),(k,v)->v+1);}g.put("currentCount",items.size());g.put("currentDistribution",distribution);g.put("recordType",g.containsKey("coverage")?"COVERAGE_COPY":"ORIGINAL_GENERATION");var current=profiles.get(user,((Number)p.get("year")).intValue());g.put("profileChanged",g.get("profile") instanceof Map<?,?> original&&current!=null&&!Objects.equals(String.valueOf(original.get("id")),String.valueOf(current.get("id"))));}return p;}
 private void context(Map<String,Object> p){try{Object generation=p.remove("generationJson");if(generation!=null)p.put("generation",json.readValue(String.valueOf(generation),Map.class));p.put("context",json.readValue(String.valueOf(p.remove("contextJson")),Map.class));}catch(Exception e){throw new IllegalStateException(e);}}
 @Transactional public Map<String,Object> create(long user,Create input,String request){name(input.name);if(input.year<2022||input.year>2035||!Set.of("物理类","历史类").contains(input.subject==null?"":input.subject))throw Api.fail(422,"CONTEXT_NOT_READY","请选择有效报考年度及普通类科目");String id=UUID.randomUUID().toString();var row=new HashMap<String,Object>();row.put("id",id);row.put("user",user);row.put("year",input.year);row.put("name",input.name.trim());try{row.put("contextJson",json.writeValueAsString(Map.of("year",input.year,"province","21","category","普通类","level","本科","subject",input.subject,"batch","本科批","round","首轮")));}catch(Exception e){throw new IllegalStateException(e);}db.insertPlan(row);var result=get(id,user);freeze(result,profiles.get(user,input.year));db.audit(user,"CREATE_PLAN","PLAN",id,request);return result;}
 @Transactional public Map<String,Object> save(String id,long user,Edit input,String request){name(input.name);if(input.items==null||input.items.size()>112)throw Api.fail(422,"INVALID_ITEMS","方案内容过大");var before=get(id,user);if(((Number)before.get("version")).intValue()!=input.version)throw Api.fail(409,"PLAN_CONFLICT","方案已有新版本，请载入最新内容或另存副本");Set<Long> ids=new HashSet<>();var ctx=(Map<?,?>)before.get("context");var originalRows=(List<Map<String,Object>>)before.get("items");var existingIds=new HashSet<Long>();for(var row:originalRows)existingIds.add(((Number)row.get("id")).longValue());
  var current=profiles.get(user,((Number)before.get("year")).intValue());
  // Generation builds a new v1 shell before it writes the already-validated result (which may use an older profile).
  if(before.get("generation") instanceof Map<?,?> g&&input.version==1&&originalRows.isEmpty()&&g.get("profile") instanceof Map<?,?> frozen)current=(Map<String,Object>)frozen;
  var checks=new PlanChecks(before,current);
  for(var item:input.items){if(!ids.add(item.id))throw Api.fail(422,"DUPLICATE_OPTION","同一方案不能重复添加相同招生选项");var option=db.option(item.id);if(option==null||((Number)option.get("year")).intValue()!=((Number)before.get("year")).intValue()||!Objects.equals(option.get("subject"),ctx.get("subject")))throw Api.fail(422,"OPTION_UNAVAILABLE","招生选项不可用，或与方案年度、科类不一致");if(!existingIds.contains(item.id)){for(var issue:checks.issues(option,false)){
   if(issue.severity().equals("BLOCK")||issue.code().equals("TUITION_UNKNOWN")||current!=null&&issue.code().equals("REQUIREMENT_UNKNOWN"))
    throw Api.fail(422,"PLAN_ENTRY_"+issue.code(),option.get("school")+" · "+option.get("major")+"："+issue.message());
  }}
  if(!Objects.equals(option.get("category"),ctx.get("category"))||!Objects.equals(option.get("level"),ctx.get("level"))||!Objects.equals(option.get("round"),ctx.get("round"))||!(Objects.equals(option.get("batch"),ctx.get("batch"))||("常规批".equals(ctx.get("batch"))&&"本科批".equals(option.get("batch")))))throw Api.fail(422,"OPTION_CONTEXT_MISMATCH","招生选项与方案批次或报考路径不一致");}
  enforceLocks((List<Map<String,Object>>)before.get("items"),input.items);
  var changes=new HashMap<String,Object>();changes.put("id",id);changes.put("user",user);changes.put("name",input.name.trim());changes.put("version",input.version);if(db.updatePlan(changes)!=1)throw Api.fail(409,"PLAN_CONFLICT","方案已被其他页面更新，请重新载入");db.clearItems(id);int index=0;for(var item:input.items)db.item(id,item.id,++index,item.lockedContent,item.lockedPosition);var result=get(id,user);freeze(result,current);db.audit(user,"SAVE_PLAN","PLAN",id,request);return result;
 }
 private void freeze(Map<String,Object> plan,Map<String,Object> profile){
  int version=((Number)plan.get("version")).intValue();
  var items=(List<Map<String,Object>>)plan.get("items");
  var snapshot=new LinkedHashMap<String,Object>();
  snapshot.put("plan",plan);
  snapshot.put("profile",profile);
  snapshot.put("review",new PlanChecks(plan,profile).report(items,version));
  snapshot.put("savedAt",java.time.OffsetDateTime.now(java.time.ZoneId.of("Asia/Shanghai")).toString());
  snapshot.put("notice","个人志愿草案，未提交官方系统；年度资格与组合规则仍需核对");
  try{
   Long profileId=profile==null?null:((Number)profile.get("id")).longValue();
   db.snapshot((String)plan.get("id"),version,profileId,json.writeValueAsString(snapshot));
  }catch(com.fasterxml.jackson.core.JsonProcessingException e){throw new IllegalStateException("Cannot freeze plan snapshot",e);}
 }
 @Transactional public void delete(String id,long user,int version,String request){
  get(id,user);
  if(db.deletePlan(id,user,version)!=1)throw Api.fail(409,"PLAN_CONFLICT","方案已有新版本，请载入最新内容后再删除");
  db.audit(user,"DELETE_PLAN","PLAN",id,request);
 }
 @Transactional(readOnly=true) public Map<String,Object> versions(String id,long user,int page,int size){
  if(page<1||page>100000||size<1||size>100)throw Api.fail(422,"INVALID_PAGE","分页条件不正确");
  Long total=db.snapshotCount(id,user);if(total==null)throw Api.fail(404,"PLAN_NOT_FOUND","方案不存在");
  return Map.of("items",db.snapshotList(id,user,(page-1)*size,size),"total",total,"page",page,"size",size);
 }
 public String export(String id,long user,Integer version){
  if(version!=null&&version<1)throw Api.fail(422,"INVALID_VERSION","版本号须为正整数");
  String payload=db.snapshotJson(id,user,version);if(payload==null)throw Api.fail(404,"SNAPSHOT_NOT_FOUND","未找到该方案的保存版本");return payload;
 }
 public com.fasterxml.jackson.databind.JsonNode version(String id,long user,int version){
  String payload=export(id,user,version);
  try{return json.readTree(payload);}catch(com.fasterxml.jackson.core.JsonProcessingException ex){throw new IllegalStateException("Invalid stored plan snapshot",ex);}
 }
 public static void name(String value){if(value==null||value.isBlank()||value.length()>120)throw Api.fail(422,"INVALID_PLAN_NAME","方案名称需为1–120个字符");}
 public static void enforceLocks(List<Map<String,Object>> before,List<Item> after){for(int i=0;i<before.size();i++){var old=before.get(i);boolean content=flag(old.get("lockedContent")),position=flag(old.get("lockedPosition"));if(!content&&!position)continue;long id=((Number)old.get("id")).longValue();int found=-1;for(int j=0;j<after.size();j++)if(after.get(j).id==id){found=j;break;}if(found<0)throw Api.fail(422,"LOCKED_ITEM","请先解除锁定并保存，再移除该志愿");if(position&&after.get(found).lockedPosition&&found!=i)throw Api.fail(422,"LOCKED_POSITION","该志愿位置已锁定，请先解除位置锁定");}}
 private static boolean flag(Object value){return Boolean.TRUE.equals(value)||value instanceof Number n&&n.intValue()!=0;}
}
