package cn.liaoning.gaokao.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;

/** AI suggests names, while Java resolves them to actual eligible admissions options. */
public final class PreferenceExpansion {
 private PreferenceExpansion() {}
 public record Major(String name, String reason) {}
 public record Region(String province, String city, String reason) {}
 public record Resolved(Map<Long,String> majorIds, Map<Long,String> regionIds, Map<String,Object> summary) {}
 public record Proposal(String status, String reason, String model, List<Major> majors, List<Region> regions) {
  public Resolved resolve(List<Map<String,Object>> candidates) {
   return resolve(candidates,List.of(),List.of());
  }
  public Resolved resolve(List<Map<String,Object>> candidates,List<String> originalMajors,List<String> originalRegions) {
   var majorIds = new LinkedHashMap<Long,String>();
   var regionIds = new LinkedHashMap<Long,String>();
   var matchedMajors = new ArrayList<Map<String,Object>>();
   var matchedRegions = new ArrayList<Map<String,Object>>();
   int unmapped = 0;
   for (var major : majors) {
    var rows = candidates.stream().filter(c -> canonicalMajor(text(c.get("major"))).equals(canonicalMajor(major.name())))
      .filter(c -> originalMajors.isEmpty() || Preferences.majorMatch(text(c.get("major")),originalMajors,false)!=0).toList();
    if (rows.isEmpty()) { unmapped++; continue; }
    for (var row : rows) majorIds.put(((Number)row.get("id")).longValue(), major.reason());
    matchedMajors.add(Map.of("name",major.name(),"reason",major.reason(),"optionCount",rows.size()));
   }
   for (var region : regions) {
    var rows = candidates.stream().filter(c -> normalizeRegion(text(c.get("province"))).equals(normalizeRegion(region.province()))
      && locationCity(text(c.get("province")),text(c.get("city"))).equals(normalizeRegion(region.city())))
      .filter(c -> originalRegions.isEmpty() || Preferences.regionMatch(text(c.get("province")),text(c.get("city")),originalRegions,false)!=0).toList();
    if (rows.isEmpty()) { unmapped++; continue; }
    for (var row : rows) regionIds.put(((Number)row.get("id")).longValue(), region.reason());
    var schools = rows.stream().map(c -> text(c.get("school"))).distinct().sorted().toList();
    matchedRegions.add(Map.of("province",region.province(),"city",region.city(),"reason",region.reason(),
      "schoolCount",schools.size(),"schools",schools.stream().limit(4).toList()));
   }
   var summary = new LinkedHashMap<String,Object>();
   summary.put("status",status); summary.put("reason",reason); summary.put("model",model);
   if ("APPLIED".equals(status)) summary.put("provider","DeepSeek");
   summary.put("majors",matchedMajors); summary.put("regions",matchedRegions); summary.put("unmappedCount",unmapped);
   summary.put("scope","关联理由由 AI 分析；以下方向已对应当年计划中符合选科、预算的招生选项，最终入选还需同时满足其他偏好和历史位次条件。");
   return new Resolved(Map.copyOf(majorIds),Map.copyOf(regionIds),Collections.unmodifiableMap(summary));
  }
 }
 public static Proposal unavailable(String status, String reason) {
  return new Proposal(status,reason,"",List.of(),List.of());
 }
 public static Proposal parse(ObjectMapper json, String content, String model, boolean majorsEnabled, boolean regionsEnabled) throws Exception {
  if (content == null || content.isBlank() || content.length() > 24000) throw new IllegalArgumentException("Invalid expansion");
  var root = json.readTree(content);
  if (!root.isObject()) throw new IllegalArgumentException("Expected object");
  var majorArray = array(root,"majors",16); var regionArray = array(root,"regions",12);
  var majors = new ArrayList<Major>(); var regions = new ArrayList<Region>(); var seen = new HashSet<String>();
  if (majorsEnabled) for (var item : majorArray) {
   String name = field(item,"name",70), reason = field(item,"reason",180), normalized = canonicalMajor(name);
   if (normalized.length() < 2 || !seen.add(normalized)) throw new IllegalArgumentException("Invalid major");
   majors.add(new Major(name,reason));
  }
  seen.clear();
  if (regionsEnabled) for (var item : regionArray) {
   String province = field(item,"province",30), city = field(item,"city",40), reason = field(item,"reason",180);
   if (!seen.add(normalizeRegion(province)+"/"+normalizeRegion(city))) throw new IllegalArgumentException("Duplicate region");
   regions.add(new Region(province,city,reason));
  }
  return new Proposal("APPLIED","已由 DeepSeek 分析关联方向，优先保留原始偏好",model,List.copyOf(majors),List.copyOf(regions));
 }
 private static JsonNode array(JsonNode root, String name, int limit) {
  var value = root.path(name);
  if (!value.isArray() || value.size() > limit) throw new IllegalArgumentException("Invalid " + name);
  return value;
 }
 private static String field(JsonNode node, String name, int limit) {
  var value = node.path(name);
  if (!value.isTextual() || value.asText().isBlank() || value.asText().length() > limit) throw new IllegalArgumentException("Invalid " + name);
  return value.asText().trim();
 }
 public static String canonicalMajor(String value) { return value.replaceAll("[（(].*$", "").replaceAll("\\s+", "").trim(); }
 public static String normalizeRegion(String value) { return value.trim().replaceAll("(特别行政区|壮族自治区|回族自治区|维吾尔自治区|自治区|省|市)$", ""); }
 /** Municipalities store district names in option_context.city; present their city as one choice. */
 public static String locationCity(String province,String city) {
  String p=normalizeRegion(province);
  return Set.of("北京","天津","上海","重庆").contains(p)?p:normalizeRegion(city);
 }
 private static String text(Object value) { return value == null ? "" : String.valueOf(value); }
}
