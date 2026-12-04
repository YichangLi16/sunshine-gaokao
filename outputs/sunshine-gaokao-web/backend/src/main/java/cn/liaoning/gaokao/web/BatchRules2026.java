package cn.liaoning.gaokao.web;

import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import org.springframework.web.bind.annotation.*;

@RestController
public class BatchRules2026 {
    public static final String SOURCE = "https://www.lnzsks.com/newsinfo/IMS_20260618_46082_zg7V8seQTy.htm";
    record Batch(String code,String label,String unit,int slots,int majorsPerSchool,int collections) {}
    record Choice(String id,String label,String unit,int capacity,int majorsPerSchool,int round) {}
    record Conflict(String left,String right,int clause) {}

    private static final List<Batch> BATCHES = List.of(
        new Batch("earlyA","普通类本科提前批 A 段","院校",2,4,1),
        new Batch("earlyB","普通类本科提前批 B 段","专业＋学校",60,0,1),
        new Batch("regular","普通类本科批","专业＋学校",112,0,2),
        new Batch("earlyVoc","普通类高职（专科）提前批","院校",2,4,1),
        new Batch("voc","普通类高职（专科）批","专业＋学校",60,0,2),
        new Batch("artEarly","艺术类本科提前批","院校",1,4,0),
        new Batch("art","艺术类本科批","专业（含方向）＋学校",60,0,1),
        new Batch("artVoc","艺术类高职（专科）批","专业（含方向）＋学校",30,0,1),
        new Batch("sport","体育类本科批","专业＋学校",50,0,1),
        new Batch("sportVoc","体育类高职（专科）批","专业＋学校",30,0,1),
        new Batch("team","高水平运动队","院校",1,6,0)
    );
    private static final List<Choice> CHOICES = choices();
    static Batch forLabel(String raw) {
        String key = batchKey(raw);
        return BATCHES.stream().filter(b -> batchKey(b.label()).equals(key)).findFirst()
                .orElseThrow(() -> Api.fail(422,"UNKNOWN_BATCH","尚无该批次的志愿位置规则。"));
    }
    private static String batchKey(String label) {
        return label.replace(" ", "").replace("（","(").replace("）",")").replace("高职(专科)","专科");
    }
    private static List<Choice> choices() {
        List<Choice> result = new ArrayList<>();
        for (var batch : BATCHES) for (int round=0; round<=batch.collections(); round++) {
            String suffix = round==0 ? "" : " · 第" + (round==1 ? "一" : "二") + "次征集";
            result.add(new Choice(batch.code() + round, batch.label() + suffix, batch.unit(), batch.slots(), batch.majorsPerSchool(), round));
        }
        return List.copyOf(result);
    }

    // Distinct restrictions as enumerated in section I.2.6 of the provincial notice.
    static List<Conflict> conflicts(Collection<String> raw) {
        if (raw.size()>CHOICES.size() || !CHOICES.stream().map(Choice::id).toList().containsAll(raw)) {
            throw Api.fail(422,"INVALID_BATCH_SELECTION","请选择 2026 年辽宁规定的批次与轮次。");
        }
        Set<String> selected = new HashSet<>(raw);
        Map<Set<String>,Conflict> found = new LinkedHashMap<>();
        restrict(selected, found, 1, "earlyA0","artEarly0");
        restrict(selected, found, 1, "earlyB0","art0","sport0");
        restrict(selected, found, 2, "earlyA1","earlyB1","art0","sport0");
        restrict(selected, found, 3, "regular0","art1","sport1");
        restrict(selected, found, 4, "regular1","artVoc0","sportVoc0");
        restrict(selected, found, 5, "regular2","artVoc1","sportVoc1");
        for (String other : List.of("earlyA0","earlyB0","earlyA1","earlyB1","artEarly0","art0"))
            restrict(selected, found, 6, "team0", other);
        return List.copyOf(found.values());
    }
    private static void restrict(Set<String> selected,Map<Set<String>,Conflict> found,int clause,String... ids) {
        for (int i=0;i<ids.length;i++) for (int j=i+1;j<ids.length;j++) {
            if (selected.contains(ids[i]) && selected.contains(ids[j]))
                found.putIfAbsent(Set.of(ids[i],ids[j]),new Conflict(ids[i],ids[j],clause));
        }
    }
    @GetMapping("/explore/batch-rules")
    public Object check(@RequestParam(required=false) List<String> choice, HttpServletRequest request) {
        return Api.ok(Map.of("year",2026,"source",SOURCE,"choices",CHOICES,
                "conflicts",conflicts(choice==null ? List.of() : choice)),request);
    }
}
