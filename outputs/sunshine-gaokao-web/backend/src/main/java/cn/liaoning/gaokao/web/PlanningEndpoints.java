package cn.liaoning.gaokao.web;
import cn.liaoning.gaokao.service.*;import org.springframework.web.bind.annotation.*;import jakarta.servlet.http.HttpServletRequest;import java.util.*;
@RestController public class PlanningEndpoints {
 private final PlanningData data;private final Generator generator;private final Users users;private final Assistant assistant;private final GenerationProgress progress;
 public PlanningEndpoints(PlanningData data,Generator generator,Users users,Assistant assistant,GenerationProgress progress){this.progress=progress;this.data=data;this.generator=generator;this.users=users;this.assistant=assistant;}
 @GetMapping("/catalog/schools") public Object schools(@RequestParam(defaultValue="") String q,@RequestParam(defaultValue="") String subject,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="2025") int year,HttpServletRequest r){if(q.length()>100||subject.length()>20||page<1||page>10000)throw Api.fail(422,"INVALID_QUERY","查询条件不正确");return Api.ok(data.schools(q,subject,page,year),r);}
 @GetMapping("/catalog/schools/{code}/options") public Object options(@PathVariable String code,@RequestParam(defaultValue="") String subject,@RequestParam(defaultValue="2025") int year,HttpServletRequest r){if(!code.matches("[A-Za-z0-9]{1,10}")||subject.length()>20)throw Api.fail(422,"INVALID_QUERY","院校代码不正确");var options=data.schoolOptions(code,subject,year);return Api.ok(Map.of("items",options,"total",options.size()),r);}
 @GetMapping("/explore/schools")
 public Object explore(@RequestParam(defaultValue="") String q,@RequestParam(defaultValue="") String subject,
     @RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="") String province,
     @RequestParam(defaultValue="") String city,@RequestParam(defaultValue="") String ownership,HttpServletRequest r){
  if(q.length()>100||subject.length()>20||province.length()>40||city.length()>80||ownership.length()>32||page<1||page>10000)
   throw Api.fail(422,"INVALID_QUERY","查询条件不正确");
  return Api.ok(data.explore(q.trim(),subject.trim(),page,province.trim(),city.trim(),ownership.trim()),r);
 }
 @GetMapping("/explore/schools/filters")
 public Object schoolFilters(HttpServletRequest r){return Api.ok(data.schoolFilters(),r);}
 @GetMapping("/explore/schools/{code}/options") public Object exploreOptions(@PathVariable String code,@RequestParam(defaultValue="") String subject,HttpServletRequest r){return Api.ok(Map.of("items",data.exploreOptions(code,subject)),r);}
 @GetMapping("/scores/distribution") public Object scores(@RequestParam(defaultValue="2025") int year,@RequestParam(defaultValue="物理类") String subject,HttpServletRequest r){return Api.ok(Map.of("items",data.scores(subject,year),"year",year,"subject",subject),r);}
 @GetMapping("/planning/availability") public Object availability(@RequestParam(defaultValue="2026") int year,@RequestParam(defaultValue="物理类") String subject,HttpServletRequest r){return Api.ok(data.availability(year,subject),r);}
 @PostMapping("/me/plans/generate") public Object generate(@RequestBody Generator.Input input,@RequestParam(required=false) String progressId,HttpServletRequest r)throws Exception{
  long user=users.id(r);if(progressId==null)return Api.ok(generator.generate(user,input,Users.rid(r)),r);
  progress.start(progressId,user);
  try{var result=generator.generate(user,input,Users.rid(r),(done,stage)->progress.update(progressId,user,done,stage));progress.finish(progressId,user,true);return Api.ok(result,r);}
  catch(Exception e){progress.finish(progressId,user,false);throw e;}
 }
 @GetMapping("/me/plans/generation-progress/{id}") public Object generationProgress(@PathVariable String id,HttpServletRequest r){return Api.ok(progress.get(id,users.id(r)),r);}
 @GetMapping("/assistant/status") public Object assistantStatus(HttpServletRequest r){return Api.ok(assistant.status(),r);}
 @PostMapping("/assistant/chat") public Object chat(@RequestBody Assistant.Input input,HttpServletRequest r)throws Exception{return Api.ok(assistant.answer(users.id(r),input),r);}
}
