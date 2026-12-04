package cn.liaoning.gaokao;
import cn.liaoning.gaokao.service.*;
import cn.liaoning.gaokao.web.Api;
import org.junit.jupiter.api.Test;
import java.util.*;
import java.net.URI;
import java.awt.image.BufferedImage;
import java.io.*;
import javax.imageio.ImageIO;
import static org.junit.jupiter.api.Assertions.*;
class CurrentReferenceTest {
 private final List<Map<String,Object>> history=List.of(Map.of("year",2024,"rank",11122),Map.of("year",2025,"rank",12959));
 @Test void published2026OverridesOldHistoryWithoutInventingAnExactRank(){
  var p=Map.<String,Object>of("year",2026,"score",601,"rankLow",13625,"rankHigh",13928);
  var r=AdmissionReference.choose(2026,history,p);assertEquals("CURRENT_PLACEMENT",r.kind());assertEquals(13625,r.baseline());assertTrue(r.description().contains("13625–13928"));assertFalse(p.containsKey("rank"));
 }
 @Test void currentPlacementWorksEvenWhenNoHistoryExists(){assertNotNull(AdmissionReference.choose(2026,List.of(),Map.of("year",2026,"score",600,"rankLow",14000,"rankHigh",14300)));}
 @Test void missingOrWrongYearOrInvalidIntervalFallsBackToHistoricalMedian(){
  for(var p:List.of(Map.<String,Object>of("year",2026,"score",600),Map.<String,Object>of("year",2025,"rankLow",1,"rankHigh",2),Map.<String,Object>of("year",2026,"rankLow",200,"rankHigh",100))){var r=AdmissionReference.choose(2026,history,p);assertEquals("HISTORICAL_FALLBACK",r.kind());assertEquals(12040.5,r.baseline());}
  assertNull(AdmissionReference.choose(2026,List.of(Map.of("year",2026,"rank",100),Map.of("year",2022,"rank",200)),null));
 }
 @Test void progressIsOwnedMonotonicAndOnlyCompletesAfterSuccessfulSave(){
  var p=new GenerationProgress();String id=UUID.randomUUID().toString();p.start(id,1);p.update(id,1,4,"AI辅助排序");p.update(id,1,2,"AI分析");assertEquals(4,p.get(id,1).get("completed"));
  assertThrows(Api.Failure.class,()->p.get(id,2));assertThrows(Api.Failure.class,()->p.start(id,1));p.finish(id,1,false);assertEquals("FAILED",p.get(id,1).get("status"));assertNotEquals(100,p.get(id,1).get("percent"));
  String success=UUID.randomUUID().toString();p.start(success,1);p.finish(success,1,true);assertEquals(100,p.get(success,1).get("percent"));
 }
 @Test void photoBackupCannotFetchArbitraryUrls(){
  assertTrue(CampusImages.allowed(URI.create("https://static-data.gaokao.cn/upload/school/1.jpg")));
  for(String s:List.of("http://static-data.gaokao.cn/a","https://localhost/a","https://127.0.0.1/a","https://static-data.gaokao.cn.evil.test/a","https://user:pass@static-data.gaokao.cn/a","https://static-data.gaokao.cn:8443/a"))assertFalse(CampusImages.allowed(URI.create(s)));
 }
 @Test void photosAreResizedAndNonImagesRejected()throws Exception{
  var image=new BufferedImage(1600,1000,BufferedImage.TYPE_INT_RGB);var bytes=new ByteArrayOutputStream();ImageIO.write(image,"png",bytes);
  var result=ImageIO.read(new ByteArrayInputStream(CampusImages.thumbnail(bytes.toByteArray())));assertEquals(800,result.getWidth());assertEquals(500,result.getHeight());
  assertThrows(IOException.class,()->CampusImages.thumbnail("<html>error</html>".getBytes()));
 }
}
