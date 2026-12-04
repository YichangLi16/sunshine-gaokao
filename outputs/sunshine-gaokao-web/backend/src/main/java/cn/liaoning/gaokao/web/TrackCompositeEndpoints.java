package cn.liaoning.gaokao.web;

import cn.liaoning.gaokao.service.TrackComposite;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;

@RestController
public class TrackCompositeEndpoints {
 private final TrackComposite service;
 public TrackCompositeEndpoints(TrackComposite service){this.service=service;}
 @GetMapping("/explore/track-formulas")
 public Object rules(@RequestParam String track,HttpServletRequest request){return Api.ok(service.rules(track),request);}
 @GetMapping("/explore/track-composite")
 public Object composite(@RequestParam String track,@RequestParam String direction,@RequestParam String subject,
                         @RequestParam String batch,@RequestParam int culture,@RequestParam String professional,HttpServletRequest request){
  return Api.ok(service.calculate(track,direction,subject,batch,culture,professional),request);
 }
}
