package cn.liaoning.gaokao.service;
import cn.liaoning.gaokao.mapper.Store;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Read the frozen version, not client-submitted rows. Never rewrite a plan during comparison. */
@Service public class PlanDataChanges {
 private final Plans plans; private final NamedParameterJdbcTemplate jdbc;
 public PlanDataChanges(Plans plans,PlanningData data){this.plans=plans;this.jdbc=new NamedParameterJdbcTemplate(data.jdbc());}
 static final List<String> IDENTITY=List.of("year","category","level","subject","batch","round","schoolCode","majorCode");
 static final Map<String,String> FIELDS;
 static {var f=new LinkedHashMap<String,String>();f.put("school","院校名称");f.put("major","专业名称");f.put("requirement","选科要求");f.put("tuition","学费");f.put("count","计划人数");f.put("duration","学制");f.put("note","招生备注");FIELDS=Collections.unmodifiableMap(f);}
 private static String norm(Object v){return v==null?"":v.toString().strip();}
 static List<String> key(Map<String,Object> row){return IDENTITY.stream().map(k->norm(row.get(k))).toList();}
 static List<Map<String,Object>> compare(List<Map<String,Object>> saved,List<Map<String,Object>> live){
  var byKey=new HashMap<List<String>,List<Map<String,Object>>>();for(var row:live)byKey.computeIfAbsent(key(row),k->new ArrayList<>()).add(row);
  var out=new ArrayList<Map<String,Object>>();for(int i=0;i<saved.size();i++){var row=saved.get(i);var hits=byKey.getOrDefault(key(row),List.of());var changes=new ArrayList<Map<String,String>>();
   if(hits.size()==1){var now=hits.get(0);for(var entry:FIELDS.entrySet()){String k=entry.getKey();if(!row.containsKey(k))continue;String before=norm(row.get(k)),after=norm(now.get(k));if(!before.equals(after))changes.add(Map.of("field",entry.getValue(),"before",before,"after",after));}
    if(changes.isEmpty())continue;
   }
   out.add(Map.of("position",i+1,"id",row.get("id"),"school",norm(row.get("school")),"major",norm(row.get("major")),"status",hits.isEmpty()?"NOT_LISTED":hits.size()>1?"AMBIGUOUS":"CHANGED","changes",changes));
  }return out;
 }
 @Transactional(readOnly=true) public Object read(long user,String id,int version){
  JsonNode plan=plans.version(id,user,version).path("plan");var saved=new ArrayList<Map<String,Object>>();var schools=new HashSet<String>();
  for(var item:plan.path("items")){var map=new HashMap<String,Object>();item.fields().forEachRemaining(e->{if(e.getValue().isValueNode())map.put(e.getKey(),e.getValue().asText(""));});saved.add(map);schools.add(norm(map.get("schoolCode")));}
  var live=schools.isEmpty()?List.<Map<String,Object>>of():jdbc.queryForList("SELECT "+Store.OPTION_FIELDS+Store.OPTION_FROM+" WHERE "+Store.VISIBLE+" AND o.target_year=:year AND o.school_code IN (:schools)",Map.of("year",plan.path("year").asInt(),"schools",schools));
  return Map.of("version",version,"total",saved.size(),"items",compare(saved,live));
 }
}
