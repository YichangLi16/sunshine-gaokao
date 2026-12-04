package cn.liaoning.gaokao.android

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.core.content.edit
import cn.liaoning.gaokao.android.data.*
import com.google.gson.*
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import java.net.URLEncoder

enum class Screen { HOME, SCHOOLS, SCHOOL, MAJOR, PROFILE, PLANS, PLAN, GENERATE, AI, LOGIN, FAVORITES, TRACKS, BATCH_RULES, COMPOSITE, TRACK_CHECK, TRACK_DRAFTS, SETTINGS }
data class Chat(val role: String,val content: String)
data class AppState(
    val screen: Screen=Screen.HOME,val user: JsonObject?=null,val profile: JsonObject?=null,
    val schools: List<JsonObject> = emptyList(),val schoolTotal: Int=0,val page: Int=1,
    val query: String="",val subject: String="",val school: JsonObject?=null,val referenceYear:Int=2026,
    val options: List<JsonObject> = emptyList(),val major: JsonObject?=null,val compositeTrack:String="art",val trackOption:JsonObject?=null,
    val favorites: List<JsonObject> = emptyList(),val favoritesLoaded:Boolean=false,
    val plans: List<JsonObject> = emptyList(),val plan: JsonObject?=null,
    val scores: List<JsonObject> = emptyList(),val scoreSubject:String="物理",val availability: JsonObject?=null,
    val chats: List<Chat> = emptyList(),val aiReady: Boolean=false,
    val busy: Boolean=false,val error: String?=null,val conflict: Boolean=false,val notice: String?=null,
    val online: Boolean=false,val server: String="",val sessionReady: Boolean=false,
    val profileRevision:Int=0,val planRevision:Int=0,val searching:Boolean=false,
    val localEdit:PlanEdit?=null,val unsaved:Boolean=false,val confirmLeave:Boolean=false,val campusMedia:JsonObject?=null
)
class AppModel internal constructor(app: Application,defaultServer:String,private val debugConnections:Boolean): AndroidViewModel(app) {
    constructor(app:Application):this(app,BuildConfig.DEFAULT_SERVER,BuildConfig.DEBUG)
    private val settings=app.getSharedPreferences("connection",0)
    private val drafts=PlanEdits(java.io.File(app.noBackupFilesDir,"pending_plans"))
    private val vault=SessionVault(app)
    private fun client(origin:String)=ApiClient(origin,SessionCookies(vault::read,vault::write))
    private val savedServer=settings.getString("server",defaultServer).orEmpty()
    private var api=client(runCatching{InputRules.server(savedServer,debugConnections)}.getOrDefault(""))
    private val mutable=MutableStateFlow(AppState(server=api.base))
    val state: StateFlow<AppState> = mutable.asStateFlow()
    private var task: Job?=null
    private var searchJob: Job?=null
    private var mediaJob:Job?=null
    private val stack=mutableListOf<Screen>()
    private var favoriteAfterLogin: JsonObject? = null
    private var pendingNavigation:(()->Unit)?=null
    init {
        if(api.base.isBlank()){
            api.clearSession()
            set{it.copy(screen=Screen.SETTINGS,sessionReady=true)}
        }else connect()
    }
    private fun set(block: (AppState)->AppState) { mutable.update(block) }
    private fun launch(block: suspend ()->Unit) {
        if(task?.isActive==true)return
        task=viewModelScope.launch {
            set { it.copy(busy=true,error=null,notice=null,conflict=false) }
            try { block() } catch(e: CancellationException){throw e} catch(e: Exception) {
                if(e is ApiFailure && e.status==401 && e.code!="LOGIN_FAILED") { api.clearSession();stack.clear();pendingNavigation=null;set{it.copy(user=null,profile=null,plans=emptyList(),favorites=emptyList(),favoritesLoaded=false,plan=null,localEdit=null,unsaved=false,confirmLeave=false,chats=emptyList(),screen=Screen.LOGIN)} }
                set{it.copy(error=if(e is ApiFailure)e.message else "连接未完成，请检查服务地址与网络后重试。",conflict=e is ApiFailure && e.status==409)}
            } finally {set{it.copy(busy=false,sessionReady=true)}}
        }
    }
    private suspend fun privateData() {
        val p=api.request("/me/profile?year=2026")
        val remotePlans=api.request("/me/plans").asJsonArray.map{it.asJsonObject}.filter{it.num("year")==2026}
        val local=withUserDrafts { origin,user -> drafts.list(origin,user).map{it.summary()} }
        val plans=local+remotePlans.filterNot{row->local.any{it.text("id")==row.text("id")}}
        set{it.copy(profile=p.takeIf{v->v.isJsonObject}?.asJsonObject,plans=plans,profileRevision=it.profileRevision+1)}
    }
    private suspend fun <T> withUserDrafts(block:(String,String)->T):T {
        val s=state.value
        val id=s.user?.text("id")?.takeIf{it.isNotBlank()}?:throw ApiFailure(401,"SESSION_REQUIRED","请先重新登录")
        return withContext(Dispatchers.IO){block(s.server,id)}
    }
    fun connect()=launch {
        if(api.base.isBlank()){
            set{it.copy(screen=Screen.SETTINGS,notice="请先填写服务根地址")}
            return@launch
        }
        api.request("/health")
        refreshMedia()
        val s=api.request("/auth/session").asJsonObject
        val who=s.obj("user")
        if(who?.text("id")!=state.value.user?.text("id")){stack.clear();pendingNavigation=null;set{it.copy(plan=null,plans=emptyList(),favorites=emptyList(),favoritesLoaded=false,profile=null,localEdit=null,unsaved=false,confirmLeave=false,chats=emptyList(),screen=Screen.HOME)}}
        set{it.copy(online=true,user=who)}
        if(s.obj("user")!=null)privateData()
        loadScores(state.value.profile?.text("first") ?: "物理")
        val a=api.request("/assistant/status").asJsonObject
        set{it.copy(aiReady=a.flag("configured"))}
    }
    private fun refreshMedia(){
        mediaJob?.cancel()
        val server=state.value.server
        mediaJob=viewModelScope.launch {
            try {val media=CampusMedia.fetch(server);if(state.value.server==server)set{it.copy(campusMedia=media)}}
            catch(e:CancellationException){throw e}
            catch(_:Exception){/* Bundled address index remains available offline. */}
        }
    }
    fun dirty(value:Boolean)=set{it.copy(unsaved=value)}
    fun cancelLeave(){pendingNavigation=null;set{it.copy(confirmLeave=false)}}
    fun leave(){val action=pendingNavigation;pendingNavigation=null;set{it.copy(unsaved=false,confirmLeave=false)};action?.invoke()}
    private fun defer(action:()->Unit):Boolean {if(!state.value.unsaved)return false;pendingNavigation=action;set{it.copy(confirmLeave=true)};return true}
    fun go(screen: Screen) {
        if(state.value.screen==Screen.LOGIN && screen!=Screen.LOGIN)favoriteAfterLogin=null
        if(state.value.busy)return
        if(api.base.isBlank()&&screen!=Screen.SETTINGS){
            set{it.copy(screen=Screen.SETTINGS,notice="请先保存服务根地址")}
            return
        }
        if(defer{go(screen)})return
        val target=if(screen in listOf(Screen.PROFILE,Screen.PLANS,Screen.GENERATE,Screen.AI,Screen.FAVORITES,Screen.TRACK_DRAFTS) && state.value.user==null) Screen.LOGIN else screen
        stack.add(state.value.screen);set{it.copy(screen=target,error=null,notice=null,conflict=false)}
        when(target) {
            Screen.SCHOOLS -> search(state.value.query,state.value.subject,1)
            Screen.FAVORITES -> refreshFavorites()
            Screen.PLANS -> refreshPlans()
            Screen.GENERATE -> availability()
            else -> Unit
        }
    }
    fun back() { if(api.base.isBlank())return; if(!state.value.busy){if(defer{back()})return;if(state.value.screen==Screen.LOGIN)favoriteAfterLogin=null;searchJob?.cancel();set{it.copy(screen=if(stack.isEmpty())Screen.HOME else stack.removeAt(stack.lastIndex),error=null,conflict=false)}} }
    fun tab(screen: Screen) { if(!state.value.busy){if(defer{tab(screen)})return;stack.clear();go(screen);stack.clear()} }
    fun dismissNotice()=set{it.copy(notice=null,error=null,conflict=false)}
    fun notify(message:String)=set{it.copy(notice=message)}
    fun auth(register:Boolean,name:String,password:String)=launch {
        val s=api.request(if(register)"/auth/register" else "/auth/login","POST",json("username" to name,"password" to password)).asJsonObject
        set{it.copy(user=s.obj("user"),profile=null,plans=emptyList(),favorites=emptyList(),favoritesLoaded=false,plan=null,localEdit=null,unsaved=false,chats=emptyList())};privateData()
        loadScores(state.value.profile?.text("first") ?: "物理")
        val pending=favoriteAfterLogin
        favoriteAfterLogin=null
        stack.clear()
        set{it.copy(screen=Screen.HOME,notice="已登录，档案与 Web 共用")}
        if(pending!=null){
            storeFavorite(pending)
            stack.add(Screen.HOME)
            set{it.copy(screen=Screen.FAVORITES)}
            loadFavorites()
        }
    }
    fun logout()=launch {
        pendingExport=null
        try{api.request("/auth/logout","POST")}finally{api.clearSession();stack.clear();pendingNavigation=null;set{it.copy(user=null,profile=null,plans=emptyList(),favorites=emptyList(),favoritesLoaded=false,plan=null,localEdit=null,unsaved=false,confirmLeave=false,chats=emptyList(),screen=Screen.HOME)}}
    }
    fun changeServer(value: String) {
        if(state.value.busy)return
        try {
            val normalized=InputRules.server(value,debugConnections)
            if(normalized==api.base){connect();return}
            searchJob?.cancel();mediaJob?.cancel()
            pendingExport=null;pendingNavigation=null;favoriteAfterLogin=null
            api.retire();api=client(normalized)
            settings.edit { putString("server",normalized) };stack.clear()
            mutable.value=AppState(screen=Screen.SETTINGS,server=normalized);connect()
        } catch(e:Exception){set{it.copy(error=e.message ?: "地址格式不正确")}}
    }
    fun search(q:String,subject:String=state.value.subject,page:Int=1) {
        searchJob?.cancel();set{it.copy(query=q,subject=subject,page=page,error=null,searching=true)}
        searchJob=viewModelScope.launch {
            delay(280)
            try {
                val r=api.request("/explore/schools?q=${enc(q)}&subject=${enc(subject)}&page=$page").asJsonObject
                set{it.copy(schools=r.rows("items"),schoolTotal=r.num("total"),referenceYear=r.num("referenceYear",2026),online=true,searching=false)}
            }catch(e:CancellationException){throw e}catch(e:Exception){set{it.copy(schools=emptyList(),schoolTotal=0,searching=false,error="院校资料读取失败，请重试")}}
        }
    }
    fun school(school:JsonObject)=launch {
        val r=api.request("/explore/schools/${school.text("code")}/options?subject=${enc(state.value.subject)}").asJsonObject
        stack.add(Screen.SCHOOLS);set{it.copy(school=school,options=r.rows("items"),screen=Screen.SCHOOL)}
    }
    fun major(major:JsonObject){
        stack.add(state.value.screen)
        set{it.copy(major=major,screen=Screen.MAJOR)}
        if(state.value.user!=null && !state.value.favoritesLoaded)refreshFavorites()
    }
    private suspend fun loadScores(first:String) { val r=api.request("/scores/distribution?year=2026&subject=${enc(first+"类")}").asJsonObject;set{it.copy(scores=r.rows("items"),scoreSubject=first)} }
    fun scores(first:String)=launch {loadScores(first)}
    fun saveProfile(body:JsonObject)=launch {
        val p=api.request("/me/profile","PUT",body).asJsonObject
        set{it.copy(profile=p,profileRevision=it.profileRevision+1,unsaved=false,notice="档案已保存 · 第 ${p.num("version")} 版")}
    }
    fun reloadProfile()=launch {privateData();loadScores(state.value.profile?.text("first")?:"物理");set{it.copy(unsaved=false,notice="已载入服务端最新档案")}}
    fun refreshPlans()=launch {privateData()}
    private suspend fun loadFavorites(){
        val rows=api.request("/me/favorites?year=2026").asJsonObject.rows("items")
        set{it.copy(favorites=rows,favoritesLoaded=true)}
    }
    fun refreshFavorites()=launch {loadFavorites()}
    private suspend fun storeFavorite(option:JsonObject){
        require(option.num("year")==2026)
        val row=api.request("/me/favorites/"+option.text("id")+"?year=2026","PUT").asJsonObject
        set{it.copy(favorites=listOf(row)+it.favorites.filterNot{old->old.text("id")==row.text("id")},notice="已存入我的备选")}
    }
    fun addFavorite(option:JsonObject){
        if(state.value.user==null){favoriteAfterLogin=option;go(Screen.LOGIN)}
        else launch {storeFavorite(option)}
    }
    fun saveFavoriteNote(id:String,version:String,note:String,done:()->Unit)=launch {
        val row=api.request("/me/favorites/"+id+"/note?year=2026","PUT",json("version" to version,"note" to note)).asJsonObject
        set{it.copy(favorites=it.favorites.map{old->if(old.text("id")==id)row else old},notice="备注已保存")}
        done()
    }
    fun removeFavorite(id:String,version:String,done:()->Unit)=launch {
        api.request("/me/favorites/"+id+"?year=2026&version="+enc(version),"DELETE")
        set{it.copy(favorites=it.favorites.filterNot{row->row.text("id")==id},notice="备选已移除")}
        done()
    }
    fun createPlan(name:String)=launch {
        val p=api.request("/me/plans","POST",json("name" to name,"year" to 2026,"subject" to ((state.value.profile?.text("first")?:"物理")+"类"))).asJsonObject
        privateData();stack.add(Screen.PLANS);set{it.copy(plan=p,localEdit=null,screen=Screen.PLAN,notice="方案已创建")}
    }
    fun openPlan(id:String,discardLocal:Boolean=false)=launch {
        val edit=withUserDrafts{origin,user->drafts.read(origin,user,id)}
        val p=if(edit!=null&&!discardLocal)edit.base else api.request("/me/plans/$id").asJsonObject
        if(discardLocal)withUserDrafts{origin,user->drafts.remove(origin,user,id)}
        val local=if(discardLocal)null else edit
        if(discardLocal)updatePlanList(p)
        if(state.value.screen!=Screen.PLAN)stack.add(state.value.screen)
        set{it.copy(plan=p,localEdit=local,planRevision=it.planRevision+1,unsaved=false,screen=Screen.PLAN)}
    }
    fun savePlan(name:String,items:List<JsonObject>)=launch {
        val p=state.value.plan ?: return@launch
        val retry=state.value.localEdit!=null
        val edit=PlanEdit.capture(p,name,items)
        try {withUserDrafts{origin,user->drafts.write(origin,user,edit)}}catch(e:java.io.IOException){throw ApiFailure(507,"LOCAL_STORAGE","无法写入本机暂存，请检查设备存储后重试。")}
        set{it.copy(localEdit=edit,unsaved=false,plans=listOf(edit.summary())+it.plans.filterNot{row->row.text("id")==edit.id})}
        val url="/me/plans/"+edit.id
        val saved=try {
            edit.sync(retry,read={api.request(url).asJsonObject},save={body->api.request(url,"PUT",body).asJsonObject})
        } catch(e:ApiFailure){throw e}
        catch(e:java.io.IOException){throw ApiFailure(503,"SAVE_PENDING","连接中断，已将编辑留在本机。恢复连接后可重试同步。")}
        withUserDrafts{origin,user->drafts.remove(origin,user,edit.id)}
        updatePlanList(saved)
        set{it.copy(plan=saved,localEdit=null,planRevision=it.planRevision+1,unsaved=false,notice="方案已保存 · 第 ${saved.num("version")} 版")}
    }
    private fun updatePlanList(plan:JsonObject) {
        val summary=json("id" to plan.text("id"),"name" to plan.text("name"),"year" to plan.num("year"),"version" to plan.num("version"),"itemCount" to plan.rows("items").size,"context" to plan.obj("context"))
        set{it.copy(plans=listOf(summary)+it.plans.filterNot{row->row.text("id")==plan.text("id")})}
    }
    fun forgetLocal()=launch {
        val edit=state.value.localEdit ?: return@launch
        withUserDrafts{origin,user->drafts.remove(origin,user,edit.id)}
        stack.clear()
        set{it.copy(plan=null,localEdit=null,unsaved=false,screen=Screen.PLANS,plans=it.plans.filterNot{row->row.text("id")==edit.id},notice="本机待同步编辑已丢弃")}
        privateData()
    }
    fun deletePlan()=launch {
        val p=state.value.plan ?: return@launch
        api.request("/me/plans/${p.text("id")}?version=${p.num("version")}","DELETE")
        withUserDrafts{origin,user->drafts.remove(origin,user,p.text("id"))}
        stack.clear();set{it.copy(plan=null,localEdit=null,unsaved=false,screen=Screen.PLANS,plans=it.plans.filterNot{row->row.text("id")==p.text("id")},notice="方案已删除")}
    }
    fun addToPlan(option:JsonObject,id:String)=launch {
        if(withUserDrafts{origin,user->drafts.read(origin,user,id)}!=null)throw ApiFailure(422,"LOCAL_EDIT","这份方案有待同步修改。请在「我的方案」中同步后再添加。")
        val p=api.request("/me/plans/$id").asJsonObject
        val items=p.rows("items")+option
        val saved=api.request("/me/plans/$id","PUT",InputRules.planPayload(p,p.text("name"),items)).asJsonObject
        privateData();stack.add(Screen.MAJOR);set{it.copy(plan=saved,localEdit=null,screen=Screen.PLAN,notice="已加入方案")}
    }
    suspend fun planVersions(id:String,page:Int)=api.request("/me/plans/$id/versions?page=$page&size=10").asJsonObject
    suspend fun planSnapshot(id:String,version:Int)=api.request("/me/plans/$id/versions/$version").asJsonObject
    suspend fun previewScenario(id:String,body:JsonObject)=api.request("/me/plans/$id/sandbox/preview","POST",body).asJsonObject
    suspend fun previewCoverage(id:String,body:JsonObject)=api.request("/me/plans/$id/coverage/preview","POST",body).asJsonObject
    suspend fun saveCoverage(id:String,token:String,name:String)=savePreview(id,"coverage",token,name)
    suspend fun saveScenario(id:String,token:String,name:String)=savePreview(id,"sandbox",token,name)
    private suspend fun savePreview(id:String,feature:String,token:String,name:String):JsonObject {
        val saved=api.request("/me/plans/$id/$feature/save","POST",json("token" to token,"name" to name)).asJsonObject
        val summary=json("id" to saved.text("id"),"name" to saved.text("name"),"year" to saved.num("year"),
            "version" to saved.num("version"),"itemCount" to saved.rows("items").size,"context" to saved.obj("context"))
        // Append to the list only: the open editor may contain an unsaved rename or reorder.
        set{it.copy(plans=listOf(summary)+it.plans.filterNot{p->p.text("id")==summary.text("id")},notice="已另存「${saved.text("name")}」，可在我的方案中查看")}
        return saved
    }
    private var pendingExport: ReadyPlanExport? = null
    suspend fun prepareExport(id: String, version: Int, format: PlanExportFormat) {
        pendingExport = null
        pendingExport = api.exportPlan(id, version, format)
    }
    fun finishExport(uri: Uri?) {
        val file = pendingExport
        pendingExport = null
        if (uri == null) return
        if (file == null) {
            set { it.copy(error = "导出已中断，请重新选择版本和文件格式。") }
            return
        }
        viewModelScope.launch {
            try {
                withContext(Dispatchers.IO) {
                    val output = getApplication<Application>().contentResolver.openOutputStream(uri, "wt")
                        ?: throw java.io.IOException("无法写入文件")
                    output.use { it.write(file.bytes) }
                }
                set { it.copy(notice = "已导出第 ${file.version} 版 ${file.format.label}", error = null) }
            } catch (e: CancellationException) { throw e }
            catch (e: Exception) { set { it.copy(error = "文件保存失败，请检查可用空间或选择其他位置后重试。", notice = null) } }
        }
    }
    fun availability()=launch {
        privateData();val first=state.value.profile?.text("first") ?: "物理"
        val a=api.request("/planning/availability?year=2026&subject=${enc(first+"类")}").asJsonObject;set{it.copy(availability=a)}
    }
    fun generate(body:JsonObject)=launch {
        val p=api.request("/me/plans/generate","POST",body).asJsonObject
        privateData();stack.add(Screen.GENERATE);set{it.copy(plan=p,localEdit=null,screen=Screen.PLAN,notice="方案已生成，可继续调整")}
    }
    fun chat(message:String)=launch {
        val history=state.value.chats.takeLast(8).map{json("role" to it.role,"content" to it.content.take(3000))}
        val r=api.request("/assistant/chat","POST",json("message" to message,"history" to history)).asJsonObject
        set{it.copy(chats=it.chats+Chat("user",message)+Chat("assistant",r.text("answer")))}
    }
    fun clearChat()=set{it.copy(chats=emptyList())}
    fun openTrackCheck(option:JsonObject) {
        set{it.copy(trackOption=option)}
        go(Screen.TRACK_CHECK)
    }
    suspend fun trackQualification(ref:String,facts:JsonObject)=api.request(
        "/explore/track-qualification","POST",json("optionRef" to ref,"facts" to facts)).asJsonObject

    private suspend fun draftRequest(path:String,method:String="GET",body:JsonObject?=null):JsonObject {
        val current=api
        val user=state.value.user?.text("id") ?: throw ApiFailure(401,"SESSION_REQUIRED","请先登录")
        try {
            val data=current.request("/me/track-drafts"+path,method,body)
            if(api!==current || state.value.user?.text("id")!=user)throw CancellationException("账号或服务已切换")
            return if(data.isJsonObject)data.asJsonObject else JsonObject()
        } catch(e:ApiFailure) {
            if(e.status==401 && api===current && state.value.user?.text("id")==user) {
                current.clearSession();pendingExport=null;pendingNavigation=null;stack.clear()
                set{AppState(server=current.base,online=true,sessionReady=true,screen=Screen.LOGIN,error="登录已过期，请重新登录后查看专项草案。")}
            }
            throw e
        }
    }
    suspend fun trackDraftList()=draftRequest("").rows("items")
    suspend fun trackDraft(id:String)=draftRequest("/"+enc(id))
    suspend fun saveTrackDraft(body:JsonObject)=draftRequest("","PUT",body)
    suspend fun deleteTrackDraft(id:String,version:Int)=draftRequest("/"+enc(id)+"?version="+version,"DELETE")
    suspend fun prepareTrackExport(id:String,version:Int) {
        pendingExport=null
        val data=draftRequest("/"+enc(id)+"/export?version="+version)
        pendingExport=ReadyPlanExport(version,PlanExportFormat.JSON,GsonBuilder().setPrettyPrinting().create().toJson(data).toByteArray(Charsets.UTF_8))
    }
    suspend fun trackPlans(query:TrackQuery)=api.request(query.path()).asJsonObject
    suspend fun trackScore(request:CultureScoreQuery)=api.request(request.path()).asJsonObject
    fun openComposite(track:String){
        if(track !in setOf("art","sport"))return
        set{it.copy(compositeTrack=track)}
        go(Screen.COMPOSITE)
    }
    suspend fun trackFormula(track:String)=api.request("/explore/track-formulas?track="+enc(track)).asJsonObject
    suspend fun composite(input:CompositeInput)=api.request(input.path()).asJsonObject
    suspend fun batchRules(choices:List<String>)=api.request("/explore/batch-rules?"+choices.joinToString("&"){"choice="+enc(it)}).asJsonObject
    private fun enc(s:String)=URLEncoder.encode(s,"UTF-8")
}
