package cn.liaoning.gaokao.service;
import java.util.*;
/** Direct preferences always take priority over AI-associated options. */
public final class Preferences {
 private Preferences(){}
 public static int majorMatch(String major,List<String> terms,boolean expand){
  if(terms.isEmpty()||terms.stream().anyMatch(major::contains))return 0;
  return -1;
 }
 private static String normalize(String value){return PreferenceExpansion.normalizeRegion(value);}
 public static int regionMatch(String province,String city,List<String> terms,boolean expand){
  if(terms.isEmpty())return 0;
  for(String term:terms){String t=normalize(term);if(!t.isEmpty()&&(province.contains(t)||city.contains(t)))return 0;}
  return -1;
 }
 public static int majorMatch(long id,String major,List<String> terms,boolean expand,PreferenceExpansion.Resolved related){
  if(majorMatch(major,terms,false)==0)return 0;
  return expand&&related.majorIds().containsKey(id)?1:-1;
 }
 public static int regionMatch(long id,String province,String city,List<String> terms,boolean expand,PreferenceExpansion.Resolved related){
  if(regionMatch(province,city,terms,false)==0)return 0;
  return expand&&related.regionIds().containsKey(id)?1:-1;
 }
}
