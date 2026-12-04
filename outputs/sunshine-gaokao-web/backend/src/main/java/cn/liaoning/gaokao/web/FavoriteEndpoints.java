package cn.liaoning.gaokao.web;

import cn.liaoning.gaokao.service.Favorites;
import cn.liaoning.gaokao.service.Users;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/me/favorites")
public class FavoriteEndpoints {
 private final Favorites favorites;
 private final Users users;
 public FavoriteEndpoints(Favorites favorites,Users users){this.favorites=favorites;this.users=users;}
 @GetMapping public Object list(@RequestParam int year,HttpServletRequest r){return Api.ok(favorites.list(users.id(r),year),r);}
 @PutMapping("/{id}") public Object add(@PathVariable long id,@RequestParam int year,HttpServletRequest r){return Api.ok(favorites.add(users.id(r),year,id),r);}
 @PutMapping("/{id}/note") public Object note(@PathVariable long id,@RequestParam int year,@RequestBody Favorites.Note note,HttpServletRequest r){return Api.ok(favorites.note(users.id(r),year,id,note),r);}
 @DeleteMapping("/{id}") public Object remove(@PathVariable long id,@RequestParam int year,@RequestParam String version,HttpServletRequest r){
  favorites.remove(users.id(r),year,id,version);return Api.ok(Map.of("removed",true),r);
 }
 @PostMapping("/searches") public Object save(@RequestParam int year,@RequestBody Favorites.Search input,HttpServletRequest r){
  return Api.ok(favorites.saveSearch(users.id(r),year,input),r);
 }
 @DeleteMapping("/searches/{id}") public Object deleteSearch(@PathVariable String id,@RequestParam int year,HttpServletRequest r){
  favorites.removeSearch(users.id(r),year,id);return Api.ok(Map.of("removed",true),r);
 }
}
