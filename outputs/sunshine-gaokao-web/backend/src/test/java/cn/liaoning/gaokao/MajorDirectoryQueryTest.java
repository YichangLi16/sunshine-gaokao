package cn.liaoning.gaokao;

import cn.liaoning.gaokao.service.MajorDirectory.Query;
import cn.liaoning.gaokao.web.Api;
import org.junit.jupiter.api.Test;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

class MajorDirectoryQueryTest {
 @Test void keywordAlternativesAndProvinceSelectionRetainDistinctValues(){
  var q=new Query(List.of(" 软件工程 ","软件工程","信息安全"),"物理类",List.of("化学","生物"),
      List.of("北京","天津","北京"),0,8000,true,2);
  assertEquals(List.of("软件工程","信息安全"),q.terms());
  assertEquals(List.of("北京","天津"),q.provinces());
  assertEquals(0,q.minFee());
 }
 @Test void invalidCombinationsMustNotSilentlyBroadenResults(){
  assertThrows(Api.Failure.class,()->new Query(null,"物理类",List.of("化学","化学"),null,null,null,false,1));
  assertThrows(Api.Failure.class,()->new Query(null,"",List.of("地理","生物"),null,null,null,false,1));
  assertThrows(Api.Failure.class,()->new Query(null,"历史类",List.of("历史","化学"),null,null,null,false,1));
  assertThrows(Api.Failure.class,()->new Query(null,"",null,null,8000,6000,false,1));
  assertThrows(Api.Failure.class,()->new Query(null,"",null,null,null,-1,false,1));
  assertThrows(Api.Failure.class,()->new Query(null,"",null,null,null,null,false,0));
 }
}
