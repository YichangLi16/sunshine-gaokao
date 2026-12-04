package cn.liaoning.gaokao.android

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.compose.BackHandler
import androidx.compose.animation.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import cn.liaoning.gaokao.android.data.*

val Ink=Color(0xFF243247)
val Muted=Color(0xFF5A687B)
val Blue=Color(0xFF426DA8)
val Ground=Color(0xFFF0F3F8)
class MainActivity:ComponentActivity() {
    override fun onCreate(savedInstanceState:Bundle?) {super.onCreate(savedInstanceState);enableEdgeToEdge();setContent{SunshineApp()}}
}
@Composable fun SunshineApp(model:AppModel=viewModel()) {
    val s by model.state.collectAsStateWithLifecycle()
    val publicPages=key(s.server){androidx.compose.runtime.saveable.rememberSaveableStateHolder()}
    MaterialTheme(colorScheme=lightColorScheme(primary=Blue,onPrimary=Color.White,background=Ground,surface=Color.White,onSurface=Ink,onSurfaceVariant=Muted,secondaryContainer=Color(0xFFE5ECF5))) {
        BackHandler(s.screen!=Screen.HOME&&s.server.isNotBlank()){model.back()}
        if(s.confirmLeave)AlertDialog(onDismissRequest=model::cancelLeave,title={Text("保留当前编辑？")},text={Text("还有未保存的修改，离开后不会写入服务端。")},confirmButton={TextButton(onClick=model::leave){Text("放弃修改并离开")}},dismissButton={TextButton(onClick=model::cancelLeave){Text("继续编辑")}})
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xFFE6EDF8),Ground,Color(0xFFF8FAFC))))) {
            Scaffold(containerColor=Color.Transparent,topBar={
                Row(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal=20.dp,vertical=10.dp),verticalAlignment=Alignment.CenterVertically){
                    if(s.screen in listOf(Screen.HOME,Screen.SCHOOLS,Screen.PLANS,Screen.AI)) Icon(Icons.Outlined.WbSunny,"阳光高考",Modifier.size(26.dp),tint=Ink)
                    else IconButton(onClick=model::back,enabled=!s.busy){Icon(Icons.AutoMirrored.Outlined.ArrowBack,"返回")}
                    Column(Modifier.weight(1f).padding(start=10.dp)){Text("阳光高考",fontWeight=FontWeight.Bold,fontSize=18.sp);Text("辽宁 · 2026",fontSize=12.sp,color=Muted)}
                    IconButton(onClick={model.go(Screen.SETTINGS)},enabled=!s.busy){Icon(Icons.Outlined.Settings,"连接设置")}
                    IconButton(onClick={model.go(if(s.user==null)Screen.LOGIN else Screen.PROFILE)},enabled=!s.busy){Icon(Icons.Outlined.AccountCircle,if(s.user==null)"登录账号" else "我的档案")}
                }
            },bottomBar={
                Surface(color=Color.White.copy(alpha=.88f),shape=RoundedCornerShape(28.dp),border=BorderStroke(1.dp,Color.White),shadowElevation=8.dp,modifier=Modifier.navigationBarsPadding().padding(horizontal=16.dp,vertical=8.dp)){
                    Row(Modifier.fillMaxWidth().padding(6.dp),horizontalArrangement=Arrangement.SpaceEvenly){
                        listOf(Triple(Screen.HOME,"我的空间",Icons.Outlined.Home),Triple(Screen.SCHOOLS,"找大学",Icons.Outlined.School),Triple(Screen.PLANS,"志愿方案",Icons.Outlined.Description),Triple(Screen.AI,"AI顾问",Icons.Outlined.AutoAwesome)).forEach{(screen,label,icon)->
                            val selected=s.screen==screen || (screen==Screen.SCHOOLS&&s.screen in listOf(Screen.SCHOOL,Screen.MAJOR)) || (screen==Screen.PLANS&&s.screen in listOf(Screen.PLAN,Screen.GENERATE))
                            val tint by animateColorAsState(if(selected)Ink else Muted,label="navTint")
                            Column(Modifier.weight(1f).clip(RoundedCornerShape(24.dp)).background(if(selected)Color(0xFFE9EEF5) else Color.Transparent).clickable(enabled=!s.busy){model.tab(screen)}.padding(vertical=9.dp),horizontalAlignment=Alignment.CenterHorizontally){Icon(icon,null,tint=tint,modifier=Modifier.size(22.dp));Text(label,fontSize=11.sp,color=tint)}
                        }
                    }
                }
            }) { padding ->
                Column(Modifier.padding(padding).fillMaxSize()) {
                    if(s.busy)LinearProgressIndicator(Modifier.fillMaxWidth(),color=Blue)
                    s.error?.let { text ->
                        Surface(color=Color(0xFFFFF1E9),modifier=Modifier.fillMaxWidth().padding(horizontal=20.dp,vertical=4.dp),shape=RoundedCornerShape(16.dp)){
                            Column(Modifier.padding(14.dp)){Text(text,color=Color(0xFF8C4228),fontSize=13.sp)
                                if(s.conflict) {Text("你的编辑仍保留。可在编辑页确认后载入最新版本。",fontSize=12.sp);if(s.screen==Screen.PROFILE)TextButton(onClick=model::reloadProfile){Text("载入最新版本")}}
                                else TextButton(onClick={if(s.screen==Screen.SCHOOLS)model.search(s.query) else model.dismissNotice()}){Text(if(s.screen==Screen.SCHOOLS)"重新查询" else "知道了")}
                            }
                        }
                    }
                    s.notice?.let{Text(it,Modifier.fillMaxWidth().clickable{model.dismissNotice()}.padding(horizontal=24.dp,vertical=8.dp),color=Blue,fontSize=13.sp)}
                    AnimatedContent(s.screen,transitionSpec={fadeIn()+slideInHorizontally{it/14} togetherWith fadeOut()},label="page") { screen ->
                        when(screen){
                            Screen.HOME->HomeScreen(s,model)
                            Screen.LOGIN->LoginScreen(s,model)
                            Screen.SETTINGS->SettingsScreen(s,model)
                            Screen.PROFILE->ProfileScreen(s,model)
                            Screen.TRACKS->publicPages.SaveableStateProvider("tracks"){TrackScreen(model::trackPlans,model::trackScore,{model.go(Screen.BATCH_RULES)},model::openComposite,model::openTrackCheck,{model.go(Screen.TRACK_DRAFTS)})}
                            Screen.TRACK_CHECK->s.trackOption?.let{option->key(s.server,s.user?.text("id"),option.text("optionRef")){CatalogTrackCheck(option,s.user!=null,model)}}
                            Screen.TRACK_DRAFTS->if(s.user!=null)key(s.server,s.user?.text("id")){TrackDraftsScreen(model)}
                            Screen.COMPOSITE->key(s.server,s.compositeTrack){CompositeScreen(s.compositeTrack,model::trackFormula,model::composite)}
                            Screen.BATCH_RULES->key(s.server){BatchRulesScreen(model::batchRules)}
                            Screen.SCHOOLS->SchoolsScreen(s,model)
                            Screen.SCHOOL->SchoolScreen(s,model)
                            Screen.MAJOR->MajorScreen(s,model)
                            Screen.FAVORITES->FavoritesScreen(s,model)
                            Screen.PLANS->PlansScreen(s,model)
                            Screen.PLAN->PlanScreen(s,model)
                            Screen.GENERATE->GenerateScreen(s,model)
                            Screen.AI->ChatScreen(s,model)
                        }
                    }
                }
            }
        }
    }
}
@Composable fun Page(content:@Composable ColumnScope.()->Unit){Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(20.dp),verticalArrangement=Arrangement.spacedBy(18.dp),content=content)}
@Composable fun Heading(title:String,subtitle:String=""){Column(verticalArrangement=Arrangement.spacedBy(8.dp)){Text(title,fontSize=27.sp,fontWeight=FontWeight.SemiBold,lineHeight=34.sp);if(subtitle.isNotBlank())Text(subtitle,fontSize=14.sp,color=Muted,lineHeight=22.sp)}}
@Composable fun Panel(modifier:Modifier=Modifier,content:@Composable ColumnScope.()->Unit){Surface(modifier.fillMaxWidth(),shape=RoundedCornerShape(24.dp),color=Color.White.copy(alpha=.92f)){Column(Modifier.padding(20.dp),verticalArrangement=Arrangement.spacedBy(14.dp),content=content)}}
@Composable fun Action(text:String,enabled:Boolean=true,onClick:()->Unit){Button(onClick=onClick,enabled=enabled,modifier=Modifier.fillMaxWidth().heightIn(min=50.dp),colors=ButtonDefaults.buttonColors(containerColor=Ink),shape=RoundedCornerShape(18.dp)){Text(text,fontSize=15.sp)}}
@Composable fun Note(text:String){Text(text,fontSize=12.sp,lineHeight=19.sp,color=Muted)}
@Composable fun Value(label:String,value:String,modifier:Modifier=Modifier){Column(modifier,verticalArrangement=Arrangement.spacedBy(7.dp)){Text(label,color=Muted,fontSize=12.sp);Text(value,fontSize=28.sp,fontWeight=FontWeight.Normal)}}
@Composable fun Choices(values:List<String>,selected:String,enabled:Boolean=true,onSelect:(String)->Unit){Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(8.dp)){values.forEach{FilterChip(selected==it,onClick={onSelect(it)},enabled=enabled,label={Text(it)})}}}
