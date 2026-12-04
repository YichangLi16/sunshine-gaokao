package cn.liaoning.gaokao.service;

import cn.liaoning.gaokao.web.Api;
import java.util.*;

/** Fill from relevant majors nationwide first, then use clearly labelled alternate majors. */
public final class PlanComposer {
 private PlanComposer() {}
 public enum SortPriority {
  REGION_FIRST("同一冲稳保组内，意向地区内优先，其余按距目标城市中心的直线距离由近到远；同距离再按专业匹配排序。"),
  MAJOR_FIRST("同一冲稳保组内，直接匹配专业优先，其次为相关专业，再次为补齐专业；同等专业匹配按距目标城市中心的直线距离由近到远。");
  final String description;
  SortPriority(String description){this.description=description;}
  static SortPriority resolve(String code){
   if(code==null)return REGION_FIRST;
   try{return valueOf(code);}catch(IllegalArgumentException e){throw Api.fail(422,"INVALID_SORT_PRIORITY","请选择地域优先或专业优先");}
  }
 }
 public static Comparator<Map<String,Object>> order(Map<Long,Integer> aiOrder,SortPriority priority) {
  Comparator<Map<String,Object>> geo=Comparator.comparingDouble(c->c.get("geoDistanceKm") instanceof Number n?n.doubleValue():Double.POSITIVE_INFINITY);
  Comparator<Map<String,Object>> major=Comparator.comparingInt(c->((Number)c.get("majorPenalty")).intValue());
  return (priority==SortPriority.MAJOR_FIRST?major.thenComparing(geo):geo.thenComparing(major))
   .thenComparingInt(c->aiOrder.getOrDefault(((Number)c.get("id")).longValue(),Integer.MAX_VALUE))
   .thenComparingDouble(c->((Number)c.get("distance")).doubleValue())
   .thenComparingLong(c->((Number)c.get("id")).longValue());
 }
 public static List<Map<String,Object>> select(Map<String,List<Map<String,Object>>> groups,Map<String,Integer> quotas,int capacity) {
  var chosen=new ArrayList<Map<String,Object>>();var ids=new HashSet<Long>();var counts=new HashMap<String,Integer>();
  for(int phase=0;phase<2;phase++) {
   for(String group:List.of("冲","稳","保"))for(var item:groups.get(group)) {
    if(chosen.size()>=capacity||counts.getOrDefault(group,0)>=quotas.get(group))break;
    if(matchesPhase(item,phase)&&ids.add(((Number)item.get("id")).longValue())){chosen.add(item);counts.merge(group,1,Integer::sum);}
   }
   // If a risk tier lacks candidates, use the other tiers without increasing the reach threshold.
   for(String group:List.of("保","稳","冲"))for(var item:groups.get(group)) {
    if(chosen.size()>=capacity)break;
    if(matchesPhase(item,phase)&&ids.add(((Number)item.get("id")).longValue())){chosen.add(item);counts.merge(group,1,Integer::sum);}
   }
  }
  return chosen;
 }
 private static boolean matchesPhase(Map<String,Object> item,int phase){return (((Number)item.get("majorPenalty")).intValue()<2?0:1)==phase;}
}
