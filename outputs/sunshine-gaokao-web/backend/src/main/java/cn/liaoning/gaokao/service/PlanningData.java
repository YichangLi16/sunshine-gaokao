package cn.liaoning.gaokao.service;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import javax.sql.DataSource;
import java.text.Collator;
import java.util.*;

@Service public class PlanningData {
 private final JdbcTemplate jdbc;private final ObjectMapper json;
 public JdbcTemplate jdbc(){return jdbc;}
 public PlanningData(DataSource ds,ObjectMapper json){jdbc=new JdbcTemplate(ds);this.json=json;}
 private String key(Object school,Object major,Object subject,Object name){return code(school,4)+"|"+code(major,2)+"|"+String.valueOf(subject).replace("类","")+"|"+name;}
 private String code(Object x,int width){String s=String.valueOf(x);return s.matches("[0-9]+")&&s.length()<width?"0".repeat(width-s.length())+s:s;}
 @Transactional public Map<String,Object> prepare()throws Exception{
  int currentHistories=prepareCurrentPlanReferences();
  var raw=jdbc.queryForList("SELECT r.*,b.dataset_type FROM staging_record r JOIN import_batch b ON b.id=r.import_id WHERE b.dataset_type IN ('COMPOSITE_PLAN_HISTORY','SCORE_SEGMENT','PROGRAM_RECORD') AND b.status='PARSED' AND (r.admission_year>=2021 OR b.dataset_type='COMPOSITE_PLAN_HISTORY') AND (b.dataset_type='SCORE_SEGMENT' OR (r.batch_name='本科批' AND r.subject IN ('物理类','历史类','物理','历史'))) ORDER BY r.id");
  var mapped=new HashMap<String,Map<String,Object>>();var duplicate=new HashSet<String>();
  var segments=new LinkedHashMap<String,Object[]>();var historical=new HashMap<String,Map<Integer,Map<String,Object>>>();var conflicts=new HashSet<String>();
  int rejectedSegments=0;
  for(var r:raw){var d=json.readValue(String.valueOf(r.get("raw_json")),Map.class);
   if("SCORE_SEGMENT".equals(r.get("dataset_type"))){
    if(!Set.of("物理类","历史类").contains(String.valueOf(r.get("subject")))||r.get("admission_year")==null)continue;
    try{
     String scoreText=String.valueOf(d.getOrDefault("分数(分)",d.get("分数"))),countText=String.valueOf(d.getOrDefault("本段人数(人)",d.get("本段人数")));
     String[] scores=scoreText.split("-");int low=Integer.parseInt(scores[0]),high=Integer.parseInt(scores[scores.length-1]),count=Integer.parseInt(countText);if(count==0)continue;
     int rl,rh;if(d.containsKey("排名区间")){String[] ranks=String.valueOf(d.get("排名区间")).split("-");rl=Integer.parseInt(ranks[0]);rh=Integer.parseInt(ranks[ranks.length-1]);}else{rh=Integer.parseInt(String.valueOf(d.get("累计人数")));rl=rh-count+1;}
     if(low<0||high>750||low>high||rl<1||rl>rh||rh-rl+1!=count)throw new IllegalArgumentException();
     String k=r.get("admission_year")+"|"+r.get("subject")+"|"+low;
     var value=new Object[]{r.get("admission_year"),r.get("subject"),low,high,count,rl,rh,r.get("id")};var old=segments.putIfAbsent(k,value);
     if(old!=null&&!Arrays.equals(Arrays.copyOf(old,7),Arrays.copyOf(value,7)))throw new IllegalStateException("Conflicting score segment: "+k);
    }catch(NumberFormatException e){rejectedSegments++;}catch(IllegalArgumentException e){rejectedSegments++;}
   }else if("本科批".equals(r.get("batch_name"))&&r.get("school_code")!=null&&r.get("major_code")!=null){
    String k=key(r.get("school_code"),r.get("major_code"),r.get("subject"),r.get("major_name"));
    if("COMPOSITE_PLAN_HISTORY".equals(r.get("dataset_type"))){r.put("parsed",d);if(mapped.putIfAbsent(k,r)!=null)duplicate.add(k);
     for(int y=2022;y<=2035;y++){Object rank=d.get(y+"最低位次");if(rank instanceof Number n&&n.intValue()>0)addHistory(historical,conflicts,k,y,n.intValue(),d.get(y+"最低分"),r.get("id"));}
    }else if(r.get("admission_year") instanceof Number yr){
     Object rank=d.getOrDefault("最低位次",d.get("最低分排名"));if(rank instanceof Number n&&n.intValue()>0)addHistory(historical,conflicts,k,yr.intValue(),n.intValue(),d.getOrDefault("最低分数",d.get("最低分")),r.get("id"));
    }
   }
  }
  var existing=new HashSet<String>();for(var r:jdbc.queryForList("SELECT target_year,subject,score_low FROM score_segment"))existing.add(r.get("target_year")+"|"+r.get("subject")+"|"+r.get("score_low"));
  var newSegments=new ArrayList<Object[]>();for(var e:segments.entrySet())if(!existing.contains(e.getKey()))newSegments.add(e.getValue());
  jdbc.batchUpdate("INSERT IGNORE INTO score_segment(target_year,subject,score_low,score_high,segment_count,rank_low,rank_high,source_row_id) VALUES(?,?,?,?,?,?,?,?)",newSegments,500,(p,a)->{for(int i=0;i<a.length;i++)p.setObject(i+1,a[i]);});
  var histories=new ArrayList<Object[]>();var contexts=new ArrayList<Object[]>();
  for(var o:jdbc.queryForList("SELECT id,target_year,school_code,major_code,subject,major_name FROM admission_option WHERE batch_code='本科批'")){
   String k=key(o.get("school_code"),o.get("major_code"),o.get("subject"),o.get("major_name"));var r=mapped.get(k);
   if(r!=null&&!duplicate.contains(k)){var d=(Map<?,?>)r.get("parsed");contexts.add(new Object[]{o.get("id"),d.get("所在省"),d.get("城市"),d.get("公私性质"),d.get("门类"),d.get(o.get("target_year")+"招生章程"),r.get("id")});}
   for(var e:historical.getOrDefault(k,Map.of()).entrySet())if(e.getKey()<2026&&!conflicts.contains(k+"|"+e.getKey())){var h=e.getValue();histories.add(new Object[]{o.get("id"),e.getKey(),h.get("score"),h.get("rank"),h.get("source")});}
  }
  jdbc.batchUpdate("INSERT IGNORE INTO option_context(option_id,province,city,ownership,discipline,charter_url,source_row_id) VALUES(?,?,?,?,?,?,?)",contexts,500,(p,a)->{for(int i=0;i<a.length;i++)p.setObject(i+1,a[i]);});
  jdbc.batchUpdate("INSERT IGNORE INTO option_history(option_id,history_year,lowest_score,lowest_rank,source_row_id) VALUES(?,?,?,?,?)",histories,500,(p,a)->{for(int i=0;i<a.length;i++)p.setObject(i+1,a[i]);});
  return Map.of("scoreSegments",jdbc.queryForObject("SELECT COUNT(*) FROM score_segment",Long.class),"matchedOptions",contexts.size(),"historicalValues",histories.size(),"currentPlanHistoricalValues",currentHistories,"ambiguousKeysSkipped",duplicate.size(),"conflictingHistoryKeys",conflicts.size(),"rejectedSegments",rejectedSegments);
 }
 // The source workbook explicitly associates prior outcomes with each current plan row.
 // This mapping survives changed major codes; estimated ranks are never read here.
 private int prepareCurrentPlanReferences()throws Exception{
  var histories=new ArrayList<Object[]>();var contexts=new ArrayList<Object[]>();
  var rows=jdbc.queryForList("SELECT o.id,o.target_year,r.id AS source_row,r.raw_json FROM admission_option o JOIN staging_record r ON r.id=o.staging_record_id JOIN import_batch b ON b.id=r.import_id WHERE b.dataset_type='ENROLLMENT_PLAN' AND b.status='PARSED' AND o.target_year=2026 AND o.batch_code='本科批'");
  for(var row:rows){var d=json.readValue(String.valueOf(row.get("raw_json")),Map.class);
   contexts.add(new Object[]{row.get("id"),d.get("所在省"),d.get("城市"),d.get("公私性质"),d.get("门类"),d.get("招生章程"),row.get("source_row")});
   if(!"SOURCE_ROW_GROUPED_YEAR".equals(d.get("_historyMapping")))continue;
   for(int y=2023;y<2026;y++){
    String oldBatch=String.valueOf(d.get(y+"历史批次"));if(!Set.of("本科批","普通类本科批").contains(oldBatch))continue;
    Object rank=d.get(y+"最低位次"),score=d.get(y+"最低分");
    if(rank instanceof Number n&&n.intValue()>0&&n.doubleValue()==n.intValue())histories.add(new Object[]{row.get("id"),y,score instanceof Number s&&s.doubleValue()==s.intValue()?s.intValue():null,n.intValue(),row.get("source_row")});
   }
  }
  jdbc.batchUpdate("INSERT IGNORE INTO option_context(option_id,province,city,ownership,discipline,charter_url,source_row_id) VALUES(?,?,?,?,?,?,?)",contexts,500,(p,a)->{for(int i=0;i<a.length;i++)p.setObject(i+1,a[i]);});
  jdbc.batchUpdate("INSERT IGNORE INTO option_history(option_id,history_year,lowest_score,lowest_rank,source_row_id) VALUES(?,?,?,?,?)",histories,500,(p,a)->{for(int i=0;i<a.length;i++)p.setObject(i+1,a[i]);});
  return histories.size();
 }
 private void addHistory(Map<String,Map<Integer,Map<String,Object>>> history,Set<String> conflicts,String key,int year,int rank,Object score,Object source){
  var value=new HashMap<String,Object>();value.put("rank",rank);value.put("score",score instanceof Number n?n.intValue():null);value.put("source",source);
  var old=history.computeIfAbsent(key,x->new TreeMap<>()).putIfAbsent(year,value);if(old!=null&&!Objects.equals(old.get("rank"),rank))conflicts.add(key+"|"+year);
 }
 public List<Map<String,Object>> scores(String subject,int year){if(!Set.of("物理类","历史类").contains(subject)||year<2021||year>2035)throw cn.liaoning.gaokao.web.Api.fail(422,"INVALID_CONTEXT","请选择有效年度的物理类或历史类");return jdbc.queryForList("SELECT score_low AS low,score_high AS high,segment_count AS count,rank_low AS rankLow,rank_high AS rankHigh FROM score_segment WHERE target_year=? AND subject=? ORDER BY score_low",year,subject);}
 static final String FROM=" FROM admission_option o JOIN data_version v ON v.id=o.data_version_id LEFT JOIN option_context c ON c.option_id=o.id WHERE v.status IN ('REFERENCE','PUBLISHED') AND o.target_year=?";
 public Map<String,Object> schools(String q,String subject,int page){return schools(q,subject,page,2025);}
 public Map<String,Object> schools(String q,String subject,int page,int year){
  return schools(q,subject,page,year,"","","");
 }
 private Map<String,Object> schools(String q,String subject,int page,int year,String province,String city,String ownership){
  StringBuilder where=new StringBuilder(FROM);
  List<Object> args=new ArrayList<>();
  args.add(year);
  if(!subject.isEmpty()){where.append(" AND o.subject=?");args.add(subject);}
  if(!q.isEmpty()){
   where.append(" AND (o.school_name LIKE CONCAT('%',?,'%') OR o.school_code=? OR o.major_name LIKE CONCAT('%',?,'%'))");
   Collections.addAll(args,q,q,q);
  }
  if(!province.isEmpty()){where.append(" AND c.province=?");args.add(province);}
  if(!city.isEmpty()){where.append(" AND c.city=?");args.add(city);}
  if(!ownership.isEmpty()){where.append(" AND c.ownership=?");args.add(ownership);}
  long total=jdbc.queryForObject("SELECT COUNT(DISTINCT o.school_code)"+where,Long.class,args.toArray());
  args.add((page-1)*9);
  var items=jdbc.queryForList("SELECT o.school_code AS code,MIN(o.school_name) AS school,COUNT(*) AS options,SUM(o.plan_count) AS seats,MAX(c.province) AS province,MAX(c.city) AS city,MAX(c.ownership) AS ownership"+where+" GROUP BY o.school_code ORDER BY (MAX(c.province)='辽宁') DESC,o.school_code LIMIT 9 OFFSET ?",args.toArray());
  return Map.of("items",items,"total",total,"page",page,"size",9);
 }
 public List<Map<String,Object>> schoolOptions(String code,String subject){return schoolOptions(code,subject,2025);}
 /** Use identical school/major/subject keys for browsing and recommendation references. */
 public static String placementKey(Object school,Object subject,Object major){return String.valueOf(school)+"|"+subject+"|"+major;}
 public Map<String,Map<String,Object>> placements(int year,String subject){return placementRecords(year,subject,List.of());}
 private Map<String,Map<String,Object>> placementRecords(int year,String subject,List<String> schools){
  String sql="SELECT r.school_code,r.subject,r.major_code,r.raw_json FROM staging_record r JOIN import_batch b ON b.id=r.import_id WHERE b.dataset_type='PROGRAM_PLACEMENT' AND b.status='PARSED' AND r.admission_year=? AND r.batch_name='本科批' AND r.issue_code IS NULL";
  var args=new ArrayList<Object>();args.add(year);
  if(!subject.isBlank()){sql+=" AND r.subject=?";args.add(subject);}
  if(!schools.isEmpty()){
   var rawCodes=new LinkedHashSet<String>();
   for(String school:schools){
    String value=code(school,4);
    rawCodes.add(value);
    if(value.matches("[0-9]+"))while(value.length()>1&&value.startsWith("0")){
     value=value.substring(1);rawCodes.add(value);
    }
   }
   sql+=" AND r.school_code IN ("+placeholders(rawCodes.size())+")";args.addAll(rawCodes);
  }
  var rows=jdbc.queryForList(sql,args.toArray());
  var records=new HashMap<String,Map<String,Object>>();var conflicts=new HashSet<String>();
  var scoreTables=new HashMap<String,List<Map<String,Object>>>();
  for(var r:rows){String sub=String.valueOf(r.get("subject"));if(!Set.of("物理类","历史类").contains(sub))continue;
   Map<String,Object> raw;try{raw=json.readValue(String.valueOf(r.get("raw_json")),Map.class);}catch(Exception e){throw new IllegalStateException(e);}
   var value=placementResult(year,raw.get("投档最低分"),scoreTables.computeIfAbsent(sub,k->scores(k,year)));
   if(value==null)continue;String key=placementKey(code(r.get("school_code"),4),sub,code(r.get("major_code"),2));
   var old=records.putIfAbsent(key,value);if(old!=null&&!old.equals(value))conflicts.add(key);
  }
  conflicts.forEach(records::remove);return records;
 }
 static String placeholders(int count){return String.join(",",Collections.nCopies(count,"?"));}
 void attachReferences(List<Map<String,Object>> options,int year){
  if(options.isEmpty())return;
  var ids=options.stream().map(row->((Number)row.get("id")).longValue()).toList();
  var params=new ArrayList<Object>(ids);
  params.add(year);
  var rows=jdbc.queryForList("SELECT option_id AS optionId,history_year AS year,lowest_score AS score,lowest_rank AS `rank` FROM option_history WHERE option_id IN ("+placeholders(ids.size())+") AND history_year<? ORDER BY option_id,history_year",params.toArray());
  var histories=new HashMap<Long,List<Map<String,Object>>>();
  for(var row:rows){
   long id=((Number)row.remove("optionId")).longValue();
   histories.computeIfAbsent(id,unused->new ArrayList<>()).add(row);
  }
  for(var option:options)option.put("history",histories.getOrDefault(((Number)option.get("id")).longValue(),List.of()));
  if(year!=2026)return;
  var schools=options.stream().map(option->String.valueOf(option.get("schoolCode"))).distinct().toList();
  var records=placementRecords(year,"",schools);
  for(var option:options)option.put("placement",records.get(placementKey(code(option.get("schoolCode"),4),option.get("subject"),code(option.get("majorCode"),2))));
 }
 public static Map<String,Object> placementResult(int year,Object score,List<Map<String,Object>> segments){
  double value;try{value=Double.parseDouble(String.valueOf(score));}catch(NumberFormatException e){return null;}
  if(!Double.isFinite(value)||value<=0||value>750)return null;
  var result=new LinkedHashMap<String,Object>();result.put("year",year);result.put("score",value);result.put("type","PLACEMENT_MINIMUM");result.put("rankKind","SCORE_BAND_INTERVAL");
  for(var s:segments)if(value>=((Number)s.get("low")).doubleValue()&&value<=((Number)s.get("high")).doubleValue()){
   result.put("rankLow",s.get("rankLow"));result.put("rankHigh",s.get("rankHigh"));break;
  }
  return result;
 }
 static final String OPTION_COLUMNS="SELECT o.id,o.target_year AS year,o.school_name AS school,o.school_code AS schoolCode,o.major_name AS major,o.major_code AS majorCode,o.subject,o.batch_code AS batch,o.plan_count AS count,o.requirement_text AS requirement,o.tuition_text AS tuition,JSON_UNQUOTE(JSON_EXTRACT(o.details_json,'$.note')) AS note,JSON_UNQUOTE(JSON_EXTRACT(o.details_json,'$.duration')) AS duration,c.discipline,c.province,c.city,c.charter_url AS charterUrl";
 public List<Map<String,Object>> schoolOptions(String code,String subject,int year){
  var result=jdbc.queryForList(OPTION_COLUMNS+FROM+" AND o.school_code=? AND (?='' OR o.subject=?) ORDER BY o.major_code,o.subject,o.id",year,code,subject,subject);
  attachReferences(result,year);
  return result;
 }
 public int browsingYear(){Integer y=jdbc.queryForObject("SELECT MAX(o.target_year) FROM admission_option o JOIN data_version v ON v.id=o.data_version_id WHERE o.target_year<=2026 AND v.status IN ('REFERENCE','PUBLISHED')",Integer.class);return y==null?2026:y;}
 public Map<String,Object> explore(String q,String subject,int page,String province,String city,String ownership){
  int year=browsingYear();
  var result=new LinkedHashMap<>(schools(q,subject,page,year,province,city,ownership));
  result.put("referenceYear",year);
  return result;
 }
 public Map<String,Object> schoolFilters(){
  int year=browsingYear();
  var rows=jdbc.queryForList("SELECT DISTINCT c.province,c.city,c.ownership"+FROM,year);
  Collator collator=Collator.getInstance(Locale.SIMPLIFIED_CHINESE);
  Comparator<String> byName=Comparator.comparing((String value)->value,collator).thenComparing(Comparator.naturalOrder());
  var regions=new TreeMap<String,Set<String>>(Comparator.<String,Boolean>comparing(value->!"辽宁".equals(value)).thenComparing(byName));
  var ownerships=new TreeSet<String>(Comparator.<String,Boolean>comparing(value->!"公办".equals(value)&&!"民办".equals(value)).thenComparing(byName));
  for(var row:rows){
   String province=(String)row.get("province"), city=(String)row.get("city"), ownership=(String)row.get("ownership");
   if(province!=null&&!province.isBlank()){
    var cities=regions.computeIfAbsent(province,unused->new TreeSet<>(byName));
    if(city!=null&&!city.isBlank())cities.add(city);
   }
   if(ownership!=null&&!ownership.isBlank())ownerships.add(ownership);
  }
  var choices=regions.entrySet().stream().map(entry->Map.of("province",entry.getKey(),"cities",entry.getValue())).toList();
  return Map.of("referenceYear",year,"regions",choices,"ownerships",ownerships);
 }
 public List<Map<String,Object>> exploreOptions(String code,String subject){return schoolOptions(code,subject,browsingYear());}
 public Map<String,Object> availability(int year,String subject){
  var scoreRows=scores(subject,year);
  long plans=jdbc.queryForObject("SELECT COUNT(*) FROM admission_option o JOIN data_version v ON v.id=o.data_version_id WHERE v.status IN ('REFERENCE','PUBLISHED') AND o.target_year=? AND o.subject=? AND o.batch_code='本科批'",Long.class,year,subject);
  return Map.of("year",year,"subject",subject,"planOptions",plans,"scoreSegments",scoreRows.size(),"canGenerate",plans>0&&!scoreRows.isEmpty());
 }
}
