package cn.liaoning.gaokao.service;

import cn.liaoning.gaokao.web.Api;
import java.util.*;

/** Submitted strings are retained in the saved preferences. Compile once before scanning options. */
public record Boundaries(String requiredRegions,String requiredMajors,String excludedRegions,String excludedMajors,String excludedKeywords) {
 public static record Policy(List<String> regions,List<String> majors,List<String> notRegions,List<String> notMajors,List<String> notKeywords) {
  public String conflict(Map<String,Object> item) {
   var province=place(value(item,"province"));var city=place(value(item,"city"));
   String major=value(item,"major"),label=value(item,"school")+" "+major+" "+value(item,"note")+" "+value(item,"planCategory");
   if(!regions.isEmpty()&&regions.stream().noneMatch(s->region(s,province,city)))return "办学地区不在必选的省市："+String.join("、",regions);
   if(!notRegions.isEmpty()&&province.isBlank()&&city.isBlank())return "缺少省市，无法确认该志愿不属于排除地区";
   for(String s:notRegions)if(region(s,province,city))return "办学地区属于已排除的「"+s+"」";
   if(!majors.isEmpty()&&majors.stream().noneMatch(major::contains))return "专业名称未命中必选方向："+String.join("、",majors);
   for(String s:notMajors)if(major.contains(s))return "专业名称命中已排除的「"+s+"」";
   for(String s:notKeywords)if(label.contains(s))return "院校、专业或招生说明命中已排除的「"+s+"」";
   return null;
  }
  public boolean active(){return !(regions.isEmpty()&&majors.isEmpty()&&notRegions.isEmpty()&&notMajors.isEmpty()&&notKeywords.isEmpty());}
 }
 static boolean region(String s,String province,String city){String v=place(s);return !v.isBlank()&&(v.equals(place(province))||v.equals(place(city)));}
 static String place(String s){return s.trim().replaceFirst("(特别行政区|壮族自治区|回族自治区|维吾尔自治区|自治区|省|市)$","");}
 static String value(Map<?,?> m,String key){return Objects.toString(m.get(key),"");}
 static List<String> words(String text) {
  if(text==null||text.isBlank())return List.of();
  if(text.length()>500)throw Api.fail(422,"INVALID_PREFERENCES","每项偏好最多500个字符");
  return Arrays.stream(text.trim().split("[,，、;；\\s]+")).filter(s->!s.isEmpty()).distinct().toList();
 }
 static Boundaries read(Map<?,?> m){return new Boundaries(value(m,"requiredRegions"),value(m,"requiredMajors"),value(m,"excludedRegions"),value(m,"excludedMajors"),value(m,"excludedKeywords"));}
 static Policy compile(Boundaries b){
  if(b==null)b=read(Map.of());
  var p=new Policy(words(b.requiredRegions),words(b.requiredMajors),words(b.excludedRegions),words(b.excludedMajors),words(b.excludedKeywords));
  return p;
 }
}
