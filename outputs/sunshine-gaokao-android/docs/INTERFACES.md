# Java 接口对接

客户端所有路径以可配置根地址 + `/api` 开头。成功读取 `data`；错误读取 `error.code` / `error.message`；JSON 导出读取完整原始快照。

| 功能 | 方法与路径 |
|---|---|
| 连通性 / 会话 | GET `/health`、GET `/auth/session` |
| 注册 / 登录 / 退出 | POST `/auth/register`、`/auth/login`、`/auth/logout` |
| 2026 档案 | GET `/me/profile?year=2026`、PUT `/me/profile` |
| 我的备选 | GET `/me/favorites?year=2026`、PUT `/me/favorites/{optionId}?year=2026` |
| 提前批、艺术、体育、征集资料 | GET `/explore/tracks`，条件为 `track`、`phase`、`bulletin`、`subject`、`q` 和 `page`。征集按一个公告返回 |
| 艺术及体育文化分位次 | GET `/explore/track-scores`，传 `track`、`subject` 和文化分 `score` |
| 综合分公式与测算 | GET `/explore/track-formulas?track=…` 读取适用方向和分值上限。GET `/explore/track-composite` 传 `track`、`direction`、`batch`、`subject`、`culture`、`professional` |
| 志愿数量与兼报限制 | GET `/explore/batch-rules`，使用重复的 `choice` 传递各个批次及轮次 |
| 个人备注与移除 | PUT `/me/favorites/{optionId}/note?year=2026`，提交 `note` 和 `version`。DELETE `/me/favorites/{optionId}?year=2026&version={version}` |
| 成绩分布 | GET `/scores/distribution?year=2026&subject=物理类或历史类` |
| 院校 / 专业及历史 | GET `/explore/schools?q=&subject=&page=`、GET `/explore/schools/{code}/options?subject=` |
| 方案列表 / 新建 | GET、POST `/me/plans` |
| 读取 / 保存 / 删除 | GET、PUT `/me/plans/{id}`；DELETE `/me/plans/{id}?version={version}` |
| 快照导出 | GET `/me/plans/{id}/export` |
| 生成可用性 | GET `/planning/availability?year=2026&subject=` |
| 自动生成 | POST `/me/plans/generate`，固定 year=2026、count=112 |
| AI | GET `/assistant/status`、POST `/assistant/chat` |

登录沿用 Java Session Cookie。非 GET 请求携带 `X-CSRF-Token`，登录后跟随新 token；仅服务器明确返回 `403 / CSRF` 时刷新会话重试一次。网络失败、409 冲突和其他写操作失败均不自动重发，避免重复创建。

保存/删除携带服务端 version。409 提示另一端已更新；用户选择载入最新版本后再编辑。Android 不直接读写 MySQL，也不持有数据库或模型密钥。

生成使用现有后端资格过滤、偏好扩展、历史分层与 AI 排序逻辑；手机不另行复制模型。当前缺完整 2026 计划，`canGenerate=false`，生成入口保留真实缺项状态。
