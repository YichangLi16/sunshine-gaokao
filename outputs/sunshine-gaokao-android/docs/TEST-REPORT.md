# Android 测试记录

## 0.1.10 专项资料与成绩测算（2026-11-30）

2026-12-01 在 API 37 模拟器安装交付 APK，连接本机 8081 的 Java 服务并在应用内输入成绩。美术与设计本科历史类文化 500 分、专业 250 分，页面显示 **73.3**；体育本科物理类文化 450 分、专业 44.5 分，显示 **104.5**，并列出文化线 150 分、专业线 45 分及 44.5 分起按合格处理的说明。[艺术类模拟器截图](test-results-0.1.10/composite-art.png) · [体育类模拟器截图](test-results-0.1.10/composite-sport.png)

`LiveTracksTest` 通过 Android 使用的 HTTP 客户端访问同一 Java 服务，执行 1 项集成测试，0 失败、0 跳过。测试同时覆盖艺术专业成绩 179.4 分未达合格线、体育综合分 146.7、征集公告切换、兼报限制及艺术和体育两类文化分位次。

当前安装包为 `releases/sunshine-gaokao-0.1.10-debug.apk`，版本号 11。常规构建通过 37 项本地测试，3 项需要 Java 服务的用例默认跳过。Android Lint 未报告问题。正式变体完成构建，另通过 2 项正式变体首启和服务隔离测试。

API 37 只读模拟器实测了首次进入正式版连接设置和输入 HTTPS 地址。专项查询实测在「征集志愿」读取 8 月 11 日公告的 810 条名额记录并显示分页，选中普通类本科提前批 B 段和艺术类本科批后，原生页面显示第 1 项兼报限制。0.1.10 在两台本地测试服务间切换，从第一台读取备选与私人备注后改连第二台，私人数据从页面清除。第一台收到 5 次携带会话 Cookie 的请求，第二台 5 次请求均未携带原会话。

## 0.1.8 专业备选与备注（2026-11-30）

交付包为 `releases/sunshine-gaokao-0.1.8-debug.apk`，版本号 9。常规构建执行 30 项本地测试，全部通过，其中 14 项为 Compose 测试。两项需要启动 Java 服务的用例默认跳过。Lint 未报告问题。

本次另用独立 MySQL 测试库和 Java 服务运行 `LiveFavoritesTest`，通过 Android HTTP 客户端的新增、重复添加、读取另一会话备注、旧版本冲突和移除。Compose 测试核对了备注变化时显示最新内容、保留自己的输入、确认后恢复保存按钮。本轮未进行物理手机验收。

## 0.1.7 导出已保存方案及历史版本（2026-11-30）

交付包为 `releases/sunshine-gaokao-0.1.7-debug.apk`，版本号 8。连接本机 Java 8081 服务运行 `scripts/Build.ps1 -LiveBackend`，30 项测试通过，无跳过，Lint 无问题。新增用例覆盖系统导出格式的选择与重试、二进制文件及指定版本 JSON、旧服务返回错误格式、空响应、文件截断和版本不符。

API 37 的只读模拟器实测使用了 Android 系统文件选择器。在方案页导出第 2 版 Excel，读取下载目录的实际文件，校验工作簿及其中的大连理工大学、院校代码 0141、专业代码 01。再从「历史版本」导出第 1 版 JSON，逐字段核对与服务器旧快照一致。导出后当前方案仍为第 2 版。本轮设备验收使用模拟器。

复测脚本为 `tests/export-device.mjs`。在已安装交付包的独立测试模拟器上退出测试账号，设置 `ANDROID_SERIAL`、`DISPOSABLE_ANDROID_SMOKE=1`，启动 8081，运行 `node tests/export-device.mjs`。脚本会用 Playwright 访问测试接口并通过 adb 操作设备，使用 Python 标准库独立解析导出工作簿。使用本机外置工具时可设置 `PLAYWRIGHT_MODULE` 和 `PYTHON_BIN`。

## 0.1.6 保档分析与跨端另存（2026-11-30）

交付包为 `releases/sunshine-gaokao-0.1.6-debug.apk`，版本号 7。通过连接 Java 测试服务的构建，27 项 Gradle 测试通过，Lint 通过。Compose 回归覆盖目标数量修改、越界输入及重新计算前的保存状态。

客户端联测使用独立账号在 Java 服务上生成 112 项方案，设置锁定项，将保档目标设为 111，预览后保存副本。第二个会话按位置核对副本和预览，另行确认原方案和锁定项。测试过程使用本地规则。

在 API 37 的 Medium Phone 模拟器上另测了交付 APK。测试从 Android 原生方案页进入保档诊断，将保档从 34 项调到 35 项，预览时 Web 账号仍只有原方案。点击“另存补保方案”后，独立 Edge 会话打开副本并核对全部 112 个位置。只有第 78 项发生替换，锁定项保持原位，原方案仍为第 3 版。[模拟器预览截图](test-results-0.1.6/coverage-preview.png)

复测时先在未登录的临时模拟器安装交付 APK，启动本机 8081 服务。在 Android 项目目录设置 `ANDROID_SERIAL` 为该模拟器编号、`DISPOSABLE_ANDROID_SMOKE=1`，运行 `node tests/coverage-device.mjs`。使用外部 Playwright 或已安装的 Edge 时，可分别通过 `PLAYWRIGHT_MODULE` 和 `EDGE_PATH` 指定位置。设置 `DEVICE_SHOT` 可保存本次预览截图。

## 0.1.5 本机暂存与重连（2026-11-30）

交付包为 `releases/sunshine-gaokao-0.1.5-debug.apk`，版本号 6。已执行 `scripts/Build.ps1 -LiveBackend`。26 项 Gradle 测试全部通过，包含 7 项 HTTP 契约、3 项校园图片、11 项 Compose 交互、4 项暂存与重试、1 项真实 Java 联调。Lint 无问题。

Java 联调使用 8081 服务，独立会话验证 2026 年资料查询、成绩档案、112 项方案生成、沙盘另存、保存快照和跨端版本冲突。AI 调用在测试期间关闭。

另在 API 37 的 Medium Phone 模拟器上安装交付 APK，使用独立临时数据分区运行 `OfflinePlanDeviceTest`。从原生编辑页修改方案名称，开启系统飞行模式并点击保存，确认本机暂存。关闭飞行模式后，前台自动同步，另一个登录会话读到新名称、版本恰好增加一版。设备测试结果为 1 项通过。尚未进行实体手机弱网测试。

## Android 0.1.2 图片更新验证（2026-11-10）

构建、18 项测试、Lint 均通过：7 项 HTTP 契约、7 项 Compose 语义、3 项媒体索引测试、1 项真实 Java 联调，无失败、错误或跳过。报告在 `test-results-20261110-media/`。交付包 `releases/sunshine-gaokao-0.1.2-debug.apk`，versionCode=3。

新增测试覆盖：图片候选顺序与去重；拒绝不安全地址；公共媒体索引分块读取；请求无 Cookie / Authorization；无效索引不替换内置数据。实际 Java `/campus-media.json` 返回完整索引，包含当前目录 974 所学校；额外保留一个未在当前目录出现的旧素材记录。

图片集成使用服务端共享地址索引、内置索引兜底和同校备用图片。没有增加图片原件到 APK。网页抽查图片正常，远程图片下载与解码已全量校验。Android 的实际 Coil 渲染、网络切换、真机安装仍待设备验收，不把 JVM 网络测试当作真机验证。

## Android 0.1.1 历史记录（2026-11-10）

已重新构建 `releases/sunshine-gaokao-0.1.1-debug.apk`，versionCode=2，APK v2 debug 签名验证成功。7 项 HTTP 契约测试、7 项 Compose 语义测试、1 项真实 Java 联调全部通过（15 项，零失败、错误和跳过）；Android Lint 零错误、零警告。最新报告保存在 `test-results-20261110/`。

本轮补充验证：通过实际 Android ApiClient 读取 2026 招生计划及沈阳工业大学 A1 物理类投档最低分 571、同分位次区间 23,442—23,787；历史记录仍早于 2026。实际生成 112 项方案，另一个会话可读取同一内容；测试方案已删除，原用户方案未改动。Compose 测试覆盖投档区间与往年精确位次切换、当年历史数据隔离、仅有投档分时不虚构位次、其他年度投档不混入。

本轮为校园图片索引补充四校，合计 38 校。构建脚本同步 Web 地址索引，APK 不打包照片文件。Web 图片端点的 12 个新增规格均返回可解码 WebP、正确内容哈希与缓存头。

本机没有连接 Android 设备，**尚未验证真机安装、实际渲染、系统文件选择器、软键盘、触摸性能及进程重启后的会话恢复**。本轮未额外调用付费 AI；AI 接口接线沿用既有实现。此前报告中的“2026 planOptions=0”是 11 月 9 日的历史状态，当前计划已入库并通过成功生成验证。普通本科以外流程仍未完成。

## 2026-11-09 历史记录（0.1.0）

验证日期：2026-11-09。本记录只描述本轮实际执行结果，不等同于真机验收或整个系统验收。

## 已通过

| 范围 | 结果 | 证据 |
|---|---|---|
| Debug APK 构建 | 成功，Android 8.0+，targetSdk 35 | `app/build/outputs/apk/debug/`；交付副本在 `releases/` |
| APK 签名 | Android APK v2 签名验证通过，debug 签名 | Android SDK 35 `apksigner verify --verbose` |
| HTTP 契约及输入规则 | 7 / 7 通过 | `test-results/TEST-cn.liaoning.gaokao.android.ApiClientTest.xml` |
| Compose 语义交互 | 4 / 4 通过 | `test-results/TEST-cn.liaoning.gaokao.android.ComposeFlowTest.xml` |
| 真实 Java 服务联调 | 1 / 1 通过，未跳过 | `test-results/TEST-cn.liaoning.gaokao.android.LiveJavaTest.xml` |
| PowerShell 工具脚本 | 语法解析通过；Build.ps1 已实际执行 | `scripts/Build.ps1` / `scripts/Install.ps1` |

共 **12 项自动化测试通过，0 失败、0 错误、0 跳过**。最终 Android Lint **0 错误、0 警告**，证据见 `test-results/lint-results-debug.xml`。禁用新旧 Android 系统的应用备份后，已重新构建 APK 并强制刷新静态分析报告。

HTTP 契约测试验证 Cookie / CSRF 登录轮换、显式 CSRF 拒绝的一次重试、409 不重试、导出保留完整快照、合并分数段保持区间、方案仅发送可编辑字段，以及正式版拒绝明文/带凭据服务地址。

Compose 测试在 Robolectric API 34 中文 411×891dp 环境运行，使用 LEGACY 图形模式，验证：登录按钮状态与注册切换、缺当年计划时禁止生成、历史年份点击切换、删除确认与取消。它们验证界面语义和交互，不是设备截图、渲染质量或性能验收。

Java 联调运行实际 Android `ApiClient`，连接 `http://127.0.0.1:8081` 的 SSM / MySQL 服务。第二个独立 HTTP 会话代表 Web 用户会话；没有操作浏览器 UI。已验证：

1. 院校搜索、学校专业历史、2026 一分一段查询可用。
2. Android 客户端注册、保存档案后，另一会话读取同一数据。
3. 另一会话修改档案后，Android 旧 version 保存收到 409。
4. 新建方案后另一会话可见；方案旧 version 保存收到 409。
5. 读取保存版本 JSON 快照，删除后另一会话读取返回 404。
6. 缺完整 2026 计划时，生成接口返回 `YEAR_PLAN_MISSING`。
7. AI 配置状态接口可用；退出后私有接口返回 401。

测试使用隔离的 `androidqa_时间戳` 账号。测试创建的方案已删除，测试账号、档案版本与审计记录留在本地开发库，未修改已有用户数据。

## 尚未验证 / 当前限制

- 本机模拟器报告缺少 Android Emulator hypervisor driver。尝试无窗口软件模拟后设备一直 offline，已停止本轮启动的模拟器进程。没有更改 Windows 虚拟化、驱动或重启设置。
- 当前没有在线真机，因此未执行 APK 设备安装、Keystore 进程重启恢复、系统文件选择器导出、软键盘遮挡、大小屏、触摸滑动及动画性能验证。
- AI 顾问与联合生成接入既有 Java 接口；本轮没有额外调用付费模型验证回答内容或 AI 排序成功路径。
- 当前后端 2026 普通物理类 `scoreSegments=558`、`planOptions=0`、`canGenerate=false`。只能验证缺项处理，不能宣称完成了真实 2026 招生方案的成功生成或专业增删排序端到端验收。
- 普通本科以外报考流程、Excel 导出、离线同步、推送、应用商店发布尚未交付。

## 真机复验顺序

运行 Install.cmd 后在应用设置填 `http://127.0.0.1:8081`；用测试账号登录 → 保存档案 → 在 Web 刷新确认 → 输入分数并拖动滑块 → 查学校并打开专业历史 → 新建空白方案并改名 → Web 修改后手机尝试旧版本保存 → 载入最新版本 → JSON 导出 → 取消/确认删除 → 退出 → 重启应用检查登录会话。

2026 完整计划导入后再验收：生成 112 位置方案、相关专业与周边省份偏好、AI 与规则联合排序、内容/位置锁定、编辑保存与跨端一致性。
