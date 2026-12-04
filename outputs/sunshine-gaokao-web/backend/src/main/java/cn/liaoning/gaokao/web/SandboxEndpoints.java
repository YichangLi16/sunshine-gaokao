package cn.liaoning.gaokao.web;
import cn.liaoning.gaokao.service.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;

@RestController public class SandboxEndpoints {
 private final PlanSandbox sandbox;private final Users users;
 public SandboxEndpoints(PlanSandbox sandbox,Users users){this.sandbox=sandbox;this.users=users;}
 @PostMapping("/me/plans/{id}/sandbox/preview") public Object preview(@PathVariable String id,@RequestBody PlanSandbox.Preview body,HttpServletRequest r)throws Exception{
  return Api.ok(sandbox.preview(users.id(r),id,body),r);
 }
 @PostMapping("/me/plans/{id}/sandbox/save") public Object save(@PathVariable String id,@RequestBody PlanSandbox.Save body,HttpServletRequest r)throws Exception{
  return Api.ok(sandbox.save(users.id(r),id,body,Users.rid(r)),r);
 }
}
