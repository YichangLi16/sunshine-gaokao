package cn.liaoning.gaokao.android

import cn.liaoning.gaokao.android.data.*
import kotlinx.coroutines.runBlocking
import org.junit.*
import org.junit.Assert.*
import java.net.URI
import java.util.UUID

class LiveFavoritesTest {
    @Test fun mobileFavoriteKeepsWebNoteAndRejectsStaleChanges() = runBlocking {
        Assume.assumeTrue(System.getenv("ANDROID_LIVE_TEST")=="1")
        val origin=System.getenv("ANDROID_LIVE_ORIGIN") ?: "http://127.0.0.1:8081"
        require(URI(origin).host=="127.0.0.1")
        val mobile=ApiClient(origin)
        val desktop=ApiClient(origin)
        val login=json("username" to "favmob_"+UUID.randomUUID().toString().take(8),"password" to UUID.randomUUID().toString())
        mobile.request("/auth/register","POST",login)
        desktop.request("/auth/login","POST",login)
        val school=mobile.request("/explore/schools?page=1").asJsonObject.rows("items").first()
        val option=mobile.request("/explore/schools/"+school.text("code")+"/options").asJsonObject.rows("items").first()
        val path="/me/favorites/"+option.text("id")
        val query="?year=2026"
        val saved=mobile.request(path+query,"PUT").asJsonObject
        val updated=desktop.request(path+"/note"+query,"PUT",json("version" to saved.text("version"),"note" to "保留备选")).asJsonObject
        assertEquals(updated.text("version"),mobile.request(path+query,"PUT").asJsonObject.text("version"))
        try{
            mobile.request(path+query+"&version="+saved.text("version"),"DELETE")
            fail("旧版本不应移除新版备注")
        }catch(e:ApiFailure){assertEquals(409,e.status)}
        val refreshed=mobile.request("/me/favorites"+query).asJsonObject.rows("items").single()
        assertEquals("保留备选",refreshed.text("note"))
        mobile.request(path+query+"&version="+refreshed.text("version"),"DELETE")
        assertTrue(desktop.request("/me/favorites"+query).asJsonObject.rows("items").isEmpty())
    }
}
