package cn.liaoning.gaokao.web;

import cn.liaoning.gaokao.service.Users;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/me/track-drafts")
public class TrackDraftEndpoints {
    private final TrackDrafts drafts;
    private final Users users;
    public TrackDraftEndpoints(TrackDrafts drafts,Users users) { this.drafts=drafts; this.users=users; }
    @GetMapping public Object list(HttpServletRequest r) { return Api.ok(Map.of("items",drafts.list(users.id(r))),r); }
    @GetMapping("/{id}") public Object read(@PathVariable String id,HttpServletRequest r) { return Api.ok(drafts.get(users.id(r),id),r); }
    @PutMapping public Object save(@RequestBody TrackDrafts.Edit edit,HttpServletRequest r) { return Api.ok(drafts.save(users.id(r),edit),r); }
    @DeleteMapping("/{id}") public Object delete(@PathVariable String id,@RequestParam int version,HttpServletRequest r) {
        drafts.delete(users.id(r),id,version); return Api.ok(Map.of("deleted",true),r);
    }
    @GetMapping("/{id}/export") public Object export(@PathVariable String id,@RequestParam int version,HttpServletRequest r) {
        return Api.ok(drafts.export(users.id(r),id,version),r);
    }
}
