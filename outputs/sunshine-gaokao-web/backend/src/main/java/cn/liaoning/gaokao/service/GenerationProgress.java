package cn.liaoning.gaokao.service;

import cn.liaoning.gaokao.web.Api;
import org.springframework.stereotype.Service;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/** Six actual completed stages; percentages do not estimate the remaining time. */
@Service public class GenerationProgress {
 private record Entry(long owner,int completed,String stage,String status,long started,long updated){}
 private final Map<String,Entry> entries=new ConcurrentHashMap<>();
 private static final long TTL=10*60*1000L;
 public void start(String id,long owner){
  if(id==null||!id.matches("[a-fA-F0-9-]{36}"))throw Api.fail(422,"INVALID_PROGRESS_ID","生成任务编号不正确");
  long now=System.currentTimeMillis();entries.entrySet().removeIf(e->now-e.getValue().updated>TTL);
  if(entries.size()>=1000)throw Api.fail(429,"GENERATION_BUSY","生成任务较多，请稍后重试");
  if(entries.putIfAbsent(id,new Entry(owner,0,"校验报考档案","RUNNING",now,now))!=null)throw Api.fail(409,"GENERATION_EXISTS","该生成任务已经提交，请勿重复提交");
 }
 public void update(String id,long owner,int completed,String stage){
  entries.computeIfPresent(id,(k,e)->e.owner==owner&&e.status.equals("RUNNING")?new Entry(owner,Math.max(e.completed,Math.min(5,completed)),stage,e.status,e.started,System.currentTimeMillis()):e);
 }
 public void finish(String id,long owner,boolean success){
  entries.computeIfPresent(id,(k,e)->e.owner==owner?new Entry(owner,success?6:e.completed,success?"方案已保存":"生成未完成",success?"COMPLETED":"FAILED",e.started,System.currentTimeMillis()):e);
 }
 public Map<String,Object> get(String id,long owner){
  var e=entries.get(id);long now=System.currentTimeMillis();
  if(e==null||e.owner!=owner||now-e.updated>TTL)throw Api.fail(404,"GENERATION_NOT_FOUND","生成任务不存在或已结束较长时间");
  return Map.of("completed",e.completed,"total",6,"percent",e.completed*100/6,"stage",e.stage,"status",e.status,"elapsedSeconds",Math.max(0,(now-e.started)/1000));
 }
}
