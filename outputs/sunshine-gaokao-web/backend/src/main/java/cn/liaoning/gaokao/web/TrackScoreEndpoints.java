package cn.liaoning.gaokao.web;

import cn.liaoning.gaokao.service.TrackScores;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;

@RestController
public class TrackScoreEndpoints {
 private final TrackScores scores;
 public TrackScoreEndpoints(TrackScores scores){this.scores=scores;}
 @GetMapping("/explore/track-scores")
 public Object lookup(@RequestParam String track,@RequestParam String subject,@RequestParam int score,HttpServletRequest request){
  return Api.ok(scores.lookup(track,subject,score),request);
 }
}
