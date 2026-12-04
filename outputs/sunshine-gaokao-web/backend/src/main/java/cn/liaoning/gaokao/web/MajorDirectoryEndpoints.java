package cn.liaoning.gaokao.web;

import cn.liaoning.gaokao.service.MajorDirectory;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.web.bind.annotation.*;

@RestController
public class MajorDirectoryEndpoints {
 private final MajorDirectory directory;
 public MajorDirectoryEndpoints(MajorDirectory directory){this.directory=directory;}

 @GetMapping("/explore/majors")
 public Object search(@RequestParam(required=false) List<String> term,
                      @RequestParam(defaultValue="") String subject,
                      @RequestParam(required=false) List<String> second,
                      @RequestParam(required=false) List<String> province,
                      @RequestParam(required=false) Integer minFee,
                      @RequestParam(required=false) Integer maxFee,
                      @RequestParam(defaultValue="false") boolean notes,
                      @RequestParam(defaultValue="1") int page,HttpServletRequest request){
  var query=new MajorDirectory.Query(term,subject,second,province,minFee,maxFee,notes,page);
  return Api.ok(directory.search(query),request);
 }
}
