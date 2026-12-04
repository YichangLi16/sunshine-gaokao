package cn.liaoning.gaokao.service;

import cn.liaoning.gaokao.web.Api;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import java.io.IOException;
import java.math.BigDecimal;
import java.util.*;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;

/** Checks only independently verifiable conditions on a particular 2026 published option. */
@Service
public class TrackQualification {
    public static final String VERSION = "LN2026-1";
    public record Facts(String first, List<String> seconds,
                        @JsonDeserialize(using=WholeScore.class) Integer englishScore, String interview,
                        @JsonDeserialize(using=WholeScore.class) Integer culture, BigDecimal professional, String direction) {}
    /** Default Jackson integer coercion truncates a submitted fractional score during a draft recheck. */
    public static class WholeScore extends JsonDeserializer<Integer> {
        @Override public Integer deserialize(JsonParser input,DeserializationContext ctx) throws IOException {
            if (!input.hasToken(JsonToken.VALUE_NUMBER_INT))
                return ctx.reportInputMismatch(Integer.class,"成绩必须为整数。");
            return input.getIntValue();
        }
    }
    public record Check(String key, String label, String status, String evidence, String message) {}
    private static final Facts EMPTY = new Facts(null,null,null,null,null,null,null);
    private static final Set<String> SECONDS = Set.of("化学","生物","思想政治","地理");
    private static final Set<String> DIRECTIONS = Set.of("design","calligraphy","directing","musicEducation",
        "musicPerformance","dance","acting","fashion","broadcasting","sport");
    private static final Map<String,String> ART_MARKERS = Map.ofEntries(
        Map.entry("美术与设计类","design"),Map.entry("书法类","calligraphy"),Map.entry("戏剧影视导演","directing"),
        Map.entry("音乐教育","musicEducation"),Map.entry("音乐表演","musicPerformance"),Map.entry("舞蹈类","dance"),
        Map.entry("中国舞","dance"),Map.entry("现代舞","dance"),Map.entry("戏剧影视表演","acting"),
        Map.entry("服装表演","fashion"),Map.entry("播音与主持类","broadcasting"));
    private static final Pattern ENGLISH = Pattern.compile(
        "(?:且)?(?:高考)?英语(?:单科)?(?:成绩)?(?:须|需|要求)?(?:达到|达|不低于|不少于|≥)\\s*([0-9]{1,3})\\s*分(?:或以上|及以上)?");
    private static final Pattern INTERVIEW = Pattern.compile("(?:须|需|要求)?(?:参加)?面试(?:且|并)?(?:成绩|结果)?(?:须|需)?(?:合格|通过)");
    private static final Pattern JOINT_INTERVIEW = Pattern.compile(
        "须面试(?:、|和)?政审(?:均)?合格|须参加[^。；;()（）\\[\\]]{1,100}面试[,，]结论均为合格|"
        +"参加面试、体检和体能测试并合格");
    private static final Pattern PRO_LINE = Pattern.compile("(?:专业省统考|省级专业统考|专业统考|省统考)成绩(?:须|需)?(?:达到|不低于)([0-9]{1,3})分(?:及以上)?");
    private static final Pattern ART_MARKER = Pattern.compile("[（(]([^()（）]+)[）)]");
    private final TrackCatalog catalog;
    private final TrackComposite composite;

    public TrackQualification(TrackCatalog catalog, TrackComposite composite) {
        this.catalog = catalog;
        this.composite = composite;
    }

    public Map<String,Object> check(String optionRef, Facts facts) {
        return evaluate(catalog.resolve(optionRef), facts);
    }

    Map<String,Object> evaluate(Map<String,Object> option, Facts input) {
        Facts f = input == null ? EMPTY : input;
        String track = text(option,"track");
        validate(f);
        List<Check> checks = new ArrayList<>();
        String subject = text(option,"subject");
        checks.add(check("first","首选科目", f.first()==null ? null : subject.equals(f.first()+"类"),subject,"首选科目"));
        subjects(text(option,"requirement"), f, checks);
        String major = text(option,"major"), note = text(option,"note");
        // Several first-round sheets store binding admission conditions in the full major title.
        int bracket = major.indexOf('(');
        int wide = major.indexOf('（');
        if (bracket < 0 || wide >= 0 && wide < bracket) bracket = wide;
        String suffix = bracket < 0 ? "" : major.substring(bracket);
        String rules = note.contains(suffix) ? note : suffix.contains(note) ? suffix : suffix + " " + note;
        String direction = exam(option, f, rules, checks);
        notes(rules, direction, f, checks);
        if ("collection".equals(text(option,"phase")))
            checks.add(new Check("bulletin","本轮征集资格","REVIEW",text(option,"bulletinTitle"),
                "参与本轮征集的资格和时段请按此公告核对。"));
        if ("early".equals(track) && rules.isBlank())
            checks.add(new Check("charter","提前批附加条件","REVIEW",text(option,"batch"),"本条未列附加条件，请查阅本专业招生章程。"));
        String status = checks.stream().map(Check::status).anyMatch("FAIL"::equals) ? "MISMATCH"
            : checks.stream().map(Check::status).anyMatch("MISSING"::equals) ? "NEEDS_INFO"
            : checks.stream().map(Check::status).anyMatch("REVIEW"::equals) ? "REVIEW" : "MATCHED_LISTED";
        var response=new LinkedHashMap<String,Object>();
        response.put("option",option);
        response.put("checks",List.copyOf(checks));
        response.put("status",status);
        response.put("ruleVersion",VERSION);
        if (checks.stream().anyMatch(c -> c.key().equals("culture"))) response.put("examSources",composite.rules(track).get("sources"));
        return response;
    }

    private static String text(Map<String,Object> row,String key) {
        return Objects.toString(row.get(key),"").strip();
    }

    private static void validate(Facts f) {
        if (f.first()!=null && !Set.of("物理","历史").contains(f.first())) throw bad("首选科目请选择物理或历史。");
        if (f.seconds()!=null && (f.seconds().size()>2 || f.seconds().stream().anyMatch(s -> s==null || !SECONDS.contains(s))
                || new HashSet<>(f.seconds()).size()!=f.seconds().size())) throw bad("再选科目至多选择两门不同的有效科目。");
        if (f.englishScore()!=null && (f.englishScore()<0 || f.englishScore()>150)) throw bad("英语成绩范围为 0 至 150 分。");
        if (f.culture()!=null && (f.culture()<0 || f.culture()>770)) throw bad("文化成绩范围为 0 至 770 分。");
        if (f.professional()!=null && (f.professional().signum()<0 || f.professional().compareTo(BigDecimal.valueOf(300))>0
            || f.professional().stripTrailingZeros().scale()>1)) throw bad("专业成绩范围为 0 至 300 分，至多一位小数。");
        if (f.direction()!=null && !DIRECTIONS.contains(f.direction())) throw bad("请选择有效的专业考试方向。");
        if ("sport".equals(f.direction()) && f.professional()!=null && f.professional().compareTo(BigDecimal.valueOf(100))>0)
            throw bad("体育专业成绩范围为 0 至 100 分。");
        if (f.interview()!=null && !Set.of("passed","failed").contains(f.interview())) throw bad("请选择面试结果。");
    }

    private static Api.Failure bad(String message) { return Api.fail(422,"INVALID_QUALIFICATION_FACTS",message); }

    private static Check check(String key,String label,Boolean passes,String evidence,String field) {
        if (passes==null) return new Check(key,label,"MISSING",evidence,"请补充"+field+"后核对。");
        return new Check(key,label,passes?"PASS":"FAIL",evidence,passes?"已符合此项条件。":"与所列条件不符。");
    }

    private static void subjects(String evidence,Facts f,List<Check> checks) {
        if (Set.of("不限","不提科目要求","无科目要求").contains(evidence)) {
            checks.add(check("subjects","选科要求",true,evidence,"再选科目"));
            return;
        }
        String normalized=evidence.replace("生物学","生物").replace("思想政治","政治").replace("政治","思想政治")
            .replace(" ","").replace("，",",").replace("、",",");
        boolean any=normalized.contains("或");
        String[] tokens=normalized.split(any ? "或" : "[,和与+]",-1);
        if (Arrays.stream(tokens).anyMatch(s -> !SECONDS.contains(s) && !Set.of("历史","物理").contains(s))) {
            checks.add(new Check("subjects","选科要求","REVIEW",evidence,
                evidence.isBlank()?"当前选项未列选科要求，请查对应招生计划。":"请按原文核对选科组合。"));
            return;
        }
        List<String> seconds=f.seconds()==null ? List.of() : f.seconds();
        boolean hasPass=false,hasFail=false,hasMissing=false;
        for (String token:tokens) {
            boolean first = token.equals("历史") || token.equals("物理");
            if (first && token.equals(f.first()) || !first && seconds.contains(token)) hasPass=true;
            else if (first ? f.first()==null : seconds.size()<2) hasMissing=true;
            else hasFail=true;
        }
        Boolean passes;
        if (any && hasPass) passes=true;
        else if (!any && hasFail) passes=false;
        else if (hasMissing) passes=null;
        else passes=!any;
        checks.add(check("subjects","选科要求",passes,evidence,"选考科目"));
    }

    private String exam(Map<String,Object> option,Facts f,String rules,List<Check> checks) {
        String track=text(option,"track"), batch=text(option,"batch"), subject=text(option,"subject");
        if (!Set.of("art","sport").contains(track)) return "";
        String major=text(option,"major");
        boolean sport=track.equals("sport");
        String level=batch.contains("本科")?"undergrad":batch.contains("专科")?"vocational":"";
        String evidence=major+" "+rules;
        if (level.isEmpty() || batch.contains("提前") || evidence.matches("(?s).*(校考|联考|单独招生|高水平运动队|体育单招|戏曲).*")) {
            checks.add(new Check("exam","专业考试办法","REVIEW",batch+" · "+evidence.strip(),"请按此类别的招生办法核对考试条件。"));
            return "";
        }
        Map<String,String> directions=new LinkedHashMap<>();
        if (sport) directions.put("sport",batch);
        else {
            var markers=ART_MARKER.matcher(rules);
            while(markers.find()) {
                String id=ART_MARKERS.get(markers.group(1));
                if (id!=null) directions.put(id,markers.group());
            }
        }
        if (directions.size()!=1) {
            checks.add(new Check("direction","专业考试方向","REVIEW",evidence.strip(),"专业统考方向需结合该选项的招生说明确认。"));
            return "";
        }
        String id=directions.keySet().iterator().next();
        checks.add(check("direction","专业考试方向",f.direction()==null ? null : f.direction().equals(id),directions.get(id),"专业考试方向"));
        // A different or unconfirmed exam direction makes the candidate's professional score incomparable.
        boolean comparable=id.equals(f.direction());
        var result=composite.calculate(track,id,subject,level,f.culture()==null?0:f.culture(),
            comparable && f.professional()!=null ? f.professional().stripTrailingZeros().toPlainString() : "0");
        checks.add(check("culture","省文化课控制线",f.culture()==null?null:(Boolean)result.get("culturePassed"),
            "2026 辽宁 · "+batch+" · "+subject+" · 文化课控制线 "+result.get("cultureLine")+" 分","文化成绩"));
        if (comparable) checks.add(check("professional","省专业考试合格线",f.professional()==null?null:(Boolean)result.get("professionalPassed"),
            "2026 辽宁 · "+result.get("directionLabel")+" · 专业考试合格线 "+result.get("professionalLine")
              +" 分，按公布的舍入规则自 "+result.get("professionalPassFrom")+" 分起。","专业统考成绩"));
        return comparable?id:"";
    }

    private static void notes(String rules,String direction,Facts f,List<Check> checks) {
        if (rules.isBlank()) return;
        // Only standalone unambiguous requirements can decide a result. Conditional text stays verbatim for review.
        boolean conditional = rules.matches("(?s).*(如果|如(?:为|有|需|英语|考生|未)|若|除非|仅当|"
            +"(?:考生|考生类别|情况下)可|免试|免面试|建议|优先|或者|任选|择一|或(?!以上)).*");
        boolean residual=false;
        var joint=JOINT_INTERVIEW.matcher(rules);
        if (!conditional && joint.find()) {
            checks.add(check("interview","面试结果",f.interview()==null?null:"passed".equals(f.interview()),joint.group(),"本招生项目的面试结果"));
            residual=true;  // Politics, fitness and the remaining examinations still require separate evidence.
        }
        for (String fragment:rules.split("[()（）\\[\\]【】,，;；。\\n\\r]+")) {
            String s=fragment.strip();
            if (s.isEmpty()) continue;
            var english=ENGLISH.matcher(s);
            var pro=PRO_LINE.matcher(s);
            if (!conditional && english.matches() && Integer.parseInt(english.group(1))<=150) {
                checks.add(check("english","英语单科成绩",f.englishScore()==null?null:f.englishScore()>=Integer.parseInt(english.group(1)),s,"英语单科成绩"));
            } else if (!conditional && INTERVIEW.matcher(s).matches()) {
                checks.add(check("interview","面试结果",f.interview()==null?null:"passed".equals(f.interview()),s,"本招生项目的面试结果"));
            } else if (!conditional && !direction.isEmpty() && pro.matches()) {
                checks.add(check("optionExam","院校专业成绩要求",f.professional()==null?null:
                    f.professional().compareTo(new BigDecimal(pro.group(1)))>=0,s,"专业统考成绩"));
            } else if (!ART_MARKERS.containsKey(s) || s.equals("中国舞") || s.equals("现代舞")) residual=true;
        }
        if (residual) checks.add(new Check("note","招生附注","REVIEW",rules,"请逐项核对原文中的条件及适用说明。"));
    }
}
