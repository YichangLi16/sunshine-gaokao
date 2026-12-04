package cn.liaoning.gaokao.service;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import javax.sql.DataSource;
import java.util.*;
/** Adds a first ordinary undergraduate catalogue for a new content year; keeps existing editions intact. */
@Service public class YearCatalog {
 private final JdbcTemplate jdbc;private final ObjectMapper json;
 public YearCatalog(DataSource ds,ObjectMapper json){this.jdbc=new JdbcTemplate(ds);this.json=json;}
 @Transactional public Map<String,Object> prepare()throws Exception{
  var years=jdbc.queryForList("SELECT DISTINCT admission_year AS year FROM staging_record r JOIN import_batch b ON b.id=r.import_id WHERE b.dataset_type='ENROLLMENT_PLAN' AND b.status='PARSED' AND r.admission_year>=2026 AND r.admission_year<=2035 ORDER BY year");
  var results=new ArrayList<Map<String,Object>>();
  for(var yr:years){int year=((Number)yr.get("year")).intValue();if(jdbc.queryForObject("SELECT COUNT(*) FROM admission_option WHERE target_year=?",Long.class,year)>0){results.add(Map.of("year",year,"state","EXISTING_EDITION_PRESERVED"));continue;}
   var rows=jdbc.queryForList("SELECT r.*,b.source_id FROM staging_record r JOIN import_batch b ON b.id=r.import_id WHERE b.dataset_type='ENROLLMENT_PLAN' AND b.status='PARSED' AND r.admission_year=? AND r.batch_name='本科批' AND r.subject IN ('物理类','历史类') AND r.issue_code IS NULL ORDER BY r.id",year);
   var unique=new LinkedHashMap<String,Object[]>();var conflicts=new HashSet<String>();String edition=UUID.randomUUID().toString();int rejected=0;
   for(var r:rows){var d=json.readValue(String.valueOf(r.get("raw_json")),Map.class);String category=text(d.get("招生类型"));if(!category.isEmpty()&&!category.equals("普通类"))continue;
    String sc=code(r.get("school_code"),4),mc=code(r.get("major_code"),2),major=text(r.get("major_name"));Object count=d.getOrDefault("招生人数",d.get("计划人数"));
    if(sc.isBlank()||mc.isBlank()||major.isBlank()||!(count instanceof Number n)||n.doubleValue()!=n.intValue()||n.intValue()<0){rejected++;continue;}
    var detail=new LinkedHashMap<String,Object>();detail.put("note",d.get("专业备注"));detail.put("duration",d.getOrDefault("学制",d.get("学制(年)")));detail.put("planCategory",d.get("计划类别"));detail.put("historyMapping",d.get("_historyMapping"));
    String key=r.get("subject")+"|"+sc+"|"+mc;
    Object[] value={edition,r.get("source_id"),year,r.get("subject"),sc,r.get("school_name"),mc,major,n.intValue(),text(d.get("选科要求")),text(d.getOrDefault("学费(元/年)",d.getOrDefault("学费(元)",d.get("学费")))),json.writeValueAsString(detail),r.get("id")};
    var old=unique.putIfAbsent(key,value);if(old!=null&&!Arrays.equals(Arrays.copyOfRange(old,3,12),Arrays.copyOfRange(value,3,12)))conflicts.add(key);
   }
   if(!conflicts.isEmpty()||rejected>0){results.add(Map.of("year",year,"state","FIELD_CONFLICT","conflictingKeys",conflicts.size(),"incompleteRows",rejected));continue;}
   if(unique.isEmpty()){results.add(Map.of("year",year,"state","NO_COMPLETE_ORDINARY_PLAN"));continue;}
   Long admin=jdbc.queryForObject("SELECT MIN(id) FROM sys_user WHERE role='ADMIN'",Long.class);
   jdbc.update("INSERT INTO data_version(id,version_label,status,manifest_json,created_by) VALUES(?,?,'REFERENCE',?,?)",edition,"辽宁"+year+"普通本科资料-v1",json.writeValueAsString(Map.of("year",year,"acceptedRows",unique.size(),"sourceIds",unique.values().stream().map(a->a[1]).distinct().toList(),"officialRelease",false)),admin);
   jdbc.batchUpdate("INSERT INTO admission_option(data_version_id,source_record_id,target_year,province_code,category,education_level,subject,batch_code,round_code,school_code,school_name,major_code,major_name,plan_count,requirement_text,tuition_text,verification_status,details_json,staging_record_id) VALUES(?,?,?,'21','普通类','本科',?,'本科批','首轮',?,?,?,?,?,?,?,'OWNER_CONFIRMED',?,?)",new ArrayList<>(unique.values()),500,(ps,a)->{for(int i=0;i<a.length;i++)ps.setObject(i+1,a[i]);});
   results.add(Map.of("year",year,"state","IMPORTED","options",unique.size()));
  }
  return Map.of("years",results);
 }
 private static String text(Object value){return value==null?"":String.valueOf(value).trim();}
 private static String code(Object value,int length){String s=text(value);return s.matches("[0-9]+")&&s.length()<length?"0".repeat(length-s.length())+s:s;}
}
