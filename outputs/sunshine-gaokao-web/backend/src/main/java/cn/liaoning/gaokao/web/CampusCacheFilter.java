package cn.liaoning.gaokao.web;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;

/** Content hashes in display-image names make long-lived browser caching safe. */
public class CampusCacheFilter implements Filter {
 public void doFilter(ServletRequest request,ServletResponse response,FilterChain chain)throws IOException,ServletException {
  var r=(HttpServletRequest)request;var out=(HttpServletResponse)response;
  String path=r.getServletPath();
  if((r.getMethod().equals("GET")||r.getMethod().equals("HEAD"))
    &&path.matches("/campus/[a-z0-9-]+-[a-f0-9]{12}-(thumb|card|hero)\\.webp")
    &&r.getServletContext().getResource(path)!=null){
   out.setHeader("Cache-Control","public, max-age=31536000, immutable");
   out.setHeader("X-Content-Type-Options","nosniff");
  }
  chain.doFilter(request,response);
 }
}
