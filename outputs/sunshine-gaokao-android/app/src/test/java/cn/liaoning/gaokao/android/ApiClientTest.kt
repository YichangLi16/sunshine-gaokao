package cn.liaoning.gaokao.android

import cn.liaoning.gaokao.android.data.*
import com.google.gson.JsonParser
import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.*
import org.junit.*
import org.junit.Assert.*

class ApiClientTest {
    private lateinit var server:MockWebServer
    @Before fun setup(){server=MockWebServer();server.start()}
    @After fun close(){server.shutdown()}
    private fun response(body:String,code:Int=200)=MockResponse().setResponseCode(code).setHeader("Content-Type","application/json").setBody(body)
    @Test fun cookiesAndRotatedCsrfReachJavaContract()=runBlocking {
        server.enqueue(response("""{"data":{"csrfToken":"one","user":null}}""").addHeader("Set-Cookie","JSESSIONID=anon; Path=/; HttpOnly"))
        server.enqueue(response("""{"data":{"csrfToken":"two","user":{"username":"androidqa"}}}""").addHeader("Set-Cookie","JSESSIONID=signed; Path=/; HttpOnly"))
        server.enqueue(response("""{"data":{"version":1}}"""))
        val api=ApiClient(server.url("/").toString())
        api.request("/auth/login","POST",json("username" to "androidqa","password" to "test-only-password"))
        api.request("/me/profile","PUT",json("version" to 0))
        assertEquals("/api/auth/session",server.takeRequest().path)
        val login=server.takeRequest();assertEquals("one",login.getHeader("X-CSRF-Token"));assertEquals("JSESSIONID=anon",login.getHeader("Cookie"))
        val save=server.takeRequest();assertEquals("two",save.getHeader("X-CSRF-Token"));assertEquals("JSESSIONID=signed",save.getHeader("Cookie"))
    }
    @Test fun conflictsAreSurfacedAndNeverRetried()=runBlocking{
        server.enqueue(response("""{"data":{"csrfToken":"one"}}"""))
        server.enqueue(response("""{"error":{"code":"PLAN_CONFLICT","message":"new version"}}""",409))
        try{ApiClient(server.url("/").toString()).request("/me/plans/123","PUT",json("version" to 1));fail("expected conflict")}catch(e:ApiFailure){assertEquals(409,e.status);assertEquals("PLAN_CONFLICT",e.code)}
        assertEquals(2,server.requestCount)
    }
    @Test fun explicitCsrfRejectionRetriesOnceWithFreshSession()=runBlocking{
        server.enqueue(response("""{"data":{"csrfToken":"old"}}"""))
        server.enqueue(response("""{"error":{"code":"CSRF","message":"expired"}}""",403))
        server.enqueue(response("""{"data":{"csrfToken":"fresh"}}"""))
        server.enqueue(response("""{"data":{"id":"a"}}"""))
        ApiClient(server.url("/").toString()).request("/me/plans","POST",json("name" to "a"))
        repeat(3){server.takeRequest()};assertEquals("fresh",server.takeRequest().getHeader("X-CSRF-Token"))
    }
    @Test fun exportPreservesRawSnapshot()=runBlocking{
        server.enqueue(response("""{"plan":{"id":"x"},"profile":{"score":586}}"""))
        val r=ApiClient(server.url("/").toString()).request("/me/plans/x/export",raw=true).asJsonObject
        assertEquals(586,r.obj("profile")!!.num("score"))
    }
    @Test fun downloadsExactSavedVersionAsBinaryOrJson()=runBlocking {
        val api=ApiClient(server.url("/").toString())
        val output=java.io.ByteArrayOutputStream()
        java.util.zip.ZipOutputStream(output).use { zip ->
            for(name in listOf("[Content_Types].xml","xl/workbook.xml","xl/worksheets/sheet1.xml")){
                zip.putNextEntry(java.util.zip.ZipEntry(name));zip.write("<x/>".toByteArray());zip.closeEntry()
            }
        }
        val workbook=output.toByteArray()
        server.enqueue(MockResponse().setHeader("Content-Type",PlanExportFormat.EXCEL.mime).setBody(okio.Buffer().write(workbook)))
        assertArrayEquals(workbook,api.exportPlan("abc",3,PlanExportFormat.EXCEL).bytes)
        assertEquals("/api/me/plans/abc/export?version=3&format=xlsx",server.takeRequest().path)
        val json="""{"plan":{"id":"abc","version":1,"items":[]}}"""
        server.enqueue(response(json))
        assertEquals(json,api.exportPlan("abc",1,PlanExportFormat.JSON).bytes.toString(Charsets.UTF_8))
        assertEquals("/api/me/plans/abc/export?version=1",server.takeRequest().path)
        server.enqueue(MockResponse().setHeader("Content-Type",PlanExportFormat.EXCEL.mime).setBody(okio.Buffer().write(workbook.copyOf(workbook.size-10))))
        assertEquals("INVALID_EXPORT",assertThrows(ApiFailure::class.java){runBlocking{api.exportPlan("abc",3,PlanExportFormat.EXCEL)}}.code)
    }
    @Test fun exportRejectsOldServerErrorsMissingBodyAndWrongEdition()=runBlocking {
        val api=ApiClient(server.url("/").toString())
        suspend fun rejects(format:PlanExportFormat,res:MockResponse,code:String){
            server.enqueue(res)
            try{api.exportPlan("x",2,format);fail("expected rejected export")}catch(e:ApiFailure){assertEquals(code,e.code)}
        }
        rejects(PlanExportFormat.EXCEL,response("""{"plan":{"id":"x","version":2}}"""),"EXPORT_FORMAT")
        rejects(PlanExportFormat.EXCEL,MockResponse().setHeader("Content-Type",PlanExportFormat.EXCEL.mime).setBody(""),"INVALID_EXPORT")
        rejects(PlanExportFormat.JSON,response("""{"plan":{"id":"x","version":1,"items":[]}}"""),"INVALID_EXPORT")
        rejects(PlanExportFormat.JSON,response("""{"error":{"code":"NO_SUCH_VERSION","message":"此版本不存在"}}""",404),"NO_SUCH_VERSION")
    }
    @Test fun mergedScoreBandsRemainIntervals(){
        val rows=JsonParser.parseString("""[{"low":708,"high":750,"rankLow":1,"rankHigh":10},{"low":586,"high":586,"rankLow":18246,"rankHigh":18580}]""").asJsonArray.map{it.asJsonObject}
        assertEquals(10,InputRules.rankInterval(rows,730)!!.num("rankHigh"));assertNull(InputRules.rankInterval(rows,149));assertEquals(18246,InputRules.rankInterval(rows,586)!!.num("rankLow"))
    }
    @Test fun payloadOnlyContainsEditableIdsAndLocks(){
        val p=json("version" to 4);val item=json("id" to 12,"lockedContent" to 1,"lockedPosition" to false,"school" to "不得发送冗余字段")
        val body=InputRules.planPayload(p,"草案",listOf(item));assertEquals(4,body.num("version"));val row=body.rows("items").single();assertEquals(setOf("id","lockedContent","lockedPosition"),row.keySet());assertTrue(row.flag("lockedContent"))
    }
    @Test fun oldCookiesNeverReachTheNextPortOrReturnAfterRetiring(){
        val origin=server.url("/")
        val next=origin.newBuilder().port(if(origin.port==40000)40001 else 40000).build()
        var persisted=""
        val old=SessionCookies({persisted},{persisted=it})
        val signed=okhttp3.Cookie.Builder().name("GKSESSION").value("isolated-test").hostOnlyDomain(origin.host).path("/").build()
        old.saveFromResponse(origin,listOf(signed))
        assertEquals("isolated-test",old.loadForRequest(origin).single().value)
        assertTrue(old.loadForRequest(next).isEmpty())
        old.retire()
        old.saveFromResponse(origin,listOf(signed))
        assertEquals("",persisted)
        assertTrue(old.loadForRequest(origin).isEmpty())
    }
    @Test fun releaseRejectsCleartextAndCredentialUrls(){
        assertEquals("https://example.com",InputRules.server("https://example.com/",false))
        listOf("http://example.com","https://name:password@example.com","https://example.com/api","https://example.com/?key=x").forEach{runCatching{InputRules.server(it,false)}.onSuccess{fail("unsafe server accepted")}}
    }
}
