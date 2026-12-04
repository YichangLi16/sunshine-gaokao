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

仓库已公开。组员可以直接[下载 `liyichang` 分支的源码 ZIP](https://github.com/YichangLi16/sunshine-gaokao/archive/refs/heads/liyichang.zip)，也可以克隆仓库。

```shell
git clone --branch liyichang https://github.com/YichangLi16/sunshine-gaokao.git
```

在新电脑上运行时，先按各子项目说明准备 Java、MySQL、Node.js 或 Android SDK。数据库连接、AI 服务密钥及原始招生资料由运行者单独配置。Web 和 Android 两个目录请保持并列，方便本地启动脚本定位服务。

## Web 志愿草稿恢复

在“我的方案”中调整名称、志愿顺序或锁定方式后，刷新同一标签页，再打开原方案，可以选择“恢复草稿”。保存后才产生新的服务器版本。另一台设备已经保存新版时，可以对照两份顺序，下载本地副本，再决定是否丢弃。见[草稿使用与验证说明](outputs/sunshine-gaokao-web/docs/Web草稿恢复.md)。
