package cn.liaoning.gaokao.service;

import cn.liaoning.gaokao.service.TrackScores.Band;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class TrackScoresTest {
 private final List<Band> table=List.of(Band.parse("748-750",2,2),Band.parse("747",0,2),
     Band.parse("746",1,3),Band.parse("742",4,7),Band.parse("150",1,8));

 @Test void tiedScoresAndSingleCandidateUseInclusiveOneBasedRanks(){
  assertTrue(TrackScores.valid(table,5,8));
  var ties=TrackScores.evaluate(table,742);
  assertEquals("MATCH",ties.get("status"));
  assertEquals(4,ties.get("rankLow"));assertEquals(7,ties.get("rankHigh"));
  var single=TrackScores.evaluate(table,150);
  assertEquals(8,single.get("rankLow"));assertEquals(8,single.get("rankHigh"));
 }
 @Test void topBandDoesNotInventAPerScoreCount(){
  for(int score:List.of(748,749,750)){
   var r=TrackScores.evaluate(table,score);
   assertEquals("GROUPED",r.get("status"));assertEquals(748,r.get("bandLow"));assertEquals(750,r.get("bandHigh"));
   assertEquals(1,r.get("rankLow"));assertEquals(2,r.get("rankHigh"));
  }
 }
 @Test void omittedZeroAndOutOfCoverageReceiveNoSyntheticRank(){
  for(int score:List.of(743,747)){
   var r=TrackScores.evaluate(table,score);
   assertEquals("NO_SAME_SCORE",r.get("status"));assertFalse(r.containsKey("rankLow"));
  }
  assertEquals("OUTSIDE_RANGE",TrackScores.evaluate(table,149).get("status"));
  assertEquals("OUTSIDE_RANGE",TrackScores.evaluate(List.of(new Band(500,500,1,1)),501).get("status"));
 }
 @Test void partialDuplicateOrInconsistentRowsDoNotYieldRanks(){
  assertFalse(TrackScores.valid(table,6,8));
  assertFalse(TrackScores.valid(table,5,10));
  assertFalse(TrackScores.valid(List.of(new Band(748,750,1,1),new Band(748,748,1,2)),2,2));
  assertFalse(TrackScores.valid(List.of(new Band(500,500,2,1)),1,1));
  assertFalse(TrackScores.valid(List.of(new Band(500,500,-1,-1)),1,-1));
  assertFalse(TrackScores.valid(List.of(),0,0));
 }
}
