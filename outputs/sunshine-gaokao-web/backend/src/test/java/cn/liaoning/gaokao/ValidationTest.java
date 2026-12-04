package cn.liaoning.gaokao;
import cn.liaoning.gaokao.service.*;
import cn.liaoning.gaokao.web.Api;
import org.junit.jupiter.api.Test;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
class ValidationTest {
 @Test void hashIsSaltedAndVerifiable(){String a=Passwords.hash("a-valid-long-password"),b=Passwords.hash("a-valid-long-password");assertNotEquals(a,b);assertTrue(Passwords.matches("a-valid-long-password",a));assertFalse(Passwords.matches("wrong-password",a));assertFalse(Passwords.matches("whatever","broken"));}
 @Test void invalidCredentialsAreRejected(){assertThrows(Api.Failure.class,()->Users.validate("admin; DROP TABLE users","123"));assertThrows(Api.Failure.class,()->Users.validate("valid_user","short"));assertDoesNotThrow(()->Users.validate("valid_user","long-enough-password"));}
 private Profiles.Input input(Integer score,List<String> seconds){return new Profiles.Input(2025,0,"辽宁考生",score,18300,"本人提供","物理",seconds,"计算机",10000);}
 @Test void cultureScoreBoundaries(){assertDoesNotThrow(()->Profiles.validate(input(0,List.of("化学","生物"))));assertDoesNotThrow(()->Profiles.validate(input(750,List.of("化学","生物"))));assertThrows(Api.Failure.class,()->Profiles.validate(input(751,List.of("化学","生物"))));assertThrows(Api.Failure.class,()->Profiles.validate(input(-1,List.of("化学","生物"))));}
 @Test void incompleteGradesCanRemainDraft(){assertDoesNotThrow(()->Profiles.validate(input(null,List.of("化学","生物"))));}
 @Test void duplicateAndUnknownSubjectsRejected(){assertThrows(Api.Failure.class,()->Profiles.validate(input(586,List.of("化学","化学"))));assertThrows(Api.Failure.class,()->Profiles.validate(input(586,List.of("英语","生物"))));}
 @Test void planNameBounds(){assertThrows(Api.Failure.class,()->Plans.name(" "));assertThrows(Api.Failure.class,()->Plans.name("x".repeat(121)));assertDoesNotThrow(()->Plans.name("我的2025志愿方案"));}
 @Test void contentLockPreventsRemoval(){var old=List.<Map<String,Object>>of(Map.of("id",1L,"lockedContent",true,"lockedPosition",false));assertThrows(Api.Failure.class,()->Plans.enforceLocks(old,List.of()));assertDoesNotThrow(()->Plans.enforceLocks(old,List.of(new Plans.Item(2L,false,false),new Plans.Item(1L,true,false))));}
 @Test void positionLockRequiresExplicitUnlock(){var old=List.<Map<String,Object>>of(Map.of("id",1L,"lockedContent",false,"lockedPosition",true));assertThrows(Api.Failure.class,()->Plans.enforceLocks(old,List.of(new Plans.Item(2L,false,false),new Plans.Item(1L,false,true))));assertDoesNotThrow(()->Plans.enforceLocks(old,List.of(new Plans.Item(2L,false,false),new Plans.Item(1L,false,false))));}
}
