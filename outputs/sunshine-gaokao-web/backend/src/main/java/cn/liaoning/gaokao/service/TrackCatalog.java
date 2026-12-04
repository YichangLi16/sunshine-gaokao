package cn.liaoning.gaokao.service;

import cn.liaoning.gaokao.web.Api;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import javax.sql.DataSource;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.*;
import java.util.zip.GZIPInputStream;

@Service
public class TrackCatalog {
    private static final int SIZE = 15;
    public record Attachment(String label, String url, String sha256) {}
    public record Notice(String id, String date, String title, String category, boolean early,
                         String url, List<Attachment> attachments) {}
    public record Group(String notice, String category, String subject, String batch,
                        String attachment, String sha256, List<Map<String,Object>> items) {}
    private final List<Notice> notices;
    private final List<Group> groups;
    private final Map<String,Map<String,Object>> remainingOptions;
    private final JdbcTemplate jdbc;

    public TrackCatalog(DataSource source, ObjectMapper json) throws IOException {
        jdbc = new JdbcTemplate(source);
        try (var pages = resource("liaoning-rounds-2026.json");
             var compressed = resource("remaining-places-2026.json.gz");
             var items = new GZIPInputStream(compressed)) {
            notices = json.readValue(pages, new TypeReference<List<Notice>>() {});
            List<Group> rawGroups = json.readValue(items, new TypeReference<List<Group>>() {});
            validateResources(notices, rawGroups);
            Map<String,Map<String,Object>> options = new HashMap<>();
            List<Group> indexedGroups = new ArrayList<>();
            for (var group : rawGroups) {
                var notice = notices.stream().filter(n -> n.id().equals(group.notice())).findFirst().orElseThrow();
                String track = switch (group.category()) {
                    case "艺术类" -> "art"; case "体育类" -> "sport"; default -> notice.early() ? "early" : "ordinary";
                };
                List<Map<String,Object>> indexed = new ArrayList<>();
                for (var item : group.items()) {
                    var row = new LinkedHashMap<>(item);
                    row.put("subject",group.subject()); row.put("batch",group.batch()); row.put("attachment",group.attachment());
                    String ref = "r:" + notice.id() + ":" + group.sha256() + ":" + fingerprint(row);
                    context(row,ref,track,"collection",notice.id());
                    row.put("bulletinDate",notice.date()); row.put("bulletinTitle",notice.title()); row.put("bulletinUrl",notice.url());
                    var immutable = Collections.unmodifiableMap(row);
                    indexed.add(immutable);
                    if (options.put(ref,immutable) != null) throw new IOException("Ambiguous vacancy row in " + group.attachment());
                }
                indexedGroups.add(new Group(group.notice(),group.category(),group.subject(),group.batch(),group.attachment(),group.sha256(),List.copyOf(indexed)));
            }
            groups = List.copyOf(indexedGroups);
            remainingOptions = Map.copyOf(options);
        }
    }

    static void validateResources(List<Notice> notices,List<Group> groups) throws IOException {
        var expected = new HashMap<List<String>,String>();
        for (var notice : notices) for (var file : notice.attachments()) {
            if (expected.put(List.of(notice.id(),notice.category(),file.url()),file.sha256()) != null)
                throw new IOException("Duplicate vacancy attachment: " + file.url());
        }
        for (var group : groups) {
            var key = List.of(group.notice(),group.category(),group.attachment());
            String hash = expected.remove(key);
            if (hash == null || !hash.equals(group.sha256()) || group.items().isEmpty())
                throw new IOException("Vacancy table does not match its bulletin: " + group.attachment());
        }
        if (!expected.isEmpty() || groups.isEmpty()) throw new IOException("Incomplete vacancy catalog");
    }

    private static InputStream resource(String name) throws IOException {
        var input = TrackCatalog.class.getResourceAsStream("/catalog/" + name);
        if (input == null) throw new IOException("Missing track catalog: " + name);
        return input;
    }

    private static Api.Failure invalid() {
        return Api.fail(422, "INVALID_TRACK_QUERY", "请检查类别、科类、公告和页码。");
    }

    private static void context(Map<String,Object> row,String ref,String track,String phase,String notice) {
        row.put("optionRef",ref); row.put("track",track); row.put("phase",phase); row.put("noticeId",notice); row.put("year",2026);
    }

    private static String fingerprint(Map<String,Object> row) {
        StringBuilder value = new StringBuilder();
        for (var key : List.of("subject","batch","schoolCode","school","majorCode","major","requirement","note","count","tuition")) {
            var text = Objects.toString(row.get(key),""); value.append(text.length()).append(':').append(text);
        }
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.toString().getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }

    public Map<String,Object> resolve(String ref) {
        var gone = Api.fail(410,"TRACK_OPTION_GONE","这条专项计划的来源或内容已更新，请回到对应批次或公告重新选择。");
        if (ref == null || ref.length() > 320) throw gone;
        if (ref.startsWith("r:")) {
            var row = remainingOptions.get(ref);
            if (row == null) throw gone;
            return row;
        }
        var parts = ref.split(":",-1);
        if (parts.length != 7 || !"p".equals(parts[0]) || !Set.of("art","sport","early").contains(parts[1])
                || !parts[2].matches("[a-f0-9]{64}") || !parts[3].matches("[A-Za-z0-9._-]{1,32}")
                || !parts[4].matches("[a-f0-9]{64}") || !parts[5].matches("[0-9]{1,9}") || !parts[6].matches("[a-f0-9]{64}")) throw gone;
        var args = new ArrayList<Object>(List.of(parts[1],parts[2],parts[3],parts[4],Integer.valueOf(parts[5])));
        // Resolve the sheet first so MySQL can use uk_raw(import_id,sheet_name,source_row) for the exact row.
        String lookup = """
            AND s.sha256=? AND b.parser_version=?
            AND r.sheet_name=(SELECT sh.sheet_name FROM staging_record sh WHERE sh.import_id=b.id
                              AND SHA2(sh.sheet_name,256)=? GROUP BY sh.sheet_name LIMIT 1)
            AND r.source_row=?
            """;
        var rows = firstRows(parts[1],firstScope(parts[1]) + lookup,args);
        if (rows.size()!=1 || !ref.equals(rows.get(0).get("optionRef"))) throw gone;
        return rows.get(0);
    }

    public Map<String,Object> search(String track, String phase, String subject, String bulletin, String term, int page) {
        if (!Set.of("early","art","sport","collection").contains(track) || !Set.of("first","collection").contains(phase)
                || !Set.of("","物理类","历史类").contains(subject) || term.length() > 80 || page < 1 || page > 10000) throw invalid();
        boolean remaining = track.equals("collection") || phase.equals("collection");
        var relevant = notices.stream().filter(n -> switch (track) {
            case "art" -> n.category().equals("艺术类");
            case "sport" -> n.category().equals("体育类");
            case "early" -> n.early();
            default -> true;
        }).toList();
        Notice selected = null;
        if (remaining && !relevant.isEmpty()) {
            selected = bulletin.isEmpty() ? relevant.get(0) :
                    relevant.stream().filter(n -> n.id().equals(bulletin)).findFirst().orElseThrow(TrackCatalog::invalid);
        } else if (!bulletin.isEmpty()) throw invalid();
        var result = new LinkedHashMap<String,Object>();
        result.put("year", 2026);
        result.put("track", track);
        result.put("phase", remaining ? "collection" : "first");
        result.put("notices", relevant);
        result.put("noticeId", selected == null ? "" : selected.id());
        result.put("pageSize", SIZE);
        String query = term.strip();
        if (remaining) {
            var rows = new ArrayList<Map<String,Object>>(SIZE);
            int matched = 0;
            for (Group g : groups) {
                if (selected == null || !selected.id().equals(g.notice()) || !subject.isEmpty() && !g.subject().equals(subject)) continue;
                for (var item : g.items()) {
                    if (!item.get("school").toString().contains(query) && !item.get("major").toString().contains(query)) continue;
                    int index = matched++;
                    if (index < (page-1)*SIZE || index >= page*SIZE) continue;
                    rows.add(item);
                }
            }
            result.put("total", matched);
            result.put("items", rows);
        } else {
            firstRound(track, subject, query, page, result);
        }
        return result;
    }

    private String firstScope(String track) {
        return """
            FROM track_plan_source p JOIN source_record s ON s.sha256=p.source_sha256
            JOIN import_batch b ON b.source_id=s.id AND b.dataset_type=p.dataset_type AND b.parser_version=p.parser_version
            JOIN staging_record r ON r.import_id=b.id AND r.admission_year=p.target_year
            WHERE p.target_year=2026 AND p.track=? AND b.status='PARSED'
            AND r.subject IN ('物理类','历史类') AND r.school_code IS NOT NULL AND r.major_code IS NOT NULL
            AND (COALESCE(r.issue_code,'')='' OR (p.layout='UNIVERSITY_PLAN' AND r.issue_code='INCOMPLETE_FIELDS'))
            """ + switch (track) {
                case "early" -> " AND r.batch_name IN ('普通类本科提前批A段','普通类本科提前批B段','普通类高职(专科)提前批')";
                case "art" -> " AND r.batch_name IN ('艺术类本科批','艺术类本科提前批','艺术类高职(专科)批')";
                case "sport" -> " AND r.batch_name IN ('体育类本科批','体育类高职(专科)批')";
                default -> throw invalid();
            };
    }

    private void firstRound(String track, String subject, String query, int page, Map<String,Object> result) {
        String scope = firstScope(track);
        var args = new ArrayList<Object>();
        args.add(track);
        if (!subject.isEmpty()) { scope += " AND r.subject=?"; args.add(subject); }
        if (!query.isEmpty()) {
            scope += " AND (LOCATE(?,r.school_name)>0 OR LOCATE(?,r.major_name)>0)";
            args.add(query); args.add(query);
        }
        result.put("total", jdbc.queryForObject("SELECT COUNT(*) " + scope, Integer.class, args.toArray()));
        args.add(SIZE); args.add((page-1)*SIZE);
        result.put("items", firstRows(track, scope + " ORDER BY r.batch_name,r.school_code,r.major_code,r.subject,r.id LIMIT ? OFFSET ?",args));
    }

    private List<Map<String,Object>> firstRows(String track,String scope,List<Object> args) {
        String fields = """
               COALESCE(r.raw_json->>'$.planCount',r.raw_json->>'$.\"计划人数\"') AS count,
               COALESCE(r.raw_json->>'$.original.\"专业备注\"',r.raw_json->>'$.\"专业备注\"') AS note,
               COALESCE(r.raw_json->>'$.tuitionText',r.raw_json->>'$.\"学费\"') AS tuition,
               COALESCE(r.raw_json->>'$.requirementText',r.raw_json->>'$.\"选科要求\"') AS requirement
               """;
        var rows = jdbc.queryForList("SELECT r.id,s.sha256 AS sourceHash,b.parser_version AS parserVersion,SHA2(r.sheet_name,256) AS sheetHash,r.source_row AS sourceRow,r.school_name AS school,r.school_code AS schoolCode,r.major_name AS major,r.major_code AS majorCode,r.subject,r.batch_name AS batch," +
                fields + " " + scope, args.toArray());
        for (var row : rows) {
            String ref = String.join(":","p",track,(String)row.remove("sourceHash"),(String)row.remove("parserVersion"),
                    (String)row.remove("sheetHash"),row.remove("sourceRow").toString(),fingerprint(row));
            context(row,ref,track,"first","");
        }
        return rows;
    }
}
