package cn.liaoning.gaokao.android

import android.app.Application
import android.content.Context
import android.net.ConnectivityManager
import android.os.Build
import android.os.ParcelFileDescriptor
import android.content.Intent
import android.os.Bundle
import android.view.accessibility.AccessibilityNodeInfo
import androidx.lifecycle.ViewModelProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import cn.liaoning.gaokao.android.data.*
import kotlinx.coroutines.runBlocking
import org.junit.*
import org.junit.runner.RunWith
import java.util.UUID

/** Explicit opt-in: real Java service, disposable emulator user data, system network toggling. */
@RunWith(AndroidJUnit4::class)
class OfflinePlanDeviceTest {

    @Test fun queuedSaveSyncsAfterEmulatorReconnects() {
        val instrument=InstrumentationRegistry.getInstrumentation()
        Assume.assumeTrue(InstrumentationRegistry.getArguments().getString("disposableNetworkSmoke")=="1")
        Assume.assumeTrue(Build.FINGERPRINT.contains("generic")||Build.MODEL.contains("sdk_gphone"))
        val app=instrument.targetContext.applicationContext as Application
        val service=app.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        fun airplane(on:Boolean) {
            val cmd="cmd connectivity airplane-mode "+if(on)"enable" else "disable"
            ParcelFileDescriptor.AutoCloseInputStream(instrument.uiAutomation.executeShellCommand(cmd)).use{it.readBytes()}
        }
        fun await(label:String,condition:()->Boolean) {
            val deadline=android.os.SystemClock.elapsedRealtime()+75000
            while(!condition()&&android.os.SystemClock.elapsedRealtime()<deadline)Thread.sleep(120)
            Assert.assertTrue(label,condition())
        }
        val origin="http://10.0.2.2:8081"
        val settings=app.getSharedPreferences("connection",0)
        Assume.assumeTrue(settings.getString("server",origin)==origin)
        val activity=instrument.startActivitySync(Intent(app,MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) as MainActivity
        lateinit var model:AppModel
        instrument.runOnMainSync{model=ViewModelProvider(activity)[AppModel::class.java]}
        fun find(root:AccessibilityNodeInfo?,predicate:(AccessibilityNodeInfo)->Boolean):AccessibilityNodeInfo? {
            if(root==null)return null
            if(root.isVisibleToUser&&predicate(root))return root
            for(index in 0 until root.childCount)find(root.getChild(index),predicate)?.let{return it}
            return null
        }
        fun visible(predicate:(AccessibilityNodeInfo)->Boolean)=find(instrument.uiAutomation.rootInActiveWindow,predicate)
        await("Java session ready"){model.state.value.sessionReady}
        val initial=model.state.value
        Assert.assertNull(initial.error)
        if(initial.user!=null) {
            // A previous interrupted run on this disposable image may still hold its own test session.
            Assume.assumeTrue(initial.user.text("username").startsWith("androidnet_"))
            val vault=SessionVault(app)
            val cleanup=ApiClient(origin,SessionCookies(vault::read,vault::write))
            runBlocking {
                cleanup.request("/me/plans").asJsonArray.map{it.asJsonObject}.filter{it.text("name") in listOf("Android 弱网验收","重连后的志愿方案")}.forEach{
                    cleanup.request("/me/plans/"+it.text("id")+"?version="+it.num("version"),"DELETE")
                }
            }
            instrument.runOnMainSync{model.logout()}
            await("previous test account signed out"){model.state.value.user==null&&!model.state.value.busy}
        }
        fun step(label:String){instrument.sendStatus(2,Bundle().apply{putString("stream",label+"\n")})}
        val username="androidnet_"+System.currentTimeMillis()
        val password=UUID.randomUUID().toString()
        var web=ApiClient(origin)
        var planId:String?=null
        try {
            instrument.runOnMainSync{model.auth(true,username,password)}
            await("test account logged in"){model.state.value.user!=null&&!model.state.value.busy}
            runBlocking{web.request("/auth/login","POST",json("username" to username,"password" to password))}
            instrument.runOnMainSync{model.createPlan("Android 弱网验收")}
            await("source plan created"){model.state.value.plan!=null&&!model.state.value.busy}
            val base=checkNotNull(model.state.value.plan)
            val id=base.text("id");planId=id
            await("native editor visible"){visible{it.isEditable}!=null}
            val replacement="重连后的志愿方案"
            val args=Bundle().apply{putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE,replacement)}
            Assert.assertTrue(visible{it.isEditable}!!.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT,args))
            await("edited value visible"){visible{it.isEditable&&it.text?.contains(replacement)==true}!=null}
            step("edited native input");airplane(true);await("emulator offline"){service.activeNetwork==null}
            for(i in 0 until 12) {
                if(visible{it.text?.toString()=="保存方案"}!=null)break
                visible{it.isScrollable}?.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)
                Thread.sleep(220)
            }
            var save=visible{it.text?.toString()=="保存方案"}
            while(save!=null&&!save.isClickable)save=save.parent
            Assert.assertTrue("save button clickable",save?.performAction(AccessibilityNodeInfo.ACTION_CLICK)==true)
            await("pending persisted after transport failure"){model.state.value.localEdit?.name=="重连后的志愿方案"&&!model.state.value.busy}
            Assert.assertNotNull(model.state.value.error);step("queued while offline")
            airplane(false);await("emulator online"){service.activeNetwork!=null}
            await("foreground sync finished"){model.state.value.localEdit==null&&model.state.value.plan?.num("version")==base.num("version")+1}
            step("single foreground save acknowledged");web=ApiClient(origin)
            runBlocking{web.request("/auth/login","POST",json("username" to username,"password" to password))}
            val actual=runBlocking{web.request("/me/plans/"+id).asJsonObject}
            Assert.assertEquals("重连后的志愿方案",actual.text("name"))
            Assert.assertEquals(base.num("version")+1,actual.num("version"))
        } finally {
            airplane(false)
            if(planId!=null)runBlocking {
                await("cleanup network reachable"){runCatching{runBlocking{ApiClient(origin).request("/health")}}.isSuccess}
                web=ApiClient(origin)
                web.request("/auth/login","POST",json("username" to username,"password" to password))
                val p=web.request("/me/plans/"+planId).asJsonObject
                web.request("/me/plans/"+planId+"?version="+p.num("version"),"DELETE")
                web.request("/auth/logout","POST")
            }
            instrument.runOnMainSync{model.logout()}
        }
    }
}

