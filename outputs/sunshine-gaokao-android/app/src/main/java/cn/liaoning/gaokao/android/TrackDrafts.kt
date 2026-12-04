package cn.liaoning.gaokao.android

import cn.liaoning.gaokao.android.data.*
import com.google.gson.JsonObject

internal fun trackDraftScope(row:JsonObject)=listOf("year","track","phase","noticeId","batch","subject").map{row.text(it)}

internal fun trackDraftBody(draft:JsonObject?,entries:List<JsonObject>,adjustments:JsonObject= draft?.obj("adjustments") ?: JsonObject()):JsonObject {
    val usedCodes=entries.mapNotNull{it.obj("qualification")?.obj("option")?.text("schoolCode")}.toSet()
    val retained=adjustments.deepCopy().apply{keySet().toList().filterNot{it in usedCodes}.forEach{remove(it)}}
    return json("id" to draft?.get("id"),"version" to (draft?.num("version")?:0),
        "entries" to entries.map{json("optionRef" to it.text("optionRef"),"facts" to (it.obj("facts") ?: JsonObject()))},
        "adjustments" to retained)
}

internal fun trackStatus(status:String)=when(status){
    "MISMATCH","FAIL"->"不符合"
    "NEEDS_INFO","MISSING"->"需补充信息"
    "MATCHED_LISTED"->"已符合列明条件"
    "REVIEW"->"需人工核对"
    "PASS"->"已符合"
    else->"尚未核对"
}

internal fun preferenceTerms(input:String)=input.split(Regex("[，,、;；\\n]+")).map{it.trim()}.filter{it.isNotEmpty()}.distinct()

