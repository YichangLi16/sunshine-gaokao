package cn.liaoning.gaokao.web;

import cn.liaoning.gaokao.service.TrackCatalog;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;

@RestController
public class TrackEndpoints {
    private final TrackCatalog catalog;
    public TrackEndpoints(TrackCatalog catalog) { this.catalog = catalog; }

    @GetMapping("/explore/tracks")
    public Object search(@RequestParam String track, @RequestParam(defaultValue="first") String phase,
                         @RequestParam(defaultValue="") String subject, @RequestParam(defaultValue="") String bulletin,
                         @RequestParam(defaultValue="") String q, @RequestParam(defaultValue="1") int page,
                         HttpServletRequest request) {
        return Api.ok(catalog.search(track, phase, subject, bulletin, q, page), request);
    }
}
