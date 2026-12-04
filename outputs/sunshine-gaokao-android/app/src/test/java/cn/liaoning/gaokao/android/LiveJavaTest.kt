package cn.liaoning.gaokao.android

import cn.liaoning.gaokao.android.data.*
import kotlinx.coroutines.runBlocking
import org.junit.*
import org.junit.Assert.*

/** Opt-in; isolated QA account only, no paid model calls. Uses the actual Android HTTP client. */
class LiveJavaTest {
    @Test fun androidAndWebShareProfilesPlansAndConflictChecks()=runBlocking {
        Assume.assumeTrue(System.getenv("ANDROID_LIVE_TEST")=="1")
        val origin=System.getenv("ANDROID_LIVE_ORIGIN")?:"http://127.0.0.1:8081"
        require(origin in setOf("http://127.0.0.1:8081","http://127.0.0.1:8082"))
        val mobile=ApiClient(origin);val web=ApiClient(origin)
        val username="androidqa_"+System.currentTimeMillis();val password=java.util.UUID.randomUUID().toString()
        val credentials=json("username" to username,"password" to password)
        assertEquals("UP",mobile.request("/health").asJsonObject.text("status"))
        val schools=mobile.request("/explore/schools?q=%E5%A4%A7%E8%BF%9E%E7%90%86%E5%B7%A5").asJsonObject
        assertTrue(schools.num("total")>0)
        val options=mobile.request("/explore/schools/0141/options").asJsonObject.rows("items")
        assertEquals(2026,schools.num("referenceYear"))
        assertTrue(options.all{it.num("year")==2026})
        assertTrue(options.any{it.rows("history").isNotEmpty()})
        val mechanical=mobile.request("/explore/schools/0142/options").asJsonObject.rows("items").first{it.text("majorCode")=="A1"&&it.text("subject")=="物理类"}
        val placement=mechanical.obj("placement")!!
        assertEquals(571,placement.num("score"));assertEquals(23442,placement.num("rankLow"));assertEquals(23787,placement.num("rankHigh"))
        assertFalse(placement.has("rank"));assertTrue(mechanical.rows("history").all{it.num("year")<2026})
        val segments=mobile.request("/scores/distribution?year=2026").asJsonObject.rows("items")
        assertEquals(18246,InputRules.rankInterval(segments,586)!!.num("rankLow"))
        mobile.request("/auth/register","POST",credentials)
        web.request("/auth/login","POST",credentials)
        val profile=json("year" to 2026,"version" to 0,"displayName" to "Android联调考生","score" to 586,"rank" to null,"rankSource" to "一分一段区间","first" to "物理","seconds" to listOf("化学","生物"),"majors" to "计算机","budget" to 10000)
        mobile.request("/me/profile","PUT",profile)
        assertEquals(586,web.request("/me/profile?year=2026").asJsonObject.num("score"))
        profile.addProperty("version",1);profile.addProperty("score",600);web.request("/me/profile","PUT",profile)
        profile.addProperty("score",587)
        try{mobile.request("/me/profile","PUT",profile);fail("stale profile overwritten")}catch(e:ApiFailure){assertEquals(409,e.status)}
        assertEquals(600,mobile.request("/me/profile?year=2026").asJsonObject.num("score"))
        val p=mobile.request("/me/plans","POST",json("year" to 2026,"subject" to "物理类","name" to "Android接口验收专用")).asJsonObject
        val id=p.text("id")
        try {
            assertTrue(web.request("/me/plans").asJsonArray.any{it.asJsonObject.text("id")==id})
            web.request("/me/plans/$id","PUT",InputRules.planPayload(p,"Web已修改",emptyList()))
            try{mobile.request("/me/plans/$id","PUT",InputRules.planPayload(p,"旧编辑",emptyList()));fail("stale plan overwritten")}catch(e:ApiFailure){assertEquals(409,e.status)}
            val latest=mobile.request("/me/plans/$id").asJsonObject;assertEquals("Web已修改",latest.text("name"))
            val snapshot=mobile.request("/me/plans/$id/export",raw=true).asJsonObject;assertEquals(id,snapshot.obj("plan")!!.text("id"))
            val versions=mobile.request("/me/plans/$id/versions?page=1&size=1").asJsonObject
            assertEquals(2,versions.num("total"));assertEquals(2,versions.rows("items").single().num("version"))
            val original=mobile.request("/me/plans/$id/versions/1").asJsonObject
            val oldJson=mobile.exportPlan(id,1,PlanExportFormat.JSON)
            assertEquals(original,com.google.gson.JsonParser.parseString(oldJson.bytes.toString(Charsets.UTF_8)))
            for(v in listOf(1,latest.num("version"))){
                val workbook=mobile.exportPlan(id,v,PlanExportFormat.EXCEL)
                assertEquals(v,workbook.version)
                assertTrue(workbook.bytes.size>1000)
            }
            assertEquals(p.text("name"),original.obj("plan")!!.text("name"));assertEquals(original,mobile.request("/me/plans/$id/export?version=1",raw=true).asJsonObject)
            val availability=mobile.request("/planning/availability?year=2026").asJsonObject
            if(!availability.flag("canGenerate"))try{mobile.request("/me/plans/generate","POST",json("year" to 2026,"count" to 112,"strategy" to "BALANCED","aiAssisted" to false));fail("generated despite missing data")}catch(e:ApiFailure){assertEquals("YEAR_PLAN_MISSING",e.code)}
            else {
                val generated=mobile.request("/me/plans/generate","POST",json("year" to 2026,"count" to 112,"strategy" to "BALANCED","majors" to "","provinces" to "","budget" to null,"relatedMajors" to true,"nearbyRegions" to true,"aiAssisted" to false)).asJsonObject
                val generatedId=generated.text("id")
                try{
                    assertEquals(112,generated.rows("items").size)
                    assertEquals(112,web.request("/me/plans/$generatedId").asJsonObject.rows("items").size)
                    assertTrue(generated.obj("generation")!!.rows("items").all{item->item.rows("history").all{it.num("year")<2026}})
                    val before=mobile.request("/me/plans").asJsonArray.size()
                    val coverage=mobile.request("/me/plans/$generatedId/coverage/preview","POST",
                        json("version" to generated.num("version"),"targetSafe" to 111)).asJsonObject
                    assertEquals(112,coverage.num("total"))
                    assertTrue(coverage.rows("changes").isNotEmpty())
                    val improved=mobile.request("/me/plans/$generatedId/coverage/save","POST",
                        json("token" to coverage.text("token"),"name" to "Android保档联调")).asJsonObject
                    val copyId=improved.text("id")
                    try{
                        val synced=web.request("/me/plans/$copyId").asJsonObject
                        assertNotEquals(generatedId,copyId)
                        assertEquals(112,synced.rows("items").size)
                        val positions=coverage.rows("changes").associate{it.num("position") to it.obj("to")!!.text("id")}
                        val expected=generated.rows("items").mapIndexed{i,item->positions[i+1]?:item.text("id")}
                        assertEquals(expected,synced.rows("items").map{it.text("id")})
                    }finally{mobile.request("/me/plans/$copyId?version=${improved.num("version")}","DELETE")}
                    val scenario=mobile.request("/me/plans/$generatedId/sandbox/preview","POST",json("sourceVersion" to generated.num("version"),
                        "priority" to "MAJOR_FIRST","preferences" to json("year" to 2026,"count" to 112,"strategy" to "BALANCED","majors" to "计算机",
                            "provinces" to "北京","fillToCapacity" to true,"budget" to 10000,"aiAssisted" to false,"relatedMajors" to false,"nearbyRegions" to false))).asJsonObject
                    assertEquals(112,scenario.rows("items").size);assertEquals("MAJOR_FIRST",scenario.text("priority"))
                    assertEquals(before,web.request("/me/plans").asJsonArray.size())
                    val branch=mobile.request("/me/plans/$generatedId/sandbox/save","POST",json("token" to scenario.text("token"),"name" to "Android试算分支")).asJsonObject
                    val branchId=branch.text("id")
                    try{
                        assertNotEquals(generatedId,branchId)
                        assertEquals(scenario.rows("items").map{it.text("id")},web.request("/me/plans/$branchId").asJsonObject.rows("items").map{it.text("id")})
                        assertEquals(generated.num("version"),mobile.request("/me/plans/$generatedId").asJsonObject.num("version"))
                    }finally{mobile.request("/me/plans/$branchId?version=${branch.num("version")}","DELETE")}
                }finally{mobile.request("/me/plans/$generatedId?version=${generated.num("version")}","DELETE")}
            }
            assertTrue(mobile.request("/assistant/status").asJsonObject.has("configured"))
        }finally{val v=mobile.request("/me/plans/$id").asJsonObject.num("version");mobile.request("/me/plans/$id?version=$v","DELETE")}
        try{web.request("/me/plans/$id");fail("deleted plan still visible")}catch(e:ApiFailure){assertEquals(404,e.status)}
        mobile.request("/auth/logout","POST");mobile.clearSession()
        try{mobile.request("/me/plans");fail("logout failed")}catch(e:ApiFailure){assertEquals(401,e.status)}
        web.request("/auth/logout","POST")
        Unit
    }
}
