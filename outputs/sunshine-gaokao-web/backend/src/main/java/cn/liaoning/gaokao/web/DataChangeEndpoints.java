package cn.liaoning.gaokao.web;
import cn.liaoning.gaokao.service.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;
@RestController public class DataChangeEndpoints {
 private final Users users;private final PlanDataChanges changes;
 public DataChangeEndpoints(Users users,PlanDataChanges changes){this.users=users;this.changes=changes;}
 @GetMapping("/me/plans/{id}/versions/{version}/data-changes") public Object read(@PathVariable String id,@PathVariable int version,HttpServletRequest r){return Api.ok(changes.read(users.id(r),id,version),r);}
}
