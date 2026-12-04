package cn.liaoning.gaokao.android

import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import cn.liaoning.gaokao.android.data.*
import com.google.gson.JsonObject
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

@Composable internal fun TrackDraftsScreen(model:AppModel) {
    var summaries by remember{mutableStateOf(emptyList<JsonObject>())}
    var draft by remember{mutableStateOf<JsonObject?>(null)}
    var editRef by remember{mutableStateOf("")}
    var busy by remember{mutableStateOf(false)}
    var initialized by remember{mutableStateOf(false)}
    var stale by remember{mutableStateOf(false)}
    var error by remember{mutableStateOf("")}
    var delete by remember{mutableStateOf(false)}
    var removeRef by remember{mutableStateOf("")}
    val scope=rememberCoroutineScope()
    val file=rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json"),model::finishExport)
    fun request(block:suspend ()->Unit){
        if(busy)return
        busy=true;error="";scope.launch{
            try{block();stale=false}catch(e:CancellationException){throw e}catch(e:Exception){
                stale=e is ApiFailure && e.status==409;error=trackError(e)
            }finally{busy=false}
        }
    }
    suspend fun listDrafts(){
        val items=model.trackDraftList()
        summaries=items;draft=null;editRef="";initialized=true
    }
    LaunchedEffect(Unit){request{listDrafts()}}
    val current=draft
    val entries=current?.rows("entries").orEmpty()
    val editing=entries.firstOrNull{editRef.isNotBlank()&&it.text("optionRef")==editRef}
    BackHandler(current!=null){if(!busy){if(editRef.isNotEmpty())editRef="" else request{listDrafts()}}}
    if(editing!=null){
        val option=editing.obj("qualification")?.obj("option")?:return
        key(editRef,current?.num("version")){
            Page{
                Heading("重新核对",option.text("school")+" · "+option.text("major"))
                TrackCheckForm(option,editing.obj("facts") ?: JsonObject(),true,model,"保存本项条件",onSave={item->
                    val updated=entries.map{if(it.text("optionRef")==editRef)item else it}
                    draft=model.saveTrackDraft(trackDraftBody(current,updated));editRef=""
                })
                TextButton(onClick={editRef=""}){Text("返回草案")}
            }
        }
        return
    }
    LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(18.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
        item{Heading("我的专项草案",current?.let{it.text("batch")+" · "+it.text("subject")} ?: "提前批、艺术、体育与各次征集")}
        if(busy)item{LinearProgressIndicator(Modifier.fillMaxWidth())}
        if(error.isNotEmpty())item{Text(error,color=MaterialTheme.colorScheme.error)}
        if(current==null){
            item{TextButton(onClick={request{listDrafts()}},enabled=!busy){Text("刷新专项草案")}}
            if(initialized&&summaries.isEmpty())item{Panel{Text("还没有专项草案");Note("在专项与征集中选择院校专业，核对条件后可加入对应批次。");Action("查看专项与征集",!busy){model.go(Screen.TRACKS)}}}
            items(summaries,key={it.text("id")}){item->
                Panel{
                    Text(item.text("batch")+" · "+item.text("subject"))
                    Note(item.num("itemCount").toString()+" 项 · 第 "+item.num("version")+" 版")
                    item.text("noticeId").takeIf{it.isNotBlank()}?.let{Note("征集公告 "+it)}
                    TextButton(onClick={request{draft=model.trackDraft(item.text("id"))}},enabled=!busy){Text("查看草案")}
                }
            }
        }else{
            val id=current.text("id");val version=current.num("version")
            val editable=!busy&&!stale
            val grouped=current.num("majorsPerSchool")>0
            fun replace(items:List<JsonObject>,adjustments:JsonObject=current.obj("adjustments") ?: JsonObject()){
                request{draft=model.saveTrackDraft(trackDraftBody(current,items,adjustments))}
            }
            item{
                Panel{
                    Text("第 "+version+" 版 · "+entries.size+" 个专业")
                    Note("志愿上限 "+current.num("capacity")+" · 单位 "+current.text("unit")+
                        if(grouped)" · 每校最多 "+current.num("majorsPerSchool")+" 个专业" else "")
                    current.text("noticeId").takeIf{it.isNotBlank()}?.let{Note("征集公告 "+it)}
                    Row{
                        TextButton(onClick={request{draft=model.trackDraft(id)}},enabled=!busy){Text("读取最新版本")}
                        TextButton(onClick={request{model.prepareTrackExport(id,version);file.launch("辽宁专项草案-"+id+"-v"+version+".json")}},enabled=editable){Text("导出核对快照")}
                    }
                    Row{
                        TextButton(onClick={request{listDrafts()}},enabled=!busy){Text("所有专项草案")}
                        TextButton(onClick={delete=true},enabled=editable){Text("删除草案")}
                    }
                }
            }
            itemsIndexed(entries,key={_,it->it.text("optionRef")}){index,entry->
                val q=entry.obj("qualification")?:return@itemsIndexed
                val option=q.obj("option")?:return@itemsIndexed
                val code=option.text("schoolCode")
                fun school(i:Int)=entries.getOrNull(i)?.obj("qualification")?.obj("option")?.text("schoolCode")
                val firstInSchool=school(index-1)!=code
                if(grouped&&firstInSchool)Panel{
                    Text(option.text("school")+" · 专业调剂")
                    val adj=current.obj("adjustments")?.get(code)?.asBoolean
                    val choices=listOf("未选","服从","不服从")
                    Choices(choices,when(adj){true->"服从";false->"不服从";null->"未选"},editable){label->
                        val adjusted=current.obj("adjustments")?.deepCopy() ?: JsonObject()
                        if(label=="未选")adjusted.remove(code) else adjusted.addProperty(code,label=="服从")
                        replace(entries,adjusted)
                    }
                    val groups=entries.groupBy{it.obj("qualification")!!.obj("option")!!.text("schoolCode")}.values.toMutableList()
                    val groupIndex=groups.indexOfFirst{it.first().text("optionRef")==entry.text("optionRef")}
                    fun moveSchool(offset:Int){java.util.Collections.swap(groups,groupIndex,groupIndex+offset);replace(groups.flatten())}
                    Row{
                        TextButton(onClick={moveSchool(-1)},enabled=editable && groupIndex>0){Text("上移院校")}
                        TextButton(onClick={moveSchool(1)},enabled=editable && groupIndex>=0 && groupIndex<groups.lastIndex){Text("下移院校")}
                    }
                }
                Panel{
                    Text((index+1).toString()+"　"+option.text("school")+" · "+option.text("major"))
                    Note(trackStatus(q.text("status"))+" · "+option.text("majorCode"))
                    Row(horizontalArrangement=Arrangement.SpaceBetween,modifier=Modifier.fillMaxWidth()){
                        TextButton(onClick={editRef=entry.text("optionRef")},enabled=editable){Text("重新核对")}
                        TextButton(onClick={replace(entries.toMutableList().apply{java.util.Collections.swap(this,index,index-1)})},enabled=editable&&index>0&&(!grouped||!firstInSchool)){Text("上移")}
                        TextButton(onClick={replace(entries.toMutableList().apply{java.util.Collections.swap(this,index,index+1)})},enabled=editable&&index<entries.lastIndex&&(!grouped||school(index+1)==code)){Text("下移")}
                        TextButton(onClick={removeRef=entry.text("optionRef")},enabled=editable&&entries.size>1){Text("移除")}
                    }
                }
            }
        }
    }
    if(current!=null && (delete||removeRef.isNotBlank()))AlertDialog(
        onDismissRequest={delete=false;removeRef=""},
        title={Text(if(delete)"删除整份专项草案？" else "移除这项专业？")},
        text={Text("本次修改会同步至同一账号的 Web 端。")},
        dismissButton={TextButton(onClick={delete=false;removeRef=""}){Text("取消")}},
        confirmButton={TextButton(onClick={
            if(delete){delete=false;request{model.deleteTrackDraft(current.text("id"),current.num("version"));listDrafts()}}
            else{val ref=removeRef;removeRef="";request{draft=model.saveTrackDraft(trackDraftBody(current,entries.filterNot{it.text("optionRef")==ref}))}}
        }){Text("确认")}}
    )
}

