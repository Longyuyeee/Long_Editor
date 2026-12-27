# Long编辑 1.4.3 桌面版候选验收

当前开发目标：`1.4.3`。当前运行时版本：`1.4.3`。当前公开版本：`1.4.2`。当前阶段：**v1.4.3 文件与查找接续候选**。

Windows x64 未签名社区渠道 community-unsigned，系统可能提示「未知发布者」。企业签名渠道保持 `releaseCandidate=false`。旧版无法更新时，请先保存并退出，从官方发布页手动下载安装同种安装包。公开版仍为 [v1.4.2](https://github.com/Longyuyeee/Long_Editor/releases/tag/v1.4.2)。[开发验证与失败记录](V1_4_3_Development_and_Verification_2026-12-27.md) · [更新说明草稿](RELEASE_NOTES_v1.4.3.md)

## 本次验收范围

沿用前版全部当前检查，另将移动接续、保存历史、现场恢复、内容备份、DOCX 编辑五组从历史参考移至本版必测。先核对准确的产品提交和安装包摘要，再记录安装、覆盖升级、卸载、托盘、实际休眠唤醒、长文、双窗冲突和长期 CPU。应用内更新另行核对。开发版证据、历史报告和模拟系统事件均不替代本版安装验收。未通过时不封板。

## 产品提交与本机复测

首轮 3fec2d501 在输入后立即撤销的反例中失败，旧的构建任务已取消，不得用于发版。修复 7e5fb1e8e 后，第二轮锁定 [c9f2f0dc2](https://github.com/Longyuyeee/Long_Editor/commit/c9f2f0dc2b251814430b215b517371b4caca4490)。[主线检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/52080411313)、[Windows 输入检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/52080428107)通过。[独立安装包工作流](https://github.com/Longyuyeee/Long_Editor/actions/runs/52080424934)另计。

本机 npm run ci:patch-release 返回成功，生产依赖审计 0 条漏洞。引用链接额外测试中 Playwright 默认 msedge.exe 未找到，核实系统签名后在临时入口指定 Microsoft Edge.exe 137.0.3296.68。Edge 和 Playwright Chromium 分别通过所见、IR、源码各 4 种引用语法的右键定位、改写和重开，未改原断言。

Windows 10.0.22621，WebView2 安装目录版本 159.0.4402.78，独立桌面，1.4.3 调试宿主和生产前端，合成[长文](evidence/v143-dev/debug-long.png)。隔离配置将定时历史设为 1 分钟，上限 1，模拟焦点。检查主进程及其 6 个子进程，取两端用户态及内核态累计 CPU 时间之差。单核等效为进程树 CPU 秒数除以实际秒数。单次样本有计时量化误差，不能推算真实用户的整机峰值。数据见[进程分类和计数](evidence/v143-dev/idle-debug.json)。

| 状态 | 时长（秒） | CPU 秒 | 单核等效 | 页面额外帧回调 | 观察到的定时历史提交 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 可见 | 185.18 | 0.15625 | 0.084% | 0 | 0 |
| 最小化 | 185.17 | 0.203125 | 0.110% | 0 | 0 |
| 托盘隐藏 | 185.17 | 0.21875 | 0.118% | 0 | 0 |

三段历史条目均未变化。恢复后标题输入、立即撤销、重做、再撤销通过。外部文件首次输入立即撤销后，两窗分别修改出差安排.markdown，主窗保存再到外部窗口[比较并另存](evidence/v143-dev/debug-conflict.png)，原件“改到周四”和副本“车次待确认”均可读。调试版使用独立桌面显示和还原窗口，外部入口调用原生打开命令。安装版需使用候选自身入口和同一对包复核。

## 固定构建与首次安装

首次安装任务 52080424934 构建成功后截取隐藏窗口超时，整轮失败。它的产物仅用于诊断，未带入下表。只更改验收工具和文档，重复构建时继续使用产品提交 c9f2f0dc2。[正式构建 52083779455](https://github.com/Longyuyeee/Long_Editor/actions/runs/52083779455)及[验收工具主线检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/52086364608)通过。后端输入变化，本版[完整重新测试](evidence/v143-dev/installed-52083779455/backend-regression-proof.json)。[安装包回执](evidence/v143-dev/installed-52083779455/installer-build-receipt.json)来自原构建，保留原始文件名。重打包会改变摘要，需要重新验收。

| 格式 | 字节 | 安装包 SHA-256 | 已安装主程序 SHA-256 |
| --- | ---: | --- | --- |
| [MSI](evidence/v143-dev/installed-52083779455/msi-clean.json) | 78360576 | f7587dbcf9acb47ea01fa20d7d10364178ae127b5aa18ebd744da8bd37885280 | fd1458c987998421d89ada4652d891593db895c850a661b27bcef3b9f2f56dfa |
| [EXE](evidence/v143-dev/installed-52083779455/nsis-clean.json) | 68940518 | 9d9164391f904f97bb7c40750028ffeb71cd6b4448a1b8de66e7ee2c83f2581e | cfd827e8147818ba5986cceb7ec0388b96ad73c0197ba66e29b2e93e5fc4e69e |

独立解包比对两份 121594880 字节的主程序，差异仅在安装格式标记的两个字节。表格辅助程序相同。两份已安装主程序均与相应的包内字节匹配。前版官方 EXE 大小与 SHA-256 另对照前版发布回执确认。

[四个独立 Windows 任务](https://github.com/Longyuyeee/Long_Editor/actions/runs/52087345506)中的两项首次安装通过。Windows 10.0.26100.0，以系统 Shell 显式选择对应的已注册处理程序打开外部出差安排.markdown，追加“，已改签”后点击保存，终止测试进程后再次打开。[重开截图](evidence/v143-dev/installed-52083779455/reopen.png)逐字节一致。两次卸载均确认主程序和已测打开命令消失，原文稿的保存后、重开后和卸载后三份摘要相同。没有覆盖用户现有的默认应用设置。此处不包含主动更改系统默认程序。

## 同包覆盖升级和空闲复核

[安装、升级四项通过](https://github.com/Longyuyeee/Long_Editor/actions/runs/52087345506)。两台独立托管 Windows 从 1.4.2 官方同格式升级至 1.4.3，版本及安装包摘要按[MSI](evidence/v143-dev/installed-52083779455/msi-install.json)和[EXE](evidence/v143-dev/installed-52083779455/nsis-install.json)分开核实。每种方式的主程序均与各自首次安装、包内摘要一致。使用临时资料库和配置，Windows 10.0.26100.0、WebView2 158.0.4370.61。没有在用户电脑安装或改默认程序。

[长文](evidence/v143-dev/installed-52083779455/long.png)含 225 个标题、167 张表、71 段代码。按进程 ID、真实主窗口和创建时间核对。测量每段至少 185 秒，历史间隔设 1 分钟，上限 1。点击最小化、从应用入口恢复、关闭选最小化到托盘、再启动以恢复主窗口。表内每格为墙钟秒数、进程树 CPU 秒数、单核等效平均值。进程为主程序及其 WebView2 后代，逐项检查两端一致，用 CPU 时间差除以墙钟时长。均未增加页面动画帧，历史列表没有变化。两端取样不能发现区间内短命进程，也不能代表物理机峰值。

| 格式与样本 | 可见 | 最小化 | 托盘 |
| --- | --- | --- | --- |
| [MSI](evidence/v143-dev/installed-52083779455/msi-upgrade.json) | 186.078 / 0.859375 / 0.462% | 186.047 / 0.796875 / 0.428% | 186.015 / 1.000000 / 0.538% |
| [EXE](evidence/v143-dev/installed-52083779455/nsis-upgrade.json) | 185.906 / 0.843750 / 0.454% | 185.828 / 0.875000 / 0.471% | 185.812 / 0.546875 / 0.294% |

两种安装方式均完成首次输入立即撤销、重做、再次撤销。上下各滚动 120 次，首个未滚出顶部的标题序号均为 0 → 24 → 0。两轮合计进程树 CPU 为 3.8125 和 4.15625 秒。切换[两节点图谱](evidence/v143-dev/installed-52083779455/graph.png)，静置约 16 秒均无新增帧，进程树分别耗时 0.40625、0.375 秒。返回后再核实标题数、表格数及原文件。未据此推断其他机器、大图谱或高负荷时的收益。

主窗和外部窗口分别编辑“改到周四”和“车次待确认”。[比较窗口](evidence/v143-dev/installed-52083779455/conflict.png)可见两份差异，点击另存当前副本，逐一读回确认主文稿未被覆盖、副本保留另一版本，页面异常为零。以上验证不含睡眠和休眠恢复。

## 仍需核实

- 完整应用回归、升级卸载与回退另按[同包复核任务](https://github.com/Longyuyeee/Long_Editor/actions/runs/52087349602)和报告文件判定。
- 真实系统休眠和唤醒需要可以安全中断的 Windows 会话。未操作日常电脑电源。只隐藏窗口、模拟失焦或触发事件均不能替代。
- 生产更新器固定请求官方 releases/latest，拒绝草稿和预发布。可先验证应用内检查和安装包升级。公开前无法用 1.4.2 正式更新器获取未发布的 1.4.3。原定封板条件仍保留，此限制需要单独记录。
