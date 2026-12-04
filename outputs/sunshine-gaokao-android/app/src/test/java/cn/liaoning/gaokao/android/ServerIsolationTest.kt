package cn.liaoning.gaokao.android

import android.app.Application
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import cn.liaoning.gaokao.android.data.*
import okhttp3.mockwebserver.*
import org.junit.*
import org.junit.Assert.*
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[34])
class ServerIsolationTest {
    private val app:Application get()=ApplicationProvider.getApplicationContext()
    private fun reset(){app.getSharedPreferences("connection",0).edit().clear().commit()}
    private fun await(check:()->Boolean){
        repeat(180){shadowOf(Looper.getMainLooper()).idle();if(check())return;Thread.sleep(20)}
        Assert.fail("Timed out waiting for Android app state")
    }
    @Test fun releaseWithoutServerOpensSettingsThenAcceptsHttps(){
        reset()
        val m=if(BuildConfig.DEBUG)AppModel(app,"",false) else AppModel(app)
        assertEquals(Screen.SETTINGS,m.state.value.screen)
        assertTrue(m.state.value.sessionReady)
        assertFalse(m.state.value.online)
        m.go(Screen.FAVORITES)
        assertEquals(Screen.SETTINGS,m.state.value.screen)
        m.changeServer("http://127.0.0.1:1")
        assertEquals("",m.state.value.server)
        m.changeServer("https://127.0.0.1:1/")
        assertEquals("https://127.0.0.1:1",app.getSharedPreferences("connection",0).getString("server",null))
        await{!m.state.value.busy}
        assertEquals("https://127.0.0.1:1",m.state.value.server)
        reset()
    }

    @Test fun switchingServiceClearsAccountNotesPlansAndStoredCookie(){
        reset()
        val old=MockWebServer()
        val next=MockWebServer()
        val cookiesAtNext=java.util.concurrent.CopyOnWriteArrayList<String>()
        fun handler(privateData:Boolean)=object:Dispatcher(){
            override fun dispatch(request:RecordedRequest):MockResponse{
                if(!privateData)request.getHeader("Cookie")?.let{cookiesAtNext.add(it)}
                val data=when(request.requestUrl?.encodedPath){
                    "/api/auth/session" -> if(privateData) """{"user":{"id":7,"username":"student_a"},"csrfToken":"a"}""" else """{"csrfToken":"b","user":null}"""
                    "/api/me/profile" -> """{"displayName":"原服档案"}"""
                    "/api/me/plans" -> """[{"id":"old-plan","year":2026}]"""
                    "/api/me/favorites" -> """{"items":[{"id":12,"note":"原服备注","version":"test-version"}],"searches":[]}"""
                    "/api/scores/distribution" -> """{"items":[]}"""
                    "/api/health" -> """{"status":"UP"}"""
                    "/api/assistant/status" -> """{"configured":false}"""
                    else -> return MockResponse().setResponseCode(404)
                }
                return MockResponse().setHeader("Content-Type","application/json").setBody("{\"data\":"+data+"}")
            }
        }
        old.dispatcher=handler(true);next.dispatcher=handler(false)
        old.start();next.start()
        try{
            val model=AppModel(app,old.url("/").toString(),true)
            await{model.state.value.sessionReady&&!model.state.value.busy}
            assertEquals("student_a",model.state.value.user?.text("username"))
            assertEquals("原服档案",model.state.value.profile?.text("displayName"))
            assertEquals(1,model.state.value.plans.size)
            model.go(Screen.FAVORITES)
            await{model.state.value.favoritesLoaded&&!model.state.value.busy}
            assertEquals("原服备注",model.state.value.favorites.single().text("note"))
            // Exercise the persisted-cookie cleanup on Robolectric, which has no Android Keystore.
            val vault=app.getSharedPreferences("session_vault",0)
            vault.edit().putString("cookies","old-encrypted-record").commit()
            model.changeServer(next.url("/").toString())
            await{model.state.value.sessionReady&&!model.state.value.busy}
            val clean=model.state.value
            assertTrue(clean.online);assertNull(clean.user);assertNull(clean.profile);assertNull(clean.plan)
            assertTrue(clean.plans.isEmpty());assertTrue(clean.favorites.isEmpty());assertTrue(clean.chats.isEmpty())
            assertTrue(cookiesAtNext.isEmpty());assertFalse(vault.contains("cookies"))
        }finally{old.shutdown();next.shutdown();reset()}
    }
}
