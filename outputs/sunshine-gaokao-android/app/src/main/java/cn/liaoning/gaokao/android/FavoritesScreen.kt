package cn.liaoning.gaokao.android

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cn.liaoning.gaokao.android.data.*

@Composable
internal fun FavoritesScreen(s:AppState,m:AppModel){
    var id by rememberSaveable(s.user?.text("id")){mutableStateOf("")}
    var version by rememberSaveable{mutableStateOf("")}
    var draft by rememberSaveable{mutableStateOf("")}
    var deleting by rememberSaveable{mutableStateOf(false)}
    val editing=s.favorites.find{it.text("id")==id}
    BackHandler(id.isNotEmpty() && !s.busy){id="";m.dismissNotice()}
    LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(20.dp),verticalArrangement=Arrangement.spacedBy(14.dp)){
        item{
            Heading("我的备选","2026 辽宁普通本科 · "+s.favorites.size+" 个备选专业")
            TextButton(onClick=m::refreshFavorites,enabled=!s.busy){Text("刷新备选")}
        }
        if(s.favoritesLoaded && s.favorites.isEmpty())item{
            Panel{Text("还没有备选专业");Note("在院校的专业详情里，点「存为备选」即可在这里写下取舍理由。");Action("查院校与专业",!s.busy){m.go(Screen.SCHOOLS)}}
        }
        items(s.favorites,key={it.text("id")}){row->
            Panel{
                Note(row.text("school")+" · "+row.text("subject"))
                Text(row.text("major"),fontWeight=FontWeight.SemiBold)
                if(row.text("note").isNotEmpty())Text(row.text("note"))
                if(!row.flag("available"))Note("此版本招生选项已归档")
                if(id==row.text("id") && !deleting){
                    val changed=version!=row.text("version")
                    OutlinedTextField(value=draft,onValueChange={if(it.length<=500)draft=it},label={Text("我的取舍理由")},
                        supportingText={Text(draft.length.toString()+" / 500")},modifier=Modifier.fillMaxWidth(),minLines=2,maxLines=6)
                    if(s.conflict && !changed)TextButton(onClick=m::refreshFavorites,enabled=!s.busy){Text("读取最新备注")}
                    if(changed){
                        Note("最新备注："+row.text("note").ifBlank{"（空）"})
                        TextButton(onClick={version=row.text("version");m.dismissNotice()}){Text("已核对最新备注")}
                    }
                    Row{
                        TextButton(enabled=!s.busy && !changed && !s.conflict,onClick={m.saveFavoriteNote(id,version,draft){id=""}}){Text("保存备注")}
                        TextButton(enabled=!s.busy,onClick={id="";m.dismissNotice()}){Text("取消")}
                    }
                }else Row{
                    TextButton(enabled=!s.busy,onClick={
                        m.dismissNotice();deleting=false;version=row.text("version");draft=row.text("note");id=row.text("id")
                    }){Text(if(row.text("note").isEmpty())"添加备注" else "编辑备注")}
                    TextButton(enabled=!s.busy,onClick={
                        m.dismissNotice();deleting=true;version=row.text("version");id=row.text("id")
                    }){Text("移除备选")}
                }
            }
        }
    }
    if(id.isNotEmpty() && deleting && editing!=null){
        val changed=version!=editing.text("version")
        AlertDialog(onDismissRequest={if(!s.busy)id=""},
            title={Text("移除备选及备注？")},
            text={Column(verticalArrangement=Arrangement.spacedBy(8.dp)){
                Text(editing.text("school")+" · "+editing.text("major"))
                s.error?.let{Text(it,color=MaterialTheme.colorScheme.error)}
                if(s.conflict && !changed)TextButton(onClick=m::refreshFavorites,enabled=!s.busy){Text("读取最新备注")}
                if(changed){
                    Text("最新备注："+editing.text("note").ifBlank{"（空）"})
                    TextButton(onClick={version=editing.text("version");m.dismissNotice()}){Text("已核对最新备注")}
                }
            }},
            confirmButton={TextButton(enabled=!s.busy && !changed && !s.conflict,onClick={
                m.removeFavorite(id,version){id=""}
            }){Text("确认移除")}},
            dismissButton={TextButton(enabled=!s.busy,onClick={id="";m.dismissNotice()}){Text("取消")}}
        )
    }
}
