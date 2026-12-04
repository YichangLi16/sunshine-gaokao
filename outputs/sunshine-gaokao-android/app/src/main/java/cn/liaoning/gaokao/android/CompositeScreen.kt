package cn.liaoning.gaokao.android

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import cn.liaoning.gaokao.android.data.*
import com.google.gson.JsonObject
import kotlinx.coroutines.CancellationException

data class CompositeInput(val track:String,val direction:String,val batch:String,val subject:String,val culture:String,val professional:String){
    fun path()="/explore/track-composite?track="+encoded(track)+"&direction="+encoded(direction)+"&batch="+encoded(batch)+
        "&subject="+encoded(subject)+"&culture="+encoded(culture)+"&professional="+encoded(professional)
}

@Composable
internal fun CompositeScreen(track:String,load:suspend(String)->JsonObject,calculate:suspend(CompositeInput)->JsonObject){
    var retry by remember{mutableIntStateOf(0)}
    var rules by remember(track,retry){mutableStateOf<JsonObject?>(null)}
    var issue by remember(track,retry){mutableStateOf("")}
    LaunchedEffect(track,retry){
        try{rules=load(track)}catch(e:CancellationException){throw e}
        catch(e:Exception){issue=(e as? ApiFailure)?.message ?: "未能读取测算规则。"}
    }
    var picked by rememberSaveable(track){mutableStateOf("")}
    var batch by rememberSaveable(track){mutableStateOf("undergrad")}
    var subject by rememberSaveable(track){mutableStateOf("物理类")}
    var culture by rememberSaveable(track){mutableStateOf("")}
    var professional by rememberSaveable(track){mutableStateOf("")}
    val directions=rules?.rows("directions").orEmpty()
    val direction=directions.find{it.text("id")==picked} ?: directions.firstOrNull()
    val form=CompositeInput(track,direction?.text("id").orEmpty(),batch,subject,culture,professional)
    var ticket by remember(form){mutableIntStateOf(0)}
    var response by remember(form,ticket){mutableStateOf<JsonObject?>(null)}
    var failure by remember(form,ticket){mutableStateOf("")}
    LaunchedEffect(form,ticket){
        if(ticket==0)return@LaunchedEffect
        try{response=calculate(form)}catch(e:CancellationException){throw e}
        catch(e:Exception){failure=(e as? ApiFailure)?.message ?: "测算未完成，请再试一次。"}
    }
    Page{
        Heading("投档综合分测算","2026 辽宁 · "+if(track=="art")"艺术类" else "体育类")
        if(issue.isNotBlank()){
            Panel{Text(issue);TextButton(onClick={retry++}){Text("重新读取规则")}}
        }else if(rules==null)LinearProgressIndicator(modifier=Modifier.fillMaxWidth())
        else{
            val settings=checkNotNull(rules)
            Note(settings.text("scope"))
            Panel{
                Text("报考条件",fontWeight=FontWeight.SemiBold)
                var open by remember{mutableStateOf(false)}
                if(directions.size>1)Box{
                    OutlinedButton(onClick={open=true}){Text("统考方向 · "+direction?.text("label").orEmpty())}
                    DropdownMenu(expanded=open,onDismissRequest={open=false},modifier=Modifier.heightIn(max=350.dp)){
                        directions.forEach{d->DropdownMenuItem(text={Text(d.text("label"))},onClick={picked=d.text("id");open=false})}
                    }
                }else if(direction!=null)Text(direction.text("label"))
                Choices(listOf("本科批","高职（专科）批"),if(batch=="undergrad")"本科批" else "高职（专科）批"){
                    batch=if(it=="本科批")"undergrad" else "vocational"
                }
                Choices(listOf("物理类","历史类"),subject){subject=it}
                val cultureMax=settings.num("cultureInputMax")
                val proMax=settings.num("professionalMax")
                OutlinedTextField(culture,{if(it.length<=3&&it.all{c->c in '0'..'9'})culture=it},
                    label={Text("文化成绩（含适用加分）")},supportingText={Text("0–"+cultureMax+" 分")},
                    keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number),modifier=Modifier.fillMaxWidth(),singleLine=true)
                OutlinedTextField(professional,{if(it.length<=5&&it.all{c->c in '0'..'9'||c=='.'})professional=it},
                    label={Text("专业总成绩")},supportingText={Text("0–"+proMax+" 分，最多一位小数")},
                    keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal),modifier=Modifier.fillMaxWidth(),singleLine=true)
                val valid=direction!=null && culture.toIntOrNull()?.let{it in 0..cultureMax}==true &&
                    professional.matches(Regex("[0-9]{1,3}([.][0-9])?")) && professional.toBigDecimal()<=proMax.toBigDecimal()
                val loading=ticket>0&&response==null&&failure.isEmpty()
                Action(if(loading)"正在测算…" else "计算综合分",valid&&!loading){ticket++}
                if(failure.isNotBlank())Text(failure,color=MaterialTheme.colorScheme.error)
            }
            response?.let{r->
                Panel{
                    when(r.text("status")){
                        "SCORED"->Value("投档综合分",r.text("composite"))
                        "BELOW_LINES"->Text("未同时达到文化和专业成绩要求",fontWeight=FontWeight.SemiBold)
                        else->Text("当前条件暂时无法计算。")
                    }
                    Text("文化控制线 "+r.text("cultureLine")+" 分 · "+if(r.flag("culturePassed"))"已达到" else "未达到")
                    Text("专业合格线 "+r.text("professionalLine")+" 分 · "+if(r.flag("professionalPassed"))"已达到" else "未达到")
                    Note("专业总成绩达到 "+r.text("professionalPassFrom")+" 分起按合格线口径处理。")
                    Text(r.text("formula"));Note(r.text("rounding"))
                }
            }
            Panel{
                Text("省级公告",fontWeight=FontWeight.SemiBold)
                (response?:settings).rows("sources").forEach{source->SourceButton(source.text("url"),source.text("title"))}
            }
        }
    }
}
