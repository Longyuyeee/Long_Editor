# Long编辑 1.4.2 桌面版发布记录

当前开发目标：`1.4.3`。当前运行时版本：`1.4.2`。当前公开版本：`1.4.2`。当前阶段：**v1.4.2 已发布**。

[更新说明](RELEASE_NOTES_v1.4.2.md) · Windows x64 沿用未签名社区渠道 `community-unsigned`，企业签名候选保持 `releaseCandidate=false`。系统可能提示「未知发布者」。旧版若不能自动更新，请保存文档并退出，从官方发布页手动下载安装与原安装方式一致的版本。

## 入口核对

| 场景 | 问题 | 调整 |
| --- | --- | --- |
| 资料库编辑与预览 | 编辑区不超过 760 像素时整组快捷操作隐藏 | 宽度移至预览旁，模式、导出和历史在窄窗口使用图标 |
| 调整字号、模拟设备 | 字符宽度与菜单标注不符，设备模拟覆盖栏宽 | 以实际栏宽和可用空间为准，重新选择时结束设备模拟 |
| 资料库专注 | 历史侧栏被专注模式隐藏，保存和预览依赖快捷键或菜单 | 打开历史时退出专注，底部保留预览、栏宽、保存和退出 |
| 外部 Markdown | 缺少调宽入口，专注时文件名和保存状态消失 | 大纲旁增加调宽，专注时把当前文件、修改标记和操作移到底部 |
| 空白资料库、其他页面 | F11 隐藏导航后没有鼠标退出按钮 | 保留独立退出入口 |

## 桌面验证

使用独立 WebView2 窗口、临时资料库和本版前端产物，通过 216 组页面、布局与尺寸检查。额外检查 6 种视觉风格在 480、640、800、850、920、1024、1440 像素窗口下的按钮位置、遮挡与点击范围，42 组均通过。实测包括从设备预览还原正文宽度、编辑后切换栏宽并撤销、专注模式打开历史和外部窗口鼠标退出。安装包实测结果见下文。

安装包覆盖升级和应用内下载、自动安装、重启分别记录。暂未验证本版应用内自动更新的完整流程。

## 发布与复核

- [Windows v1.4.2](https://github.com/Longyuyeee/Long_Editor/releases/tag/v1.4.2) 对应产品提交 [0dcdea3ae](https://github.com/Longyuyeee/Long_Editor/commit/0dcdea3aed75fa16deae3298b112a15f021bc038)。构建前更新 Mermaid 的间接依赖 es-toolkit 至 1.54.0，弃用本机较早的产物。本机重新编译时内存不足，正式附件均取自 GitHub 的 [Windows 构建和安装验证](https://github.com/Longyuyeee/Long_Editor/actions/runs/51267175006)。
- [质量检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/51238817607)和 [Windows 输入与焦点检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/51238817909)通过。安装后的 WebView2 检查覆盖 11 条页面路径，结果见[安装包清单](evidence/v1.4.2-release/artifact-manifest.json)。
- [首次草稿验证](https://github.com/Longyuyeee/Long_Editor/actions/runs/51277056859)的 EXE 升级与完整安装、回退测试通过。MSI 安装后的校验误用了 EXE 版主程序的摘要。解包比对两份 122,078,208 字节的主程序，仅 Tauri 安装格式标记中的两个字节不同（MSI 和 NSS）。表格辅助程序逐字节一致。
- [修正校验流程](https://github.com/Longyuyeee/Long_Editor/commit/3bc86a76aceb94b981bf039b75f0a1588f58de66)后，对原草稿附件按格式分别核对主程序的 SHA-256。[两种安装方式复测](https://github.com/Longyuyeee/Long_Editor/actions/runs/51278219398)均通过，覆盖从 1.4.1 用 EXE 升级、MSI 全新安装、打开 Markdown、窗口响应和原文件不变。
- 正式发布后从公开链接重新下载 EXE、MSI 和 SHA256SUMS.txt。三个文件的大小、摘要与构建记录和 GitHub 附件记录相符，详见[下载校验记录](evidence/v1.4.2-release/release-receipt.json)。
