package cn.liaoning.gaokao.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.MissingNode;
import org.dhatim.fastexcel.PaperSize;
import org.dhatim.fastexcel.Position;
import org.dhatim.fastexcel.Workbook;
import org.dhatim.fastexcel.Worksheet;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.Map;

/** A printable reading of one immutable snapshot. No live catalogue or profile lookup. */
public final class PlanWorkbook {
    public static final String MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private static final int HEADER = 3;
    private static final String MISSING = "—";
    private static final String[] PLAN_COLUMNS = {
        "顺序", "院校代码", "院校名称", "专业代码", "专业名称", "选科要求", "计划（人）", "学费（元/年）", "分档", "锁定"
    };
    private static final int[] PLAN_WIDTHS = {7, 12, 25, 12, 32, 16, 12, 17, 9, 11};
    private static final String[] EVIDENCE_COLUMNS = {"顺序", "院校与专业", "推荐理由", "专业备注", "数据版本", "保存时核对事项"};
    private static final int[] EVIDENCE_WIDTHS = {7, 26, 55, 26, 20, 38};

    private PlanWorkbook() {}

    public static byte[] write(JsonNode snapshot) throws IOException {
        JsonNode plan = snapshot.path("plan");
        JsonNode items = plan.path("items");
        if (!items.isArray() || !plan.path("version").canConvertToInt()) {
            throw new IOException("保存记录缺少志愿条目或版本");
        }
        var buffer = new ByteArrayOutputStream();
        try (var book = new Workbook(buffer, "阳光高考", "1.0")) {
            book.setGlobalDefaultFont("Microsoft YaHei", 11);
            var checklist = book.newWorksheet("志愿核对表");
            var evidence = book.newWorksheet("志愿依据");
            JsonNode context = plan.path("context");
            String identity = String.join("  ·  ", text(plan, "name"), text(plan, "year") + " 年",
                text(context, "subject"), text(context, "batch"), "第 " + plan.get("version").intValue() + " 版",
                items.size() + " 项", "保存于 " + savedTime(snapshot));
            JsonNode generation = plan.path("generation");
            JsonNode review = snapshot.path("review");
            boolean reviewed = review.path("issues").isArray();
            String summary = reviewed
                ? "冲突 " + text(review.path("counts"), "BLOCK") + " 项，需核对 " + text(review.path("counts"), "REVIEW") + " 项。同一志愿可计入两类。"
                : "此版本未记录核对结果。";
            setup(checklist, PLAN_COLUMNS, PLAN_WIDTHS, "辽宁高考志愿核对表", identity,
                "个人志愿草案，尚未向官方填报系统提交。" + summary + "  详见「志愿依据」。破折号表示本版未记录。");
            setup(evidence, EVIDENCE_COLUMNS, EVIDENCE_WIDTHS, "志愿分档与推荐依据", identity,
                summary + "  分档供比较参考。规则版本  " + text(generation, "rule"));
            var checks = checkMessages(review);
            Map<String, JsonNode> previousRows = new HashMap<>();
            for (JsonNode row : generation.path("items")) {
                if (row.hasNonNull("id")) previousRows.put(row.get("id").asText(), row);
            }
            for (int index = 0; index < items.size(); index++) {
                JsonNode item = items.get(index);
                // Older snapshots can carry explanations only inside their generation record.
                JsonNode original = previousRows.getOrDefault(item.path("id").asText(), MissingNode.getInstance());
                String tier = frozenText(item, "riskLevel", original, "level");
                String reason = frozenText(item, "reason", original, "reason");
                if (reason.equals(MISSING)) {
                    reason = text(item.has("reference") ? item.path("reference") : original.path("reference"), "description");
                }
                Object tuition = numericOrText(item.path("tuition"));
                Object count = numericOrText(item.path("count"));
                writeRow(checklist, HEADER + 1 + index, PLAN_WIDTHS, index + 1,
                    text(item, "schoolCode"), text(item, "school"), text(item, "majorCode"), text(item, "major"),
                    text(item, "requirement"), count, tuition, tier.equals(MISSING) ? "未分档" : tier, lock(item));
                writeRow(evidence, HEADER + 1 + index, EVIDENCE_WIDTHS, index + 1,
                    text(item, "school") + "\n" + text(item, "major"), reason, text(item, "note"), text(item, "dataVersion"),
                    reviewed ? checks.getOrDefault(item.path("id").asText(), "无冲突或核对提醒") : MISSING);
            }
            if (items.isEmpty()) {
                merged(checklist, HEADER + 1, PLAN_WIDTHS.length, "此版本尚未添加志愿。");
                merged(evidence, HEADER + 1, EVIDENCE_WIDTHS.length, "此版本尚未添加志愿。");
            }
        }
        return buffer.toByteArray();
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.path(field);
        return !value.isValueNode() || value.isNull() || value.asText().isBlank() ? MISSING : value.asText();
    }

    private static String frozenText(JsonNode item, String field, JsonNode fallback, String fallbackField) {
        return item.has(field) ? text(item, field) : text(fallback, fallbackField);
    }

    private static Map<String, String> checkMessages(JsonNode review) {
        var messages = new HashMap<String, String>();
        for (JsonNode issue : review.path("issues")) {
            String severity = issue.path("severity").asText();
            if (!severity.equals("BLOCK") && !severity.equals("REVIEW")) continue;
            String label = severity.equals("BLOCK") ? "冲突" : "需核对";
            messages.merge(issue.path("id").asText(), label + " · " + text(issue, "message"), (a, b) -> a + "\n" + b);
        }
        return messages;
    }

    private static Object numericOrText(JsonNode value) {
        if (value.isNumber()) return value.numberValue();
        String raw = value.asText("").strip();
        if (raw.matches("[0-9]{1,9}")) return Integer.valueOf(raw);
        return raw.isEmpty() ? MISSING : raw;
    }

    private static String lock(JsonNode item) {
        if (item.path("lockedPosition").asBoolean()) return "位置锁定";
        if (item.path("lockedContent").asBoolean()) return "志愿锁定";
        return item.hasNonNull("lockedPosition") || item.hasNonNull("lockedContent") ? "无" : MISSING;
    }

    private static String savedTime(JsonNode snapshot) {
        String raw = text(snapshot, "savedAt");
        try {
            return OffsetDateTime.parse(raw).atZoneSameInstant(ZoneId.of("Asia/Shanghai"))
                .format(DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm"));
        } catch (DateTimeParseException ignored) {
            return raw;
        }
    }

    private static void setup(Worksheet sheet, String[] columns, int[] widths, String title, String identity, String note) {
        int last = columns.length - 1;
        merged(sheet, 0, columns.length, title);
        sheet.rowHeight(0, 34);
        sheet.range(0, 0, 0, last).style().fontSize(17).bold().fontColor("FFFFFF").fillColor("25575C").set();
        merged(sheet, 1, columns.length, identity);
        sheet.range(1, 0, 1, last).style().wrapText(true).verticalAlignment("center").set();
        sheet.rowHeight(1, identity.length() > 95 ? 46 : 32);
        merged(sheet, 2, columns.length, note);
        sheet.range(2, 0, 2, last).style().fontSize(10).fontColor("46585A")
            .wrapText(true).verticalAlignment("center").set();
        sheet.rowHeight(2, 33);
        for (int col = 0; col < columns.length; col++) {
            sheet.width(col, widths[col]);
            sheet.inlineString(HEADER, col, columns[col]);
        }
        sheet.range(HEADER, 0, HEADER, last).style().bold().fillColor("DDECEA").verticalAlignment("center").set();
        sheet.rowHeight(HEADER, 24);
        sheet.freezePane(0, HEADER + 1);
        sheet.repeatRows(0, HEADER);
        sheet.paperSize(PaperSize.A4_PAPER);
        sheet.pageOrientation("landscape");
        sheet.setFitToPage(true);
        sheet.fitToWidth((short) 1);
        sheet.fitToHeight((short) 0);
        sheet.leftMargin(.25f);
        sheet.rightMargin(.25f);
        sheet.footer("第 &P 页 / 共 &N 页", Position.CENTER);
    }

    private static void merged(Worksheet sheet, int row, int columns, String label) {
        sheet.range(row, 0, row, columns - 1).merge();
        sheet.inlineString(row, 0, label);
    }

    private static void writeRow(Worksheet sheet, int row, int[] widths, Object... values) {
        int lines = 1;
        for (int col = 0; col < values.length; col++) {
            if (values[col] instanceof Number number) {
                sheet.value(row, col, number);
            } else {
                String value = values[col].toString();
                // Imported codes and user-entered text always remain text, including leading '='.
                sheet.inlineString(row, col, value);
                int wrapped = 0;
                for (String line : value.split("\\R", -1)) {
                    int width = line.codePoints().map(c -> c <= 0x7f ? 1 : 2).sum();
                    wrapped += Math.max(1, (int) Math.ceil(width / (widths[col] - 2.0)));
                }
                lines = Math.max(lines, wrapped);
            }
        }
        sheet.range(row, 0, row, values.length - 1).style().wrapText(true).verticalAlignment("center").set();
        sheet.rowHeight(row, Math.min(409, 9 + 16 * lines));
    }
}
