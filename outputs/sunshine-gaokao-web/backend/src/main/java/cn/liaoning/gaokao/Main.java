package cn.liaoning.gaokao;
import cn.liaoning.gaokao.config.*;
import cn.liaoning.gaokao.service.*;
import cn.liaoning.gaokao.web.SecurityFilter;
import cn.liaoning.gaokao.web.CampusCacheFilter;
import org.apache.catalina.startup.Tomcat;
import org.apache.catalina.servlets.DefaultServlet;
import org.apache.tomcat.util.http.Rfc6265CookieProcessor;
import org.apache.tomcat.util.descriptor.web.*;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.DispatcherServlet;
import java.nio.file.*;
public class Main {
 public static void main(String[] args)throws Exception {
  if(args.length==1&&args[0].equals("--repair-empty")){EmptyMigrationRepair.run();return;}
  if(args.length==2&&args[0].equals("--import")){try(var app=new AnnotationConfigApplicationContext(DataConfig.class)){app.getBean(Importer.class).run(Path.of(args[1]));}return;}
  if(args.length==1&&args[0].equals("--prepare-reference")){try(var app=new AnnotationConfigApplicationContext(DataConfig.class)){System.out.println(app.getBean(ReferenceCatalog.class).prepare());}return;}
  if(args.length==1&&args[0].equals("--confirm-plan-source")){try(var app=new AnnotationConfigApplicationContext(DataConfig.class)){System.out.println(app.getBean(ReferenceCatalog.class).confirmSourceByOwner());}return;}
  if(args.length==1&&args[0].equals("--prepare-years")){try(var app=new AnnotationConfigApplicationContext(DataConfig.class)){System.out.println(app.getBean(YearCatalog.class).prepare());}return;}
  if(args.length==1&&args[0].equals("--prepare-planning")){try(var app=new AnnotationConfigApplicationContext(DataConfig.class)){System.out.println(app.getBean(PlanningData.class).prepare());}return;}
  if(args.length==1&&args[0].equals("--rank-replay")){try(var app=new AnnotationConfigApplicationContext(DataConfig.class)){
   Path report=Path.of("docs/rank-replay-2025.json");
   RankReplay.write(app.getBean(PlanningData.class).jdbc(),app.getBean(com.fasterxml.jackson.databind.ObjectMapper.class),report);
   System.out.println(report.toAbsolutePath());
  }return;}
  var site=PublicSite.fromEnvironment();
  Path runtime=Path.of(".local/runtime").toAbsolutePath();Files.createDirectories(runtime);
  Path frontend=Path.of(System.getenv().getOrDefault("GK_FRONTEND","frontend/dist")).toAbsolutePath();
  if(site.origin()!=null&&!Files.isRegularFile(frontend.resolve("index.html")))throw new IllegalStateException("Missing built frontend index.html");
  Files.createDirectories(frontend);
  Tomcat t=new Tomcat();t.setBaseDir(runtime.toString());t.setPort(Integer.parseInt(System.getenv().getOrDefault("GK_PORT","8081")));t.getConnector().setProperty("address","127.0.0.1");t.getConnector().setURIEncoding("UTF-8");
  var context=t.addContext("",frontend.toString());context.setParentClassLoader(Main.class.getClassLoader());context.setUseHttpOnly(true);context.setSessionTimeout(30);
  if(site.origin()!=null){
   ((org.apache.catalina.core.StandardContext)context).setFailCtxIfServletStartFails(true);
   var connector=t.getConnector();connector.setScheme("https");connector.setSecure(true);
   connector.setProxyName(site.origin().getHost());connector.setProxyPort(site.origin().getPort()<0?443:site.origin().getPort());
  }
  context.addMimeMapping("html","text/html");context.addMimeMapping("js","text/javascript");context.addMimeMapping("css","text/css");context.addMimeMapping("json","application/json");context.addMimeMapping("svg","image/svg+xml");context.addMimeMapping("jpg","image/jpeg");context.addMimeMapping("png","image/png");context.addMimeMapping("ttf","font/ttf");
  Rfc6265CookieProcessor cookies=new Rfc6265CookieProcessor();cookies.setSameSiteCookies("Lax");context.setCookieProcessor(cookies);context.setSessionCookieName("GKSESSION");
  var app=new AnnotationConfigWebApplicationContext();app.register(WebConfig.class);
  var dispatcher=Tomcat.addServlet(context,"api",new DispatcherServlet(app));dispatcher.setLoadOnStartup(1);context.addServletMappingDecoded("/api/*","api");
  var defaults=Tomcat.addServlet(context,"static",new DefaultServlet());defaults.addInitParameter("listings","false");context.addServletMappingDecoded("/","static");context.addWelcomeFile("index.html");
  context.addMimeMapping("webp","image/webp");
  FilterDef mediaFilter=new FilterDef();mediaFilter.setFilterName("campus-cache");mediaFilter.setFilter(new CampusCacheFilter());context.addFilterDef(mediaFilter);FilterMap mediaMapping=new FilterMap();mediaMapping.setFilterName("campus-cache");mediaMapping.addURLPattern("/campus/*");context.addFilterMap(mediaMapping);
  FilterDef filter=new FilterDef();filter.setFilterName("security");filter.setFilter(new SecurityFilter(site));context.addFilterDef(filter);FilterMap mapping=new FilterMap();mapping.setFilterName("security");mapping.addURLPattern("/api/*");context.addFilterMap(mapping);
  try{
   t.start();
   if(!context.getState().isAvailable())throw new IllegalStateException("Web application failed to initialize");
  }catch(Exception failure){
   try{t.stop();t.destroy();}catch(Exception cleanup){failure.addSuppressed(cleanup);}
   throw failure;
  }
  Runtime.getRuntime().addShutdownHook(new Thread(()->{
   try{t.stop();t.destroy();}catch(Exception e){System.err.println("Tomcat shutdown failed: "+e.getClass().getSimpleName());}
  },"gaokao-shutdown"));
  System.out.println("Liaoning Gaokao Web: http://127.0.0.1:"+t.getConnector().getLocalPort());
  t.getServer().await();
 }
}
