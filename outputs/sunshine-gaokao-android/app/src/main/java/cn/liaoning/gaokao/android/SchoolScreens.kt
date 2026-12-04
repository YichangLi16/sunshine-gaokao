package cn.liaoning.gaokao.android

import android.content.Intent
import androidx.core.net.toUri
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*
import cn.liaoning.gaokao.android.data.*
import coil.compose.SubcomposeAsyncImage
import com.google.gson.*

@Composable fun Campus(school:String,server:String,height:Int=170,media:JsonObject?=null){
    val ctx=LocalContext.current
    val map=remember{runCatching{ctx.assets.open("campus.json").bufferedReader().use{JsonParser.parseReader(it).asJsonObject}}.getOrNull()}
    val p=media?.obj(school) ?: map?.obj(school)
    val sources=CampusMedia.sources(p)
    var sourceIndex by remember(school,server,sources){mutableIntStateOf(0)}
    val src=sources.getOrNull(sourceIndex) ?: ""
    Box(Modifier.fillMaxWidth().height(height.dp).clip(RoundedCornerShape(20.dp)).background(Color(0xFFE7EDF5))){
        SubcomposeAsyncImage(model=if(src.startsWith('/'))server+src else src,contentDescription=school+"校园",contentScale=ContentScale.Crop,alignment=if(p?.text("objectPosition")=="center top")Alignment.TopCenter else Alignment.Center,modifier=Modifier.fillMaxSize(),onError={if(sourceIndex+1<sources.size)sourceIndex++},loading={Box(Modifier.fillMaxSize(),contentAlignment=Alignment.Center){CircularProgressIndicator(Modifier.size(24.dp),strokeWidth=2.dp)}},error={Column(Modifier.fillMaxSize(),verticalArrangement=Arrangement.Center,horizontalAlignment=Alignment.CenterHorizontally){Icon(Icons.Outlined.School,null,tint=Muted);Text(school,fontSize=14.sp,color=Muted)}})
    }
}
@Composable fun Website(school:String,media:JsonObject?=null){
    val ctx=LocalContext.current
    val bundled=remember(school){runCatching{ctx.assets.open("campus.json").bufferedReader().use{JsonParser.parseReader(it).asJsonObject.obj(school)?.text("website")}}.getOrNull()}
    val url=media?.obj(school)?.text("website") ?: bundled
    if(url?.let{it.startsWith("https://")||it.startsWith("http://")}==true)TextButton(onClick={runCatching{ctx.startActivity(Intent(Intent.ACTION_VIEW,url.toUri()))}}){Text("学校官网");Icon(Icons.AutoMirrored.Outlined.OpenInNew,null,Modifier.padding(start=6.dp).size(14.dp))}
}
@Composable fun SchoolsScreen(s:AppState,m:AppModel){
    LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(20.dp),verticalArrangement=Arrangement.spacedBy(16.dp)){
        item{Heading("从一所大学开始","先看学校，再发现适合你的专业。")}
        item{OutlinedButton(onClick={m.go(Screen.TRACKS)},enabled=!s.busy,modifier=Modifier.fillMaxWidth()){Text("专项与征集")}}
        item{OutlinedTextField(s.query,{m.search(it)},label={Text("搜索大学或专业")},singleLine=true,leadingIcon={Icon(Icons.Outlined.Search,null)},shape=RoundedCornerShape(20.dp),modifier=Modifier.fillMaxWidth())}
        item{Choices(listOf("全部科类","物理类","历史类"),s.subject.ifEmpty{"全部科类"}){m.search(s.query,if(it=="全部科类")"" else it)}}
        item{Text(if(s.searching)"正在查找院校…" else "${fmt(s.schoolTotal)} 所招生院校 · ${s.referenceYear} 招生计划",fontSize=13.sp,color=Muted)}
        items(if(s.searching)emptyList() else s.schools,key={it.text("code")}){school->
            Surface(Modifier.fillMaxWidth(),shape=RoundedCornerShape(24.dp),color=Color.White){Column(Modifier.padding(12.dp)){
                Column(Modifier.clickable(enabled=!s.busy){m.school(school)}){Campus(school.text("school"),s.server,media=s.campusMedia)
                    Column(Modifier.padding(horizontal=8.dp,vertical=14.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
                        Note(listOf(school.text("province"),school.text("city"),school.text("ownership")).filter{it.isNotBlank()}.joinToString(" · ").ifEmpty{"招生代码 ${school.text("code")}"})
                        Row(verticalAlignment=Alignment.CenterVertically){Text(school.text("school"),Modifier.weight(1f),fontSize=20.sp,fontWeight=FontWeight.SemiBold);Icon(Icons.Outlined.ArrowOutward,null)}
                        Note("${school.num("options")} 个专业选项")
                    }
                };Website(school.text("school"),s.campusMedia)
            }}
        }
        if(s.schools.isEmpty()&&!s.searching)item{Panel{Text("没有找到匹配的学校");Note("可以换一个名称或调整科类。")}}
        item{Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween,verticalAlignment=Alignment.CenterVertically){TextButton(onClick={m.search(s.query,s.subject,s.page-1)},enabled=s.page>1){Text("上一页")};Text("${s.page} / ${maxOf(1,(s.schoolTotal+8)/9)}",fontSize=13.sp);TextButton(onClick={m.search(s.query,s.subject,s.page+1)},enabled=s.page*9<s.schoolTotal){Text("下一页")}}}
    }
}
@Composable fun SchoolScreen(s:AppState,m:AppModel){
    val school=s.school?:return;var q by remember{mutableStateOf("")}
    val options=s.options.filter{it.text("major").contains(q)}
    LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(20.dp),verticalArrangement=Arrangement.spacedBy(16.dp)){
        item{Campus(school.text("school"),s.server,200,s.campusMedia)}
        item{Heading(school.text("school"),"招生代码 ${school.text("code")} · 专业与历年录取")}
        item{Website(school.text("school"),s.campusMedia)}
        item{Field("搜索校内专业",q,{q=it})}
        items(options,key={it.num("id")}){o->Panel(Modifier.clickable(enabled=!s.busy){m.major(o)}){
            Note(o.text("subject")+" · 专业代码 "+o.text("majorCode"));Text(o.text("major"),fontSize=19.sp,fontWeight=FontWeight.SemiBold)
            Note("选科要求：${o.text("requirement","—")}")
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){Text("${o.num("year")}计划 ${o.num("count")}人",fontSize=13.sp);Text("历史位次 →",fontSize=13.sp,color=Blue)}
        }}
        if(options.isEmpty())item{Note("没有匹配的专业，请调整关键词。")}
    }
}
@Composable fun MajorScreen(s:AppState,m:AppModel){
    val o=s.major?:return;var add by remember{mutableStateOf(false)}
    Page{Heading(o.text("major"),o.text("school")+" · "+o.text("subject"))
        Panel{Row(Modifier.fillMaxWidth()) {Value("${o.num("year")}计划 / 人",o.num("count").toString(),Modifier.weight(1f));Value("学费 / 年",o.text("tuition").toIntOrNull()?.let{fmt(it)}?:o.text("tuition","—"),Modifier.weight(1f))}
            Text("选科要求：${o.text("requirement","—")}",fontSize=14.sp);Note("学制 ${o.text("duration","—")} 年");if(o.text("note").isNotBlank())Note(o.text("note"))}
        Panel{Text("历年录取与当年投档",fontWeight=FontWeight.SemiBold);Note("位次越小，排名越靠前；缺失年份不补零。")
            val year=o.num("year",2026)
            val placement=o.obj("placement")?.takeIf{it.num("year")==year}
            val history=o.rows("history").filter{it.num("year")<year}.sortedBy{it.num("year")}
            HistoryChart(history,placement,year)
            history.forEach{h->Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){Text("${h.num("year")}录取",fontSize=14.sp);Text("${h.text("score","—")}分",fontSize=14.sp);Text(h.num("rank").takeIf{it>0}?.let{"${fmt(it)}名"}?:"—",fontSize=14.sp)}}
            if(history.isEmpty())Note("该专业暂没有可对应的历史记录。")
            if(placement!=null){
                HorizontalDivider()
                Text("${year} 投档最低分 ${placement.text("score")} 分",fontWeight=FontWeight.Medium)
                val low=placement.num("rankLow");val high=placement.num("rankHigh")
                if(low>0&&high>=low)Note("同分位次区间 ${fmt(low)}—${fmt(high)}，不是精确录取位次。")
                else Note("该投档分暂无对应的一分一段位次区间。")
                Note("已公布的2026投档区间优先用于方案参考，往年数据用于比较趋势。")
            }else Note("${year} 招生计划已收录，暂未匹配到该专业的当年投档结果。")
        }
        Note("${o.num("year")} 年计划、选科与学费供参考；2026 报考使用当年招生计划。")
        if(o.num("year")==2026){
            val saved=s.user!=null && s.favorites.any{it.text("id")==o.text("id")}
            OutlinedButton(onClick={if(saved)m.go(Screen.FAVORITES) else m.addFavorite(o)},enabled=!s.busy,modifier=Modifier.fillMaxWidth()){
                Text(if(saved)"查看我的备选" else if(s.user==null)"登录并存为备选" else "存为备选")
            }
        }
        Action(if(o.num("year")==2026)"加入我的方案" else "2026 招生计划尚未导入",o.num("year")==2026&&!s.busy){if(s.user==null)m.go(Screen.LOGIN) else {m.refreshPlans();add=true}}
    }
    if(add)AlertDialog(onDismissRequest={add=false},title={Text("选择一份方案")},text={Column{if(s.plans.isEmpty())Text("先在“志愿方案”新建一份2026方案。");s.plans.forEach{p->TextButton(onClick={add=false;m.addToPlan(o,p.text("id"))}){Text(p.text("name"))}}}},confirmButton={TextButton(onClick={add=false;m.go(Screen.PLANS)}){Text("管理方案")}})
}
private data class RankPoint(val year:Int,val low:Int,val high:Int,val placement:Boolean=false){
    val center:Float get()=(low.toFloat()+high)/2
    val label:String get()=if(placement)"${year}投档 · ${fmt(low)}—${fmt(high)} 名" else "${year}年 · ${fmt(low)} 名"
}
@Composable fun HistoryChart(history:List<JsonObject>,placement:JsonObject?=null,year:Int=2026){
    val rows=history.filter{it.num("rank")>0&&it.num("year")<year}.map{RankPoint(it.num("year"),it.num("rank"),it.num("rank"))}.toMutableList()
    placement?.takeIf{it.num("year")==year&&it.num("rankLow")>0&&it.num("rankHigh")>=it.num("rankLow")}?.let{rows.add(RankPoint(year,it.num("rankLow"),it.num("rankHigh"),true))}
    rows.sortBy{it.year}
    if(rows.isEmpty())return
    var selected by remember(rows){mutableIntStateOf(rows.lastIndex)}
    Text(rows[selected].label,fontSize=22.sp,color=Blue)
    if(rows.any{it.placement})Note("实心点：往年录取位次 · 空心区间：当年投档分对应位次")
    Canvas(Modifier.fillMaxWidth().height(if(rows.size>1)135.dp else 65.dp)){
        val min=rows.minOf{it.low};val max=rows.maxOf{it.high};val range=(max-min).coerceAtLeast(1).toFloat()
        val firstYear=rows.first().year;val years=(rows.last().year-firstYear).coerceAtLeast(1)
        fun y(rank:Float)=if(max==min)size.height/2 else 10.dp.toPx()+(rank-min)/range*(size.height-20.dp.toPx())
        val pts=rows.map{Offset(if(rows.size==1)size.width/2 else 12.dp.toPx()+(it.year-firstYear).toFloat()/years*(size.width-24.dp.toPx()),y(it.center))}
        for(i in 1..pts.lastIndex)drawLine(Blue,pts[i-1],pts[i],strokeWidth=2.dp.toPx(),pathEffect=if(rows[i].placement||rows[i].year-rows[i-1].year>1)PathEffect.dashPathEffect(floatArrayOf(7.dp.toPx(),5.dp.toPx())) else null)
        pts.forEachIndexed{i,p->
            val color=if(i==selected)Blue else Color(0xFF98AAC2)
            if(rows[i].placement){
                val top=Offset(p.x,y(rows[i].low.toFloat()));val bottom=Offset(p.x,y(rows[i].high.toFloat()))
                drawLine(color,top,bottom,strokeWidth=2.dp.toPx())
                listOf(top,bottom).forEach{v->drawLine(color,Offset(v.x-5.dp.toPx(),v.y),Offset(v.x+5.dp.toPx(),v.y),strokeWidth=2.dp.toPx())}
                drawCircle(Color.White,6.dp.toPx(),p);drawCircle(color,6.dp.toPx(),p,style=Stroke(2.dp.toPx()))
            }else drawCircle(color,if(i==selected)6.dp.toPx() else 4.dp.toPx(),p)
        }
    }
    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceEvenly){rows.forEachIndexed{i,h->TextButton(onClick={selected=i},contentPadding=PaddingValues(4.dp)){Text(if(h.placement)"${h.year}投档" else h.year.toString(),color=if(i==selected)Blue else Muted)}}}
}
