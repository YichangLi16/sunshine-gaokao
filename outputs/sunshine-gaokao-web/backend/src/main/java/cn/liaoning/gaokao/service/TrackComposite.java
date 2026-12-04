package cn.liaoning.gaokao.service;

import cn.liaoning.gaokao.web.Api;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;
import org.springframework.stereotype.Service;

/** The 2026 Liaoning provincial parallel-filing formulas, separate from candidate recommendations. */
@Service
public class TrackComposite {
 private static final String OFFICIAL="https://www.lnzsks.com/newsinfo/";
 private record Source(String title,String url){}
 private static final Source FILING=new Source("2026 志愿填报须知",OFFICIAL+"IMS_20260618_46082_zg7V8seQTy.htm");
 private static final Source CULTURE=new Source("2026 文化课录取控制线",OFFICIAL+"IMS_20260624_46115_UJql15dfN3.htm");
 private static final Source ART_ONE=new Source("美术、书法、舞蹈、音乐统考合格线",OFFICIAL+"IMS_20260107_45517_LwSXgcY73H.htm");
 private static final Source ART_TWO=new Source("表（导）演、播音统考合格线",OFFICIAL+"IMS_20260120_45582_uSXgrTJ7Z8.htm");
 private static final Source SPORT_EXAM=new Source("体育专业考试合格线",OFFICIAL+"IMS_20260519_45947_giL842Ofyn.htm");
 private static final Source SPORT_RULE=new Source("体育类招生实施办法","https://jyt.ln.gov.cn/jyt/jyzx/jyyw/2026031815442868332/index.shtml");
 private static final String ROUNDING="按公布的专业总成绩计算，中间保留原值，最终四舍五入至一位小数。";
 private record Direction(String id,String label,int cultureWeight,boolean specialCulture){}
 private static final List<Direction> ART=List.of(
     new Direction("design","美术与设计",60,false),new Direction("calligraphy","书法",60,false),
     new Direction("directing","戏剧影视导演",70,false),new Direction("musicEducation","音乐教育",50,false),
     new Direction("musicPerformance","音乐表演",50,true),new Direction("dance","舞蹈",50,true),
     new Direction("acting","戏剧影视表演",50,true),new Direction("fashion","服装表演",50,true),
     new Direction("broadcasting","播音与主持",50,false));
 private static final List<Direction> SPORT=List.of(new Direction("sport","体育类统考",0,false));
 private static List<Direction> directions(String track){
  return switch(track){case "art"->ART;case "sport"->SPORT;
   default->throw Api.fail(422,"INVALID_TRACK","请选择艺术类或体育类。");};
 }
 private static List<Source> sources(boolean sport){
  return sport?List.of(FILING,CULTURE,SPORT_EXAM,SPORT_RULE):List.of(FILING,CULTURE,ART_ONE,ART_TWO);
 }
 public Map<String,Object> rules(String track){
  var choices=directions(track).stream().map(d->Map.of("id",d.id(),"label",d.label())).toList();
  boolean sport=track.equals("sport");
  return Map.of("year",2026,"track",track,"directions",choices,"professionalMax",sport?100:300,
   "cultureInputMax",770,"sources",sources(sport),"scope",sport?
    "适用于辽宁体育类本科批、高职（专科）批平行志愿。运动训练等体育单招另有录取办法。":
    "适用于辽宁艺术类本科批、高职（专科）批使用省统考成绩的平行志愿。校考和戏曲本科按相应录取办法，戏曲专科采用省际联考成绩。");
 }
 public Map<String,Object> calculate(String track,String direction,String subject,String batch,int culture,String professional){
  var d=directions(track).stream().filter(i->i.id().equals(direction)).findFirst()
      .orElseThrow(()->Api.fail(422,"INVALID_DIRECTION","该方向没有适用的省统考平行志愿公式。"));
  if(!Set.of("物理类","历史类").contains(subject)||!Set.of("undergrad","vocational").contains(batch))
   throw Api.fail(422,"INVALID_CONTEXT","请选择本科批或高职（专科）批及首选科类。");
  boolean sport=track.equals("sport"),undergrad=batch.equals("undergrad");
  if(culture<0||culture>770||professional==null||!professional.matches("[0-9]{1,3}([.][0-9])?"))
   throw Api.fail(422,"INVALID_SCORES","请输入含适用加分的整数文化成绩和至多一位小数的专业总成绩。");
  BigDecimal points=new BigDecimal(professional);
  if(points.compareTo(BigDecimal.valueOf(sport?100:300))>0)
   throw Api.fail(422,"INVALID_SCORES","专业分超出该类别的分值范围。");
  int cultureLine=150;
  if(!sport&&undergrad)cultureLine=d.specialCulture()?250:subject.equals("物理类")?258:331;
  int professionalLine=sport?45:180;
  BigDecimal passFrom=BigDecimal.valueOf(professionalLine).subtract(new BigDecimal("0.5"));
  boolean culturePassed=culture>=cultureLine, professionalPassed=points.compareTo(passFrom)>=0;
  var output=new LinkedHashMap<String,Object>();
  output.put("year",2026);output.put("track",track);output.put("direction",direction);output.put("directionLabel",d.label());
  output.put("batch",batch);output.put("subject",subject);output.put("culture",culture);output.put("professional",points);
  output.put("cultureLine",cultureLine);output.put("culturePassed",culturePassed);output.put("professionalPassed",professionalPassed);
  output.put("professionalLine",professionalLine);output.put("professionalPassFrom",passFrom);output.put("rounding",ROUNDING);
  BigDecimal denominator,numerator;
  if(sport){
   denominator=undergrad?new BigDecimal("7.5"):new BigDecimal("5");
   numerator=BigDecimal.valueOf(culture).add(points.multiply(denominator));
   output.put("formula","文化分 ÷ "+denominator+" ＋ 体育专业分");
  }else{
   int w=d.cultureWeight();
   // Common denominator for culture/750*w + professional/300*(100-w), rounding once at the end.
   denominator=BigDecimal.valueOf(1500);
   numerator=BigDecimal.valueOf((long)culture*w*2).add(points.multiply(BigDecimal.valueOf((100L-w)*5)));
   output.put("formula","文化分 ÷ 750 × "+w+" ＋ 专业分 ÷ 300 × "+(100-w));
  }
  output.put("sources",sources(sport));
  output.put("status",culturePassed&&professionalPassed?"SCORED":"BELOW_LINES");
  if(culturePassed&&professionalPassed)output.put("composite",numerator.divide(denominator,1,RoundingMode.HALF_UP).toPlainString());
  return output;
 }
}
