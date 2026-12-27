# Long编辑 1.4.3 桌面版候选验收

当前开发目标：`1.4.3`。当前运行时版本：`1.4.3`。当前公开版本：`1.4.2`。当前阶段：**v1.4.3 文件与查找接续候选**。

Windows x64 未签名社区渠道 community-unsigned，系统可能提示「未知发布者」。企业签名渠道保持 `releaseCandidate=false`。旧版无法更新时，请先保存并退出，从官方发布页手动下载安装同种安装包。公开版仍为 [v1.4.2](https://github.com/Longyuyeee/Long_Editor/releases/tag/v1.4.2)。[开发验证与失败记录](V1_4_3_Development_and_Verification_2026-12-27.md) · [更新说明草稿](RELEASE_NOTES_v1.4.3.md)

> **最新候选**　[PDF 来源与跨页草稿验证](V1_4_3_PDF_and_Draft_Validation_2026-12-27.md)第 09、10 步验证了慢页修复、解析兼容和大文件静置。当前产品为 [f43436f35](https://github.com/Longyuyeee/Long_Editor/commit/f43436f35442d066705acbc87789fe91be55492b)，[构建 52128162442](https://github.com/Longyuyeee/Long_Editor/actions/runs/52128162442)已生成。7dd0f5bd8、3c093d460、1625f5a99 已被取代。此前[保存专项 a0beadf7d](V1_4_3_Save_Safety_and_Validation_2026-12-27.md#07-安装包与真实桌面复核)和下方 c9f2f0dc2 仅供历史对照。[安装与升级](V1_4_3_PDF_and_Draft_Validation_2026-12-27.md#11-安装包与升级)已完成。[同包复核与剩余验收](V1_4_3_PDF_and_Draft_Validation_2026-12-27.md#12-同包复核与剩余验收)已记录。真实系统休眠未验收，仍为候选，正式渠道更新尚未发生。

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

## 同包重启、回退与恢复

[首轮同包复核](https://github.com/Longyuyeee/Long_Editor/actions/runs/52087349602)在外部 DOCX 拒绝访问场景后没有回到资料库，管理备份未执行，整轮失败。保留该断言并从资料库导航返回后，使用同一批安装包从头执行，[完整复核 52089926064](https://github.com/Longyuyeee/Long_Editor/actions/runs/52089926064)和[复核代码主线检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/52089921937)均通过。以下深入复核使用 NSIS，MSI 首次安装与升级结果按上节单列。

- [复核清单与摘要](evidence/v143-dev/installed-52083779455/review-52089926064/review-summary.json)对应产品 c9f2f0dc2、复核脚本 e9095c97d。清单内 284 个文件逐个复算摘要，另核对 R5K 压缩包中 9 个重复文件和内层清单。30 组本版报告，75 组历史报告不计为本次执行。检查项包含汇总与子项，不按相加结果宣称独立用户场景数。
- [重启后实页](evidence/v143-dev/installed-52083779455/review-52089926064/installed-v119-process-restart.png)显示“阅读39.txt”正文和“阅读01.txt”参考区。实际结束进程并重新启动，主程序摘要相同，现场有 41 个标签，其中 40 份有阅读位置。首尾抽查的滚动距离分别为 340、457 像素，与重启前相同。只对首尾做了重启后位置实测。
- [安装、卸载与回退](evidence/v143-dev/installed-52083779455/review-52089926064/lifecycle-result.json)共 22 项。覆盖 Unicode 空格路径冷启动、第二文件交给已有窗口、默认应用候选注册及卸载恢复、卸载后保留文档。旧安装器允许降级，验证脚本检测版本变化并重新安装当前包，再核对程序摘要。不能承诺旧安装器能阻止降级。
- [管理备份与恢复](evidence/v143-dev/installed-52083779455/review-52089926064/management-backup-index-evidence.json)共 7 项。回退并重新安装后恢复 2 个库、1 个集合，前后索引均有 199 个来源、214 个对象、42 条关系，并重新打开代表文件。记录有 4 条提示，符合[预检的两条提示](../src-tauri/src/commands/backup.rs#L459)及[每个库的默认收集目录提示](../src-tauri/src/commands/backup.rs#L552)的计数，报告未逐条保存提示原文。[内容备份实页](evidence/v143-dev/installed-52083779455/review-52089926064/installed-v1112-restored.jpg)另核对恢复到新目录和历史映射。
- [网络预检](evidence/v143-dev/installed-52083779455/review-52089926064/installer-network-preflight.json)请求正式渠道，HTTP 200，返回 v1.4.2。点击[安装版的检查更新](evidence/v143-dev/installed-52083779455/review-52089926064/installed-version-settings.jpg)，1.4.3 未提示降级，当前版本号正确。两次观察分开记录。

已重新下载两个 GitHub Actions 原始归档并核实 GitHub 提供的 SHA-256、大小及解包内容。在本机仓库 .local/idle143/preserved 以归档 ID 保存原始 ZIP，未纳入 Git。公开下载和正式发布状态保持原样。GitHub 显示的保留期如下，换机时应及时取回整包。任何重新构建都要重新验证。

| 用途 | 归档 ID | 过期时间 UTC | ZIP SHA-256 |
| --- | --- | --- | --- |
| [构建](https://github.com/Longyuyeee/Long_Editor/actions/runs/52083779455) | 17966287946 | 2027-01-10 09:14:30 | da5031be7e57185188fda91936c990e9ea4c6d9afe74a45a51a468103f92bfda |
| [复核](https://github.com/Longyuyeee/Long_Editor/actions/runs/52089926064) | 17968358803 | 2027-01-10 10:05:58 | 62857ff38f3d5aa56b05f7ce670ce0caf9af310fa1c9d625e5c0971fc37f9a3e |

## 仍需核实

- [后续保存与命令评审](Command_and_Save_Compatibility_Review_2026-12-27.md)在同一产品源码的隔离调试宿主中发现组合键意外改写原件和不同入口行为不一致。[保存专项](V1_4_3_Save_Safety_and_Validation_2026-12-27.md)已修正并复现验证。本轮重新核验新包。
- 真实系统休眠和唤醒需要可以安全中断的 Windows 会话。[第 22 步](V1_4_3_Development_and_Verification_2026-12-27.md#22-真实休眠取证准备与更新渠道复核)已准备只读记录工具及手动验收过程。未操作日常电脑电源，普通睡眠、隐藏、模拟事件均不计入。
- [生产更新器](../src-tauri/src/commands/updater.rs#L217)只接受官方最新正式版，安装时重新请求并核对来源。未发布的 1.4.3 无法供 1.4.2 正式客户端直接下载。实际从 1.4.2 检查、下载、验证、安装、自动重启的全链路仍待观察。与发布先后顺序有冲突，需明确发布流程后再进行，当前不提前发布或自行改写条件。

保留已知边界。[后续来源与草稿评审](Source_and_Draft_Compatibility_Review_2026-12-27.md)补充了同时间同大小外部改写实测。Markdown、TXT、JSON、CSV 的保存样本均识别变化并保留磁盘版本，部分 PDF 操作仍依赖大小和时间。外部程序在最后一次检查后再改写仍有风险。另发现跨页插入丢失及旧批注关联到新版 PDF，两项已在本轮修复，实测及未决项见上方最新候选记录。分栏编辑遇到无法无损往返的连续空行会提示并拒绝该次变更。详见开发记录第 04、06 步。
