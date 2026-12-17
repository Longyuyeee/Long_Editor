# Long编辑 1.4.1 桌面版发布记录

当前开发目标：`1.4.2`。当前运行时版本：`1.4.1`。当前公开版本：`1.4.1`。当前阶段：**v1.4.1 已发布**。

[工作区改动和复查方法](Workspace_Tabs_and_Responsiveness_2026-12-17.md) · [更新说明](RELEASE_NOTES_v1.4.1.md)

Windows x64 沿用未签名社区渠道 `community-unsigned`。本轮验证从 1.4.0 升级，记录 EXE、MSI 与 SHA-256。应用内自动更新与安装包覆盖升级分别记录。

企业签名候选标识保持 `releaseCandidate=false`。Windows 可能显示“未知发布者”。旧版若因仓库地址变化无法更新，请先保存并退出，再从官方发布页手动下载安装与原安装方式一致的版本。

本地开发检查各组合计报告 694 次通过，包含历史版本校验。单独运行的 79 项针对性测试与这些检查有重叠。独立 WebView2 窗口覆盖 42 个页面与尺寸组合，以及 12 个图片标签下的 16 种布局与宽度组合。验证切库停止查询、关闭后台标签保持浏览位置、恢复最后一个标签和拖动中断。

## 发布与复核

- [Windows v1.4.1](https://github.com/Longyuyeee/Long_Editor/releases/tag/v1.4.1) 对应提交 [1cfc81dba](https://github.com/Longyuyeee/Long_Editor/commit/1cfc81dba64a7c3edf30f94eeaa3b8566c91a5d9)。本机从 ea95b1cbd 构建，之后仅更新测试和文档，核对发布提交的程序源码、依赖、配置和前端资源未改变。
- [质量检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/50005456637)和 [Windows 输入与焦点检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/50005456679)通过。首次检查发现记录缺少未签名渠道标识和手动升级说明，补充后重新核对。旧版测试要求调用 scrollIntoView，已改为检查仅滚动标签栏，并禁止带动周围窗口。安装回归同步覆盖标题栏与资料库内的标签关闭按钮。Rust 功能回归通过 1,466 项，忽略 5 项，另有 1 项复杂工作簿耗时测试未计入。
- [隔离安装验证](https://github.com/Longyuyeee/Long_Editor/actions/runs/50005482583)使用同一批上传文件，检查 MSI 全新安装和从 1.4.0 通过 EXE 升级后的程序哈希、WebView 来源与笔记内容。安装、升级、卸载与回退共 22 项，已安装工作区 18 项，路由 11 项，管理数据回退 7 项。见[安装记录](evidence/v1.4.1-release/artifact-manifest.json)。
- 本地另在临时资料库确认中键关闭未保存笔记并取消，草稿和撤销可用。验证工作簿编辑保护、指定引用单处更新、分栏重启恢复、移走原库后从导出项目的引用定位至 D9。
- 发布后重新下载 EXE、MSI 和 SHA256SUMS.txt，逐字节比对与本地构建一致。见[下载回执](evidence/v1.4.1-release/release-receipt.json)。
- 以上覆盖安装包升级。尚未验证应用内下载、自动安装与重启的完整流程。现场短时停顿未捕获调用栈，修复针对已确认的阻塞与遗留任务，仍需跟踪长时间运行情况。
