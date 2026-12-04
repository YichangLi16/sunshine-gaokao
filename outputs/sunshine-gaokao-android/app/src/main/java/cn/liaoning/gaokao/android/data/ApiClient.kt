package cn.liaoning.gaokao.android.data

import com.google.gson.*
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import okhttp3.*
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit

fun JsonObject.text(key: String, fallback: String = ""): String = get(key)?.takeUnless { it.isJsonNull }?.asString ?: fallback
fun JsonObject.num(key: String, fallback: Int = 0): Int = get(key)?.takeUnless { it.isJsonNull }?.asInt ?: fallback
fun JsonObject.flag(key: String): Boolean = text(key) in listOf("true", "1")
fun JsonObject.obj(key: String): JsonObject? = get(key)?.takeIf { it.isJsonObject }?.asJsonObject
fun JsonObject.rows(key: String): List<JsonObject> = getAsJsonArray(key)?.map { it.asJsonObject } ?: emptyList()
fun json(vararg values: Pair<String, Any?>): JsonObject = Gson().toJsonTree(values.toMap()).asJsonObject
data class ApiFailure(val status: Int, val code: String, override val message: String) : IOException(message)

/** Only API calls use this client. Campus images never receive account cookies. */
class SessionCookies(private val read: () -> String = { "" }, private val write: (String) -> Unit = {}) : CookieJar {
    private val cookies = mutableListOf<Pair<String, Cookie>>()
    private var retired=false
    init {
        runCatching { JsonParser.parseString(read()).asJsonArray.forEach { e ->
            val o = e.asJsonObject; Cookie.parse(o.text("origin").toHttpUrl(), o.text("cookie"))?.let { cookies.add(o.text("origin") to it) }
        } }
    }
    @Synchronized override fun saveFromResponse(url: HttpUrl, incoming: List<Cookie>) {
        if(retired)return
        incoming.forEach { c ->
            cookies.removeAll { it.second.name == c.name && it.second.domain == c.domain && it.second.path == c.path }
            if (c.expiresAt > System.currentTimeMillis()) cookies.add(url.toString() to c)
        }
        write(Gson().toJson(cookies.map { mapOf("origin" to it.first, "cookie" to it.second.toString()) }))
    }
    @Synchronized override fun loadForRequest(url: HttpUrl): List<Cookie> {
        if(retired)return emptyList()
        return cookies.filter{(source,cookie)->
            val origin=source.toHttpUrl()
            origin.host==url.host && origin.port==url.port && origin.scheme==url.scheme &&
                cookie.matches(url) && cookie.expiresAt>System.currentTimeMillis()
        }.map{it.second}
    }
    @Synchronized fun retire(){retired=true;clear()}
    @Synchronized fun clear() { cookies.clear(); write("") }
}

class ApiClient(val base: String, private val cookies: SessionCookies = SessionCookies()) {
    private val client = OkHttpClient.Builder().cookieJar(cookies).connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS).callTimeout(65, TimeUnit.SECONDS).retryOnConnectionFailure(false)
        .followRedirects(false).build()
    private val mutex = Mutex()
    private var csrf = ""
    private fun wire(path: String, method: String, body: JsonObject?): String {
        val req = Request.Builder().url(base.trimEnd('/') + "/api" + path).header("Accept", "application/json")
        if (method != "GET") req.header("X-CSRF-Token", csrf)
        req.method(method, if (method in listOf("POST", "PUT")) (body?.toString() ?: "{}").toRequestBody("application/json; charset=utf-8".toMediaType()) else null)
        client.newCall(req.build()).execute().use { r ->
            val raw = r.body?.string() ?: ""
            if (!r.isSuccessful) throw responseFailure(r.code, raw)
            return raw
        }
    }
    private fun responseFailure(code: Int, raw: String): ApiFailure {
        val err = runCatching { JsonParser.parseString(raw).asJsonObject.obj("error") }.getOrNull()
        return ApiFailure(code, err?.text("code") ?: "HTTP_$code", err?.text("message") ?: "服务暂不可用（$code）")
    }
    suspend fun exportPlan(id: String, version: Int, format: PlanExportFormat): ReadyPlanExport = withContext(Dispatchers.IO) {
        require(id.isNotBlank() && version > 0)
        val url = base.toHttpUrl().newBuilder().addPathSegments("api/me/plans").addPathSegment(id)
            .addPathSegment("export").addQueryParameter("version", version.toString()).apply {
                if (format == PlanExportFormat.EXCEL) addQueryParameter("format", "xlsx")
            }.build()
        val request = Request.Builder().url(url).header("Accept", format.mime + ", application/json;q=0.9").build()
        client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) throw responseFailure(response.code, response.body?.string().orEmpty())
            val body = response.body
            if (body == null || body.contentType()?.let { it.type + "/" + it.subtype } != format.mime)
                throw ApiFailure(502, "EXPORT_FORMAT", "服务未返回${format.label}，请检查后端版本后重试。")
            val bytes = body.bytes()
            format.validate(bytes, id, version)
            currentCoroutineContext().ensureActive()
            ReadyPlanExport(version, format, bytes)
        }
    }
    private fun sessionToken() { val s=JsonParser.parseString(wire("/auth/session","GET",null)).asJsonObject.obj("data");csrf=s?.text("csrfToken") ?: "" }
    suspend fun request(path: String, method: String = "GET", body: JsonObject? = null, raw: Boolean = false): JsonElement = withContext(Dispatchers.IO) {
        mutex.withLock {
            if (method != "GET" && csrf.isBlank()) sessionToken()
            val response = try { wire(path,method,body) } catch (e: ApiFailure) {
                // Retry only explicit CSRF rejection: the server has not executed this mutation.
                if(e.status == 403 && e.code == "CSRF") { sessionToken();wire(path,method,body) } else throw e
            }
            currentCoroutineContext().ensureActive()
            val parsed=JsonParser.parseString(response)
            val data=if(raw) parsed else parsed.asJsonObject.get("data") ?: JsonNull.INSTANCE
            if(data.isJsonObject && data.asJsonObject.has("csrfToken")) csrf=data.asJsonObject.text("csrfToken")
            data
        }
    }
    fun clearSession() { csrf="";cookies.clear() }
    fun retire(){csrf="";cookies.retire();client.dispatcher.cancelAll()}
}

object InputRules {
    fun server(value: String, debug: Boolean): String {
        val url=value.trim().toHttpUrlOrNull() ?: throw IllegalArgumentException("请输入完整的服务根地址")
        require(url.username.isEmpty() && url.password.isEmpty() && url.query == null && url.fragment == null && url.encodedPath == "/") { "填写服务根地址，不含账号、路径或参数" }
        require(debug || url.isHttps) { "正式版本仅支持 HTTPS" }
        return url.toString().trimEnd('/')
    }
    fun rankInterval(rows: List<JsonObject>, score: Int): JsonObject? = rows.firstOrNull { score in it.num("low")..it.num("high") }
    fun planPayload(plan: JsonObject, name: String, items: List<JsonObject>) = json("name" to name,"version" to plan.num("version"),"items" to items.map { json("id" to it.num("id"),"lockedContent" to it.flag("lockedContent"),"lockedPosition" to it.flag("lockedPosition")) })
}
