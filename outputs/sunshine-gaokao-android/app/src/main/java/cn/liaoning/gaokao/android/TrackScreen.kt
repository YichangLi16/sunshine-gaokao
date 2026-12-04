package cn.liaoning.gaokao.android

import android.content.Intent
import androidx.core.net.toUri
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import cn.liaoning.gaokao.android.data.*
import com.google.gson.JsonObject
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.net.URLEncoder

internal fun encoded(value:String)=URLEncoder.encode(value,"UTF-8")
data class TrackQuery(val track:String,val phase:String,val bulletin:String,val subject:String,val q:String,val page:Int){
    fun path()="/explore/tracks?track="+encoded(track)+"&phase="+encoded(phase)+"&bulletin="+encoded(bulletin)+
        "&subject="+encoded(subject)+"&q="+encoded(q.trim())+"&page="+page
}
data class CultureScoreQuery(val track:String,val subject:String,val score:Int){
    fun path()="/explore/track-scores?track="+encoded(track)+"&subject="+encoded(subject)+"&score="+score
}
private val categories=mapOf("early" to "提前批","art" to "艺术类","sport" to "体育类","collection" to "征集志愿")
private fun label(value:JsonObject,k:String)=value.text(k).takeUnless{it.isBlank()||it=="null"} ?: "—"

@Composable
internal fun TrackScreen(search:suspend(TrackQuery)->JsonObject,lookup:suspend(CultureScoreQuery)->JsonObject,onRules:()->Unit={},onComposite:(String)->Unit={},onQualify:(JsonObject)->Unit={},onDrafts:()->Unit={}){
    var track by rememberSaveable{mutableStateOf("early")}
    var phase by rememberSaveable{mutableStateOf("first")}
    var bulletin by rememberSaveable{mutableStateOf("")}
    var subject by rememberSaveable{mutableStateOf("")}
    var term by rememberSaveable{mutableStateOf("")}
    var page by rememberSaveable{mutableIntStateOf(1)}
    var retry by remember{mutableIntStateOf(0)}
    val remaining=track=="collection"||phase=="collection"
    val query=TrackQuery(track,if(remaining)"collection" else "first",bulletin,subject,term,page)
    var data by remember(query,retry){mutableStateOf<JsonObject?>(null)}
    var problem by remember(query,retry){mutableStateOf("")}
    var notices by remember(track){mutableStateOf(emptyList<JsonObject>())}
    LaunchedEffect(query,retry){
        try{
            if(term.isNotBlank())delay(200)
            val result=search(query)
            data=result
            notices=result.rows("notices")
        }catch(e:CancellationException){throw e}
        catch(e:Exception){problem=(e as? ApiFailure)?.message ?: "连接失败，请重试。"}
    }
    val selected=notices.find{it.text("id")==bulletin.ifBlank{data?.text("noticeId").orEmpty()}}
    val pages=data?.let{(it.num("total")+it.num("pageSize",15)-1)/it.num("pageSize",15).coerceAtLeast(1)}?:0
    val state=androidx.compose.foundation.lazy.rememberLazyListState()
    val scope=rememberCoroutineScope()
    LazyColumn(state=state,modifier=Modifier.fillMaxSize(),contentPadding=PaddingValues(18.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
        item{Heading("专项与征集","2026 辽宁 · 招生计划与公告");TextButton(onClick=onRules){Text("志愿数量与兼报限制")};OutlinedButton(onClick=onDrafts){Text("我的专项草案")}}
        item{
            Panel{
                Choices(categories.values.toList(),categories.getValue(track)){name->
                    val next=categories.entries.first{it.value==name}.key
                    if(next!=track){track=next;phase=if(next=="collection")"collection" else "first";bulletin="";page=1;term=""}
                }
                if(track!="collection")Choices(listOf("首轮招生计划","征集剩余计划"),if(remaining)"征集剩余计划" else "首轮招生计划"){
                    phase=if(it=="首轮招生计划")"first" else "collection";page=1;bulletin=""
                }
                if(remaining){
                    BulletinMenu(notices,selected){bulletin=it;page=1}
                    if(selected!=null)SourceButton(selected.text("url"),"查看当次公告和附件")
                }
                Choices(listOf("全部科类","历史类","物理类"),subject.ifEmpty{"全部科类"}){subject=if(it=="全部科类")"" else it;page=1}
                OutlinedTextField(term,{if(it.length<=80){term=it;page=1}},label={Text("院校或专业名称")},singleLine=true,modifier=Modifier.fillMaxWidth())
            }
        }
        if(track=="art"||track=="sport")item(key="score-"+track){
            OutlinedButton(onClick={onComposite(track)},modifier=Modifier.fillMaxWidth()){Text("投档综合分测算")}
            CultureScores(track,lookup)
        }
        item{
            when{
                problem.isNotEmpty()->Panel{Text(problem,color=MaterialTheme.colorScheme.error);TextButton(onClick={retry++}){Text("重新读取招生资料")}}
                data==null->LinearProgressIndicator(modifier=Modifier.fillMaxWidth())
                data?.num("total")==0->Note(if(track=="sport"&&!remaining)"暂未收录体育类首轮分专业计划，可查征集剩余名额。" else "当前条件下没有招生选项。")
                else->Text("共 "+data!!.num("total")+" 条 · 第 "+page+" / "+pages+" 页",fontWeight=FontWeight.Medium)
            }
            if(track=="art"&&!remaining)Note("首轮资料目前收录辽宁传媒学院。")
        }
        items(data?.rows("items").orEmpty()){row->
            Panel{
                Note(label(row,"school")+" · "+label(row,"subject"))
                Text(label(row,"major"),fontWeight=FontWeight.SemiBold)
                Text(label(row,"batch")+" · "+(if(remaining)"剩余名额 " else "计划人数 ")+label(row,"count"))
                Note("专业代码 "+label(row,"majorCode")+" · 选科要求 "+label(row,"requirement"))
                if(label(row,"note")!="—")Text(row.text("note"))
                if(row.text("optionRef").isNotBlank())OutlinedButton(onClick={onQualify(row.deepCopy().apply{
                    addProperty("track",track);addProperty("phase",query.phase);addProperty("noticeId",data?.text("noticeId").orEmpty())
                })}){Text("核对报考条件")}
            }
        }
        if(pages>1)item{Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceEvenly){
            TextButton(enabled=page>1,onClick={page--;scope.launch{state.scrollToItem(2)}}){Text("上一页")}
            TextButton(enabled=page<pages,onClick={page++;scope.launch{state.scrollToItem(2)}}){Text("下一页")}
        }}
    }
}

@Composable
private fun BulletinMenu(notices:List<JsonObject>,selected:JsonObject?,onSelected:(String)->Unit){
    var open by remember{mutableStateOf(false)}
    Text("公告日期与批次",fontWeight=FontWeight.Medium)
    Box{
        OutlinedButton(onClick={open=true},enabled=notices.isNotEmpty()){
            Text(selected?.let{it.text("date")+" · "+it.text("title").removePrefix("辽宁省2026年普通高等学校招生录取")} ?: "选择公告")
        }
        DropdownMenu(expanded=open,onDismissRequest={open=false},modifier=Modifier.heightIn(max=360.dp)){
            notices.forEach{n->DropdownMenuItem(text={Text(n.text("date")+" · "+n.text("title").removePrefix("辽宁省2026年普通高等学校招生录取"))},
                onClick={onSelected(n.text("id"));open=false})}
        }
    }
}

@Composable
internal fun SourceButton(url:String,text:String){
    val uri=remember(url){url.toUri()}
    if(uri.scheme!="https"||uri.host !in setOf("www.lnzsks.com","jyt.ln.gov.cn"))return
    val context=LocalContext.current
    var failed by remember(url){mutableStateOf(false)}
    TextButton(onClick={failed=runCatching{context.startActivity(Intent(Intent.ACTION_VIEW,uri))}.isFailure}){Text(text)}
    if(failed)Note("未能打开浏览器，可稍后重试。")
}

@Composable
private fun CultureScores(track:String,lookup:suspend(CultureScoreQuery)->JsonObject){
    var subject by rememberSaveable(track){mutableStateOf("物理类")}
    var input by rememberSaveable(track){mutableStateOf("")}
    var submitted by remember(track,input,subject){mutableStateOf<CultureScoreQuery?>(null)}
    var data by remember(submitted){mutableStateOf<JsonObject?>(null)}
    var fail by remember(submitted){mutableStateOf("")}
    var attempt by remember{mutableIntStateOf(0)}
    val value=input.toIntOrNull()?.takeIf{it in 0..750}
    LaunchedEffect(submitted,attempt){
        val request=submitted ?: return@LaunchedEffect
        try{data=lookup(request)}
        catch(e:CancellationException){throw e}
        catch(e:Exception){fail=(e as? ApiFailure)?.message ?: "未能查询，可重新尝试。"}
    }
    Panel{
        Text("文化分位次查询",fontWeight=FontWeight.SemiBold)
        Note("2026 "+categories[track]+" · 文化课总分与政策加分之和")
        Choices(listOf("物理类","历史类"),subject){subject=it}
        OutlinedTextField(input,{if(it.length<=3 && it.all{c->c in '0'..'9'})input=it},
            label={Text("文化分（0–750）")},singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number),modifier=Modifier.fillMaxWidth())
        val loading=submitted!=null && data==null && fail.isEmpty()
        OutlinedButton(enabled=value!=null&&!loading,onClick={fail="";data=null;submitted=CultureScoreQuery(track,subject,checkNotNull(value));attempt++}){Text(if(loading)"正在查询…" else "查询文化分位次")}
        if(fail.isNotEmpty())Note(fail)
        data?.let{r->
            when(r.text("status")){
                "MATCH","GROUPED"->{
                    val rank=if(r.num("rankLow")==r.num("rankHigh"))r.text("rankLow") else r.text("rankLow")+"–"+r.text("rankHigh")
                    Text("位次 "+rank+" 名",fontWeight=FontWeight.SemiBold)
                    Note(if(r.text("status")=="GROUPED")r.text("bandLow")+"–"+r.text("bandHigh")+" 分合并统计，共 "+r.text("count")+" 人"
                        else "同分 "+r.text("count")+" 人，累计 "+r.text("cumulative")+" 人")
                }
                "NO_SAME_SCORE"->Note("表内没有该分数的同分考生记录。")
                "OUTSIDE_RANGE"->Note("该表列出 "+r.text("tableMin")+"–"+r.text("tableMax")+" 分。")
                else->Note("当前科类的文化课统计表暂不可用。")
            }
            SourceButton(r.text("sourceUrl"),"成绩统计表原文")
        }
    }
}
