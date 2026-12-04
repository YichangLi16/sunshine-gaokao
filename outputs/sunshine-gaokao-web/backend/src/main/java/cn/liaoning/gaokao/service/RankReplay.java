package cn.liaoning.gaokao.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import java.nio.file.Path;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.*;

/** Year-held-out evaluation on the target year's own roster. Outcome labels enter only after selection. */
public final class RankReplay {
 private static final int YEAR = 2025;
 private static final List<String> TIERS = List.of("冲", "稳", "保");
 private RankReplay() {}

 public static void write(JdbcTemplate jdbc, ObjectMapper json, Path target) throws Exception {
  String roster = " FROM admission_option o JOIN data_version v ON v.id=o.data_version_id WHERE o.target_year=? AND o.batch_code='本科批' AND o.plan_count>0 AND v.status IN ('REFERENCE','PUBLISHED')";
  var options = jdbc.queryForList("SELECT o.id,o.subject,o.requirement_text AS requirement,JSON_UNQUOTE(JSON_EXTRACT(o.details_json,'$.planCategory')) AS planCategory" + roster, YEAR);
  var previous = new HashMap<Long,List<Map<String,Object>>>();
  String ranks = "SELECT o.id,h.history_year AS year,h.lowest_rank AS `rank` FROM admission_option o JOIN option_history h ON h.option_id=o.id WHERE o.target_year=? AND h.lowest_rank>0 ";
  for (var row : jdbc.queryForList(ranks + "AND h.history_year>=? AND h.history_year<?", YEAR, YEAR-3, YEAR))
   previous.computeIfAbsent(((Number)row.get("id")).longValue(), k -> new ArrayList<>()).add(row);

  record Sample(String subject,int rank,Selection selection) {}
  var samples = new ArrayList<Sample>();
  for (String subject : List.of("物理","历史"))
   for (int rank : List.of(5000,15000,30000,60000))
    samples.add(new Sample(subject, rank, screen(options,previous,subject,rank)));

  // No outcome-based filtering: candidates with missing outcomes remain in the denominator.
  var labels = new HashMap<Long,Integer>();
  for (var row : jdbc.queryForList(ranks + "AND h.history_year=?", YEAR, YEAR))
   labels.put(((Number)row.get("id")).longValue(), ((Number)row.get("rank")).intValue());
  var profiles = new ArrayList<Map<String,Object>>();
  for (var sample : samples) {
   var selection = sample.selection();
   var tiers = new LinkedHashMap<String,Object>();
   for (String tier : TIERS) {
    int selected=0, known=0, within=0;
    for (var item : selection.selected()) {
     if (!tier.equals(item.get("tier"))) continue;
     selected++;
     Integer lastRank=labels.get(((Number)item.get("id")).longValue());
     if (lastRank!=null) { known++; if (sample.rank()<=lastRank) within++; }
    }
    tiers.put(tier, Map.of("pool",selection.pool().get(tier),"selected",selected,"known",known,"missing",selected-known,"withinRecordedRank",within));
   }
   profiles.add(Map.of("subjects",sample.subject().equals("历史")?"历史·政治·地理":"物理·化学·生物","rank",sample.rank(),
    "selected",selection.selected().size(),"tiers",tiers,"screening",selection.screening()));
  }
  var report = new LinkedHashMap<String,Object>();
  report.put("targetYear",YEAR);report.put("referenceYears",List.of(YEAR-3,YEAR-2,YEAR-1));
  report.put("method","在2025普通本科计划中，以2022–2024专业最低位次中位数分层。使用现行均衡策略选取112项作为统一样本量，完成选择后再比对2025年最低位次。");
  report.put("interpretation","withinRecordedRank 表示样例个人位次达到该项事后记录的最低位次。样例无地域、专业和预算限制。未重建逐日发布版本，本结果只评估历史位次分层，不估算考生录取率。");
  report.put("rosterSize",options.size());report.put("samples",profiles);
  Path directory=target.toAbsolutePath().getParent();
  Path pending=Files.createTempFile(directory,"rank-replay-",".pending");
  try {
   json.writerWithDefaultPrettyPrinter().writeValue(pending.toFile(),report);
   Files.move(pending,target,StandardCopyOption.REPLACE_EXISTING,StandardCopyOption.ATOMIC_MOVE);
  } finally {Files.deleteIfExists(pending);}
 }

 static List<Map<String,Object>> select(List<Map<String,Object>> options,Map<Long,List<Map<String,Object>>> previous,String subject,int rank) {
  return screen(options,previous,subject,rank).selected();
 }

 record Screening(int trackExcluded,int pathExcluded,int subjectsExcluded,int historyMissing,
                  int outsideBand,int unspecifiedPath,Double largestReferenceRank) {}
 record Selection(List<Map<String,Object>> selected,Map<String,Integer> pool,Screening screening) {}

 static Selection screen(List<Map<String,Object>> options,Map<Long,List<Map<String,Object>>> previous,String subject,int rank) {
  var groups=new LinkedHashMap<String,List<Map<String,Object>>>();
  for(String tier:TIERS) groups.put(tier,new ArrayList<>());
  List<String> seconds=subject.equals("物理")?List.of("化学","生物"):List.of("思想政治","地理");
  int trackExcluded=0,pathExcluded=0,subjectsExcluded=0,historyMissing=0,outsideBand=0,unspecifiedPath=0;
  double largestReferenceRank=0;
  for(var row:options){
   if(!(subject+"类").equals(row.get("subject"))){trackExcluded++;continue;}
   String path=(String)row.get("planCategory");
   if(!Generator.ordinaryEligibility(path)){pathExcluded++;continue;}
   if(path==null||path.isBlank()||path.equals("null"))unspecifiedPath++;
   if(!Generator.subjects((String)row.get("requirement"),subject,seconds)){subjectsExcluded++;continue;}
   long id=((Number)row.get("id")).longValue();
   var reference=AdmissionReference.choose(YEAR,previous.getOrDefault(id,List.of()),null);
   if(reference==null){historyMissing++;continue;}
   largestReferenceRank=Math.max(largestReferenceRank,reference.baseline());
   double ratio=rank/reference.baseline();
   String tier=Generator.fullBand(ratio);
   if(tier==null){outsideBand++;continue;}
   groups.get(tier).add(Map.of("id",id,"tier",tier,"majorPenalty",0,"distance",Math.abs(ratio-Generator.tierTarget(tier))));
  }
  var ordering=PlanComposer.order(Map.of(),PlanComposer.SortPriority.REGION_FIRST);
  groups.values().forEach(group->group.sort(ordering));
  var pool=new LinkedHashMap<String,Integer>();
  groups.forEach((tier,items)->pool.put(tier,items.size()));
  var selected=PlanComposer.select(groups,Generator.quotas("BALANCED",Generator.CAPACITY),Generator.CAPACITY);
  var screening=new Screening(trackExcluded,pathExcluded,subjectsExcluded,historyMissing,outsideBand,
                            unspecifiedPath,largestReferenceRank==0?null:largestReferenceRank);
  return new Selection(selected,pool,screening);
 }
}
