package cn.liaoning.gaokao.android

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.os.Handler
import android.os.Looper
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.platform.LocalContext

/** Retry only a user-submitted edit, once per reconnection while its editor is visible. */
@Composable internal fun OnConnectionReturned(enabled:Boolean,onRetry:()->Unit) {
    val context=LocalContext.current
    val canRetry by rememberUpdatedState(enabled)
    val latest by rememberUpdatedState(onRetry)
    DisposableEffect(context) {
        val service=context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val handler=Handler(Looper.getMainLooper())
        var waiting=service.activeNetwork==null
        var active=true
        val callback=object:ConnectivityManager.NetworkCallback() {
            override fun onLost(network:Network) {waiting=true}
            override fun onAvailable(network:Network) {
                val returned=waiting
                waiting=false
                if(active&&returned&&canRetry)latest()
            }
        }
        service.registerDefaultNetworkCallback(callback,handler)
        onDispose {active=false;service.unregisterNetworkCallback(callback)}
    }
}

