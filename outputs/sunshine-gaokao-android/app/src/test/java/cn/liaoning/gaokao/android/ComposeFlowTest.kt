package cn.liaoning.gaokao.android

import android.app.Application
import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.core.app.ApplicationProvider
import cn.liaoning.gaokao.android.data.*
import com.google.gson.JsonParser
import org.junit.*
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[34],qualifiers="zh-rCN-w411dp-h891dp")
@GraphicsMode(GraphicsMode.Mode.LEGACY)
class ComposeFlowTest {
    @get:Rule val compose=createComposeRule()
    @Test fun savedExportSelectsFormatAndCanRetryAfterFailure(){
        val choices=mutableListOf<PlanExportFormat>()
        compose.setContent{MaterialTheme{ExportFormatDialog(3,{}) { format ->
            choices.add(format)
            if(format==PlanExportFormat.EXCEL)throw ApiFailure(502,"EXPORT_FORMAT","暂时无法生成核对表")
        }}}
        compose.onNodeWithText("导出第 3 版").assertExists()
        compose.onNodeWithText("Excel 核对表（.xlsx）").performClick()
        compose.onNodeWithText("暂时无法生成核对表").assertExists()
        compose.onNodeWithText("JSON 快照（.json）").performClick()
        Assert.assertEquals(listOf(PlanExportFormat.EXCEL,PlanExportFormat.JSON),choices)
    }
    private fun model():AppModel {
        val app=ApplicationProvider.getApplicationContext<Application>()
        app.getSharedPreferences("connection",0).edit().putString("server","http://127.0.0.1:1").commit()
        return AppModel(app)
    }
    @Test fun favoriteNoteRequiresReadingNewVersionAndKeepsTypedDraft(){
        val mobile=model()
        val item=json("id" to 101,"school" to "示例大学","major" to "计算机","subject" to "物理类","version" to "old","note" to "原备注","available" to true)
        val state=androidx.compose.runtime.mutableStateOf(AppState(favorites=listOf(item),favoritesLoaded=true))
        compose.setContent{MaterialTheme{FavoritesScreen(state.value,mobile)}}
        compose.onNodeWithText("编辑备注").performClick()
        compose.onNodeWithText("我的取舍理由").performTextReplacement("我的改动")
        compose.runOnIdle{
            val newer=item.deepCopy().apply{addProperty("version","new");addProperty("note","另一端备注")}
            state.value=state.value.copy(favorites=listOf(newer))
        }
        compose.onNodeWithText("最新备注：另一端备注").assertExists()
        compose.onNodeWithText("保存备注").assertIsNotEnabled()
        compose.onNodeWithText("已核对最新备注").performClick()
        compose.onNodeWithText("我的改动").assertExists()
        compose.onNodeWithText("保存备注").assertIsEnabled()
    }

    @Test fun coverageRechecksEditedTargetBeforeItCanSave(){
        val source=json("id" to "mobile-case","year" to 2026,"name" to "我的志愿","version" to 2,
            "items" to listOf(json("id" to 21),json("id" to 22)))
        var saved=0
        val targets=mutableListOf<Int?>()
        compose.setContent{MaterialTheme{CoverageScreen(source,{_,body->
            targets.add(body.get("targetSafe")?.asInt)
            json("before" to json("保" to 0),"after" to json("保" to 1),"targetSafe" to 1,"remaining" to 0,
                "token" to "read-only-preview","reasons" to listOf("有可替换的保档"),
                "changes" to listOf(json("position" to 2,"from" to json("riskLevel" to "冲","school" to "甲校","major" to "数学"),
                    "to" to json("riskLevel" to "保","school" to "乙校","major" to "英语"))))
        },{_,token,_->Assert.assertEquals("read-only-preview",token);saved++;json("id" to "copy")},{})}}
        compose.onNodeWithText("另存补保方案").assertIsEnabled()
        compose.onNodeWithText("期望保档总数（留空按策略）").performTextInput("7")
        compose.onNodeWithText("重新检查").assertIsNotEnabled()
        compose.onNodeWithText("另存补保方案").assertDoesNotExist()
        compose.onNodeWithText("期望保档总数（留空按策略）").performTextReplacement("1")
        compose.onNodeWithText("重新检查").performClick()
        compose.onNodeWithText("另存补保方案").performClick()
        compose.runOnIdle{Assert.assertEquals(listOf(null,1),targets);Assert.assertEquals(1,saved)}
    }
    @Test fun preferenceTrialSendsOnlyTheSelectedDimensionAndInvalidatesPreviousReport(){
        val source=json("id" to "a","version" to 1,"items" to listOf(json()))
        val bodies=mutableListOf<com.google.gson.JsonObject>()
        compose.setContent{MaterialTheme{CoverageScreen(source,{_,body->
            bodies.add(body);json("before" to json(),"after" to json(),"changes" to emptyList<Any>(),"reasons" to emptyList<String>(),
                "comparison" to json("newMatchedCount" to 6,"newSwapCount" to 2))
        },{_,_,_->error("unused")},{})}}
        compose.onNodeWithText("补充地区").performClick()
        compose.onNodeWithText("比较试算结果").assertIsNotEnabled()
        compose.onNodeWithText("新考虑的地区（如 天津、河北）").performTextInput("天津、河北")
        compose.onNodeWithText("比较试算结果").performClick()
        compose.onNodeWithText("新匹配 6 项 · 新进入换入建议 2 项").assertExists()
        compose.onNodeWithText("补充专业").performClick()
        compose.onNodeWithText("新匹配 6 项 · 新进入换入建议 2 项").assertDoesNotExist()
        compose.runOnIdle{
            Assert.assertEquals("REGION",bodies.last().obj("adjustment")!!.text("dimension"))
            Assert.assertEquals(listOf("天津","河北"),bodies.last().obj("adjustment")!!.getAsJsonArray("terms").map{it.asString})
        }
    }
    @Test fun loginRequiresCredentialsAndCanSwitchToRegister(){
        val m=model();compose.setContent{MaterialTheme{LoginScreen(AppState(),m)}}
        compose.onAllNodesWithText("登录").onLast().assertIsNotEnabled()
        compose.onNodeWithText("账号").performTextInput("candidate")
        compose.onNodeWithText("密码").performTextInput("twelve-password")
        compose.onAllNodesWithText("登录").onLast().assertIsEnabled()
        compose.onNodeWithText("注册").performClick()
        compose.onNodeWithText("注册并登录").assertIsEnabled()
    }
    @Test fun recoveredPlanOpensWithPendingNameAndRequiresConfirmationToDiscard(){
        val m=model()
        val p=json("id" to "pending","version" to 2,"year" to 2026,"name" to "已保存原名","items" to emptyList<Any>())
        val pending=PlanEdit.capture(p,"离线修改的方案",emptyList())
        compose.setContent{MaterialTheme{PlanScreen(AppState(plan=p,localEdit=pending),m)}}
        compose.onNodeWithText("本机有待同步编辑").assertExists()
        compose.onNodeWithText("离线修改的方案").assertExists()
        compose.onNodeWithText("重试同步").assertIsEnabled()
        compose.onNodeWithText("丢弃本机副本").performClick()
        compose.onNodeWithText("丢弃本机待同步编辑？").assertExists()
        compose.onNodeWithText("继续保留").performClick()
        compose.onNodeWithText("离线修改的方案").assertExists()
    }
    @Test fun missingPlanDisablesGenerationRatherThanSimulatingSuccess(){
        val m=model();val s=AppState(profile=json("displayName" to "验证考生","first" to "物理","score" to 586),availability=json("canGenerate" to false))
        compose.setContent{MaterialTheme{GenerateScreen(s,m)}}
        compose.onNodeWithText("生成我的冲稳保方案").performScrollTo().assertIsNotEnabled()
    }
    @Test fun historyShowsActualYearsAndSupportsSelection(){
        val rows=JsonParser.parseString("""[{"year":2022,"rank":1299},{"year":2023,"rank":1295},{"year":2025,"rank":1154}]""").asJsonArray.map{it.asJsonObject}
        compose.setContent{MaterialTheme{HistoryChart(rows)}}
        compose.onNodeWithText("2025年 · 1,154 名").assertExists()
        compose.onNodeWithText("2022").performClick()
        compose.onNodeWithText("2022年 · 1,299 名").assertExists()
    }
    @Test fun deletionNeedsExplicitConfirmation(){
        val m=model();val p=json("id" to "test-only","name" to "测试方案","version" to 1,"items" to emptyList<Any>())
        compose.setContent{MaterialTheme{PlanScreen(AppState(plan=p),m)}}
        compose.onNodeWithText("删除方案").performScrollTo().performClick()
        compose.onNodeWithText("确认删除").assertExists()
        compose.onNodeWithText("保留方案").performClick()
        compose.onNodeWithText("确认删除").assertDoesNotExist()
    }
    @Test fun currentPlacementShowsIntervalAndKeepsHistoricalSelection(){
        val history=listOf(json("year" to 2025,"rank" to 24815),json("year" to 2026,"rank" to 1))
        val placement=json("year" to 2026,"score" to 571,"rankLow" to 23442,"rankHigh" to 23787)
        compose.setContent{MaterialTheme{HistoryChart(history,placement)}}
        compose.onNodeWithText("2026投档 · 23,442—23,787 名").assertExists()
        compose.onNodeWithText("2026年 · 1 名").assertDoesNotExist()
        compose.onNodeWithText("2025").performClick()
        compose.onNodeWithText("2025年 · 24,815 名").assertExists()
        compose.onNodeWithText("2026投档").performClick()
        compose.onNodeWithText("2026投档 · 23,442—23,787 名").assertExists()
    }
    @Test fun scoreOnlyPlacementDoesNotInventRankPoint(){
        val history=listOf(json("year" to 2025,"rank" to 24815))
        compose.setContent{MaterialTheme{HistoryChart(history,json("year" to 2026,"score" to 571))}}
        compose.onNodeWithText("2026投档").assertDoesNotExist()
        compose.onNodeWithText("2025年 · 24,815 名").assertExists()
    }
    @Test fun otherYearPlacementDoesNotEnterCurrentChart(){
        compose.setContent{MaterialTheme{HistoryChart(listOf(json("year" to 2025,"rank" to 24815)),json("year" to 2024,"rankLow" to 10,"rankHigh" to 20))}}
        compose.onNodeWithText("2024投档").assertDoesNotExist()
        compose.onNodeWithText("2025年 · 24,815 名").assertExists()
    }
    @Test fun previewShowsFrozenOrderAndExportsChosenVersion(){
        var exported=0
        val pages=json("items" to listOf(json("version" to 2,"name" to "当前方案"),json("version" to 1,"name" to "初稿")),"total" to 2,"size" to 10)
        val snapshot=json("plan" to json("year" to 2026,"name" to "初稿","items" to listOf(json("school" to "演示乙校","major" to "专业甲"),json("school" to "演示甲校","major" to "专业乙"))))
        compose.setContent{MaterialTheme{PlanHistoryDialog("plan",{_,_->pages},{_,version->Assert.assertEquals(1,version);snapshot},{exported=it},{})}}
        compose.onNodeWithText("第 1 版 · 初稿").performClick()
        compose.onNodeWithText("1. 演示乙校").assertExists();compose.onNodeWithText("2. 演示甲校").assertExists()
        compose.onNodeWithText("导出此版").performClick();Assert.assertEquals(1,exported)
        compose.onNodeWithText("返回版本").performClick();compose.onNodeWithText("第 2 版 · 当前方案").assertExists()
    }
    @Test fun sandboxChangesPriorityAndSavesOnlyTheIssuedPreview(){
        val a=json("id" to 1,"school" to "北京甲校","major" to "工科")
        val b=json("id" to 2,"school" to "天津乙校","major" to "计算机")
        val c=json("id" to 3,"school" to "河北丙校","major" to "软件工程")
        val p=json("id" to "source","version" to 4,"name" to "原案","items" to listOf(a,b))
        val original=p.deepCopy()
        var saves=0;var closed=false
        compose.setContent{MaterialTheme{PlanSandboxDialog(p,null,{id,body->
            Assert.assertEquals("source",id);Assert.assertEquals(4,body.num("sourceVersion"));Assert.assertEquals("MAJOR_FIRST",body.text("priority"))
            json("token" to "one-preview","sourceVersion" to 4,"profileBasis" to "SAVED_SNAPSHOT","items" to listOf(b,c))
        },{id,token,name->
            Assert.assertEquals("source",id);Assert.assertEquals("one-preview",token);Assert.assertTrue(name.isNotBlank())
            saves++;json("id" to "new")
        },{closed=true})}}
        compose.onNodeWithText("专业优先").performClick()
        compose.onNodeWithText("开始试算").performClick()
        compose.onNodeWithText("河北丙校 · 软件工程").assertExists()
        compose.onNodeWithText("退出 1").performClick();compose.onNodeWithText("北京甲校 · 工科").assertExists()
        compose.onNodeWithText("换位 1").performClick();compose.onNodeWithText("第 2 位 → 第 1 位").assertExists()
        Assert.assertEquals(0,saves);compose.onNodeWithText("另存为新方案").performClick()
        compose.runOnIdle{Assert.assertEquals(1,saves);Assert.assertTrue(closed);Assert.assertEquals(original,p)}
    }
    @Test fun cancelSandboxKeepsUnsavedEditorName(){
        val model=model()
        val p=json("id" to "source","version" to 1,"name" to "原案","items" to emptyList<Any>())
        compose.setContent{MaterialTheme{PlanScreen(AppState(plan=p),model)}}
        compose.onNodeWithText("方案名称").performTextReplacement("还没保存")
        compose.onNodeWithText("方案沙盘").performClick()
        compose.onNodeWithText("返回原案").performClick()
        compose.onNodeWithText("还没保存").assertExists()
    }
}
