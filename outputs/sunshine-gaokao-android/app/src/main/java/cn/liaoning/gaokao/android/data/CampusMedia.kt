package cn.liaoning.gaokao.android.data

import com.google.gson.*
import kotlinx.coroutines.*
import okhttp3.*
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import java.util.concurrent.TimeUnit

/** Public media metadata uses an independent client: never attach account cookies. */
object CampusMedia {
    private val client=OkHttpClient.Builder().cookieJar(CookieJar.NO_COOKIES)
        .connectTimeout(5,TimeUnit.SECONDS).readTimeout(8,TimeUnit.SECONDS)
        .callTimeout(10,TimeUnit.SECONDS).followRedirects(false).build()
    fun validImage(url:String):Boolean {
        if(Regex("^/campus/[a-zA-Z0-9._-]+$").matches(url))return true
        val u=url.toHttpUrlOrNull() ?: return false
        return u.isHttps && u.username.isEmpty() && u.password.isEmpty()
    }
    fun sources(photo:JsonObject?):List<String> {
        if(photo==null)return emptyList()
        val backups=photo.get("fallbackSrcs")?.takeIf{it.isJsonArray}?.asJsonArray?.mapNotNull{it.takeIf{v->v.isJsonPrimitive&&v.asJsonPrimitive.isString}?.asString} ?: emptyList()
        return (listOf(photo.text("src"))+backups).filter(::validImage).distinct()
    }
    suspend fun fetch(server:String):JsonObject=withContext(Dispatchers.IO) {
        val request=Request.Builder().url(server.trimEnd('/')+"/campus-media.json")
            .header("Accept","application/json").header("Cache-Control","no-cache").build()
        client.newCall(request).execute().use { response ->
            check(response.isSuccessful){"Media index unavailable"}
            val body=response.body ?: error("Empty media index")
            check(body.contentLength()<=4_000_000){"Oversized media index"}
            val buffer=okio.Buffer();val source=body.source()
            while(buffer.size<=4_000_000L){if(source.read(buffer,minOf(8192L,4_000_001L-buffer.size))==-1L)break}
            val raw=buffer.readByteArray()
            check(raw.size<=4_000_000){"Oversized media index"}
            val value=JsonParser.parseString(raw.toString(Charsets.UTF_8)).asJsonObject
            check(value.size() in 1..10000){"Invalid media index"}
            value.entrySet().forEach{(_,entry)->check(entry.isJsonObject&&sources(entry.asJsonObject).isNotEmpty()){"Invalid media entry"}}
            currentCoroutineContext().ensureActive()
            value
        }
    }
}
