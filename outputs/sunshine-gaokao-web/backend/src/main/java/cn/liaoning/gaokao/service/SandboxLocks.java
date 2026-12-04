package cn.liaoning.gaokao.service;

import cn.liaoning.gaokao.web.Api;
import java.util.*;

/** Retain locked choices only when they still pass all eligibility and preference limits. */
final class SandboxLocks {
 private SandboxLocks(){}
 private static long id(Map<String,Object> row){return ((Number)row.get("id")).longValue();}
 private static boolean flag(Object v){return Boolean.TRUE.equals(v)||(v instanceof Number n&&n.intValue()!=0);}
 static List<Map<String,Object>> preserve(List<Map<String,Object>> source,List<Map<String,Object>> chosen,
                                           Map<String,List<Map<String,Object>>> pools){
  var locks=new LinkedHashMap<Long,Integer>();
  for(int i=0;i<source.size();i++){
   var row=source.get(i);if(flag(row.get("lockedContent"))||flag(row.get("lockedPosition")))locks.put(id(row),i);
  }
  if(locks.isEmpty())return chosen;
  var candidates=new HashMap<Long,Map<String,Object>>();var order=new HashMap<Long,Integer>();
  for(var group:List.of("冲","稳","保"))for(var row:pools.get(group)){order.put(id(row),order.size());candidates.put(id(row),row);}
  var selected=new LinkedHashMap<Long,Map<String,Object>>();for(var row:chosen)selected.put(id(row),row);
  var pinned=new HashMap<Integer,Map<String,Object>>();
  for(var entry:locks.entrySet()){
   long key=entry.getKey();int index=entry.getValue();var old=source.get(index);var row=candidates.get(key);
   if(row==null)throw Api.fail(422,"SANDBOX_LOCK_CONFLICT","第 "+(index+1)+" 项「"+old.get("school")+" · "+old.get("major")+"」已锁定，与此次试算条件不兼容。请调整试算条件，或在原方案解锁并保存。");
   boolean fixed=flag(old.get("lockedPosition"));
   if(fixed&&index>=chosen.size())throw Api.fail(422,"SANDBOX_LOCK_CONFLICT","本次只有 "+chosen.size()+" 个候选位置，不能保留锁定的第 "+(index+1)+" 项。");
   if(!selected.containsKey(key)){
    var unlocked=selected.values().stream().filter(c->!locks.containsKey(id(c))).toList();
    var remove=unlocked.stream().filter(c->Objects.equals(row.get("level"),c.get("level"))).reduce((a,b)->b)
      .or(()->unlocked.stream().reduce((a,b)->b)).orElseThrow(()->Api.fail(422,"SANDBOX_LOCK_CONFLICT","本次候选位置无法容纳所有锁定志愿。"));
    selected.remove(id(remove));selected.put(key,row);
   }
   row.put("lockedContent",true);row.put("lockedPosition",fixed);if(fixed)pinned.put(index,row);
  }
  var movable=selected.values().stream().filter(c->!flag(c.get("lockedPosition"))).sorted(Comparator.comparingInt(c->order.get(id(c)))).iterator();
  var result=new ArrayList<Map<String,Object>>();for(int i=0;i<selected.size();i++)result.add(pinned.containsKey(i)?pinned.get(i):movable.next());
  return result;
 }
}
