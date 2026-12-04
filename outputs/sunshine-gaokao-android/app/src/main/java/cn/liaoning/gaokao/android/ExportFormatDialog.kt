package cn.liaoning.gaokao.android

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import cn.liaoning.gaokao.android.data.ApiFailure
import cn.liaoning.gaokao.android.data.PlanExportFormat
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

@Composable
internal fun ExportFormatDialog(version: Int, close: () -> Unit, choose: suspend (PlanExportFormat) -> Unit) {
    val scope = rememberCoroutineScope()
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = close,
        title = { Text("导出第 ${version} 版") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Note("使用这一版保存时的志愿顺序。未保存的编辑仍保留在方案中。")
                for (format in PlanExportFormat.entries) {
                    OutlinedButton(modifier = Modifier.fillMaxWidth(), enabled = !loading, onClick = {
                        if (!loading) {
                            loading = true
                            error = ""
                            scope.launch {
                                try { choose(format) }
                                catch (e: CancellationException) { throw e }
                                catch (e: Exception) { error = (e as? ApiFailure)?.message ?: "导出未完成，请检查网络和文件应用后重试。" }
                                finally { loading = false }
                            }
                        }
                    }) { Text("${format.label}（.${format.extension}）") }
                }
                if (loading) { LinearProgressIndicator(Modifier.fillMaxWidth()); Note("正在读取已保存版本…") }
                if (error.isNotEmpty()) Text(error, color=MaterialTheme.colorScheme.error)
            }
        },
        confirmButton = { TextButton(onClick=close) { Text("取消") } }
    )
}
