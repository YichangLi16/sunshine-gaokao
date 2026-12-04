package cn.liaoning.gaokao;
import cn.liaoning.gaokao.service.HybridRanker;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
class HybridRankerTest {
 @Test void modelMayOnlyPermuteEligibleIds()throws Exception{
  var json=new ObjectMapper();var ids=List.of(1L,2L,3L);
  assertEquals(List.of(3L,1L,2L),HybridRanker.validateOrder(json,"{\"order\":[3,1,2]}",ids));
  for(String bad:List.of("{\"order\":[1,2,99]}","{\"order\":[1,1,3]}","{\"order\":[1,2]}","{\"order\":[1,2,3.0]}","not json"))assertThrows(Exception.class,()->HybridRanker.validateOrder(json,bad,ids));
 }
}
