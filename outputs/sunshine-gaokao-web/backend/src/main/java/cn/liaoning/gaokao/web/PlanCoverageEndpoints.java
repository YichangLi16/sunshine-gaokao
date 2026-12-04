package cn.liaoning.gaokao.web;

import cn.liaoning.gaokao.service.PlanCoverage;
import cn.liaoning.gaokao.service.Users;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/me/plans/{id}/coverage")
public class PlanCoverageEndpoints {
 private final PlanCoverage coverage;
 private final Users users;
 public PlanCoverageEndpoints(PlanCoverage coverage,Users users){this.coverage=coverage;this.users=users;}
 @PostMapping("/preview")
 public Object preview(@PathVariable String id,@RequestBody PlanCoverage.Preview input,HttpServletRequest request)throws Exception{
  return Api.ok(coverage.preview(users.id(request),id,input),request);
 }
 @PostMapping("/save")
 public Object save(@PathVariable String id,@RequestBody PlanCoverage.Save input,HttpServletRequest request)throws Exception{
  return Api.ok(coverage.save(users.id(request),id,input,Users.rid(request)),request);
 }
}
