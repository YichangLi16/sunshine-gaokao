package cn.liaoning.gaokao.service;
import cn.liaoning.gaokao.mapper.Store;
import cn.liaoning.gaokao.web.Api;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.InitializingBean;
import jakarta.servlet.http.*;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
@Service public class Users implements InitializingBean {
 private final Store db;private final Map<String,Attempt> attempts=new ConcurrentHashMap<>();private final String dummy=Passwords.hash("temporary-placeholder-credential");
 private record Attempt(long start,int count){}
 public Users(Store db){this.db=db;}
 public void afterPropertiesSet(){String name=System.getenv("GK_ADMIN_NAME"),password=System.getenv("GK_ADMIN_PASSWORD");if(name!=null&&password!=null&&db.userByName(name)==null){if(password.length()<16)throw new IllegalStateException("Administrator credential too short");db.insertUser(new HashMap<>(Map.of("username",name,"hash",Passwords.hash(password),"role","ADMIN")));}}
 public Map<String,Object> require(HttpServletRequest r){Object id=r.getSession().getAttribute("uid");Map<String,Object> user=id instanceof Number n?db.user(n.longValue()):null;if(user==null||!"ACTIVE".equals(user.get("status")))throw Api.fail(401,"UNAUTHENTICATED","请先登录");return user;}
 public long id(HttpServletRequest r){return ((Number)require(r).get("id")).longValue();}
 public void admin(HttpServletRequest r){if(!"ADMIN".equals(require(r).get("role")))throw Api.fail(403,"FORBIDDEN","需要资料管理员权限");}
 public Map<String,Object> session(HttpServletRequest r){var result=new HashMap<String,Object>();result.put("csrfToken",r.getSession().getAttribute("csrf"));try{result.put("user",require(r));}catch(Api.Failure e){result.put("user",null);}return result;}
 public Map<String,Object> register(String name,String password,HttpServletRequest r){validate(name,password);var row=new HashMap<String,Object>();row.put("username",name);row.put("hash",Passwords.hash(password));row.put("role","STUDENT");db.insertUser(row);loginSession(((Number)row.get("id")).longValue(),r);db.audit(id(r),"REGISTER","USER",String.valueOf(row.get("id")),rid(r));return session(r);}
 public Map<String,Object> login(String name,String password,HttpServletRequest r){if(name==null||password==null||name.length()>32||password.length()>128)throw Api.fail(422,"INVALID_CREDENTIAL","请检查账号和密码格式");String key=r.getRemoteAddr()+":"+name;long now=System.currentTimeMillis();Attempt a=attempts.compute(key,(k,v)->v==null||now-v.start>600000?new Attempt(now,1):new Attempt(v.start,v.count+1));if(a.count>10)throw Api.fail(429,"LOGIN_LIMIT","尝试过于频繁，请稍后再试");if(attempts.size()>10000)attempts.entrySet().removeIf(e->now-e.getValue().start>600000);var user=db.userByName(name);boolean valid=Passwords.matches(password,user==null?dummy:String.valueOf(user.get("passwordHash")));if(!valid||user==null||!"ACTIVE".equals(user.get("status")))throw Api.fail(401,"LOGIN_FAILED","账号或密码不正确");attempts.remove(key);loginSession(((Number)user.get("id")).longValue(),r);db.audit(id(r),"LOGIN","USER",String.valueOf(user.get("id")),rid(r));return session(r);}
 private void loginSession(long id,HttpServletRequest r){r.changeSessionId();r.getSession().setAttribute("uid",id);r.getSession().setAttribute("csrf",Passwords.token());}
 public static void validate(String name,String password){if(name==null||!name.matches("[A-Za-z0-9_]{3,32}")||password==null||password.length()<12||password.length()>128)throw Api.fail(422,"INVALID_CREDENTIAL","账号需为3–32位字母、数字或下划线，密码需为12–128位");}
 public static String rid(HttpServletRequest r){return String.valueOf(r.getAttribute("requestId"));}
}
