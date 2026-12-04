package cn.liaoning.gaokao.web;
import cn.liaoning.gaokao.service.*;
import cn.liaoning.gaokao.mapper.Store;
import cn.liaoning.gaokao.config.ServerArtifact;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;
import java.util.*;
@RestController public class Endpoints {
 private final Users users;private final Profiles profiles;private final Plans plans;private final Store db;private final ObjectMapper json;
 private final ServerArtifact serverArtifact;
 public Endpoints(Users users,Profiles profiles,Plans plans,Store db,ObjectMapper json,ServerArtifact serverArtifact){this.users=users;this.profiles=profiles;this.plans=plans;this.db=db;this.json=json;this.serverArtifact=serverArtifact;}
 public record Credentials(String username,String password){}
 @GetMapping("/health/live") public Object live(HttpServletRequest r){return Api.ok(Map.of("status","UP"),r);}
 @GetMapping("/health") public Object health(HttpServletRequest r){
  try{db.ping();}catch(org.springframework.dao.DataAccessException unavailable){throw Api.fail(503,"DB_UNAVAILABLE","数据库暂时不可用");}
  return Api.ok(Map.of("status","UP","scope","辽宁省","backend","SSM","database","MySQL"),r);
 }
 @GetMapping("/health/ready") public Object ready(HttpServletRequest r){
  try{
   if(!db.hasAdmissionsData(2026,"物理类")||!db.hasAdmissionsData(2026,"历史类"))
    throw Api.fail(503,"CATALOG_NOT_READY","2026 年普通本科计划或一分一段数据尚未就绪");
  }catch(org.springframework.dao.DataAccessException unavailable){throw Api.fail(503,"DB_UNAVAILABLE","数据库暂时不可用");}
  var result=new LinkedHashMap<String,Object>();
  result.put("status","READY");result.put("year",2026);result.put("serverJarSha256",serverArtifact.sha256());
  return Api.ok(result,r);
 }
 @GetMapping("/auth/session") public Object session(HttpServletRequest r){return Api.ok(users.session(r),r);}
 @PostMapping("/auth/register") public Object register(@RequestBody Credentials body,HttpServletRequest r){return Api.ok(users.register(body.username,body.password,r),r);}
 @PostMapping("/auth/login") public Object login(@RequestBody Credentials body,HttpServletRequest r){return Api.ok(users.login(body.username,body.password,r),r);}
 @PostMapping("/auth/logout") public Object logout(HttpServletRequest r){long user=users.id(r);db.audit(user,"LOGOUT","USER",String.valueOf(user),Users.rid(r));r.getSession().invalidate();return Api.ok(Map.of("loggedOut",true),r);}
 @GetMapping("/me/profile") public Object profile(@RequestParam(defaultValue="2025") int year,HttpServletRequest r){return Api.ok(profiles.get(users.id(r),year),r);}
 @PutMapping("/me/profile") public Object saveProfile(@RequestBody Profiles.Input body,HttpServletRequest r){return Api.ok(profiles.save(users.id(r),body,Users.rid(r)),r);}
 @GetMapping("/me/plans") public Object planList(HttpServletRequest r){return Api.ok(plans.list(users.id(r)),r);}
 @PostMapping("/me/plans") public Object create(@RequestBody Plans.Create body,HttpServletRequest r){return Api.ok(plans.create(users.id(r),body,Users.rid(r)),r);}
 @GetMapping("/me/plans/{id}") public Object plan(@PathVariable String id,HttpServletRequest r){return Api.ok(plans.get(id,users.id(r)),r);}
 @DeleteMapping("/me/plans/{id}") public Object delete(@PathVariable String id,@RequestParam int version,HttpServletRequest r){plans.delete(id,users.id(r),version,Users.rid(r));return Api.ok(Map.of("deleted",true,"id",id),r);}
 @PutMapping("/me/plans/{id}") public Object save(@PathVariable String id,@RequestBody Plans.Edit body,HttpServletRequest r){return Api.ok(plans.save(id,users.id(r),body,Users.rid(r)),r);}
 @GetMapping("/me/plans/{id}/versions") public Object versions(@PathVariable String id,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,HttpServletRequest r){return Api.ok(plans.versions(id,users.id(r),page,size),r);}
 @GetMapping("/me/plans/{id}/versions/{version}") public Object planVersion(@PathVariable String id,@PathVariable int version,HttpServletRequest r){return Api.ok(plans.version(id,users.id(r),version),r);}
 @GetMapping("/me/plans/{id}/export")
 public Object export(@PathVariable String id,@RequestParam(required=false) Integer version,
                      @RequestParam(defaultValue="json") String format,HttpServletRequest r)throws java.io.IOException {
  long user=users.id(r);
  if(!Set.of("json","xlsx").contains(format))throw Api.fail(422,"INVALID_EXPORT_FORMAT","请选择 Excel 或 JSON 格式");
  String saved=plans.export(id,user,version);
  var response=ResponseEntity.ok().header("Cache-Control","private, no-store");
  if(format.equals("xlsx")){
   var snapshot=json.readTree(saved);
   return response.header("Content-Type",PlanWorkbook.MEDIA_TYPE)
     .header("Content-Disposition","attachment; filename=gaokao-plan-v"+snapshot.path("plan").path("version").asInt()+".xlsx")
     .body(PlanWorkbook.write(snapshot));
  }
  return response.header("Content-Type","application/json;charset=UTF-8")
    .header("Content-Disposition","attachment; filename="+(version==null?"gaokao-plan.json":"gaokao-plan-v"+version+".json")).body(saved);
 }
 @GetMapping("/catalog/status") public Object catalogStatus(@RequestParam(defaultValue="2025") int year,HttpServletRequest r){long count=db.optionCount(year,"","");return Api.ok(Map.of("year",year,"province","辽宁省","availableOptions",count,"publishedOptions",db.stats().get("publishedOptions"),"referenceOptions",db.stats().get("referenceOptions"),"state",count>0?year+"普通本科招生资料可查询":year+"年招生计划尚未导入"),r);}
 @GetMapping("/catalog/options") public Object catalog(@RequestParam(defaultValue="2025") int year,@RequestParam(defaultValue="") String subject,@RequestParam(defaultValue="") String q,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="12") int size,HttpServletRequest r){paging(page,size);if(q.length()>100||subject.length()>40)throw Api.fail(422,"INVALID_QUERY","查询条件过长");return Api.ok(Map.of("items",db.options(year,subject,q,(page-1)*size,size),"total",db.optionCount(year,subject,q),"page",page,"size",size),r);}
 @GetMapping("/catalog/options/{id}") public Object option(@PathVariable long id,HttpServletRequest r){var option=db.option(id);if(option==null)throw Api.fail(404,"OPTION_NOT_FOUND","该招生选项当前不可用");return Api.ok(option,r);}
 @GetMapping("/admin/overview") public Object overview(HttpServletRequest r){users.admin(r);return Api.ok(db.stats(),r);}
 @GetMapping("/admin/sources") public Object sources(@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,HttpServletRequest r){users.admin(r);paging(page,size);return Api.ok(Map.of("items",db.sources((page-1)*size,size),"page",page,"size",size),r);}
 @GetMapping("/admin/imports") public Object imports(HttpServletRequest r){users.admin(r);var imports=db.imports();for(var row:imports)decode(row,"reportJson","report");return Api.ok(imports,r);}
 @GetMapping("/admin/imports/{id}/rows") public Object staged(@PathVariable String id,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,HttpServletRequest r){users.admin(r);paging(page,size);var rows=db.staged(id,(page-1)*size,size);for(var row:rows)decode(row,"rawJson","raw");return Api.ok(Map.of("items",rows,"page",page,"size",size),r);}
 @GetMapping("/admin/audit") public Object audit(HttpServletRequest r){users.admin(r);return Api.ok(db.audits(),r);}
 private void decode(Map<String,Object> row,String from,String to){try{var raw=row.remove(from);row.put(to,raw==null?null:json.readValue(String.valueOf(raw),Object.class));}catch(Exception e){throw new IllegalStateException(e);}}
 private void paging(int page,int size){if(page<1||page>100000||size<1||size>100)throw Api.fail(422,"INVALID_PAGE","分页条件不正确");}
}
