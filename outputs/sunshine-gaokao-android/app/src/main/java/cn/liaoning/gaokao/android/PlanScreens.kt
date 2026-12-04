package cn.liaoning.gaokao.android

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*
import cn.liaoning.gaokao.android.data.*

@Composable fun PlansScreen(s:AppState,m:AppModel){
    var create by remember{mutableStateOf(false)};var name by remember{mutableStateOf("2026 我的辽宁志愿方案")}
    LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(20.dp),verticalArrangement=Arrangement.spacedBy(16.dp)){
        item{Heading("我的志愿方案","每次保存都会保留版本，与 Web 同一账号同步。")}
        item{OutlinedButton(onClick={m.go(Screen.TRACK_DRAFTS)},modifier=Modifier.fillMaxWidth()){Text("查看专项草案")}}
        item{Action("生成冲稳保方案",!s.busy){m.go(Screen.GENERATE)}}
        item{Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){TextButton(onClick={create=true},enabled=!s.busy){Text("新建空白方案")};TextButton(onClick=m::refreshPlans,enabled=!s.busy){Text("刷新列表")}}}
        items(s.plans,key={it.text("id")}){p->Panel(Modifier.clickable(enabled=!s.busy){m.openPlan(p.text("id"))}){Text(p.text("name"),fontSize=19.sp,fontWeight=FontWeight.SemiBold);Note("${p.num("itemCount")} 项 · 第 ${p.num("version")} 版 · ${p.obj("context")?.text("subject")?:"普通本科"}");Text(if(p.flag("pendingLocal"))"本机待同步 · 继续调整 →" else "继续调整 →",color=Blue)}}
        if(s.plans.isEmpty())item{Panel{Text("还没有保存的方案");Note("可以先保存想法。自动生成会根据你的档案、偏好和2026招生资料筛选。")}}
        item{Note("保存草案不等于已在官方系统提交志愿。")}
    }
    if(create)AlertDialog(onDismissRequest={create=false},title={Text("新建方案")},text={Field("方案名称",name,{name=it})},confirmButton={TextButton(onClick={create=false;m.createPlan(name)},enabled=name.isNotBlank()){Text("创建")}},dismissButton={TextButton(onClick={create=false}){Text("取消")}})
}
@Composable fun PlanScreen(s:AppState,m:AppModel){
    val plan=s.plan?:return;val key=plan.text("id")+":"+plan.num("version")+":"+s.planRevision
    val pending=s.localEdit?.takeIf{it.id==plan.text("id")&&it.version==plan.num("version")}
    var name by remember(key){mutableStateOf(pending?.name?:plan.text("name"))}
    var items by remember(key){mutableStateOf((pending?.items?:plan.rows("items")).map{it.deepCopy()})}
    var discard by remember(key){mutableStateOf(false)}
    var deleting by remember{mutableStateOf(false)};var reload by remember{mutableStateOf(false)}
    val edited=if(pending==null)name!=plan.text("name")||items!=plan.rows("items") else name!=pending.name||InputRules.planPayload(plan,name,items)!=pending.payload()
    LaunchedEffect(edited){m.dirty(edited)}
    if(pending!=null)OnConnectionReturned(!s.busy&&!s.conflict&&!edited){m.savePlan(name,items)}
    DisposableEffect(Unit){onDispose{m.dirty(false)}}
    val planId=plan.text("id")
    var historyOpen by rememberSaveable(planId){mutableStateOf(false)}
    var sandboxOpen by remember(planId){mutableStateOf(false)}
    var coverageOpen by remember(key){mutableStateOf(false)}
    var exportVersion by rememberSaveable(planId){mutableStateOf<Int?>(null)}
    val excelFile = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument(PlanExportFormat.EXCEL.mime), m::finishExport)
    val jsonFile = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument(PlanExportFormat.JSON.mime), m::finishExport)
    val selectExport:(Int)->Unit={version->exportVersion=version}
    if(sandboxOpen){PlanSandboxDialog(plan,s.profile,m::previewScenario,m::saveScenario){sandboxOpen=false};return}
    if(coverageOpen){CoverageScreen(plan,m::previewCoverage,m::saveCoverage){coverageOpen=false};return}
    LazyColumn(Modifier.fillMaxSize().imePadding(),contentPadding=PaddingValues(20.dp),verticalArrangement=Arrangement.spacedBy(16.dp)){
        item{Heading("调整你的方案","第 ${plan.num("version")} 版 · 2026 辽宁普通本科")}
        item{Row {
            TextButton(onClick={historyOpen=true},enabled=!s.busy){Icon(Icons.Outlined.History,null);Text("历史版本",Modifier.padding(start=8.dp))}
            TextButton(onClick={selectExport(plan.num("version"))},enabled=!s.busy){Text("导出已保存快照")}
        }}
        item{Column(verticalArrangement=Arrangement.spacedBy(4.dp)){
            Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                OutlinedButton(onClick={sandboxOpen=true},enabled=!s.busy){Text("方案沙盘")}
                OutlinedButton(onClick={coverageOpen=true},enabled=plan.num("year")==2026 && items.isNotEmpty() && !s.busy && !edited && pending==null && !s.conflict){Text("保档诊断")}
            }
            if(edited||pending!=null||s.conflict)Note("保存并同步当前方案后，即可检查保档。")
        }}
        if(pending!=null)item{Panel{
            Text("本机有待同步编辑",fontWeight=FontWeight.SemiBold)
            Note("基于第 ${pending.version} 版。重试时会先核对服务端版本，其他设备上的修改将保留。")
            TextButton(onClick={m.savePlan(name,items)},enabled=!s.busy&&name.isNotBlank()){Text("重试同步")}
            TextButton(onClick={discard=true},enabled=!s.busy){Text("丢弃本机副本")}
        }}
        item{Field("方案名称",name,{name=it},enabled=!s.busy)}
        plan.obj("generation")?.obj("coverage")?.let{info->item{
            Panel{
                Text("保档调整副本",fontWeight=FontWeight.SemiBold)
                Note("从原方案第 ${info.num("sourceVersion")} 版另存，保存时替换 ${info.num("replaced")} 项。保档 ${info.obj("before")?.num("保")} → ${info.obj("after")?.num("保")} 项。")
            }
        }}
        item{Panel{Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){Text("已填 ${items.size} / 112");Text("剩余 ${112-items.size} 位",color=Muted)};LinearProgressIndicator(progress={items.size/112f},modifier=Modifier.fillMaxWidth());Note("调整后点击保存；服务端会检查年度、科类和锁定条件。")
            plan.obj("generation")?.let{g->Note("生成依据见逐项理由；优先采用已公布的2026投档数据，不是录取概率。");if(g.flag("profileChanged"))Text("档案已有更新，当前方案仍保留原生成依据。",color=MaterialTheme.colorScheme.error,fontSize=13.sp)}}}
        plan.obj("generation")?.obj("filling")?.takeIf{it.flag("enabled")}?.let{f->item{Panel{Text("生成时已填满 112 项",fontWeight=FontWeight.SemiBold);Note("向更远地区补齐 ${f.num("outsideRegions")} 项，其中 ${f.num("alternateMajors")} 项为其他专业，已逐项标记，可自由调整。");Note(f.text("ordering"));Note("距离为城市中心直线距离，不是校园距离或交通里程。")}}}
        plan.obj("generation")?.obj("expansion")?.let{expansion->item{ExpansionSummary(expansion)}}
        itemsIndexed(items,key={_,it->it.num("id")}){index,item->Panel{
            Note("${index+1} · ${item.text("riskLevel","手动选择")}")
            Text(item.text("school"),fontWeight=FontWeight.SemiBold);Text(item.text("major"),fontSize=17.sp)
            item.text("geoDistanceKm").toDoubleOrNull()?.let{distance->if(item.text("geoTarget").isNotBlank())Note(if(distance==0.0)"意向地区内" else "距${item.text("geoTarget")}约 ${Math.round(distance)} 公里 · 城市直线距离")}
            if(item.text("fillReason").isNotBlank())Text(item.text("fillReason"),fontSize=13.sp,color=Color(0xFF88623E))
            if(item.text("reason").isNotBlank())Note(item.text("reason"))
            Row(verticalAlignment=Alignment.CenterVertically){
                IconButton(onClick={items=items.toMutableList().apply{add(index-1,removeAt(index))}},enabled=index>0&&!s.busy&&!item.flag("lockedPosition")){Icon(Icons.Outlined.ArrowUpward,"上移")}
                IconButton(onClick={items=items.toMutableList().apply{add(index+1,removeAt(index))}},enabled=index<items.lastIndex&&!s.busy&&!item.flag("lockedPosition")){Icon(Icons.Outlined.ArrowDownward,"下移")}
                TextButton(onClick={items=items.filterIndexed{i,_->i!=index}},enabled=!s.busy&&!item.flag("lockedContent")&&!item.flag("lockedPosition")){Text("移除")}
            }
            Row(verticalAlignment=Alignment.CenterVertically){Checkbox(item.flag("lockedContent"),{v->items=items.mapIndexed{i,o->if(i==index)o.deepCopy().apply{addProperty("lockedContent",v)} else o}},enabled=!s.busy);Text("锁定内容",fontSize=12.sp);Checkbox(item.flag("lockedPosition"),{v->items=items.mapIndexed{i,o->if(i==index)o.deepCopy().apply{addProperty("lockedPosition",v)} else o}},enabled=!s.busy);Text("锁定位置",fontSize=12.sp)}
        }}
        if(items.isEmpty())item{Panel{Text("留出位置，慢慢选择");Note("暂时没有专业。可以浏览院校，2026计划接入后再添加当年选项。");TextButton(onClick={m.go(Screen.SCHOOLS)}){Text("去找大学 →")}}}
        item{Action("保存方案",!s.busy&&name.isNotBlank()){m.savePlan(name,items)}}
        item{TextButton(onClick={reload=true},enabled=!s.busy){Text("载入最新版本")}}
        item{TextButton(onClick={deleting=true},enabled=!s.busy){Icon(Icons.Outlined.DeleteOutline,null);Text("删除方案",Modifier.padding(start=8.dp))}}
        item{Note("解锁后请先保存，再移除原锁定条目。导出的是已保存内容，未保存编辑不会写入快照。")}
    }
    if(discard)AlertDialog(onDismissRequest={discard=false},title={Text("丢弃本机待同步编辑？")},text={Text("本机暂存的改名、顺序与锁定修改将被清除，服务端方案保留。")},confirmButton={TextButton(onClick={discard=false;m.forgetLocal()}){Text("丢弃本机副本")}},dismissButton={TextButton(onClick={discard=false}){Text("继续保留")}})
    if(historyOpen)PlanHistoryDialog(planId,m::planVersions,m::planSnapshot,selectExport){historyOpen=false}
    exportVersion?.let { version ->
        ExportFormatDialog(version, close={exportVersion=null}) { format ->
            m.prepareExport(planId,version,format)
            val filename="辽宁志愿方案-${planId.take(8)}-第${version}版.${format.extension}"
            if(format==PlanExportFormat.EXCEL) excelFile.launch(filename) else jsonFile.launch(filename)
            exportVersion=null
        }
    }
    if(deleting)AlertDialog(onDismissRequest={deleting=false},title={Text("删除这份方案？")},text={Text("“${plan.text("name") }”将从你的方案列表移除，Web端也会同步删除。不会删除考生档案。")},confirmButton={TextButton(onClick={deleting=false;m.deletePlan()}){Text("确认删除")}},dismissButton={TextButton(onClick={deleting=false}){Text("保留方案")}})
    if(reload)AlertDialog(onDismissRequest={reload=false},title={Text("载入最新方案？")},text={Text("未保存的本机编辑将被替换。")},confirmButton={TextButton(onClick={reload=false;m.openPlan(plan.text("id"),discardLocal=true)}){Text("载入")}},dismissButton={TextButton(onClick={reload=false}){Text("取消")}})
}
@Composable fun GenerateScreen(s:AppState,m:AppModel){
    var majors by rememberSaveable{mutableStateOf(s.profile?.obj("preferences")?.text("majors")?:"")};var provinces by rememberSaveable{mutableStateOf("")};var budget by rememberSaveable{mutableStateOf(s.profile?.obj("preferences")?.text("budget")?:"")}
    var strategy by rememberSaveable{mutableStateOf("均衡探索")};var related by rememberSaveable{mutableStateOf(true)};var nearby by rememberSaveable{mutableStateOf(true)};var ai by rememberSaveable{mutableStateOf(true)}
    var fill by rememberSaveable{mutableStateOf(true)}
    Page{Heading("把偏好交给系统","AI 分析关联专业与周边城市，规则筛选后再辅助排序。生成后仍可逐项调整。")
        Panel{Text("2026 · 普通本科批",fontSize=14.sp);Text("112 个志愿位置",fontSize=27.sp)
            Note(s.profile?.let{"${it.text("displayName")} · ${it.text("score","—")}分 · ${it.text("first")}类"}?:"先建立2026报考档案。")
            if(s.profile==null)TextButton(onClick={m.go(Screen.PROFILE)}){Text("填写档案")}
            Field("专业偏好，如计算机",majors,{majors=it},enabled=!s.busy);Field("想去的省份或城市，如北京",provinces,{provinces=it},enabled=!s.busy);Field("学费上限 / 年",budget,{budget=it.filter(Char::isDigit).take(8)},true,!s.busy)
            Toggle("优先填满112项","同组按距离由近到远；先将意向及相关专业扩展到全国，仍不足时补充其他专业，保留选科与学费条件",fill,!s.busy){fill=it}
            Toggle("也考虑相关专业","由 DeepSeek 分析课程、学科与职业方向的关联",related,!s.busy){related=it}
            Toggle("也考虑周边地区","由 DeepSeek 分析周边城市；填满模式还会向更远地区补齐",nearby,!s.busy){nearby=it}
            Choices(listOf("稳妥一些","均衡探索","多一点挑战"),strategy,!s.busy){strategy=it}
            Toggle("DeepSeek 联合推荐","仅向 Java 后端提交请求；向模型发送偏好与候选，不发送姓名、账号、成绩和位次",ai,!s.busy&&s.aiReady){ai=it}
        }
        Note(if(fill)"先使用意向与相关专业补齐，每组按距意向城市的距离排序。AI不可用时仍按规则补齐。" else if(ai&&s.aiReady)"限定偏好模式：保留已填写偏好和开启的 AI 关联方向。" else "限定偏好模式：只匹配原始偏好。")
        if(s.availability?.flag("canGenerate")!=true)Panel{Text("当年资料尚未齐备",fontWeight=FontWeight.SemiBold);Note("缺少完整的2026招生计划时，系统保留档案与查询，不会用2025计划替代生成。");TextButton(onClick=m::availability,enabled=!s.busy){Text("刷新资料状态")}}
        Action(if(s.busy)"正在分析偏好与匹配志愿…" else "生成我的冲稳保方案",!s.busy&&s.profile!=null&&s.availability?.flag("canGenerate")==true){m.generate(json("year" to 2026,"count" to 112,"fillToCapacity" to fill,"strategy" to when(strategy){"稳妥一些"->"SAFE";"多一点挑战"->"REACH";else->"BALANCED"},"majors" to majors,"provinces" to provinces,"budget" to budget.toIntOrNull(),"relatedMajors" to related,"nearbyRegions" to nearby,"aiAssisted" to (ai&&s.aiReady)))}
        if(s.busy){LinearProgressIndicator(modifier=Modifier.fillMaxWidth());Note("正在处理2026资料与AI偏好分析，请稍候。方案保存完成后会自动打开。")}
        Note("填满模式下，全国符合选科、学费和投档参考条件的选项仍不够112项时会说明原因。冲稳保为投档数据参考分层，不是录取概率；还需结合体检、语种等专业要求。")
    }
}
@Composable private fun ExpansionSummary(expansion:com.google.gson.JsonObject){
    var expanded by remember(expansion){mutableStateOf(false)}
    Panel{
        if(expansion.text("status")!="APPLIED")Note(expansion.text("reason"))
        else{
            val majors=expansion.rows("majors");val regions=expansion.rows("regions")
            Text("DeepSeek 关联分析",fontWeight=FontWeight.SemiBold)
            Note("${majors.size} 个专业方向 · ${regions.size} 个周边城市 · 原始偏好优先")
            TextButton(onClick={expanded=!expanded}){Text(if(expanded)"收起关联理由" else "查看关联理由")}
            if(expanded){
                Note(expansion.text("scope"))
                majors.forEach{Text(it.text("name"),fontWeight=FontWeight.Medium);Note(it.text("reason"))}
                regions.forEach{region->
                    Text("${region.text("province")} · ${region.text("city")}",fontWeight=FontWeight.Medium);Note(region.text("reason"))
                    region.getAsJsonArray("schools")?.let{schools->Note(schools.joinToString("、"){it.asString})}
                }
                if(majors.isEmpty()&&regions.isEmpty())Note("没有匹配到适用的 AI 关联方向，是否补齐取决于生成时的填满设置。")
                Note("关联内容为 AI 建议，可移除不感兴趣的专业，或关闭扩展后重新生成。")
            }
        }
    }
}
@Composable fun Toggle(title:String,note:String,checked:Boolean,enabled:Boolean,onChange:(Boolean)->Unit){Row(verticalAlignment=Alignment.CenterVertically){Column(Modifier.weight(1f)){Text(title,fontSize=14.sp);Note(note)};Switch(checked,onChange,enabled=enabled)}}
@Composable fun ChatScreen(s:AppState,m:AppModel){
    var input by rememberSaveable{mutableStateOf("")}
    Page{Heading("把复杂的问题，聊清楚。","从专业选择到志愿思路，和你的 AI 顾问聊一聊。")
        Note(if(s.aiReady)"DeepSeek · 由 Java 服务端连接" else "服务端尚未配置 AI，请先在电脑上完成配置")
        if(s.chats.isEmpty())Column(verticalArrangement=Arrangement.spacedBy(8.dp)){listOf("计算机和软件工程有什么不同？","冲稳保应该怎样搭配？","选专业时需要了解哪些信息？").forEach{TextButton(onClick={input=it},enabled=!s.busy){Text(it)}}}
        s.chats.forEach{c->Surface(color=if(c.role=="user")Color(0xFFE2EAF5) else Color.White,shape=androidx.compose.foundation.shape.RoundedCornerShape(20.dp)){Column(Modifier.fillMaxWidth().padding(18.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){Note(if(c.role=="user")"你" else "AI顾问");Text(c.content,fontSize=15.sp,lineHeight=25.sp)}}}
        OutlinedTextField(input,{input=it.take(1500)},label={Text("说说你正在考虑的问题")},modifier=Modifier.fillMaxWidth(),minLines=3,maxLines=7,enabled=!s.busy)
        Action(if(s.busy)"正在思考…" else "发送问题",!s.busy&&s.aiReady&&input.isNotBlank()){m.chat(input.trim())}
        if(s.chats.isNotEmpty())TextButton(onClick={m.clearChat();input=""},enabled=!s.busy){Text("清空当前对话")}
        Note("仅发送你输入的对话；不自动发送账号或报考档案。当前对话只在本次应用会话保留。AI 回答不替代官方政策，也不会自动修改方案。")
    }
}
