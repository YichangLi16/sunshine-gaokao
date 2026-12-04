package cn.liaoning.gaokao.android

import androidx.activity.compose.BackHandler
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
import kotlinx.coroutines.launch

@Composable
internal fun CoverageScreen(
    source:JsonObject,
    preview:suspend (String,JsonObject)->JsonObject,
    save:suspend (String,String,String)->JsonObject,
    close:()->Unit
) {
    val id=source.text("id")
    val version=source.num("version")
    val total=source.rows("items").size
    var desired by rememberSaveable(id,version){mutableStateOf("")}
    var mode by rememberSaveable(id,version){mutableStateOf("原有偏好")}
    var extra by rememberSaveable(id,version){mutableStateOf("")}
    val dimension=when(mode){"补充地区"->"REGION";"补充专业"->"MAJOR";else->""}
    val terms=preferenceTerms(extra)
    var name by rememberSaveable(id,version){mutableStateOf(source.text("name").take(114)+" · 补保")}
    var report by remember(id,version){mutableStateOf<JsonObject?>(null)}
    var error by remember{mutableStateOf("")}
    var busy by remember{mutableStateOf("")}
    var stale by remember{mutableStateOf(false)}
    val scope=rememberCoroutineScope()
    val valid=desired.isBlank() || desired.toIntOrNull() in 1..total
    val saving=busy=="保存中"
    val query:suspend ()->Unit={
        busy="正在核对可选专业";error="";report=null
        try{
            val body=json("version" to version)
            desired.toIntOrNull()?.let{body.addProperty("targetSafe",it)}
            if(dimension.isNotEmpty())body.add("adjustment",json("dimension" to dimension,"terms" to terms))
            report=preview(id,body)
        }catch(e:CancellationException){throw e}
        catch(e:Exception){
            stale=e is ApiFailure && e.status==409
            error=if(stale)"方案或档案已更新，请返回并载入最新版本。" else (e as? ApiFailure)?.message?:"连接失败，可重新检查。"
        }finally{busy=""}
    }
    LaunchedEffect(id,version){query()}
    BackHandler { if(!saving)close() }
    Column(Modifier.fillMaxSize().imePadding().padding(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){
            Text("保档诊断",style=MaterialTheme.typography.headlineSmall)
            TextButton(onClick=close,enabled=!saving){Text("返回方案")}
        }
        Note("${source.text("name")} · 第 ${version} 版 · ${total} 项")
        val result=report
        LazyColumn(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(10.dp)){
            item{
                Field("期望保档总数（留空按策略）",desired,{desired=it.filter(Char::isDigit).take(3);report=null;error=""},true,busy.isEmpty()&&!stale)
                if(!valid)Text("请输入 1 至 ${total} 之间的整数。",color=MaterialTheme.colorScheme.error)
                Text("偏好缺口试算",style=MaterialTheme.typography.titleMedium)
                Choices(listOf("原有偏好","补充地区","补充专业"),mode,enabled=busy.isEmpty()&&!stale){choice->
                    mode=choice;extra="";report=null;error=""
                }
                if(dimension.isNotEmpty()){
                    Field(if(dimension=="REGION")"新考虑的地区（如 天津、河北）" else "新考虑的专业（如 软件工程）",extra,{extra=it;report=null;error=""},enabled=busy.isEmpty()&&!stale)
                    Note("每次单独试算一项偏好，可用顿号分隔多个词。")
                }
                TextButton(onClick={scope.launch{query()}},enabled=busy.isEmpty()&&valid&&!stale&&(dimension.isEmpty()||terms.isNotEmpty())){Text(if(dimension.isEmpty())"重新检查" else "比较试算结果")}
            }
            if(result!=null){
                val before=result.obj("before");val after=result.obj("after");val changes=result.rows("changes")
                item{Panel{
                    Text("保档  ${before?.num("保")} → ${after?.num("保")} 项",style=MaterialTheme.typography.titleLarge)
                    Note("目标 ${result.num("targetSafe")} 项 · 替换 ${changes.size} 项 · 缺口 ${result.num("remaining")} 项")
                    listOf("冲","稳","未分档").forEach{tier->Note("${tier}　${before?.num(tier)} → ${after?.num(tier)}")}
                }}
                result.obj("comparison")?.let{c->
                    item{Panel{
                        Text("补充偏好后",style=MaterialTheme.typography.titleMedium)
                        Note("方案外匹配的保档选项　"+c.num("baselineMatchedSafe")+" → "+c.num("adjustedMatchedSafe"))
                        Note("替换后方案内的保档项　"+c.num("baselineAfterSafe")+" → "+c.num("adjustedAfterSafe"))
                        Text("新匹配 "+c.num("newMatchedCount")+" 项 · 新进入换入建议 "+c.num("newSwapCount")+" 项")
                        c.rows("newMatchedOptions").forEach{opt->Note(opt.text("school")+" · "+opt.text("major")+"　"+opt.text("city"))}
                    }}
                }
                items(result.getAsJsonArray("reasons")?.map{it.asString}.orEmpty()){reason->Note(reason)}
                if(changes.isNotEmpty()){
                    item{Field("新方案名称",name,{name=it.take(120)},enabled=!saving)}
                    items(changes,key={it.num("position")}){row->
                        val old=row.obj("from");val new=row.obj("to")
                        Panel{
                            Note("第 ${row.num("position")} 项　${old?.text("riskLevel")} → ${new?.text("riskLevel")}")
                            Text("${old?.text("school")} · ${old?.text("major")}",color=MaterialTheme.colorScheme.onSurfaceVariant)
                            Text("${new?.text("school")} · ${new?.text("major")}",fontWeight=FontWeight.SemiBold)
                            new?.text("reason")?.takeIf{it.isNotBlank()}?.let{Note(it)}
                        }
                    }
                }
            }
        }
        if(busy.isNotEmpty()){LinearProgressIndicator(Modifier.fillMaxWidth());Note(busy)}
        if(error.isNotBlank())Text(error,color=MaterialTheme.colorScheme.error)
        val token=result?.text("token").orEmpty()
        if(token.isNotEmpty()){
            Button(enabled=busy.isEmpty()&&name.isNotBlank()&&!stale,onClick={
                if(busy.isEmpty()){
                    busy="保存中";error=""
                    scope.launch{
                        try{save(id,token,name.trim());close()}
                        catch(e:CancellationException){throw e}
                        catch(e:Exception){stale=e is ApiFailure&&e.status==409;error=if(stale)"预览已过期，请返回方案并刷新。" else (e as? ApiFailure)?.message?:"未收到保存回执，可重试本次另存。"}
                        finally{busy=""}
                    }
                }
            },modifier=Modifier.fillMaxWidth()){Text("另存补保方案")}
        }
    }
}
