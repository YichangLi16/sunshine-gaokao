package cn.liaoning.gaokao.web;

import cn.liaoning.gaokao.service.TrackQualification;
import cn.liaoning.gaokao.service.TrackQualification.Facts;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.*;
import javax.sql.DataSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TrackDrafts {
    public record Entry(String optionRef, Facts facts) {}
    public record Edit(String id, int version, List<Entry> entries, Map<String,Boolean> adjustments) {}
    record Checked(String optionRef, Facts facts, Map<String,Object> qualification) {
        @SuppressWarnings("unchecked")
        Map<String,Object> option() { return (Map<String,Object>) qualification.get("option"); }
    }
    record Payload(List<Checked> entries, Map<String,Boolean> adjustments) {}
    record Scope(int year,String track,String phase,String noticeId,String batch,String subject) {
        static Scope of(Map<String,Object> row) {
            return new Scope(((Number)row.get("year")).intValue(),field(row,"track"),field(row,"phase"),
                    field(row,"noticeId"),field(row,"batch"),field(row,"subject"));
        }
    }
    record Saved(String id,int version,Scope scope,Payload payload,String updatedAt) {}
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final TrackQualification qualification;
    public TrackDrafts(DataSource ds,ObjectMapper json,TrackQualification qualification) {
        db=new JdbcTemplate(ds); this.json=json; this.qualification=qualification;
    }
    private static String field(Map<String,Object> row,String key) { return Objects.toString(row.get(key),""); }
    private static Api.Failure invalid(String message) { return Api.fail(422,"INVALID_TRACK_DRAFT",message); }
    private static Api.Failure conflict() { return Api.fail(409,"TRACK_DRAFT_CONFLICT","此草案已在另一处保存，请载入最新版后继续。"); }
    private static void version(int expected,int current) { if(expected!=current) throw conflict(); }

    private static Map<String,Object> summary(ResultSet rs) throws SQLException {
        var out=new LinkedHashMap<String,Object>();
        out.put("id",rs.getString("id")); out.put("year",rs.getInt("target_year"));
        out.put("track",rs.getString("track")); out.put("phase",rs.getString("phase")); out.put("noticeId",rs.getString("notice_id"));
        out.put("batch",rs.getString("batch")); out.put("subject",rs.getString("subject"));
        out.put("bulletinDate",rs.getString("bulletin_date"));
        out.put("version",rs.getInt("version")); out.put("itemCount",rs.getInt("entry_count"));
        out.put("updatedAt",rs.getTimestamp("updated_at").toInstant().toString()); return out;
    }
    public List<Map<String,Object>> list(long owner) {
        return db.query("SELECT id,target_year,track,phase,notice_id,batch,subject,version,entry_count,updated_at,payload_json->>'$.entries[0].qualification.option.bulletinDate' AS bulletin_date FROM track_draft WHERE user_id=? ORDER BY updated_at DESC,id",
                (rs,n)->summary(rs),owner);
    }
    private Saved read(long owner,String id) {
        var rows=db.query("SELECT * FROM track_draft WHERE user_id=? AND id=?",(rs,n)->{
            var scope=new Scope(rs.getInt("target_year"),rs.getString("track"),rs.getString("phase"),
                    rs.getString("notice_id"),rs.getString("batch"),rs.getString("subject"));
            try {
                return new Saved(rs.getString("id"),rs.getInt("version"),scope,json.readValue(rs.getString("payload_json"),Payload.class),
                        rs.getTimestamp("updated_at").toInstant().toString());
            } catch(JsonProcessingException e) { throw new IllegalStateException("Invalid stored track draft",e); }
        },owner,id);
        if(rows.isEmpty()) throw Api.fail(404,"TRACK_DRAFT_NOT_FOUND","找不到这份专项草案。");
        return rows.get(0);
    }
    private Map<String,Object> view(Saved saved,Payload payload) {
        Scope s=saved.scope(); var rule=BatchRules2026.forLabel(s.batch()); var out=new LinkedHashMap<String,Object>();
        out.put("id",saved.id()); out.put("version",saved.version()); out.put("updatedAt",saved.updatedAt()); out.put("year",s.year());
        out.put("track",s.track()); out.put("phase",s.phase()); out.put("noticeId",s.noticeId()); out.put("batch",s.batch()); out.put("subject",s.subject());
        out.put("entries",payload.entries()); out.put("itemCount",payload.entries().size()); out.put("adjustments",payload.adjustments());
        out.put("capacity",rule.slots()); out.put("unit",rule.unit()); out.put("majorsPerSchool",rule.majorsPerSchool());
        return out;
    }
    public Map<String,Object> get(long owner,String id) {
        var saved=read(owner,id); return view(saved,saved.payload());
    }
    private Checked recheck(Entry item,Checked saved) {
        Map<String,Object> result;
        try { result=qualification.check(item.optionRef(),item.facts()); }
        catch(Api.Failure e) {
            if(!"TRACK_OPTION_GONE".equals(e.code) || saved==null || !Objects.equals(item.facts(),saved.facts())) throw e;
            result=Map.of("option",saved.option(),"status","REVIEW","ruleVersion",TrackQualification.VERSION,"checks",List.of(
                Map.of("key","source","label","目录版本","status","REVIEW","evidence","","message","原始目录项已更新，请重新选择。本条保留保存时的资料。")));
        }
        return new Checked(item.optionRef(),item.facts(),result);
    }
    static void limits(BatchRules2026.Batch rule,List<String> schools,Map<String,Boolean> adjustments) {
        if(rule.majorsPerSchool()==0) {
            if(schools.size()>rule.slots()) throw invalid("本批次最多可填 "+rule.slots()+" 个志愿。");
            if(!adjustments.isEmpty()) throw invalid("本批次按专业填报，无院校内专业调剂选项。");
            return;
        }
        Map<String,Integer> groups=new LinkedHashMap<>();
        String prior=null;
        for(String school:schools) {
            if(school.isBlank()) throw invalid("院校代码缺失，无法确定院校志愿。");
            if(!school.equals(prior) && groups.containsKey(school)) throw invalid("同一个院校志愿的专业应放在一起。");
            if(groups.merge(school,1,Integer::sum)>rule.majorsPerSchool()) throw invalid("每所院校最多可填 "+rule.majorsPerSchool()+" 个专业。");
            prior=school;
        }
        if(groups.size()>rule.slots()) throw invalid("本批次最多可填 "+rule.slots()+" 所院校。");
        if(!groups.keySet().containsAll(adjustments.keySet()) || adjustments.values().stream().anyMatch(Objects::isNull))
            throw invalid("请为草案内的院校选择有效的调剂意向。");
    }
    @Transactional
    public Map<String,Object> save(long owner,Edit edit) {
        if(edit==null || edit.entries()==null || edit.entries().isEmpty() || edit.entries().size()>112 || edit.version()<0)
            throw invalid("请在批次上限内至少选择一个专业。");
        db.queryForObject("SELECT id FROM sys_user WHERE id=? FOR UPDATE",Long.class,owner);
        Saved previous=edit.id()==null?null:read(owner,edit.id());
        version(edit.version(),previous==null?0:previous.version());
        List<Checked> checked=new ArrayList<>();
        Set<String> seen=new HashSet<>();
        Map<String,Checked> priorEntries=new HashMap<>();
        if(previous!=null) previous.payload().entries().forEach(e->priorEntries.put(e.optionRef(),e));
        Scope scope=previous==null?null:previous.scope();
        for(var item:edit.entries()) {
            if(item==null || item.optionRef()==null || !seen.add(item.optionRef())) throw invalid("草案存在空白或重复的选项。");
            var entry=recheck(item,priorEntries.get(item.optionRef()));
            if("MISMATCH".equals(entry.qualification().get("status"))) throw invalid(field(entry.option(),"school")+" · "+field(entry.option(),"major")+" 的已列报考条件未通过。");
            var actual=Scope.of(entry.option());
            if(scope==null) scope=actual;
            if(!scope.equals(actual)) throw invalid("请按科类、批次和当次公告分别保存志愿。");
            checked.add(entry);
        }
        var adjustments=edit.adjustments()==null?Map.<String,Boolean>of():edit.adjustments();
        limits(BatchRules2026.forLabel(scope.batch()),checked.stream().map(c->field(c.option(),"schoolCode")).toList(),adjustments);
        String data;
        try { data=json.writeValueAsString(new Payload(checked,adjustments)); }
        catch(JsonProcessingException e) { throw new IllegalStateException("Cannot encode track draft",e); }
        String id=edit.id();
        if(previous==null) {
            id=UUID.randomUUID().toString();
            try {
                db.update("INSERT INTO track_draft(id,user_id,target_year,track,phase,notice_id,batch,subject,version,entry_count,payload_json) VALUES(?,?,?,?,?,?,?,?,1,?,?)",
                        id,owner,scope.year(),scope.track(),scope.phase(),scope.noticeId(),scope.batch(),scope.subject(),checked.size(),data);
            } catch(org.springframework.dao.DuplicateKeyException e) { throw conflict(); }
        } else if(db.update("UPDATE track_draft SET version=version+1,entry_count=?,payload_json=? WHERE id=? AND user_id=? AND version=?",
                    checked.size(),data,id,owner,edit.version())!=1) throw conflict();
        return get(owner,id);
    }
    @Transactional
    public void delete(long owner,String id,int expected) {
        db.queryForObject("SELECT id FROM sys_user WHERE id=? FOR UPDATE",Long.class,owner);
        version(expected,read(owner,id).version());
        if(db.update("DELETE FROM track_draft WHERE id=? AND user_id=? AND version=?",id,owner,expected)!=1) throw conflict();
    }
    @Transactional(readOnly=true)
    public Map<String,Object> export(long owner,String id,int expected) {
        var saved=read(owner,id); version(expected,saved.version());
        List<Checked> fresh=new ArrayList<>();
        for(var old:saved.payload().entries()) {
            fresh.add(recheck(new Entry(old.optionRef(),old.facts()),old));
        }
        var out=view(saved,new Payload(fresh,saved.payload().adjustments()));
        List<String> warnings=new ArrayList<>();
        long unresolved=fresh.stream().filter(e->!"MATCHED_LISTED".equals(e.qualification().get("status"))).count();
        if(unresolved>0) warnings.add(unresolved+" 个专业仍有未满足、未填写或需人工核对的条件，详见各项核对结果。");
        if(BatchRules2026.forLabel(saved.scope().batch()).majorsPerSchool()>0)
            fresh.stream().map(Checked::option).filter(row->!saved.payload().adjustments().containsKey(field(row,"schoolCode")))
                    .map(row->field(row,"school")+"尚未选择院校内专业调剂意向。").distinct().forEach(warnings::add);
        out.put("warnings",warnings);
        out.put("title","个人专项草案核对表"); out.put("exportedAt",Instant.now().toString()); out.put("source",BatchRules2026.SOURCE);
        out.put("notice","请在官方填报系统完成正式提交。"); return out;
    }
}
