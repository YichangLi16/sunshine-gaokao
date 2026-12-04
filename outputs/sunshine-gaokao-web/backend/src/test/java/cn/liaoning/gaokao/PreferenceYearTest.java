package cn.liaoning.gaokao;
import cn.liaoning.gaokao.service.*;
import cn.liaoning.gaokao.web.Api;
import org.junit.jupiter.api.Test;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
class PreferenceYearTest {
 @Test void subjectWordingPreservesAndOrRequirements(){
  assertTrue(Generator.subjects("首选物理，再选化学", "物理", List.of("化学","生物")));
  assertFalse(Generator.subjects("首选物理，再选化学", "物理", List.of("地理","生物")));
  assertTrue(Generator.subjects("物理,化学或生物", "物理", List.of("地理","生物")));
  assertFalse(Generator.subjects("物理,化学或生物", "历史", List.of("化学","生物")));
  assertTrue(Generator.subjects("首选历史，再选不限", "历史", List.of("地理","思想政治")));
  assertFalse(Generator.subjects("条件未提供", "物理", List.of("化学","生物")));
 }
 @Test void relatedMajorsAreOptInAndExactRanksFirst(){
  assertEquals(0,Preferences.majorMatch("计算机科学与技术",List.of("计算机"),true));
  for(String major:List.of("软件工程","网络空间安全","信息安全")){
   assertEquals(-1,Preferences.majorMatch(major,List.of("计算机"),false));
   assertEquals(-1,Preferences.majorMatch(major,List.of("计算机"),true)); // No preset expansion without AI evidence.
  }
  assertEquals(-1,Preferences.majorMatch("临床医学",List.of("计算机"),true));
 }
 @Test void nearbyRegionsRespectTheSwitchAndCityNames(){
  assertEquals(0,Preferences.regionMatch("北京","北京市",List.of("北京市"),true));
  assertEquals(-1,Preferences.regionMatch("河北","石家庄",List.of("北京"),true));
  assertEquals(-1,Preferences.regionMatch("天津","天津",List.of("北京"),true));
  assertEquals(-1,Preferences.regionMatch("河北","石家庄",List.of("北京"),false));
  assertEquals(-1,Preferences.regionMatch("广东","深圳",List.of("北京"),true));
  assertEquals(0,Preferences.regionMatch("四川","成都",List.of("成都"),false));
 }
 @Test void currentYearProfileCanBeSavedWithoutBorrowingOlderScores(){
  assertDoesNotThrow(()->Profiles.validate(new Profiles.Input(2026,0,"测试",600,null,"本人提供","物理",List.of("化学","生物"),"计算机",null)));
  assertThrows(Api.Failure.class,()->Profiles.validate(new Profiles.Input(1900,0,"测试",600,null,"本人提供","物理",List.of("化学","生物"),"",null)));
 }
}
