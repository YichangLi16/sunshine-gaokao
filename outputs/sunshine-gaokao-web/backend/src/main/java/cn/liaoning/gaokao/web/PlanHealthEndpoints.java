package cn.liaoning.gaokao.web;

import cn.liaoning.gaokao.service.PlanHealth;
import cn.liaoning.gaokao.service.Users;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/me/plans/{id}")
public class PlanHealthEndpoints {
 private final PlanHealth health;
 private final Users users;
 public PlanHealthEndpoints(PlanHealth health,Users users){this.health=health;this.users=users;}

 @GetMapping("/checkup")
 public Object checkup(@PathVariable String id,HttpServletRequest request){
  return Api.ok(health.checkup(users.id(request),id),request);
 }
 @GetMapping("/alternatives")
 public Object alternatives(@PathVariable String id,@RequestParam long optionId,@RequestParam int version,HttpServletRequest request){
  return Api.ok(health.alternatives(users.id(request),id,optionId,version),request);
 }
 @PostMapping("/replace")
 public Object replace(@PathVariable String id,@RequestBody PlanHealth.Replacement replacement,HttpServletRequest request)throws Exception{
  return Api.ok(health.replace(users.id(request),id,replacement,Users.rid(request)),request);
 }
}
