# 阳光高考志愿智能填报系统

面向辽宁考生的志愿辅助系统。Web 和原生 Android 共用 Java 服务，支持查询院校专业、查看历年录取位次、维护考生档案和管理志愿草案。正式填报请前往官方系统。

## 项目入口

| 目录 | 内容 |
| --- | --- |
| [Web 与 Java 后端](outputs/sunshine-gaokao-web/README.md) | React 前端、Java 接口、MySQL 迁移、资料导入、测试和部署脚本 |
| [Android 客户端](outputs/sunshine-gaokao-android/README.md) | Kotlin、Jetpack Compose、Gradle Wrapper 和移动端测试 |
| [数据库设计](outputs/gaokao-database-design-20261113/) | 设计阶段的 SQL、表结构、可编辑 ER 图。运行版本的表结构以 Java 后端的 [Flyway 迁移](outputs/sunshine-gaokao-web/backend/src/main/resources/db/migration/) 为准 |
| [交互原型](outputs/sunshine-gaokao-prototype/) · [视觉预览](outputs/sunshine-liquid-glass-preview/) | 早期独立前端版本 |
| [项目辅助脚本](work/) | 开发环境、数据库设计、原型与课程文档生成工具 |

## 获取代码

登录有访问权限的 GitHub 账号后，可以在 `liyichang` 分支下载 ZIP，也可以克隆仓库。

```shell
git clone --branch liyichang https://github.com/YichangLi16/sunshine-gaokao.git
```

在新电脑上运行时，先按各子项目说明准备 Java、MySQL、Node.js 或 Android SDK。数据库连接、AI 服务密钥及原始招生资料由运行者单独配置。Web 和 Android 两个目录请保持并列，方便本地启动脚本定位服务。
