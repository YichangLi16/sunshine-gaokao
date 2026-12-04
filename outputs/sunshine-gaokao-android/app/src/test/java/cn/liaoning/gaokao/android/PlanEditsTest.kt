package cn.liaoning.gaokao.android

import cn.liaoning.gaokao.android.data.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[34])
class PlanEditsTest {
    @get:Rule val folder=TemporaryFolder()
    private val origin="http://10.0.2.2:8081"
    private val source=json("id" to "p1","version" to 3,"year" to 2026,"name" to "原方案","items" to listOf(
        json("id" to 1,"school" to "甲校","major" to "临床医学"),json("id" to 2,"school" to "乙校","major" to "软件工程")))
    private val edit=PlanEdit.capture(source,"改名",source.rows("items").reversed().map{it.deepCopy().apply{addProperty("lockedContent",true)}})

    @Test fun afterProcessRestartPendingBelongsToSameServerUserPlanAndVersion() {
        val store=PlanEdits(folder.root)
        store.write(origin,"2",edit)
        val fresh=PlanEdits(folder.root)
        val loaded=checkNotNull(fresh.read(origin,"2","p1"))
        assertEquals(3,loaded.version);assertEquals("改名",loaded.name)
        assertEquals(listOf(2,1),loaded.items.map{it.num("id")})
        assertEquals(edit.payload(),loaded.payload())
        assertNull(fresh.read(origin,"3","p1"));assertTrue(fresh.list(origin,"3").isEmpty())
        assertNull(fresh.read("https://other.example","2","p1"));assertNull(fresh.read(origin,"2","p2"))
        fresh.remove(origin,"3","p1");assertEquals(1,fresh.list(origin,"2").size)
        fresh.remove(origin,"2","p1");assertNull(store.read(origin,"2","p1"))
    }

    @Test fun retryAfterLostAcknowledgementDoesNotWriteTwice()=runBlocking {
        val saved=json("id" to "p1","version" to 4,"name" to edit.name,"items" to edit.items)
        val result=edit.sync(true,read={saved},save={error("unexpected duplicate PUT")})
        assertEquals(4,result.num("version"))
    }

    @Test fun differentOrderAfterConcurrentSaveIsConflictAndLocalCopySurvives()=runBlocking {
        val store=PlanEdits(folder.root);store.write(origin,"2",edit)
        val other=json("id" to "p1","version" to 4,"name" to edit.name,"items" to edit.items.reversed())
        val e=runCatching{edit.sync(true,read={other},save={error("stale PUT")})}.exceptionOrNull()
        assertEquals(409,(e as ApiFailure).status)
        assertEquals(edit.payload(),store.read(origin,"2","p1")?.payload())
    }

    @Test fun retrySubmitsOnlyWhenServerStillHasOriginalVersion()=runBlocking {
        var count=0
        val saved=edit.sync(true,read={source},save={payload->
            count++;assertEquals(3,payload.num("version"))
            assertEquals(listOf(2,1),payload.rows("items").map{it.num("id")})
            assertTrue(payload.rows("items").all{it.flag("lockedContent")})
            json("id" to "p1","version" to 4)
        })
        assertEquals(1,count);assertEquals(4,saved.num("version"))
    }
}

