package cn.liaoning.gaokao.service;
import com.fasterxml.jackson.databind.*;
import org.springframework.stereotype.Service;
import javax.sql.DataSource;
import java.nio.file.*;
import java.sql.*;
import java.util.*;
@Service public class Importer {
 private final DataSource dataSource;private final ObjectMapper json;
 public Importer(DataSource dataSource,ObjectMapper json){this.dataSource=dataSource;this.json=json;}
 public void run(Path directory)throws Exception {
  var manifest=json.readTree(directory.resolve("manifest.json").toFile());var coverage=json.readTree(directory.resolve("coverage.json").toFile());Map<String,String> batches=new HashMap<>();Set<String> skipped=new HashSet<>();
  try(Connection c=dataSource.getConnection()){
   for(JsonNode source:manifest){String hash=source.path("sha256").asText();
    try(var s=c.prepareStatement("INSERT INTO source_record(sha256,title,file_type,bytes) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE sha256=VALUES(sha256)")){s.setString(1,hash);s.setString(2,source.path("title").asText());s.setString(3,source.path("fileType").asText());s.setLong(4,source.path("bytes").asLong());s.executeUpdate();}
    long id;try(var s=c.prepareStatement("SELECT id FROM source_record WHERE sha256=?")){s.setString(1,hash);try(var rows=s.executeQuery()){rows.next();id=rows.getLong(1);}}
    if(source.hasNonNull("officialUrl")){try(var s=c.prepareStatement("UPDATE source_record SET official_url=? WHERE id=?")){s.setString(1,source.path("officialUrl").asText());s.setLong(2,id);s.executeUpdate();}}
    try(var s=c.prepareStatement("INSERT IGNORE INTO source_location(source_id,original_path,path_hash) VALUES(?,?,SHA2(?,256))")){s.setLong(1,id);s.setString(2,source.path("path").asText());s.setString(3,source.path("path").asText());s.executeUpdate();}
    if(source.path("selected").asBoolean()){
     String parser=source.path("parserVersion").asText("xlsx-v1");
     try(var s=c.prepareStatement("SELECT id,status FROM import_batch WHERE source_id=? AND parser_version=?")){s.setLong(1,id);s.setString(2,parser);try(var rows=s.executeQuery()){if(rows.next()){batches.put(hash,rows.getString(1));if("PARSED".equals(rows.getString(2)))skipped.add(hash);continue;}}}
     String batch=UUID.randomUUID().toString();try(var s=c.prepareStatement("INSERT INTO import_batch(id,source_id,parser_version,dataset_type,status) VALUES(?,?,?,?,'PARSING')")){s.setString(1,batch);s.setLong(2,id);s.setString(3,parser);s.setString(4,source.path("kind").asText());s.executeUpdate();}batches.put(hash,batch);
    }
   }
   c.setAutoCommit(false);int pending=0,total=0;
   try(var s=c.prepareStatement("INSERT IGNORE INTO staging_record(import_id,sheet_name,source_row,admission_year,subject,batch_name,school_code,school_name,major_code,major_name,raw_json,issue_code) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)");var reader=Files.newBufferedReader(directory.resolve("rows.jsonl"))){
    String line;while((line=reader.readLine())!=null){var row=json.readTree(line);String hash=row.path("sha256").asText();if(skipped.contains(hash))continue;String batch=batches.get(hash);if(batch==null)throw new IllegalStateException("Unregistered import file");s.setString(1,batch);s.setString(2,row.path("sheet").asText());s.setInt(3,row.path("row").asInt());if(row.path("year").isNull())s.setNull(4,Types.SMALLINT);else s.setInt(4,row.path("year").asInt());String[] fields={"subject","batch","schoolCode","schoolName","majorCode","majorName"};for(int i=0;i<fields.length;i++)s.setString(5+i,row.path(fields[i]).isNull()?null:row.path(fields[i]).asText());s.setString(11,json.writeValueAsString(row.path("raw")));s.setString(12,row.path("issue").isNull()?null:row.path("issue").asText());s.addBatch();pending++;total++;
     if(pending>=500){s.executeBatch();c.commit();pending=0;}if(total%20000==0)System.out.println("Staged "+total+" rows");
    }if(pending>0)s.executeBatch();c.commit();
   }catch(Exception e){c.rollback();throw e;}
   for(var report:coverage.path("imports")){String batch=batches.get(report.path("sha256").asText());try(var s=c.prepareStatement("UPDATE import_batch SET status='PARSED',row_count=(SELECT COUNT(*) FROM staging_record WHERE import_id=?),rejected_count=(SELECT COUNT(*) FROM staging_record WHERE import_id=? AND issue_code IS NOT NULL),report_json=? WHERE id=?")){s.setString(1,batch);s.setString(2,batch);s.setString(3,json.writeValueAsString(report));s.setString(4,batch);s.executeUpdate();}}c.commit();
   System.out.println("Source inventory complete; "+total+" rows processed; published data unchanged.");
  }
 }
}
