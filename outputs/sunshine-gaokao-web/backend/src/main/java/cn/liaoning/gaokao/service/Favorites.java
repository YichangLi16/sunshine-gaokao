package cn.liaoning.gaokao.service;

import cn.liaoning.gaokao.web.Api;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class Favorites {
 private final JdbcTemplate jdbc;
 public Favorites(PlanningData data){this.jdbc=data.jdbc();}
 public record Note(String version,String note){}
 public record Search(String name,String q,String subject,String province,String city,String ownership){}
 private static final String OPTIONS="""
     SELECT o.id,o.target_year AS year,o.school_code AS schoolCode,o.school_name AS school,
            o.major_code AS majorCode,o.major_name AS major,o.subject,o.batch_code AS batch,o.tuition_text AS tuition,
            f.personal_note AS note,f.revision AS version,v.status AS visibility
     FROM favorite_option f JOIN admission_option o ON o.id=f.option_id
     JOIN data_version v ON v.id=o.data_version_id
     WHERE f.user_id=? AND f.target_year=?
     """;
 private static final String SEARCHES="""
     SELECT id,target_year AS year,name,keyword AS q,subject,province,city,ownership FROM saved_school_search
     WHERE user_id=? AND target_year=?
     """;
 private static Map<String,Object> option(Map<String,Object> row){
  row.put("available",Set.of("REFERENCE","PUBLISHED").contains(row.remove("visibility")));return row;
 }
 public Map<String,Object> list(long user,int year){
  year(year);
  var items=jdbc.queryForList(OPTIONS+" ORDER BY f.created_at DESC,o.id",user,year).stream().map(Favorites::option).toList();
  return Map.of("items",items,"searches",jdbc.queryForList(SEARCHES+" ORDER BY created_at DESC,id",user,year));
 }
 private void lockOwner(long user){jdbc.queryForObject("SELECT id FROM sys_user WHERE id=? FOR UPDATE",Long.class,user);}
 private static void year(int year){if(year<2017||year>2035)throw Api.fail(422,"INVALID_YEAR","招生年度无效");}
 private static void version(String value){if(value==null||!value.matches("[a-fA-F0-9-]{36}"))throw Api.fail(422,"INVALID_VERSION","缺少有效的备选修订号");}
 private Map<String,Object> get(long user,int year,long id){
  return option(jdbc.queryForMap(OPTIONS+" AND f.option_id=?",user,year,id));
 }
 @Transactional
 public Map<String,Object> add(long user,int year,long id){
  year(year);lockOwner(user);
  var existing=jdbc.queryForList(OPTIONS+" AND f.option_id=?",user,year,id);
  if(!existing.isEmpty())return option(existing.get(0));
  if(jdbc.queryForObject("SELECT COUNT(*) FROM favorite_option WHERE user_id=? AND target_year=?",Integer.class,user,year)>=500)
   throw Api.fail(422,"FAVORITES_LIMIT","每年最多保存 500 个备选，移除部分后可继续收藏");
  int count=jdbc.update("""
     INSERT INTO favorite_option(user_id,target_year,option_id,revision)
     SELECT ?,o.target_year,o.id,? FROM admission_option o JOIN data_version v ON v.id=o.data_version_id
     WHERE o.id=? AND o.target_year=? AND o.province_code='21' AND v.status IN ('REFERENCE','PUBLISHED')
     """,user,UUID.randomUUID().toString(),id,year);
  if(count==0)throw Api.fail(404,"OPTION_UNAVAILABLE","当前年度未找到该招生选项");
  return get(user,year,id);
 }
 @Transactional
 public Map<String,Object> note(long user,int year,long id,Note input){
  year(year);if(input==null||input.note()==null)throw Api.fail(422,"INVALID_NOTE","请提交备注内容");
  version(input.version());
  if(input.note().length()>500)throw Api.fail(422,"NOTE_LENGTH","备注最多 500 字");
  int n=jdbc.update("UPDATE favorite_option SET personal_note=?,revision=? WHERE user_id=? AND target_year=? AND option_id=? AND revision=?",
    input.note(),UUID.randomUUID().toString(),user,year,id,input.version());
  if(n==0)throw Api.fail(409,"FAVORITE_CHANGED","备选已更新或移除，请重新载入后核对");
  return get(user,year,id);
 }
 @Transactional
 public void remove(long user,int year,long id,String revision){
  year(year);version(revision);lockOwner(user);
  int n=jdbc.update("DELETE FROM favorite_option WHERE user_id=? AND target_year=? AND option_id=? AND revision=?",user,year,id,revision);
  if(n==0&&jdbc.queryForObject("SELECT COUNT(*) FROM favorite_option WHERE user_id=? AND target_year=? AND option_id=?",Integer.class,user,year,id)>0)
   throw Api.fail(409,"FAVORITE_CHANGED","备选已更新，请重新载入后核对");
 }
 private static String text(String value,int max){
  String clean=value==null?"":value.strip();
  if(clean.length()>max)throw Api.fail(422,"INVALID_SEARCH","筛选条件或名称过长");return clean;
 }
 @Transactional
 public Map<String,Object> saveSearch(long user,int year,Search input){
  year(year);if(input==null)throw Api.fail(422,"INVALID_SEARCH","缺少筛选条件");
  var s=new Search(text(input.name(),60),text(input.q(),100),text(input.subject(),20),text(input.province(),40),text(input.city(),80),text(input.ownership(),32));
  if(s.name().isEmpty()||!Set.of("","物理类","历史类").contains(s.subject())||(!s.city().isEmpty()&&s.province().isEmpty())
    ||(s.q()+s.province()+s.ownership()+s.subject()).isEmpty())throw Api.fail(422,"INVALID_SEARCH","请填写名称并选择有效筛选条件");
  lockOwner(user);
  var same=jdbc.queryForList(SEARCHES+" AND name=?",user,year,s.name());
  if(!same.isEmpty()){
   var row=same.get(0);
   if(s.q().equals(row.get("q"))&&s.subject().equals(row.get("subject"))&&s.province().equals(row.get("province"))&&s.city().equals(row.get("city"))&&s.ownership().equals(row.get("ownership")))return row;
   throw Api.fail(409,"SEARCH_NAME_USED","此名称已用于其他条件，请换一个名称");
  }
  if(jdbc.queryForObject("SELECT COUNT(*) FROM saved_school_search WHERE user_id=? AND target_year=?",Integer.class,user,year)>=50)
    throw Api.fail(422,"SEARCH_LIMIT","每年最多保存 50 组常用条件");
  String id=UUID.randomUUID().toString();
  jdbc.update("INSERT INTO saved_school_search(id,user_id,target_year,name,keyword,subject,province,city,ownership) VALUES (?,?,?,?,?,?,?,?,?)",
   id,user,year,s.name(),s.q(),s.subject(),s.province(),s.city(),s.ownership());
  return jdbc.queryForMap(SEARCHES+" AND id=?",user,year,id);
 }
 public void removeSearch(long user,int year,String id){
  year(year);jdbc.update("DELETE FROM saved_school_search WHERE id=? AND user_id=? AND target_year=?",id,user,year);
 }
}
