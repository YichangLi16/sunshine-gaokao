# 设计依据与复核

本地预览版 · 2026-11-04

## 方向

把辽宁考生的成绩、选科和保存方案作为个人空间的主轴。院校照片提供真实环境感，数据仍明确标注年度、口径和来源状态。首屏主操作为继续方案；主要导航集中为四项，其余功能从“更多”进入。

采用软质浅灰背景、深色正文、低饱和蓝色强调。参考站点的启发是鼠标经过时的连续反馈，未沿用其品牌配色或标志。导航与内容分层，避免给每张内容卡片都加透明玻璃。

## 官方参考

- [Apple HIG · Materials](https://developer.apple.com/design/human-interface-guidelines/materials)
- [Materials 官方 Markdown](https://developer.apple.com/design/human-interface-guidelines/materials.md)
- [Adopting Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass)
- [Adopting Liquid Glass 官方 Markdown](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass.md)

阅读的是真实的官方 Markdown 文档；没有把第三方的 `design.md` 冒充苹果规范。核心应用：玻璃服务于浮动导航与控制，内容区保持稳定可读。Web 端用半透明表面、背景模糊、边缘高光和层次反馈近似表现；没有实现原生系统的实时折射。

## 技能使用

按用户要求安装并读取 `design-taste-frontend` 与 `high-end-visual-design`。前者来源 [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill)，后者来源 [Leonxlnx/taste-skill-classics](https://github.com/Leonxlnx/taste-skill-classics) 的 `skills/soft-skill`，按用户要求以目标名称安装。

应用方向为 Editorial greeting，seed 905535459；结合高端设计技能的 Soft Structuralism、宽松间距、浮动导航和按钮内箭头。优先服从用户明确的 Liquid Glass 偏好：taste 技能中禁止玻璃与光照渐变的通用规则在本项目有意例外，例外主要限于功能层。保留中文信息密度和熟悉的交互，不把装饰性动效强加到输入表单上。

`docs/design-lint.json` 保存静态扫描原始结果。其玻璃、径向高光和阴影提示是可见的设计例外，不声称静态规则零告警。浏览器检查使用当前会话的 CUA，在 1440 / 768 / 390 宽度执行；未运行技能自带另启浏览器的 inspect 脚本，也不声称通过该检查器。

## 实现约束

- 正文颜色 #24262b，主要辅助字 #656d79，底色 #f4f5f7，强调色 #2066e8。数据列使用等宽数字。
- 拉丁数字使用本地 Geist 可变字体；中文使用系统中文字体，保留可靠回退。
- 主要内容圆角 26px，图片 17–20px；浮动导航使用胶囊轮廓。
- 指针高光在 requestAnimationFrame 中更新；导航以 transform / opacity 平滑移动。粗指针不显示悬停层。
- 支持键盘焦点、跳到内容、弹窗焦点约束、Esc 关闭、减少动态效果、高对比度及无背景模糊时的实体色回退。
- 官网图片按学校名精确映射；失效时显示有名称的照片不可用状态，避免用其他学校代替。

## 看图修正记录

第一轮：校园示意图换成学校官网照片；目视排除人物新闻图和纯海浪横幅。核对 12 所学校的来源与图片内容。

第二轮：修正静态字体文件被当作可变字体使用的问题；改用官方可变字体并更新文件名。增强图片标签和辅助文字对比；导航支持未列入主菜单页面的正确选中态。

第三轮：手机查询筛选改为展开式，减少首屏控件占用；验证展开、收起、列表和底部导航。修复缺失图标导入；复测后可正常显示。修正首次进入另一终端时空草案未载入已保存方案的问题。

## 保留边界

这是可交互设计预览。真实年度政策校验、完整省内外院校数据、模型检索与调用、服务端认证与数据同步、原生 Android、生产性能与可访问性全面审计仍需正式阶段实现。玻璃效果主要展示层级和反馈，真实设备上的 GPU、浏览器差异尚需后续验证。
