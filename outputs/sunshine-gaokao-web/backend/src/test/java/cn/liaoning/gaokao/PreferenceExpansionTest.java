package cn.liaoning.gaokao;

import cn.liaoning.gaokao.service.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class PreferenceExpansionTest {
 private final ObjectMapper json=new ObjectMapper();
 private static Map<String,Object> option(long id,String major,String province,String city) {
  return Map.of("id",id,"major",major,"province",province,"city",city,"school","学校"+id);
 }
 @Test void aiCanResolvePreviouslyUnlistedMedicalAndLawAssociations() throws Exception {
  var proposal=PreferenceExpansion.parse(json,"""
   {"majors":[{"name":"口腔医学","reason":"同属医学方向，共享基础医学课程"},{"name":"知识产权","reason":"与法学共享法律基础课程"}],"regions":[]}
   ""","test",true,false);
  var resolved=proposal.resolve(List.of(option(1,"口腔医学（五年制）","广东","广州"),option(2,"知识产权","浙江","杭州"),option(3,"护理学","广东","广州")));
  assertEquals(Set.of(1L,2L),resolved.majorIds().keySet());
  assertEquals(1,Preferences.majorMatch(1,"口腔医学（五年制）",List.of("临床医学"),true,resolved));
  assertEquals(-1,Preferences.majorMatch(1,"口腔医学（五年制）",List.of("临床医学"),false,resolved));
  assertEquals(0,Preferences.majorMatch(1,"口腔医学（五年制）",List.of("口腔医学"),true,resolved));
 }
 @Test void nearbyCityCannotExpandToItsWholeProvinceOrInventSchools() throws Exception {
  var proposal=PreferenceExpansion.parse(json,"""
   {"majors":[{"name":"不存在的专业","reason":"不可采用"}],"regions":[{"province":"河北省","city":"廊坊市","reason":"北京周边"},{"province":"河北","city":"虚构城市","reason":"不可采用"}]}
   ""","test",true,true);
  var resolved=proposal.resolve(List.of(option(1,"软件工程","河北","廊坊"),option(2,"软件工程","河北","石家庄")));
  assertEquals(Set.of(1L),resolved.regionIds().keySet()); assertTrue(resolved.majorIds().isEmpty());
  assertEquals(2,resolved.summary().get("unmappedCount"));
  assertEquals(-1,Preferences.regionMatch(2,"河北","石家庄",List.of("北京"),true,resolved));
  assertEquals(-1,Preferences.regionMatch(1,"河北","廊坊",List.of("北京"),false,resolved));
 }
 @Test void disabledDirectionsCannotBeEnabledByModelOutput() throws Exception {
  var proposal=PreferenceExpansion.parse(json,"""
   {"majors":[{"name":"口腔医学","reason":"相关"}],"regions":[{"province":"河北","city":"廊坊","reason":"附近"}]}
   ""","test",false,false);
  assertTrue(proposal.majors().isEmpty());assertTrue(proposal.regions().isEmpty());
 }
 @Test void municipalitiesAreGroupedAndOriginalPreferencesAreNotPresentedAsNew() {
  var proposal=new PreferenceExpansion.Proposal("APPLIED","fixture","test",List.of(new PreferenceExpansion.Major("计算机科学与技术","已包含")),
   List.of(new PreferenceExpansion.Region("天津","天津","附近"),new PreferenceExpansion.Region("北京","北京","已包含"),new PreferenceExpansion.Region("天津","虚构城市","无效")));
  var resolved=proposal.resolve(List.of(option(1,"软件工程","天津","南开区"),option(2,"软件工程","天津","西青区"),option(3,"计算机科学与技术","北京","海淀区")),List.of("计算机"),List.of("北京"));
  assertEquals(Set.of(1L,2L),resolved.regionIds().keySet());assertTrue(resolved.majorIds().isEmpty());
  assertEquals(1,((List<?>)resolved.summary().get("regions")).size());
 }
 @Test void malformedAndUnboundedModelResultsAreRejected() {
  for(String input:List.of("", "not json", "[]", "{\"majors\":[],\"regions\":null}",
   "{\"majors\":[{\"name\":\"软件工程\"}],\"regions\":[]}",
   "{\"majors\":[{\"name\":\"软件工程\",\"reason\":\"a\"},{\"name\":\"软件工程（中外合作）\",\"reason\":\"b\"}],\"regions\":[]}")) {
   assertThrows(Exception.class,()->PreferenceExpansion.parse(json,input,"test",true,true));
  }
  String many="{\"majors\":["+String.join(",",Collections.nCopies(17,"{\"name\":\"软件工程\",\"reason\":\"a\"}"))+"],\"regions\":[]}";
  assertThrows(Exception.class,()->PreferenceExpansion.parse(json,many,"test",true,true));
 }
 @Test void emptyPreferencesDoNotNeedNetwork() {
  assertEquals("NOT_REQUESTED",new HybridRanker(json).expand("","",true,true,List.of()).status());
 }
}
