package cn.liaoning.gaokao.service;

import cn.liaoning.gaokao.web.Api;
import java.util.*;
import javax.sql.DataSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class TrackScores {
 private static final String SQL="""
     SELECT b.id, b.row_count, b.report_json->>'$.totalCandidates' AS expectedTotal,src.official_url,
            r.raw_json->>'$."分数"' AS scoreBand,r.raw_json->>'$."本段人数"' AS candidates,
            r.raw_json->>'$."累计人数"' AS cumulative
       FROM import_batch b JOIN source_record src ON src.id=b.source_id
       JOIN staging_record r ON r.import_id=b.id
      WHERE b.dataset_type='SPECIAL_SCORE_SEGMENT' AND b.status='PARSED'
        AND b.report_json->>'$.cumulativeValidated'='true'
        AND b.report_json->>'$.category'=? AND r.raw_json->>'$."类别"'=?
        AND src.official_url LIKE 'https://www.lnzsks.com/%'
        AND r.raw_json->>'$."统计口径"'='文化课总分与政策加分之和'
        AND r.issue_code IS NULL AND r.admission_year=2026 AND r.subject=?
      ORDER BY b.id, r.id
     """;
 private final JdbcTemplate db;
 public TrackScores(DataSource ds){db=new JdbcTemplate(ds);}
 public record Band(int low,int high,int count,int cumulative){
  static Band parse(String score,int count,int cumulative){
   if(score==null)throw new IllegalArgumentException("Missing score band");
   String[] range=score.split("-",-1);
   if(range.length>2)throw new IllegalArgumentException("Invalid score band");
   return new Band(Integer.parseInt(range[0]),Integer.parseInt(range[range.length-1]),count,cumulative);
  }
 }
 private record Source(int rows,int total,String url,List<Band> bands){}

 public Map<String,Object> lookup(String track,String subject,int score){
  String category=switch(track){case "art"->"艺术类";case "sport"->"体育类";
   default->throw Api.fail(422,"INVALID_TRACK","仅支持艺术类和体育类的文化分查询。");};
  if(!Set.of("物理类","历史类").contains(subject)||score<0||score>750)
   throw Api.fail(422,"INVALID_TRACK_SCORE","请选择科类并填写 0–750 之间的整数分数。");
  var result=new LinkedHashMap<String,Object>(Map.of("track",track,"category",category,"subject",subject,"year",2026,"score",score,"status","UNAVAILABLE"));
  var tables=new LinkedHashMap<String,Source>();
  try{
   db.query(SQL,rs->{
    String id=rs.getString("id");
    Source source=tables.get(id);
    if(source==null){
     source=new Source(rs.getInt("row_count"),rs.getInt("expectedTotal"),rs.getString("official_url"),new ArrayList<>());
     tables.put(id,source);
    }
    source.bands().add(Band.parse(rs.getString("scoreBand"),Integer.parseInt(rs.getString("candidates")),Integer.parseInt(rs.getString("cumulative"))));
   },category,category,subject);
  }catch(IllegalArgumentException e){return result;}
  Source selected=null;
  for(Source table:tables.values()){
   table.bands().sort(Comparator.comparingInt(Band::high).reversed());
   if(!valid(table.bands(),table.rows(),table.total()))return result;
   if(selected!=null&&!selected.bands().equals(table.bands()))return result;
   selected=table;
  }
  if(selected!=null){
   result.putAll(evaluate(selected.bands(),score));
   result.put("sourceUrl",selected.url());
  }
  return result;
 }

 static boolean valid(List<Band> bands,int expectedRows,int expectedTotal){
  if(bands.isEmpty()||bands.size()!=expectedRows)return false;
  int prevLow=751,prevCumulative=0;
  for(Band b:bands){
   if(b.low()<0||b.high()>=prevLow||b.high()<b.low()||b.count()<0||
       (long)prevCumulative+b.count()!=b.cumulative())return false;
   prevLow=b.low();prevCumulative=b.cumulative();
  }
  return prevCumulative==expectedTotal;
 }

 static Map<String,Object> evaluate(List<Band> bands,int score){
  int minimum=bands.get(bands.size()-1).low(), maximum=bands.get(0).high();
  var result=new LinkedHashMap<String,Object>();
  result.put("tableMin",minimum);result.put("tableMax",maximum);
  result.put("status",(score<minimum||score>maximum)?"OUTSIDE_RANGE":"NO_SAME_SCORE");
  for(Band b:bands){
   if(score<b.low()||score>b.high()||b.count()==0)continue;
   result.put("status",b.low()==b.high()?"MATCH":"GROUPED");
   result.put("bandLow",b.low());result.put("bandHigh",b.high());
   result.put("count",b.count());result.put("cumulative",b.cumulative());
   result.put("rankLow",b.cumulative()-b.count()+1);result.put("rankHigh",b.cumulative());
   break;
  }
  return result;
 }
}
