package cn.liaoning.gaokao.web;
import cn.liaoning.gaokao.service.CampusImages;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.*;
@RestController public class CampusImageEndpoints {
 private final CampusImages images;
 public CampusImageEndpoints(CampusImages images){this.images=images;}
 @GetMapping("/campus-image") public ResponseEntity<byte[]> image(@RequestParam String school)throws Exception{
  if(school.length()>120)throw Api.fail(422,"INVALID_SCHOOL","学校名称过长");
  return ResponseEntity.ok().header("Cache-Control","public, max-age=86400").contentType(MediaType.IMAGE_JPEG).body(images.get(school));
 }
}
