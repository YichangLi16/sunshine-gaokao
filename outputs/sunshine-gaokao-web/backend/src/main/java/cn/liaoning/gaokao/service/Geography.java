package cn.liaoning.gaokao.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import cn.liaoning.gaokao.web.Api;
import java.util.*;

/** Administrative-center distance is deterministic and independent of model suggestions. */
public final class Geography {
 public record Center(int code,String name,String level,int provinceCode,double longitude,double latitude) {}
 public record Distance(Double km,String target,String basis) {}
 private final List<Center> centers;
 private final Map<Integer,Center> provinces=new HashMap<>();
 public Geography(ObjectMapper json) {
  try(var stream=Geography.class.getResourceAsStream("/geo/centers.json")) {
   if(stream==null)throw new IllegalStateException("Missing geographic centers");
   var tree=json.readTree(stream).path("centers");var loaded=new ArrayList<Center>();
   for(var p:tree){var center=json.treeToValue(p,Center.class);loaded.add(center);if(center.level().equals("province"))provinces.put(center.code(),center);}
   centers=List.copyOf(loaded);
  } catch(Exception e){throw new IllegalStateException("Cannot load geographic centers",e);}
 }
 public List<Center> targets(List<String> terms) {
  var result=new ArrayList<Center>();
  for(String term:terms){
   String normalized=normalize(term);
   var exact=centers.stream().filter(c->normalize(c.name()).equals(normalized)).toList();
   Center chosen=exact.stream().filter(c->term.endsWith("市")?!c.level().equals("province"):c.level().equals("province")).findFirst().orElse(exact.isEmpty()?null:exact.get(0));
   if(chosen==null){var aliases=centers.stream().filter(c->normalized.length()>=2&&c.name().startsWith(normalized)).toList();if(aliases.size()==1)chosen=aliases.get(0);}
   if(chosen==null)throw Api.fail(422,"UNKNOWN_REGION","无法识别地区“"+term+"”，请填写省份或城市名称，例如北京、天津、沈阳");
   if(!result.contains(chosen))result.add(chosen);
  }
  return List.copyOf(result);
 }
 private Center province(String province) {
  return provinces.values().stream().filter(c->normalize(c.name()).equals(normalize(province))).findFirst().orElse(null);
 }
 private Center city(Center province,String city) {
  if(province==null)return null;
  if(Set.of(110000,120000,310000,500000).contains(province.code()))return province;
  String name=normalize(city);
  var matches=centers.stream().filter(c->!c.level().equals("province")&&c.provinceCode()==province.code()&&normalize(c.name()).equals(name)).toList();
  if(matches.size()==1)return matches.get(0);
  var aliases=centers.stream().filter(c->!c.level().equals("province")&&c.provinceCode()==province.code()&&name.length()>=2&&(c.name().startsWith(name)||name.startsWith(normalize(c.name())))).toList();
  return aliases.size()==1?aliases.get(0):null;
 }
 public Distance distance(String province,String city,List<Center> targets) {
  if(targets.isEmpty())return new Distance(0d,"","未设置地域偏好");
  Center p=province(province),location=city(p,city);
  for(var target:targets)if(target.level().equals("province")&&p!=null&&p.code()==target.code())return new Distance(0d,target.name(),"意向地区内");
  if(location==null)return new Distance(null,"","缺少对应城市坐标");
  double best=Double.POSITIVE_INFINITY;Center nearest=null;
  for(var target:targets){double distance=kilometers(location.latitude(),location.longitude(),target.latitude(),target.longitude());if(distance<best){best=distance;nearest=target;}}
  return new Distance(Math.round(best*10)/10d,nearest.name(),"城市中心直线距离");
 }
 public static String normalize(String name) {
  if(name==null)return "";
  return name.trim().replaceAll("(特别行政区|壮族自治区|回族自治区|维吾尔自治区|自治区|省|市|地区|盟)$","");
 }
 public static double kilometers(double lat1,double lon1,double lat2,double lon2) {
  double dLat=Math.toRadians(lat2-lat1),dLon=Math.toRadians(lon2-lon1);
  double a=Math.pow(Math.sin(dLat/2),2)+Math.cos(Math.toRadians(lat1))*Math.cos(Math.toRadians(lat2))*Math.pow(Math.sin(dLon/2),2);
  return 6371.0088*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,a))));
 }
}
