package cn.liaoning.gaokao.android

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.unit.*
import cn.liaoning.gaokao.android.data.*
import com.google.gson.JsonObject
import kotlin.math.roundToInt

@Composable fun HomeScreen(s:AppState,m:AppModel){
    val first=s.profile?.text("first")?:"物理"
    LaunchedEffect(first){if(s.scoreSubject!=first)m.scores(first)}
    Page{
    Heading(if(s.user==null)"把下一站，留给向往。" else "${s.profile?.text("displayName")?.takeIf{it.isNotBlank()}?:s.user.text("username")}的志愿空间","从成绩出发，看清每一个专业的选择。")
    if(!s.online)Panel{Text("连接你的志愿空间");Note("首次使用请确认电脑 Java 服务已启动。模拟器使用默认地址，真机可在设置中更改。");Action("连接服务",!s.busy){m.connect()}}
    OutlinedButton(onClick={m.go(Screen.TRACKS)},enabled=s.server.isNotBlank()&&!s.busy,modifier=Modifier.fillMaxWidth()){Text("专项与征集")}
    Panel{
        Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){Text("你的报考坐标",Modifier.weight(1f),fontWeight=FontWeight.SemiBold);TextButton(onClick={m.go(Screen.PROFILE)}){Text(if(s.profile==null)"填写成绩" else "修改")}}
        Row(Modifier.fillMaxWidth()) {Value("文化成绩",s.profile?.text("score","—")?:"—",Modifier.weight(1f));Value("个人位次",s.profile?.text("rank","—")?:"—",Modifier.weight(1f))}
        Note(s.profile?.let{it.text("first")+" · "+(it.getAsJsonArray("seconds")?.joinToString(" · "){v->v.asString}?:"")}?:"填写成绩与选科后，可以查看同分位次区间。")
        if(s.scores.isNotEmpty()&&s.scoreSubject==first){Distribution(s.scores,s.profile?.num("score")?:-1);Note("2026 辽宁 · ${first}类成绩分布")}
        Action("生成冲稳保方案",!s.busy){m.go(Screen.GENERATE)}
        if(s.user!=null)OutlinedButton(onClick={m.go(Screen.FAVORITES)},enabled=!s.busy,modifier=Modifier.fillMaxWidth()){Text("我的备选")}
    }
    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(12.dp)){
        Surface(Modifier.weight(1f).clickable{m.go(Screen.SCHOOLS)},shape=RoundedCornerShape(24.dp),color=Color.White){Column(Modifier.padding(20.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){Text("找一所大学",fontWeight=FontWeight.SemiBold);Note("校园、专业与历史位次");Text("去探索 →",color=Blue)}}
        Surface(Modifier.weight(1f).clickable{m.go(Screen.PLANS)},shape=RoundedCornerShape(24.dp),color=Color.White){Column(Modifier.padding(20.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){Text("我的方案",fontWeight=FontWeight.SemiBold);Note(if(s.user!=null)"${s.plans.size} 份个人草案" else "登录后与 Web 同步");Text("去查看 →",color=Blue)}}
    }
    Note("方案为个人报考参考，不保证录取，也不会代替你向官方系统提交志愿。")
}}
@Composable fun LoginScreen(s:AppState,m:AppModel){
    var register by rememberSaveable{mutableStateOf(false)};var name by rememberSaveable{mutableStateOf("")};var password by remember{mutableStateOf("")};var show by remember{mutableStateOf(false)}
    Page{Heading(if(register)"建立你的志愿空间" else "继续你的志愿计划","使用与 Web 相同的账号，档案和方案随时接续。")
        Panel{Choices(listOf("登录","注册"),if(register)"注册" else "登录",!s.busy){register=it=="注册"}
            Field("账号",name,{name=it},enabled=!s.busy)
            OutlinedTextField(password,{password=it},label={Text("密码")},singleLine=true,modifier=Modifier.fillMaxWidth(),enabled=!s.busy,visualTransformation=if(show)VisualTransformation.None else PasswordVisualTransformation(),trailingIcon={TextButton(onClick={show=!show}){Text(if(show)"隐藏" else "显示")}},keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password))
            Note("账号：3–32位字母、数字或下划线；注册密码：12–128位。")
            Action(if(register)"注册并登录" else "登录",!s.busy&&name.isNotBlank()&&password.isNotBlank()){m.auth(register,name.trim(),password)}
        }
        TextButton(onClick={m.go(Screen.SETTINGS)}){Text("无法连接？检查服务地址")}
    }
}
@Composable fun SettingsScreen(s:AppState,m:AppModel){
    var url by remember(s.server){mutableStateOf(s.server)};var logout by remember{mutableStateOf(false)}
    Page{Heading("连接与账号","Android 与 Web 共用 Java 服务和数据库。")
        Panel{Text("Java 服务地址",fontWeight=FontWeight.SemiBold);OutlinedTextField(url,{url=it},label={Text("服务根地址")},singleLine=true,enabled=!s.busy,modifier=Modifier.fillMaxWidth(),keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Uri,autoCorrectEnabled=false));Note(if(BuildConfig.DEBUG)"模拟器可填写 http://10.0.2.2:8081。切换服务后须重新登录。" else "填写项目部署的 HTTPS 根地址，例如 https://gaokao.example.com。切换服务后须重新登录。")
            Action("保存地址并连接",!s.busy){m.changeServer(url)}
            Text(if(s.online)"Java 服务已连接" else "尚未连接",color=if(s.online)Blue else Muted)
            TextButton(onClick=m::connect,enabled=!s.busy){Text("刷新连接与同步资料")}
        }
        Panel{Text(s.user?.text("username")?:"尚未登录",fontWeight=FontWeight.SemiBold);Note("登录会话在本机加密保存。密码和 DeepSeek 密钥不保存在应用中。")
            TextButton(onClick={if(s.user==null)m.go(Screen.LOGIN) else logout=true},enabled=!s.busy){Text(if(s.user==null)"登录 / 注册" else "退出登录")}}
        Note("Android "+BuildConfig.VERSION_NAME+" · 2026 辽宁\n支持普通本科方案、提前批、艺术、体育及征集资料查询。")
    }
    if(logout)AlertDialog(onDismissRequest={logout=false},title={Text("退出当前账号？")},text={Text("将清除本机会话和当前对话，云端档案与方案仍保留。")},confirmButton={TextButton(onClick={logout=false;m.logout()}){Text("退出")}},dismissButton={TextButton(onClick={logout=false}){Text("取消")}})
}
@Composable fun Field(label:String,value:String,onChange:(String)->Unit,number:Boolean=false,enabled:Boolean=true){OutlinedTextField(value,onChange,label={Text(label)},modifier=Modifier.fillMaxWidth(),singleLine=true,enabled=enabled,shape=RoundedCornerShape(14.dp),keyboardOptions=KeyboardOptions(keyboardType=if(number)KeyboardType.Number else KeyboardType.Text))}
@Composable fun ProfileScreen(s:AppState,m:AppModel){
    val p=s.profile;val version=p?.num("version")?:0;val formKey="$version:${s.profileRevision}"
    var name by remember(version){mutableStateOf(p?.text("displayName")?:"")}
    var score by remember(version){mutableStateOf(p?.text("score")?:"")};var rank by remember(version){mutableStateOf(p?.text("rank")?:"")}
    var first by remember(version){mutableStateOf(p?.text("first")?:"物理")}
    var seconds by remember(version){mutableStateOf(p?.getAsJsonArray("seconds")?.map{it.asString}?:listOf("化学","生物"))}
    var majors by remember(version){mutableStateOf(p?.obj("preferences")?.text("majors")?:"")}
    var budget by remember(version){mutableStateOf(p?.obj("preferences")?.text("budget")?:"")};var invalid by remember{mutableStateOf("")}
    LaunchedEffect(formKey){name=p?.text("displayName")?:"";score=p?.text("score")?:"";rank=p?.text("rank")?:"";first=p?.text("first")?:"物理";seconds=p?.getAsJsonArray("seconds")?.map{it.asString}?:listOf("化学","生物");majors=p?.obj("preferences")?.text("majors")?:"";budget=p?.obj("preferences")?.text("budget")?:""}
    LaunchedEffect(name,score,rank,first,seconds,majors,budget){m.dirty(name!=(p?.text("displayName")?:"")||score!=(p?.text("score")?:"")||rank!=(p?.text("rank")?:"")||first!=(p?.text("first")?:"物理")||seconds!=(p?.getAsJsonArray("seconds")?.map{it.asString}?:listOf("化学","生物"))||majors!=(p?.obj("preferences")?.text("majors")?:"")||budget!=(p?.obj("preferences")?.text("budget")?:""))}
    DisposableEffect(Unit){onDispose{m.dirty(false)}}
    LaunchedEffect(Unit){if(s.scoreSubject!=first)m.scores(first)}
    val interval=score.toIntOrNull()?.takeIf{s.scoreSubject==first}?.let{InputRules.rankInterval(s.scores,it)}
    Page{Heading("我的报考档案","2026 · 辽宁 · 普通类")
        Panel{Field("考生称呼",name,{name=it},enabled=!s.busy);Choices(listOf("物理","历史"),first,!s.busy){first=it;rank="";m.scores(it)}
            Text("再选科目 · 选择两门",fontSize=14.sp)
            Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(6.dp)){listOf("化学","生物","思想政治","地理").forEach{v->FilterChip(v in seconds,onClick={seconds=if(v in seconds)seconds-v else if(seconds.size<2)seconds+v else listOf(seconds.last(),v)},enabled=!s.busy,label={Text(v)})}}
            Field("文化成绩 / 750",score,{score=it.filter(Char::isDigit).take(3)},true,!s.busy)
            if(s.scores.isNotEmpty()&&s.scoreSubject==first){
                Distribution(s.scores,score.toIntOrNull()?:-1)
                Slider(value=(score.toFloatOrNull()?:586f).coerceIn(150f,750f),onValueChange={score=it.roundToInt().toString()},valueRange=150f..750f,steps=599,enabled=!s.busy)
                Text(interval?.let{"同分位次区间  ${fmt(it.num("rankLow"))}–${fmt(it.num("rankHigh"))}"}?:"该分数暂无公布的位次区间",color=Blue,fontSize=14.sp)
                Note("按当年真实分段人数展示；同分位次区间不等于你的精确位次，最高合并段保持原口径。")
            }
            Field("个人位次（可留空）",rank,{rank=it.filter(Char::isDigit).take(7)},true,!s.busy)
        }
        Panel{Text("个人偏好",fontWeight=FontWeight.SemiBold);Field("感兴趣的专业，如计算机、软件工程",majors,{majors=it},enabled=!s.busy);Field("每年学费上限 / 元（可留空）",budget,{budget=it.filter(Char::isDigit).take(8)},true,!s.busy)}
        if(invalid.isNotBlank())Text(invalid,color=MaterialTheme.colorScheme.error)
        Action("保存档案",!s.busy){
            invalid=when{ name.isBlank()->"请填写考生称呼";score.isNotBlank()&&(score.toIntOrNull()==null||score.toInt()>750)->"成绩应为0–750分";rank.isNotBlank()&&(rank.toIntOrNull()==null||rank.toInt() !in 1..2000000)->"请检查个人位次";seconds.size!=2->"请选择两门再选科目";else->"" }
            if(invalid.isEmpty())m.saveProfile(json("year" to 2026,"version" to version,"displayName" to name,"score" to score.toIntOrNull(),"rank" to rank.toIntOrNull(),"rankSource" to if(rank.isBlank())"一分一段区间" else "本人提供","first" to first,"seconds" to seconds,"majors" to majors,"budget" to budget.toIntOrNull()))
        }
        TextButton(onClick=m::reloadProfile,enabled=!s.busy){Text("载入 Web 最新档案（替换当前编辑）")}
    }
}
fun fmt(n:Int)=String.format(java.util.Locale.CHINA,"%,d",n)
@Composable fun Distribution(rows:List<JsonObject>,score:Int){
    val points=remember(rows){rows.groupBy{it.num("low")/10}.toSortedMap().map{(bin,entries)->(bin*10+5).toFloat() to entries.sumOf{it.num("count")}.toFloat()}}
    Column{Canvas(Modifier.fillMaxWidth().height(145.dp)){
        if(points.isEmpty())return@Canvas
        val max=points.maxOf{it.second}.coerceAtLeast(1f);val plotH=size.height-14.dp.toPx()
        fun x(v:Float)=((v-150)/600*size.width).coerceIn(0f,size.width)
        fun y(v:Float)=plotH-v/max*(plotH-8.dp.toPx())
        repeat(3){i->val yy=plotH*i/2;drawLine(Color(0xFFD7E0ED),Offset(0f,yy),Offset(size.width,yy),1f,pathEffect=PathEffect.dashPathEffect(floatArrayOf(5f,9f)))}
        val line=Path();points.forEachIndexed{i,p->if(i==0)line.moveTo(x(p.first),y(p.second)) else line.lineTo(x(p.first),y(p.second))}
        val area=Path().apply{addPath(line);lineTo(x(points.last().first),plotH);lineTo(x(points.first().first),plotH);close()}
        drawPath(area,Blue.copy(alpha=.07f));drawPath(line,Blue,style=Stroke(2.5.dp.toPx(),cap=StrokeCap.Round,join=StrokeJoin.Round))
        if(score<150 || score>750)return@Canvas
        val xx=x(score.toFloat());drawLine(Blue,Offset(xx,0f),Offset(xx,plotH),2f,pathEffect=PathEffect.dashPathEffect(floatArrayOf(5f,6f)))
        val nearest=points.minBy{kotlin.math.abs(it.first-score)};drawCircle(Color.White,7.dp.toPx(),Offset(xx,y(nearest.second)));drawCircle(Blue,4.5.dp.toPx(),Offset(xx,y(nearest.second)))
    };Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){listOf("150","300","450","600","750分").forEach{Text(it,fontSize=11.sp,color=Muted)}}}
}
