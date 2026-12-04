package cn.liaoning.gaokao.android

import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import cn.liaoning.gaokao.android.data.*
import com.google.gson.JsonParser
import org.junit.*
import org.junit.Assert.*
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[34],qualifiers="zh-rCN-w411dp-h891dp")
class TrackFlowTest {
    @get:Rule val compose=createComposeRule()
    @Test fun requestCanRetryAndEachBulletinUsesOwnResult(){
        val seen=mutableListOf<TrackQuery>()
        compose.setContent{MaterialTheme{TrackScreen(search={query->
            seen.add(query)
            if(seen.size==1)throw java.io.IOException("temporarily disconnected")
            val bulletins=listOf(json("id" to "a","date" to "8月1日","title" to "首轮征集"),json("id" to "b","date" to "8月8日","title" to "二轮征集"))
            json("pageSize" to 15,"total" to 1,"noticeId" to query.bulletin.ifEmpty{"a"},"notices" to bulletins,
                "items" to listOf(json("school" to if(query.bulletin=="b")"示例乙校" else "示例甲校","major" to "测试专业","subject" to "物理类","count" to 5)))
        },lookup={error("unused")})}}
        compose.onNodeWithText("重新读取招生资料").performClick()
        compose.onNodeWithText("征集志愿").performClick()
        compose.onNodeWithText("8月1日 · 首轮征集").performClick()
        compose.onNodeWithText("8月8日 · 二轮征集").performClick()
        compose.runOnIdle{
            assertEquals("collection",seen.last().track)
            assertEquals("collection",seen.last().phase)
            assertEquals("b",seen.last().bulletin)
            assertEquals(1,seen.last().page)
        }
    }

    @Test fun batchComparisonShowsCapacityAndIncompatiblePair(){
        val choices=listOf(json("id" to "art0","label" to "艺术类本科批","capacity" to 60,"unit" to "专业＋学校"),
            json("id" to "earlyB0","label" to "提前 B","capacity" to 60,"unit" to "专业＋学校"))
        compose.setContent{MaterialTheme{BatchRulesScreen{ids->
            val conflicts=if(ids.size==2)listOf(json("left" to "art0","right" to "earlyB0","clause" to 1)) else emptyList()
            json("choices" to choices,"conflicts" to conflicts)
        }}}
        compose.onNodeWithText("添加填报批次").performClick()
        compose.onNodeWithText("艺术类本科批").performClick()
        compose.onNodeWithText("最多 60 个专业＋学校志愿").assertExists()
        compose.onNodeWithText("添加填报批次").performClick()
        compose.onNodeWithText("提前 B").performClick()
        compose.onNodeWithText("以下组合不能兼报").assertExists()
        compose.onNodeWithText("公告第 1 项限制").assertExists()
        compose.onAllNodesWithText("移除")[0].performClick()
        compose.onNodeWithText("以下组合不能兼报").assertDoesNotExist()
    }
    @Test fun compositeFormUsesServerPrecisionAndClearsAnOutdatedScore(){
        var captured:CompositeInput?=null
        val schema=json("scope" to "只适用于所选类别的省统考平行志愿","cultureInputMax" to 770,"professionalMax" to 300,
            "directions" to listOf(json("id" to "design","label" to "美术与设计")),"sources" to emptyList<String>())
        compose.setContent{MaterialTheme{CompositeScreen("art",{schema},{input->
            captured=input
            json("status" to "SCORED","composite" to "73.0","cultureLine" to 331,"professionalLine" to 180,
                "professionalPassFrom" to 179.5,"culturePassed" to true,"professionalPassed" to true,"formula" to "后台测算公式",
                "rounding" to "后台公布的保留精度","sources" to emptyList<String>())
        })}}
        compose.onNodeWithText("只适用于所选类别的省统考平行志愿").assertExists()
        compose.onNodeWithText("文化成绩（含适用加分）").performScrollTo().performTextInput("500")
        compose.onNodeWithText("专业总成绩").performScrollTo().performTextInput("250.5")
        compose.onNodeWithText("计算综合分").performScrollTo().performClick()
        compose.onNodeWithText("73.0").assertExists()
        compose.onNodeWithText("后台公布的保留精度").assertExists()
        assertEquals("250.5",captured?.professional)
        compose.onNodeWithText("专业总成绩").performScrollTo().performTextReplacement("301")
        compose.onNodeWithText("73.0").assertDoesNotExist()
        compose.onNodeWithText("计算综合分").assertIsNotEnabled()
    }

    @Test fun culturalScoreQueryPreservesTrackAndGroupedBand(){
        var posted:CultureScoreQuery?=null
        compose.setContent{MaterialTheme{TrackScreen(search={
            json("pageSize" to 15,"total" to 0,"items" to emptyList<String>(),"notices" to emptyList<String>())
        },lookup={input->
            posted=input
            JsonParser.parseString("""{"status":"GROUPED","rankLow":20,"rankHigh":27,"bandLow":690,"bandHigh":750,"count":8}""").asJsonObject
        })}}
        compose.onNodeWithText("艺术类").performClick()
        compose.onNodeWithText("文化分（0–750）").performScrollTo().performTextInput("700")
        compose.onNodeWithText("查询文化分位次").performScrollTo().performClick()
        compose.onNodeWithText("690–750 分合并统计，共 8 人").assertExists()
        assertEquals(CultureScoreQuery("art","物理类",700),posted)
    }
}
