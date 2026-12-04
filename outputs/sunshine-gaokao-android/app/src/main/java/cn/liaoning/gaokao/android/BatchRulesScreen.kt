package cn.liaoning.gaokao.android

import androidx.compose.foundation.layout.*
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
internal fun BatchRulesScreen(read:suspend(List<String>)->JsonObject){
    var chosen by rememberSaveable(stateSaver=androidx.compose.runtime.saveable.listSaver<List<String>,String>(save={it},restore={it.toList()})){mutableStateOf(emptyList())}
    var options by remember{mutableStateOf(emptyList<JsonObject>())}
    var open by remember{mutableStateOf(false)}
    var retry by remember{mutableIntStateOf(0)}
    var result by remember(chosen,retry){mutableStateOf<JsonObject?>(null)}
    var error by remember(chosen,retry){mutableStateOf("")}
    LaunchedEffect(chosen,retry){
        try{val data=read(chosen);result=data;options=data.rows("choices")}
        catch(e:CancellationException){throw e}
        catch(e:Exception){error=(e as? ApiFailure)?.message ?: "未能读取批次规则，请重试。"}
    }
    val byId=options.associateBy{it.text("id")}
    Page{
        Heading("志愿数量与兼报限制","2026 辽宁 · 选择填报批次与征集轮次")
        Panel{
            Box{
                OutlinedButton(enabled=options.size>chosen.size,onClick={open=true}){Text("添加填报批次")}
                DropdownMenu(expanded=open,onDismissRequest={open=false},modifier=Modifier.heightIn(max=380.dp)){
                    options.filterNot{it.text("id") in chosen}.forEach{row->
                        DropdownMenuItem(text={Text(row.text("label"))},onClick={chosen=chosen+row.text("id");open=false})
                    }
                }
            }
            chosen.forEach{id->byId[id]?.let{c->
                Row(Modifier.fillMaxWidth()){
                    Column(Modifier.weight(1f)){
                        Text(c.text("label"),fontWeight=FontWeight.SemiBold)
                        Note("最多 "+c.num("capacity")+" 个"+c.text("unit")+"志愿"+
                            if(c.num("majorsPerSchool")>0)"，每校 "+c.num("majorsPerSchool")+" 个专业及专业服从选项" else "")
                        if(id=="earlyA1")Note("香港中文大学、综合评价录取院校除外")
                    }
                    TextButton(onClick={chosen=chosen-id}){Text("移除")}
                }
            }}
        }
        when{
            error.isNotEmpty()->Panel{Text(error);TextButton(onClick={retry++}){Text("重新读取")}}
            result==null->LinearProgressIndicator(modifier=Modifier.fillMaxWidth())
            else->{
                if(chosen.size>=2){
                    val conflicts=result!!.rows("conflicts")
                    Panel{
                        if(conflicts.isEmpty())Text("当前组合未触发公告列出的批次兼报限制。报考资格还需符合院校及专业要求。")
                        else{
                            Text("以下组合不能兼报",fontWeight=FontWeight.SemiBold)
                            conflicts.forEach{pair->
                                Text(byId[pair.text("left")]?.text("label")+" 与 "+byId[pair.text("right")]?.text("label"))
                                Note("公告第 "+pair.num("clause")+" 项限制")
                            }
                        }
                    }
                }
                SourceButton(result!!.text("source"),"查看 2026 辽宁志愿设置与兼报规定")
            }
        }
    }
}
