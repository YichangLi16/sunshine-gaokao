package cn.liaoning.gaokao;
import cn.liaoning.gaokao.service.*;
import cn.liaoning.gaokao.web.Api;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class GeographyTest {
 private final Geography geo=new Geography(new ObjectMapper());
 @Test void beijingOrdersActualCityCentersInsteadOfProvinceNames() {
  var target=geo.targets(List.of("北京"));
  double local=geo.distance("北京","海淀区",target).km();
  double langfang=geo.distance("河北省","廊坊市",target).km();
  double tianjin=geo.distance("天津","南开区",target).km();
  double jinan=geo.distance("山东","济南",target).km();
  double guangzhou=geo.distance("广东","广州",target).km();
  assertEquals(0,local);assertTrue(langfang<tianjin&&tianjin<jinan&&jinan<guangzhou);
  assertTrue(tianjin>100&&tianjin<140);assertTrue(guangzhou>1700&&guangzhou<2100);
 }
 @Test void provincePreferencesAndMultipleCitiesKeepTheirMeaning() {
  assertEquals(0,geo.distance("辽宁","大连",geo.targets(List.of("辽宁省"))).km());
  assertEquals(0,geo.distance("广东","广州",geo.targets(List.of("北京","广州"))).km());
  assertEquals("province",geo.targets(List.of("吉林")).get(0).level());
  assertEquals("city",geo.targets(List.of("吉林市")).get(0).level());
 }
 @Test void unknownLocationsNeverGetInventedDistances() {
  assertNull(geo.distance("河北","未知城市",geo.targets(List.of("北京"))).km());
  assertEquals("UNKNOWN_REGION",assertThrows(Api.Failure.class,()->geo.targets(List.of("虚构城市"))).code);
 }
 @Test void geometryIsStableForCoincidentAndOppositePoints() {
  assertEquals(0,Geography.kilometers(40,116,40,116));
  assertTrue(Double.isFinite(Geography.kilometers(0,0,0,180)));
 }
 @Test void fillCanUseMoreConservativeOptionsWithoutRaisingReachThreshold() {
  assertEquals("保",Generator.fullBand(.1));assertEquals("稳",Generator.fullBand(1));
  assertEquals("冲",Generator.fullBand(1.25));assertNull(Generator.fullBand(1.251));
  assertNull(Generator.fullBand(0));assertNull(Generator.fullBand(Double.NaN));
 }
}
