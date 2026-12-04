package cn.liaoning.gaokao;

import cn.liaoning.gaokao.config.PublicSite;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class PublicSiteTest {
 @Test void localDevelopmentOrigins() {
  var local=PublicSite.parse(null,null);
  assertTrue(local.accepts("http://127.0.0.1:8081","http","127.0.0.1",8081));
  assertTrue(local.accepts("http://localhost:5175","http","127.0.0.1",8081));
 }
 @Test void productionUsesOnlyTheConfiguredOriginAndStillAcceptsNativeClients() {
  var publicSite=PublicSite.parse("production","https://Gaokao.Example:443/");
  assertTrue(publicSite.accepts("https://gaokao.example","http","localhost",8081));
  assertTrue(publicSite.accepts(null,"http","localhost",8081));
  assertFalse(publicSite.accepts("http://localhost:5175","http","localhost",5175));
  assertFalse(publicSite.accepts("https://other.example","https","other.example",443));
  assertEquals("https://example.test:8443",PublicSite.parse("production","https://example.test:8443").origin().toString());
 }
 @Test void invalidProductionConfigurationFailsAtStartup() {
  for(String value:new String[]{null,"","http://example.test","https://example.test/path","https://user@example.test","https://example.test?x=2","https://example.test:0"})
   assertThrows(IllegalArgumentException.class,()->PublicSite.parse("production",value));
  assertThrows(IllegalArgumentException.class,()->PublicSite.parse("prod",null));
 }
}
