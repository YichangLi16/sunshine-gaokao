package cn.liaoning.gaokao.web;

import cn.liaoning.gaokao.service.TrackQualification;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;

@RestController
public class TrackQualificationEndpoints {
    private final TrackQualification qualifications;
    public TrackQualificationEndpoints(TrackQualification qualifications) { this.qualifications=qualifications; }

    public record Request(String optionRef,TrackQualification.Facts facts) {}

    @PostMapping("/explore/track-qualification")
    public Object check(@RequestBody Request body,HttpServletRequest request) {
        if (body==null) throw Api.fail(422,"INVALID_QUALIFICATION_FACTS","请选择一条计划后核对。");
        return Api.ok(qualifications.check(body.optionRef(),body.facts()),request);
    }
}
