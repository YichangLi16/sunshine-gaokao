package cn.liaoning.gaokao.web;
import cn.liaoning.gaokao.service.Passwords;
import cn.liaoning.gaokao.config.PublicSite;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.util.*;
public class SecurityFilter implements Filter {
 private final PublicSite site;
 public SecurityFilter(PublicSite site){this.site=site;}
 public void doFilter(ServletRequest request,ServletResponse response,FilterChain chain)throws IOException,ServletException {
  var r=(HttpServletRequest)request;var out=(HttpServletResponse)response;r.setCharacterEncoding("UTF-8");out.setCharacterEncoding("UTF-8");
  String requestId=UUID.randomUUID().toString();r.setAttribute("requestId",requestId);out.setHeader("X-Request-ID",requestId);out.setHeader("Cache-Control","no-store");out.setHeader("X-Content-Type-Options","nosniff");
  if(Set.of("GET","HEAD").contains(r.getMethod())&&Set.of("/api/health","/api/health/live","/api/health/ready").contains(r.getRequestURI())){
   chain.doFilter(r,out);return;
  }
  var session=r.getSession(true);if(session.getAttribute("csrf")==null)session.setAttribute("csrf",Passwords.token());
  if(r.getContentLengthLong()>1048576){reject(out,413,"REQUEST_TOO_LARGE","请求内容过大");return;}
  if(!Set.of("GET","HEAD","OPTIONS").contains(r.getMethod())){
   boolean sameOrigin=site.accepts(r.getHeader("Origin"),r.getScheme(),r.getServerName(),r.getServerPort());
   if(!sameOrigin||!Objects.equals(session.getAttribute("csrf"),r.getHeader("X-CSRF-Token"))){reject(out,403,"CSRF","会话校验失效，请刷新页面后重试");return;}
  }
  chain.doFilter(r,out);
 }
 private void reject(HttpServletResponse out,int status,String code,String message)throws IOException{out.setStatus(status);out.setContentType("application/json;charset=UTF-8");out.getWriter().write("{\"error\":{\"code\":\""+code+"\",\"message\":\""+message+"\"}}");}
}
