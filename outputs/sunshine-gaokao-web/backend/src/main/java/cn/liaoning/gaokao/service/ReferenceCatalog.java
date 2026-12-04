package cn.liaoning.gaokao.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import javax.sql.DataSource;
import java.util.*;

/** A separately labelled local reference edition, never an official data release. */
@Service
public class ReferenceCatalog {
 public static final String LABEL="辽宁2025普通本科参考资料-v1";
 private static final String HASH="ceaf7dd6b0df04f5c1eab96b99684500f85cdb04e195d35e7faceb1489b2bdaa";
 private final JdbcTemplate jdbc;
 private final ObjectMapper json;
 public ReferenceCatalog(DataSource ds,ObjectMapper json){jdbc=new JdbcTemplate(ds);this.json=json;}

 @Transactional
 public Map<String,Object> prepare() throws Exception {
  var existing=jdbc.queryForList("SELECT id,status,manifest_json FROM data_version WHERE version_label=?",LABEL);
  if(!existing.isEmpty()) {
   var edition=existing.get(0);
   long count=jdbc.queryForObject("SELECT COUNT(*) FROM admission_option WHERE data_version_id=?",Long.class,edition.get("id"));
   var manifest=json.readValue(String.valueOf(edition.get("manifest_json")),Map.class);
   if(!"REFERENCE".equals(edition.get("status"))||count!=((Number)manifest.get("acceptedRows")).longValue())
    throw new IllegalStateException("Existing reference edition is inconsistent; no automatic overwrite is allowed");
   return Map.of("edition",LABEL,"options",count,"created",false);
  }
  var sources=jdbc.queryForList("SELECT s.id,b.id AS import_id FROM source_record s JOIN import_batch b ON b.source_id=s.id WHERE s.sha256=? AND b.dataset_type='ENROLLMENT_PLAN' AND b.status='PARSED' AND b.parser_version='xlsx-v1'",HASH);
  if(sources.size()!=1)throw new IllegalStateException("Expected exactly one known parsed plan source");
  var source=sources.get(0);
  var rows=jdbc.queryForList("SELECT id,sheet_name,source_row,admission_year,subject,batch_name,school_code,school_name,major_code,major_name,raw_json FROM staging_record WHERE import_id=? AND admission_year=2025 AND batch_name='本科批' ORDER BY id",source.get("import_id"));
  var keys=new HashSet<String>();
  var values=new ArrayList<Object[]>();
  String edition=UUID.randomUUID().toString();
  for(var row:rows) {
   String subject=text(row.get("subject")),schoolCode=text(row.get("school_code")),majorCode=text(row.get("major_code"));
   String school=text(row.get("school_name")),major=text(row.get("major_name"));
   if(!Set.of("物理类","历史类").contains(subject)||schoolCode.isEmpty()||majorCode.isEmpty()||school.isEmpty()||major.isEmpty())
    throw new IllegalStateException("Incomplete ordinary undergraduate source row; edition was not created");
   if(!keys.add(subject+"|"+schoolCode+"|"+majorCode))throw new IllegalStateException("Duplicate admission identity requires review");
   var raw=json.readValue(String.valueOf(row.get("raw_json")),Map.class);
   Object count=raw.get("招生人数");
   if(!(count instanceof Number n)||n.doubleValue()!=n.intValue()||n.intValue()<0)
    throw new IllegalStateException("Invalid enrollment count; edition was not created");
   var details=new LinkedHashMap<String,Object>();
   details.put("note",raw.get("专业备注"));details.put("duration",raw.get("学制"));
   details.put("sourceRow",row.get("source_row"));details.put("sheet",row.get("sheet_name"));
   details.put("importId",source.get("import_id"));details.put("sourceSha256",HASH);
   details.put("sourceVerification","PENDING");details.put("usage","REFERENCE_DRAFT_ONLY");
   values.add(new Object[]{edition,source.get("id"),subject,schoolCode,school,majorCode,major,((Number)count).intValue(),text(raw.get("选科要求")),text(raw.get("学费(元/年)")),json.writeValueAsString(details),row.get("id")});
  }
  if(values.isEmpty())throw new IllegalStateException("Reference source is empty");
  Long admin=jdbc.queryForObject("SELECT MIN(id) FROM sys_user WHERE role='ADMIN' AND status='ACTIVE'",Long.class);
  if(admin==null)throw new IllegalStateException("Initialize the local administrator before preparing reference data");
  var manifest=new LinkedHashMap<String,Object>();
  manifest.put("year",2025);manifest.put("scope","辽宁省·普通类·本科批");manifest.put("sourceSha256",HASH);
  manifest.put("acceptedRows",values.size());manifest.put("duplicateKeys",0);manifest.put("invalidRows",0);
  manifest.put("validation","字段完整性、人数范围、科类与招生代码组合唯一性检查通过；不等于来源或政策核验");
  manifest.put("sourceVerification","PENDING");manifest.put("officialRelease",false);
  jdbc.update("INSERT INTO data_version(id,version_label,status,manifest_json,created_by) VALUES(?,?,'REFERENCE',?,?)",edition,LABEL,json.writeValueAsString(manifest),admin);
  jdbc.batchUpdate("INSERT INTO admission_option(data_version_id,source_record_id,target_year,province_code,category,education_level,subject,batch_code,round_code,school_code,school_name,major_code,major_name,plan_count,requirement_text,tuition_text,verification_status,details_json,staging_record_id) VALUES(?,?,2025,'21','普通类','本科',?,'本科批','首轮',?,?,?,?,?,?,?,'PENDING',?,?)",values,500,(ps,args)->{for(int i=0;i<args.length;i++)ps.setObject(i+1,args[i]);});
  jdbc.update("INSERT INTO audit_log(actor_id,action,entity_type,entity_id,request_id) VALUES(?,'PREPARE_REFERENCE','DATA_VERSION',?,'local-reference-import')",admin,edition);
  return Map.of("edition",LABEL,"options",values.size(),"created",true);
 }
 private static String text(Object value){return value==null?"":String.valueOf(value).trim();}

 /** Records the dataset owner's explicit provenance confirmation, not a third-party audit. */
 @Transactional
 public Map<String,Object> confirmSourceByOwner(){
  Long source=jdbc.queryForObject("SELECT id FROM source_record WHERE sha256=?",Long.class,HASH);
  int changed=jdbc.update("UPDATE source_record SET verification_status='OWNER_CONFIRMED' WHERE id=? AND verification_status='PENDING'",source);
  int options=jdbc.update("UPDATE admission_option SET verification_status='OWNER_CONFIRMED' WHERE source_record_id=? AND verification_status='PENDING'",source);
  if(changed>0||options>0)jdbc.update("INSERT INTO audit_log(actor_id,action,entity_type,entity_id,request_id) VALUES(NULL,'SOURCE_OWNER_CONFIRMED','SOURCE',?,'owner-source-2026-11-04')",String.valueOf(source));
  return Map.of("source",source,"updatedOptions",options,"confirmation","OWNER_CONFIRMED");
 }
}
