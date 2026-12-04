package cn.liaoning.gaokao.android

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cn.liaoning.gaokao.android.data.*
import com.google.gson.JsonObject
import kotlinx.coroutines.CancellationException

@Composable
internal fun PlanHistoryDialog(
    planId:String, versions:suspend (String,Int)->JsonObject,
    snapshot:suspend (String,Int)->JsonObject, export:(Int)->Unit, close:()->Unit
) {
    var page by rememberSaveable(planId){mutableIntStateOf(1)}
    var selected by rememberSaveable(planId){mutableStateOf<Int?>(null)}
    var attempt by remember{mutableIntStateOf(0)}
    var payload by remember(planId,page,selected,attempt){mutableStateOf<JsonObject?>(null)}
    var error by remember(planId,page,selected,attempt){mutableStateOf<String?>(null)}
    LaunchedEffect(planId,page,selected,attempt){
        try{payload=selected?.let{snapshot(planId,it)}?:versions(planId,page)}
        catch(cancel:CancellationException){throw cancel}
        catch(failure:Exception){error=if(failure is ApiFailure)failure.message else "未能读取保存版本，请检查网络后重试。"}
    }
    AlertDialog(onDismissRequest=close,title={Text(selected?.let{"第 ${it} 版快照"}?:"历史版本")},text={
        Column(verticalArrangement=Arrangement.spacedBy(8.dp)){
            Note("这里查看的是已保存内容，关闭后可继续当前编辑。")
            val result=payload
            when{
                error!=null->{Text(error.orEmpty());TextButton(onClick={attempt++}){Text("重试")}}
                result==null->LinearProgressIndicator(modifier=Modifier.fillMaxWidth())
                selected==null->{
                    val entries=result.rows("items")
                    if(entries.isEmpty())Text("暂无已保存版本")
                    LazyColumn(Modifier.heightIn(max=300.dp)){
                        items(entries,key={it.num("version")}){entry->
                            TextButton(onClick={selected=entry.num("version")},modifier=Modifier.fillMaxWidth()){
                                Column(Modifier.fillMaxWidth()){
                                    Text("第 ${entry.num("version")} 版 · ${entry.text("name")}")
                                    Note("${entry.num("itemCount")} 项 · ${entry.text("savedAt").take(19).replace('T',' ')}")
                                }
                            }
                        }
                    }
                    if(result.num("total")>result.num("size")||page>1)Row{
                        TextButton(onClick={page--},enabled=page>1){Text("上一页")}
                        TextButton(onClick={page++},enabled=page*result.num("size")<result.num("total")){Text("下一页")}
                    }
                }
                else->{
                    val saved=result.obj("plan")
                    if(saved!=null){
                        Text(saved.text("name"),fontWeight=FontWeight.SemiBold)
                        val entries=saved.rows("items")
                        Note("${saved.num("year")} 年 · ${saved.obj("context")?.text("subject").orEmpty()} · ${entries.size} 项")
                        if(entries.isEmpty())Text("此版尚未添加志愿")
                        LazyColumn(Modifier.heightIn(max=260.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
                            itemsIndexed(entries){index,entry->
                                Column{Text("${index+1}. ${entry.text("school")}");Note(listOf(entry.text("major"),entry.text("riskLevel")).filter{it.isNotBlank()}.joinToString(" · "))}
                            }
                        }
                        Note("个人志愿草案，未提交官方系统。")
                    }
                }
            }
        }
    },confirmButton={TextButton(onClick=close){Text("关闭")}},dismissButton={
        if(selected!=null)Row{
            TextButton(onClick={selected=null}){Text("返回版本")}
            TextButton(onClick={selected?.let(export)},enabled=payload?.obj("plan")!=null){Text("导出此版")}
        }
    })
}
