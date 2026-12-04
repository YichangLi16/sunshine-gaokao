package cn.liaoning.gaokao.android

import cn.liaoning.gaokao.android.data.*
import kotlinx.coroutines.runBlocking
import org.junit.*
import org.junit.Assert.*
import java.net.URI

class LiveTracksTest {
    @Test fun androidReadsRoundBulletinsAndCategoryStatisticsFromJava()=runBlocking{
        Assume.assumeTrue(System.getenv("ANDROID_LIVE_TEST")=="1")
        val origin=System.getenv("ANDROID_LIVE_ORIGIN") ?: "http://127.0.0.1:8081"
        require(URI(origin).host=="127.0.0.1")
        val client=ApiClient(origin)
        val first=TrackQuery("early","first","","","",1)
        assertTrue(client.request(first.path()).asJsonObject.num("total")>0)
        val collection=TrackQuery("collection","collection","","","",1)
        val result=client.request(collection.path()).asJsonObject
        val notices=result.rows("notices")
        assertTrue(notices.size>1)
        val alt=notices.first{it.text("id")!=result.text("noticeId")}
        val switched=client.request(collection.copy(bulletin=alt.text("id"),subject="物理类").path()).asJsonObject
        assertEquals(alt.text("id"),switched.text("noticeId"))
        assertTrue(switched.rows("items").all{it.text("subject")=="物理类"})
        val artRules=client.request("/explore/track-formulas?track=art").asJsonObject
        assertTrue(artRules.text("scope").isNotBlank())
        val design=artRules.rows("directions").first{it.text("id")=="design"}.text("id")
        val artInput=CompositeInput("art",design,"undergrad","历史类","500","250")
        val art=client.request(artInput.path()).asJsonObject
        assertEquals("73.3",art.text("composite"));assertTrue(art.text("rounding").isNotEmpty())
        val below=client.request(artInput.copy(professional="179.4").path()).asJsonObject
        assertEquals("BELOW_LINES",below.text("status"));assertFalse(below.has("composite"))
        val sport=client.request(CompositeInput("sport","sport","undergrad","物理类","500","80").path()).asJsonObject
        assertEquals("146.7",sport.text("composite"))
        val rules=client.request("/explore/batch-rules?choice=art0&choice=earlyB0").asJsonObject
        assertEquals(1,rules.rows("conflicts").single().num("clause"))
        assertEquals(112,rules.rows("choices").single{it.text("id")=="regular0"}.num("capacity"))
        for((category,subject,range) in listOf(Triple("art","历史类",973..991),Triple("sport","物理类",49..52))){
            val score=client.request(CultureScoreQuery(category,subject,500).path()).asJsonObject
            assertEquals("MATCH",score.text("status"));assertEquals(range.first,score.num("rankLow"));assertEquals(range.last,score.num("rankHigh"))
        }
    }
}
