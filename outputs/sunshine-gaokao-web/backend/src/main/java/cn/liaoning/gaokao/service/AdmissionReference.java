package cn.liaoning.gaokao.service;

import java.util.*;

/** Published placement scores give a tied-rank interval, never an exact admission rank. */
public record AdmissionReference(String kind, int year, double baseline, String description) {
 public static AdmissionReference choose(int year,List<Map<String,Object>> history,Map<String,Object> placement) {
  if(placement!=null && placement.get("year") instanceof Number y && y.intValue()==year
    && placement.get("rankLow") instanceof Number low && placement.get("rankHigh") instanceof Number high
    && Double.isFinite(low.doubleValue()) && Double.isFinite(high.doubleValue()) && low.doubleValue()>0 && high.doubleValue()>=low.doubleValue()) {
   return new AdmissionReference("CURRENT_PLACEMENT",year,low.doubleValue(),year+"年投档最低分 "+placement.get("score")+"，对应位次区间 "+low+"–"+high+"；按区间前沿 "+low+" 分层");
  }
  double[] ranks=history.stream().filter(h->h.get("year") instanceof Number y && y.intValue()>=year-3 && y.intValue()<year)
    .filter(h->h.get("rank") instanceof Number n && Double.isFinite(n.doubleValue()) && n.doubleValue()>0)
    .mapToDouble(h->((Number)h.get("rank")).doubleValue()).sorted().toArray();
  if(ranks.length==0)return null;
  double median=(ranks[(ranks.length-1)/2]+ranks[ranks.length/2])/2;
  return new AdmissionReference("HISTORICAL_FALLBACK",year-1,median,year+"年该专业暂无可用投档位次区间，采用往年最低位次中位数 "+median+" 参考");
 }
 public Map<String,Object> snapshot(){return Map.of("kind",kind,"year",year,"baseline",baseline,"description",description);}
}
