package cn.liaoning.gaokao.web;
import jakarta.servlet.http.HttpServletRequest;
import java.time.*;
import java.util.*;
public final class Api {
 public static Map<String,Object> ok(Object data,HttpServletRequest r){var body=new LinkedHashMap<String,Object>();body.put("data",data);body.put("meta",meta(r));return body;}
 public static Map<String,Object> meta(HttpServletRequest r){return Map.of("requestId",String.valueOf(r.getAttribute("requestId")),"generatedAt",OffsetDateTime.now(ZoneId.of("Asia/Shanghai")).toString());}
 public static Failure fail(int status,String code,String message){return new Failure(status,code,message);}
 public static class Failure extends RuntimeException {public final int status;public final String code;public Failure(int status,String code,String message){super(message);this.status=status;this.code=code;}}
}
