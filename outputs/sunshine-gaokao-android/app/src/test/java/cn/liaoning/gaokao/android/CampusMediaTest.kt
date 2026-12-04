package cn.liaoning.gaokao.android

import cn.liaoning.gaokao.android.data.*
import com.google.gson.JsonParser
import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.*
import org.junit.*
import org.junit.Assert.*

class CampusMediaTest {
    @Test fun imageCandidatesRejectUnsafeUrlsAndPreserveBackupOrder(){
        val photo=JsonParser.parseString("""{"src":"https://images.example/one.jpg","fallbackSrcs":["https://images.example/two.jpg","https://images.example/one.jpg","http://unsafe/a","//unsafe/a","/api/auth/session","https://u:secret@images.example/a"]}""").asJsonObject
        assertEquals(listOf("https://images.example/one.jpg","https://images.example/two.jpg"),CampusMedia.sources(photo))
        assertTrue(CampusMedia.validImage("/campus/school-card.webp"))
        assertFalse(CampusMedia.validImage("/campus/../secret"))
    }
    @Test fun publicIndexRefreshSupportsChunkedResponseWithoutAccountHeaders()=runBlocking {
        val server=MockWebServer();server.start()
        try {
            server.enqueue(MockResponse().setHeader("Content-Type","application/json").setChunkedBody("""{"School":{"src":"https://images.example/new.jpg","fallbackSrcs":["https://images.example/backup.jpg"]}}""",17))
            val media=CampusMedia.fetch(server.url("/").toString())
            assertEquals("https://images.example/new.jpg",media.obj("School")!!.text("src"))
            val request=server.takeRequest()
            assertEquals("/campus-media.json",request.path)
            assertNull(request.getHeader("Cookie"));assertNull(request.getHeader("Authorization"))
        } finally { server.shutdown() }
    }
    @Test fun invalidRemoteIndexIsRejectedInsteadOfReplacingBundledIndex()=runBlocking {
        val server=MockWebServer();server.start()
        try {
            server.enqueue(MockResponse().setBody("""{"School":{"src":"javascript:alert(1)"}}"""))
            assertTrue(runCatching{CampusMedia.fetch(server.url("/").toString())}.isFailure)
        } finally {server.shutdown()}
    }
}
