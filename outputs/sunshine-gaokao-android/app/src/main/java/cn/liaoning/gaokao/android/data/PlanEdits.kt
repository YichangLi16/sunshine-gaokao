package cn.liaoning.gaokao.android.data

import android.util.AtomicFile
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import java.io.File
import java.security.MessageDigest

data class PlanEdit(val base:JsonObject,val name:String,val items:List<JsonObject>) {
    val id:String get()=base.text("id")
    val version:Int get()=base.num("version")
    fun payload()=InputRules.planPayload(base,name,items)

    /** A lost HTTP response can follow a successful save. Compare exactly what the editor can write. */
    fun matches(saved:JsonObject):Boolean {
        if(saved.text("id")!=id || saved.text("name")!=name.trim())return false
        return InputRules.planPayload(saved,name,saved.rows("items")).get("items")==payload().get("items")
    }
    suspend fun sync(retry:Boolean,read:suspend ()->JsonObject,save:suspend (JsonObject)->JsonObject):JsonObject {
        if(!retry)return save(payload())
        val current=read()
        return when {
            current.num("version")==version -> save(payload())
            current.num("version")>version && matches(current) -> current
            else -> throw ApiFailure(409,"PLAN_CONFLICT","服务端已更新，本机编辑已保留。")
        }
    }

    fun summary()=json("id" to id,"year" to base.num("year"),"name" to name,"version" to version,
        "context" to base.obj("context"),"itemCount" to items.size,"pendingLocal" to true)

    companion object {
        private fun take(source:JsonObject,keys:List<String>)=JsonObject().apply {
            keys.forEach { key->source.get(key)?.let{add(key,it.deepCopy())} }
        }
        private val fields=listOf("id","school","major","majorCode","schoolCode","riskLevel","subject","batch","lockedContent","lockedPosition")
        fun capture(plan:JsonObject,name:String,items:List<JsonObject>):PlanEdit {
            val compact=take(plan,listOf("id","name","version","year"))
            plan.obj("context")?.let{compact.add("context",take(it,listOf("subject","batch","level","category","round")))}
            compact.add("items",json("rows" to plan.rows("items").map{take(it,fields)}).get("rows"))
            return PlanEdit(compact,name,items.map{take(it,fields)})
        }
    }
}

/** Private, backup-excluded Android storage. Keys derive from the authenticated Java origin and user ID. */
class PlanEdits(private val root:File) {
    private fun hash(value:String)=MessageDigest.getInstance("SHA-256").digest(value.toByteArray()).joinToString(""){"%02x".format(it)}
    private fun directory(origin:String,userId:String):File {
        require(origin.isNotBlank()&&userId.isNotBlank())
        return File(root,hash(origin+"\n"+userId))
    }
    private fun file(origin:String,userId:String,id:String)=File(directory(origin,userId),hash(id)+".json")
    private fun parse(file:File):PlanEdit {
        val value=JsonParser.parseString(AtomicFile(file).openRead().bufferedReader(Charsets.UTF_8).use{it.readText()}).asJsonObject
        return PlanEdit(requireNotNull(value.obj("base")),value.text("name"),value.rows("items"))
    }
    fun read(origin:String,userId:String,id:String):PlanEdit? {
        val path=file(origin,userId,id)
        return if(path.exists())parse(path).also{require(it.id==id)} else null
    }
    fun list(origin:String,userId:String):List<PlanEdit> =
        directory(origin,userId).listFiles{f->f.extension=="json"}.orEmpty().map(::parse)
    fun write(origin:String,userId:String,edit:PlanEdit) {
        val path=file(origin,userId,edit.id)
        path.parentFile?.mkdirs()
        val atomic=AtomicFile(path)
        val output=atomic.startWrite()
        try {
            output.write(json("base" to edit.base,"name" to edit.name,"items" to edit.items).toString().toByteArray(Charsets.UTF_8))
            atomic.finishWrite(output)
        } catch(failure:Exception) {atomic.failWrite(output);throw failure}
    }
    fun remove(origin:String,userId:String,id:String)=AtomicFile(file(origin,userId,id)).delete()
}

