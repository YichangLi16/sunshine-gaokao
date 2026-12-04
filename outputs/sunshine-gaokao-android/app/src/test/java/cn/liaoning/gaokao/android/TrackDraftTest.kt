package cn.liaoning.gaokao.android

import cn.liaoning.gaokao.android.data.*
import kotlinx.coroutines.runBlocking
import org.junit.*
import org.junit.Assert.*
import java.net.URI
import java.util.UUID

class TrackDraftTest {
    @Test fun payloadPreservesOnlyPresentSchoolAndScopesSeparateRounds(){
        val source=json("id" to 12,"version" to 9,"adjustments" to json("0006" to false,"8888" to true))
        val option=json("schoolCode" to "0006","year" to 2026,"track" to "art","phase" to "collection","noticeId" to "r1","subject" to "物理类","batch" to "艺术本科")
        val entry=json("optionRef" to "abc","facts" to json("englishScore" to 125),"qualification" to json("option" to option))
        val body=trackDraftBody(source,listOf(entry))
        assertEquals(9,body.num("version"));assertEquals(setOf("0006"),body.obj("adjustments")!!.keySet())
        assertFalse(body.obj("adjustments")!!.flag("0006"));assertFalse(body.rows("entries").single().has("qualification"))
        assertNotEquals(trackDraftScope(option),trackDraftScope(option.deepCopy().apply{addProperty("noticeId","r2")}))
        assertEquals(listOf("天津","河北"),preferenceTerms("天津， 河北、天津"))
    }

    @Test fun mobileChecksAndEditsRoundScopedDraftWithSharedJavaAccount()=runBlocking{
        Assume.assumeTrue(System.getenv("ANDROID_LIVE_TEST")=="1")
        val origin=System.getenv("ANDROID_LIVE_ORIGIN") ?: "http://127.0.0.1:8081"
        require(URI(origin).host=="127.0.0.1")
        val mobile=ApiClient(origin);val web=ApiClient(origin)
        val option=mobile.request(TrackQuery("early","first","","物理类","",1).path()).asJsonObject.rows("items").first()
        val ref=option.text("optionRef")
        assertTrue(ref.isNotEmpty())
        val facts=json("first" to "历史")
        fun body(facts:com.google.gson.JsonObject)=json("optionRef" to ref,"facts" to facts)
        val failed=mobile.request("/explore/track-qualification","POST",body(facts)).asJsonObject
        assertEquals("MISMATCH",failed.text("status"))
        val credentials=json("username" to "tdmob_"+UUID.randomUUID().toString().take(8),"password" to UUID.randomUUID().toString())
        mobile.request("/auth/register","POST",credentials);web.request("/auth/login","POST",credentials)
        val blank=json()
        val result=mobile.request("/explore/track-qualification","POST",body(blank)).asJsonObject
        val entry=json("optionRef" to ref,"facts" to blank,"qualification" to result)
        val path="/me/track-drafts"
        val saved=mobile.request(path,"PUT",trackDraftBody(null,listOf(entry))).asJsonObject
        val id=saved.text("id")
        try {
            val remote=web.request(path+"/"+id).asJsonObject
            assertEquals(trackDraftScope(result.obj("option")!!),trackDraftScope(remote))
            assertEquals(ref,remote.rows("entries").single().text("optionRef"))
            val changed=entry.deepCopy().apply{add("facts",json("first" to "物理","seconds" to listOf("化学","生物")))}
            val newer=web.request(path,"PUT",trackDraftBody(remote,listOf(changed))).asJsonObject
            assertTrue(newer.num("version")>saved.num("version"))
            try{mobile.request(path,"PUT",trackDraftBody(saved,listOf(entry)));fail("old version must be rejected")}catch(e:ApiFailure){assertEquals(409,e.status)}
            val exported=mobile.request(path+"/"+id+"/export?version="+newer.num("version")).asJsonObject
            assertTrue(exported.toString().contains(ref))
            assertTrue(mobile.request(path).asJsonObject.rows("items").any{it.text("id")==id})
        } finally {
            val latest=web.request(path+"/"+id).asJsonObject
            web.request(path+"/"+id+"?version="+latest.num("version"),"DELETE")
        }
        assertFalse(mobile.request(path).asJsonObject.rows("items").any{it.text("id")==id})
    }
}

