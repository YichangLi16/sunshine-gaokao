package cn.liaoning.gaokao.android

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.activity.compose.BackHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cn.liaoning.gaokao.android.data.*
import com.google.gson.JsonObject
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

internal data class ScenarioChange(val option:JsonObject,val before:Int?,val after:Int?) {
    val category:String get()=when{before==null->"新增";after==null->"退出";else->"换位"}
}
internal fun compareScenario(before:List<JsonObject>,after:List<JsonObject>):List<ScenarioChange>{
    val old=before.withIndex().associate{it.value.text("id") to it.index+1}
    val new=after.withIndex().associate{it.value.text("id") to it.index+1}
    return after.mapIndexedNotNull{i,entry->
        val prev=old[entry.text("id")]
        if(prev==i+1)null else ScenarioChange(entry,prev,i+1)
    }+before.mapIndexedNotNull{i,entry->if(entry.text("id") in new)null else ScenarioChange(entry,i+1,null)}
}

@Composable internal fun PlanSandboxDialog(
    source:JsonObject,profile:JsonObject?,
    preview:suspend (String,JsonObject)->JsonObject,
    save:suspend (String,String,String)->JsonObject,
    close:()->Unit
){
    val sourceVersion=source.num("version")
    val gen=source.obj("generation")
    val original=gen?.obj("preferences")
    val profilePrefs=(gen?.obj("profile")?:profile)?.obj("preferences")
    val originalMajor=original?.text("majors")?:profilePrefs?.text("majors").orEmpty()
    val originalRegion=original?.text("provinces").orEmpty()
    var majors by remember{mutableStateOf(originalMajor)}
    var regions by remember{mutableStateOf(originalRegion)}
    var budget by remember{mutableStateOf(if(original!=null)original.text("budget") else profilePrefs?.text("budget").orEmpty())}
    val sortNames=mapOf("REGION_FIRST" to "地域优先","MAJOR_FIRST" to "专业优先")
    val originalPriority=original?.text("sortPriority","REGION_FIRST")?:"REGION_FIRST"
    var sortKey by remember{mutableStateOf(originalPriority)}
    var ai by remember{mutableStateOf(original?.flag("aiAssisted")?:false)}
    var result by remember{mutableStateOf<JsonObject?>(null)}
    var name by remember{mutableStateOf(source.text("name").take(105)+" · 沙盘方案")}
    var error by remember{mutableStateOf("")}
    var busy by remember{mutableStateOf("")}
    var expired by remember{mutableStateOf(false)}
    var filter by remember{mutableStateOf("新增")}
    val scope=rememberCoroutineScope()
    val baselineId=source.text("id")
    val changes=remember(source,result){result?.let{compareScenario(source.rows("items"),it.rows("items"))}.orEmpty()}
    val idle=busy.isEmpty()
    val submit:()->Unit={
        if(idle){
            val prior=result
            busy=if(prior==null)"正在试算…" else "正在另存…"
            error=""
            scope.launch{
                try{
                    if(prior==null){
                        val prefs=json("count" to 112,"year" to 2026,"strategy" to (original?.text("strategy","BALANCED")?:"BALANCED"),
                            "majors" to majors.trim(),"provinces" to regions.trim(),"budget" to budget.toIntOrNull(),
                            "aiAssisted" to ai,"relatedMajors" to (original?.flag("relatedMajors")?:true),
                            "nearbyRegions" to (original?.flag("nearbyRegions")?:true),
                            "fillToCapacity" to (original?.text("fillToCapacity","true")!="false"))
                        val response=preview(baselineId,json("sourceVersion" to sourceVersion,"priority" to sortKey,"preferences" to prefs))
                        require(response.text("token").isNotBlank()&&response.num("sourceVersion")==sourceVersion)
                        val diff=compareScenario(source.rows("items"),response.rows("items"))
                        filter=listOf("新增","退出","换位").firstOrNull{label->diff.any{it.category==label}}?:"新增"
                        result=response;expired=false
                    }else{
                        save(baselineId,prior.text("token"),name.trim());close()
                    }
                }catch(cancel:CancellationException){throw cancel}
                catch(e:Exception){
                    error=if(e is ApiFailure)e.message else if(prior==null)"试算未完成，请检查连接后重试。" else "未收到另存结果，可重试同一次另存，或返回方案列表核对。"
                    if(prior!=null&&e is ApiFailure&&e.status==409)expired=true
                }finally{busy=""}
            }
        }
    }
    BackHandler { if(busy!="正在另存…")close() }
        Surface(shape=MaterialTheme.shapes.large,modifier=Modifier.fillMaxSize().imePadding()){
            Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
                Text("方案沙盘",style=MaterialTheme.typography.titleLarge)
                Note("${source.text("name")} · 已保存第 ${sourceVersion} 版；未保存的编辑不会参与。")
                val response=result
                if(response==null){
                    LazyColumn(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(9.dp)){
                        item{Note(if(original==null)"原方案没有生成偏好，可从此处设定。"
                             else "原偏好：${originalMajor.ifBlank{"专业不限"}} · ${originalRegion.ifBlank{"地区不限"}} · ${sortNames[originalPriority]}")}
                        item{Text("同一冲稳保组，哪项更重要？",fontWeight=FontWeight.SemiBold)}
                        item{Choices(sortNames.values.toList(),sortNames[sortKey].orEmpty(),idle){choice->sortKey=sortNames.entries.first{it.value==choice}.key}}
                        item{Field("专业偏好",majors,{majors=it.take(500)},enabled=idle)}
                        item{Field("省份或城市",regions,{regions=it.take(500)},enabled=idle)}
                        item{Field("年学费上限（元）",budget,{budget=it.filter(Char::isDigit).take(8)},true,idle)}
                        item{Toggle("AI 辅助","向服务端请求偏好分析及辅助排序；等待时间可能较长。",ai,idle){ai=it}}
                        item{Note("沿用原方案的风险策略和补齐设置；试算不会保存新方案。")}
                    }
                }else{
                    val counts=changes.groupingBy{it.category}.eachCount()
                    val tabs=listOf("新增","退出","换位")
                    LazyColumn(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(8.dp)){
                        item{Note("试算共 ${response.rows("items").size} 项，换位按填报序号统计（含顺延）。"+if(response.text("profileBasis")=="CURRENT_PROFILE")"试算使用当前档案。" else "试算使用原方案保存时的档案。")}
                        item{Choices(tabs.map{"$it ${counts[it]?:0}"},"$filter ${counts[filter]?:0}",idle){filter=it.substringBefore(" ")}}
                        val shown=changes.filter{it.category==filter}
                        if(shown.isEmpty())item{Text("没有${filter}的志愿")}
                        item{Field("新方案名称",name,{name=it.take(120)},enabled=idle)}
                        items(shown,key={it.option.text("id")}){c->
                            Text(c.option.text("school")+" · "+c.option.text("major"),fontWeight=FontWeight.Medium)
                            Note(when{c.before==null->"新增 · 第 ${c.after} 位";c.after==null->"退出 · 原第 ${c.before} 位";else->"第 ${c.before} 位 → 第 ${c.after} 位"})
                        }
                    }
                }
                if(error.isNotEmpty())Text(error,color=MaterialTheme.colorScheme.error)
                if(!idle){LinearProgressIndicator(modifier=Modifier.fillMaxWidth());Note(busy)}
                Button(onClick=submit,enabled=idle&&(result==null||(name.isNotBlank()&&!expired)),modifier=Modifier.fillMaxWidth()){
                    Text(if(result==null)"开始试算" else "另存为新方案")
                }
                Row{
                    TextButton(onClick=close,enabled=busy!="正在另存…"){Text("返回原案")}
                    if(result!=null)TextButton(onClick={result=null;error="";expired=false},enabled=idle){Text("调整条件")}
                }
            }
        }
}
