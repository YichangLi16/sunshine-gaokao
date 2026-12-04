package cn.liaoning.gaokao.android

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import cn.liaoning.gaokao.android.data.*
import com.google.gson.JsonObject
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

internal fun trackError(e:Exception):String=when{
    e is ApiFailure && e.status==409->"草案已在另一端更新。请重新打开最新草案，再核对本次修改。"
    e is ApiFailure->e.message
    else->"连接失败，请检查服务后重试。"
}

@Composable
internal fun CatalogTrackCheck(option:JsonObject,signedIn:Boolean,model:AppModel){
    Page{
        Heading("核对报考条件",option.text("school")+" · "+option.text("major"))
        TrackCheckForm(option,JsonObject(),signedIn,model,"加入专项草案",onSave={entry->
            val selected=entry.obj("qualification")!!.obj("option")!!
            val matches=model.trackDraftList().filter{trackDraftScope(it)==trackDraftScope(selected)}
            check(matches.size<=1)
            val draft=matches.firstOrNull()?.let{model.trackDraft(it.text("id"))}
            val entries=draft?.rows("entries").orEmpty().toMutableList()
            if(entries.any{it.text("optionRef")==entry.text("optionRef")})
                throw ApiFailure(422,"ALREADY_ADDED","这项已在草案中，可进入我的专项草案修改条件。")
            val lastSchool=entries.indexOfLast{it.obj("qualification")?.obj("option")?.text("schoolCode")==selected.text("schoolCode")}
            if(draft!=null && draft.num("majorsPerSchool")>0 && lastSchool>=0)entries.add(lastSchool+1,entry) else entries.add(entry)
            model.saveTrackDraft(trackDraftBody(draft,entries))
            model.go(Screen.TRACK_DRAFTS)
        })
        if(signedIn)TextButton(onClick={model.go(Screen.TRACK_DRAFTS)}){Text("打开我的专项草案")}
    }
}

@Composable
internal fun TrackCheckForm(
    option:JsonObject,initial:JsonObject,signedIn:Boolean,model:AppModel,saveLabel:String,
    onSave:suspend (JsonObject)->Unit
){
    val track=option.text("track")
    var first by remember{mutableStateOf(initial.text("first"))}
    var seconds by remember{mutableStateOf(initial.getAsJsonArray("seconds")?.map{it.asString}.orEmpty())}
    var english by remember{mutableStateOf(initial.text("englishScore"))}
    var interview by remember{mutableStateOf(initial.text("interview"))}
    var culture by remember{mutableStateOf(initial.text("culture"))}
    var professional by remember{mutableStateOf(initial.text("professional"))}
    var direction by remember{mutableStateOf(initial.text("direction"))}
    var directions by remember(track){mutableStateOf(emptyList<JsonObject>())}
    var formulaIssue by remember(track){mutableStateOf("")}
    var reload by remember{mutableIntStateOf(0)}
    val arts=track=="art" || option.text("batch").contains("艺术")
    val sport=track=="sport" || option.text("batch").contains("体育")
    LaunchedEffect(arts,sport,reload){
        if(arts||sport)try{
            directions=model.trackFormula(if(arts)"art" else "sport").rows("directions");formulaIssue=""
        }catch(e:CancellationException){throw e}catch(e:Exception){formulaIssue=trackError(e)}
    }
    val facts=json().apply{
        if(first.isNotEmpty())addProperty("first",first)
        if(seconds.isNotEmpty())add("seconds",json("list" to seconds).get("list"))
        english.toIntOrNull()?.let{addProperty("englishScore",it)}
        if(interview.isNotEmpty())addProperty("interview",interview)
        culture.toIntOrNull()?.let{addProperty("culture",it)}
        professional.toDoubleOrNull()?.takeIf{it.isFinite()}?.let{addProperty("professional",it)}
        if(direction.isNotEmpty())addProperty("direction",direction)
    }
    val valid=(english.isEmpty()||english.toIntOrNull() in 0..150) &&
        (culture.isEmpty()||culture.toIntOrNull() in 0..750) &&
        (professional.isEmpty()||professional.toDoubleOrNull()?.let{it.isFinite()&&it>=0}==true)
    var result by remember(facts.toString()){mutableStateOf<JsonObject?>(null)}
    var busy by remember{mutableStateOf(false)}
    var error by remember{mutableStateOf("")}
    val scope=rememberCoroutineScope()
    Panel{
        Note(option.text("batch")+" · "+option.text("subject")+" · "+option.text("requirement").ifBlank{"见招生说明"})
        option.text("note").takeIf{it.isNotBlank()}?.let{Note(it)}
        Text("首选科目")
        Choices(listOf("未填","物理","历史"),first.ifEmpty{"未填"},!busy){first=if(it=="未填")"" else it}
        Text("再选科目（最多两科）")
        Row(horizontalArrangement=Arrangement.SpaceEvenly,modifier=Modifier.fillMaxWidth()){
            listOf("化学","生物","思想政治","地理").forEach{v->
                FilterChip(v in seconds,{seconds=if(v in seconds) seconds-v else seconds+v},
                    enabled=!busy&&(v in seconds||seconds.size<2),label={Text(v)})
            }
        }
        Field("英语成绩（选填）",english,{english=it},true,!busy)
        Text("面试结果")
        val interviews=mapOf("" to "未填","passed" to "合格","failed" to "未通过")
        Choices(interviews.values.toList(),interviews[interview].orEmpty(),!busy){v->interview=interviews.entries.first{it.value==v}.key}
        if(arts||sport){
            Text("统考方向")
            Choices(listOf("未填")+directions.map{it.text("label")},directions.firstOrNull{it.text("id")==direction}?.text("label")?:"未填",!busy){v->direction=directions.firstOrNull{it.text("label")==v}?.text("id").orEmpty()}
            if(formulaIssue.isNotEmpty())TextButton(onClick={reload++}){Text("重试读取统考方向")}
            Field("文化成绩（选填）",culture,{culture=it},true,!busy)
            Field("专业成绩（选填）",professional,{professional=it},true,!busy)
        }
        if(!valid)Text("请检查输入的分数。",color=MaterialTheme.colorScheme.error)
        OutlinedButton(onClick={busy=true;error="";scope.launch{
            try{result=model.trackQualification(option.text("optionRef"),facts)}
            catch(e:CancellationException){throw e}catch(e:Exception){error=trackError(e)}finally{busy=false}
        }},enabled=!busy&&valid,modifier=Modifier.fillMaxWidth()){Text("核对已填条件")}
    }
    val assessed=result
    if(assessed!=null)Panel{
        QualificationResult(assessed)
        if(!signedIn){
            TextButton(onClick={model.go(Screen.LOGIN)}){Text("登录后保存专项草案")}
        }else if(assessed.text("status")!="MISMATCH"){
            Action(saveLabel,!busy){
                busy=true;error="";scope.launch{
                    try{onSave(json("optionRef" to option.text("optionRef"),"facts" to facts,"qualification" to assessed))}
                    catch(e:CancellationException){throw e}catch(e:Exception){error=trackError(e)}finally{busy=false}
                }
            }
        }
    }
    if(busy)LinearProgressIndicator(Modifier.fillMaxWidth())
    if(error.isNotEmpty())Text(error,color=MaterialTheme.colorScheme.error)
}

@Composable internal fun QualificationResult(q:JsonObject){
    Text(trackStatus(q.text("status")),style=MaterialTheme.typography.titleMedium)
    q.rows("checks").forEach{row->
        Text(row.text("label")+" · "+trackStatus(row.text("status")))
        Note(listOf(row.text("message"),row.text("evidence")).filter{it.isNotBlank()}.distinct().joinToString("　"))
    }
}

