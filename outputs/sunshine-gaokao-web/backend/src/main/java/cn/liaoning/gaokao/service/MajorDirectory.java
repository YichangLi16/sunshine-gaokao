package cn.liaoning.gaokao.service;

import cn.liaoning.gaokao.web.Api;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MajorDirectory {
 private static final int PAGE_SIZE = 12;
 private static final String SCOPE = PlanningData.FROM+
     " AND o.province_code='21' AND o.category='普通类' AND o.education_level='本科' AND o.batch_code='本科批' AND o.round_code='首轮'";
 // Explicit amounts only. A fee described as variable, conditional or pending has no numeric price.
 private static final String ANNUAL_FEE = """
     CASE WHEN TRIM(o.tuition_text) REGEXP '^[0-9]{1,8}([.][0-9]{1,2})?$'
          THEN CAST(TRIM(o.tuition_text) AS DECIMAL(10,2))
          WHEN TRIM(o.tuition_text) IN ('免费','免学费') THEN 0 ELSE NULL END
     """;
 private final PlanningData data;

 public MajorDirectory(PlanningData data){this.data=data;}

 public record Query(List<String> terms,String subject,List<String> seconds,List<String> provinces,
                     Integer minFee,Integer maxFee,boolean notes,int page) {
  public Query {
   terms=clean(terms,8,60,"专业关键词");
   provinces=clean(provinces,40,40,"院校所在省份");
   seconds=clean(seconds,2,8,"再选科目");
   if(!Set.of("","物理类","历史类").contains(subject)||page<1||page>10000)
    throw Api.fail(422,"INVALID_MAJOR_QUERY","请选择有效的科类和页码。");
   if(!seconds.isEmpty() && (subject.isEmpty()||seconds.size()!=2||
       !Set.of("化学","生物","地理","思想政治").containsAll(seconds)))
    throw Api.fail(422,"INVALID_MAJOR_QUERY","选科筛选需要首选科目和两门不同的再选科目。");
   if(!validFee(minFee)||!validFee(maxFee)||(minFee!=null&&maxFee!=null&&minFee>maxFee))
    throw Api.fail(422,"INVALID_MAJOR_QUERY","学费区间须为有效的非负数，最低学费不能高于最高学费。");
  }
  private static List<String> clean(List<String> raw,int max,int maxLength,String label){
   if(raw==null)return List.of();
   if(raw.size()>max)throw Api.fail(422,"INVALID_MAJOR_QUERY",label+"数量过多。");
   var values=new LinkedHashSet<String>();
   for(String value:raw){
    String term=value.strip();
    if(term.isEmpty()||term.length()>maxLength)throw Api.fail(422,"INVALID_MAJOR_QUERY",label+"无效。");
    values.add(term);
   }
   return List.copyOf(values);
  }
  private static boolean validFee(Integer value){return value==null||(value>=0&&value<=10000000);}
 }

 @Transactional(readOnly=true)
 public Map<String,Object> search(Query query){
  int year=data.browsingYear();
  StringBuilder where=new StringBuilder(SCOPE);
  List<Object> params=new ArrayList<>(List.of(year));
  if(!query.subject().isEmpty()){
   where.append(" AND o.subject=?");
   params.add(query.subject());
  }
  if(!query.seconds().isEmpty()){
   var requirements=data.jdbc().queryForList("SELECT DISTINCT o.requirement_text"+SCOPE+" AND o.subject=?",String.class,year,query.subject());
   String first=query.subject().replace("类","");
   var accepted=requirements.stream().filter(text->Generator.subjects(text,first,query.seconds())).toList();
   if(accepted.isEmpty())return page(List.of(),0,year,query.page());
   where.append(" AND o.requirement_text IN (").append(PlanningData.placeholders(accepted.size())).append(")");
   params.addAll(accepted);
  }
  if(!query.provinces().isEmpty()){
   where.append(" AND c.province IN (").append(PlanningData.placeholders(query.provinces().size())).append(")");
   params.addAll(query.provinces());
  }
  if(!query.terms().isEmpty()){
   String name=query.notes()?"CONCAT_WS(' ',o.major_name,JSON_UNQUOTE(JSON_EXTRACT(o.details_json,'$.note')))":
       "SUBSTRING_INDEX(SUBSTRING_INDEX(o.major_name,'(',1),'（',1)";
   String match="LOCATE(?,"+name+")>0";
   where.append(" AND (").append(String.join(" OR ",Collections.nCopies(query.terms().size(),match))).append(")");
   params.addAll(query.terms());
  }
  if(query.minFee()!=null){where.append(" AND ").append(ANNUAL_FEE).append(">=?");params.add(query.minFee());}
  if(query.maxFee()!=null){where.append(" AND ").append(ANNUAL_FEE).append("<=?");params.add(query.maxFee());}
  long total=data.jdbc().queryForObject("SELECT COUNT(*)"+where,Long.class,params.toArray());
  if(total==0)return page(List.of(),0,year,query.page());
  params.add(PAGE_SIZE);params.add((query.page()-1)*PAGE_SIZE);
  var rows=data.jdbc().queryForList(PlanningData.OPTION_COLUMNS+where+
      " ORDER BY o.school_code,o.major_code,o.subject,o.id LIMIT ? OFFSET ?",params.toArray());
  data.attachReferences(rows,year);
  return page(rows,total,year,query.page());
 }

 private static Map<String,Object> page(List<?> rows,long total,int year,int page){
  return Map.of("items",rows,"total",total,"page",page,"size",PAGE_SIZE,"referenceYear",year);
 }
}
