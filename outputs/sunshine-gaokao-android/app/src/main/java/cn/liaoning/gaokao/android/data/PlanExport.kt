package cn.liaoning.gaokao.android.data

import com.google.gson.JsonParser
import java.nio.ByteBuffer
import java.nio.ByteOrder

enum class PlanExportFormat(val extension: String, val mime: String, val label: String) {
    EXCEL("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Excel 核对表"),
    JSON("json", "application/json", "JSON 快照");

    fun validate(bytes: ByteArray, id: String, version: Int) {
        val valid = runCatching {
            when (this) {
                JSON -> {
                    val plan = JsonParser.parseString(bytes.toString(Charsets.UTF_8)).asJsonObject.obj("plan")
                    plan != null && plan.text("id") == id && plan.num("version") == version && plan.get("items")?.isJsonArray == true
                }
                EXCEL -> hasWorkbookParts(bytes)
            }
        }.getOrDefault(false)
        if (!valid) throw ApiFailure(502, "INVALID_EXPORT", "收到的文件不完整或版本不符，请重新导出。")
    }

    private fun hasWorkbookParts(bytes: ByteArray): Boolean {
        // Read the ZIP directory without inflating worksheets. The server can stream ZIP64
        // local headers even for small files; their compressed lengths are only known at the end.
        val zip = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        fun u16(i: Int) = zip.getShort(i).toInt() and 0xffff
        val end = (bytes.size - 22 downTo maxOf(0, bytes.size - 22 - 65535)).firstOrNull { i ->
            zip.getInt(i) == 0x06054b50 && i + 22 + u16(i + 20) == bytes.size
        } ?: return false
        var entry = zip.getInt(end + 16)
        if (entry < 0 || entry.toLong() + zip.getInt(end + 12) != end.toLong()) return false
        val required = mutableSetOf("[Content_Types].xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml")
        repeat(u16(end + 10)) {
            if (entry > end - 46 || zip.getInt(entry) != 0x02014b50) return false
            val nameSize = u16(entry + 28)
            val entrySize = 46 + nameSize + u16(entry + 30) + u16(entry + 32)
            if (entrySize > end - entry) return false
            required.remove(String(bytes, entry + 46, nameSize, Charsets.UTF_8))
            entry += entrySize
        }
        return required.isEmpty() && entry == end
    }
}

data class ReadyPlanExport(val version: Int, val format: PlanExportFormat, val bytes: ByteArray)
