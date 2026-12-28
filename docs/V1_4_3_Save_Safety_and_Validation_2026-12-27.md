# v1.4.3 保存安全专项开发记录

> 这是 2026-12-27 的阶段记录，旧包仅用于问题复盘。以[1.4.3 最终安装包](V1_4_3_Unsigned_Community_Release_Audit_2026-12-27.md)为准。真实 S4 尚未验证，已转为发布后跟踪。

接续[第六轮评审](Command_and_Save_Compatibility_Review_2026-12-27.md)。原安装包不再对应修复后的源码。公开版仍为 v1.4.2，原有安装、恢复、真实休眠和生产升级要求保留。下列记录中的 source 为测试时的父提交，改动与证据一起提交。使用生成的出差行程、费用和回执，独立 Windows 桌面、WebView2、独立配置与资料库、调试宿主和生产构建前端。Playwright 经 CDP 模拟焦点，未接管日常桌面。文件写入计数来自 WebView2 实际发出的原生请求，同时读回文件。开发记录不能替代安装版验收。

> **最新状态**　本轮产品 a0beadf7d 已完成[全新安装、升级和公开版对照](#07-安装包与真实桌面复核)与[同包复核](#08-同包重启回退与恢复)。当前仍是候选，未发布。真实 Windows S4 和 1.4.2 → 1.4.3 正式渠道观察未取证。

## 01 保存快捷键

- [v1.4.2 标签前端对照](evidence/v143-save/tag142/checks.json)在 1.4.3 调试宿主中用 Ctrl+Shift+S 修改了 TXT、JSON、CSV 原件。旧版安装包仍需单独检查。与[上轮记录](evidence/command-review-2026-12-27/observations.json)一致。
- 在挂载页面前安装窗口捕获保护，组合键、重复、输入法、弹窗、命令面板及已消费事件不交给文档保存。普通保存由实际编辑器认领，已消费事件不能再次认领。此次接入资料库 Markdown、文本、结构化与表格，保留原写入函数和冲突保护。
- [复测](evidence/v143-save/shortcuts/checks.json)逐份修改 9 个样本，按 Ctrl+Shift+S、Ctrl+Alt+S、小写组合键，补充模拟组合输入、重复、229 和已消费事件。Ctrl+P 输入“>历史”再 Ctrl+S，[面板仍在且编辑未丢失](evidence/v143-save/shortcuts/panel.png)。上述操作零写入。Esc 后普通 Ctrl+S 各一次写入并核对内容，见 [JSON](evidence/v143-save/shortcuts/json-saved.png)与[回执](evidence/v143-save/shortcuts/csv-saved.png)。7 份支持文本版本的文档均从 0 到 2 条。SVG 和 CSV 的 list_history 明确拒绝，对两者验证拒绝和无历史写入。库外 3 个同名样本保持库内原件不变，外部 Markdown 在本步用按钮正向验证。
- 第一次历史检查在 SVG 遇到真实的格式限制，随后将拒绝也纳入断言。单测发现捕获监听移除问题，改用对称的 capture 选项。首次开发审计因结构化测试运行环境缺少新增导入失败，已接入真实模块，原断言保留。
- npm run build、node scripts/check-current-development-audit.mjs（721 通过，0 失败，0 跳过）、node scripts/check-format-contract.mjs 和 git diff --check 通过。新增 scripts/test-save-shortcut.mjs 纳入开发审计。

## 02 对齐命令、按钮和普通快捷键

- 结构化会话按实际持有的文档和加载代次提供保存命令，复用已有诊断、签名及历史流程。外部 Markdown 快捷键与命令共用按钮的写入函数。无未保存内容时文本、结构化与表格不再提供空的保存命令，保存反馈带文件名。[费用 JSON](evidence/v143-save/commands/json-command.png) · [保存后](evidence/v143-save/commands/json-saved.png) · [外部 Markdown](evidence/v143-save/commands/outside-md-command.png)。
- 首轮实测发现 Vditor 在撤销延迟后才通知输入，外部 Markdown 输入后 450 毫秒按钮仍不可点。改为正文输入立即标记，保留延迟回调核对撤销与原文。未延长验收等待。另发现[命令面板阻挡外部确认](evidence/v143-save/before/outside-csv-confirm.png)，命令通过校验后先关闭面板再由编辑器处理。[修复后的同一场景](evidence/v143-save/commands/outside-csv-confirm.png)可以真实点击取消和确认。修正测试定位时同时识别按钮的“已保存”和“保存”状态。
- [实测 11 组](evidence/v143-save/commands/checks.json)覆盖库内 TXT、JSON、JSONC、YAML、XML、SVG、TOML、CSV 和三个库外同名文件 MD、CSV、JSON。改成周五、周六、周日或三种交通方式，依次用面板、按钮、快捷键，每次确认后只有一条原件写入请求。全部重新加载并核对正文。外部 CSV 另测取消不写入、保留草稿后重试。
- 结构化会话回归增加加载中、保存中、未修改、只读、旧命令、写入期间继续输入与卸载检查。修复构建中发现的模板字符串与文件名类型问题后，npm run build、开发审计 722 通过（无失败或跳过）、外部工作区与格式契约、git diff --check 通过。

## 03 专用编辑器、受限写入和只读窗口

- 日志、Mermaid、Draw.io、Canvas、OPML、DOCX、PPTX、XLSX、ODS、ODP 使用相同的保存按键规则。专用格式的限制、确认和写入职责仍在各自页面。XLSX 仅有修改才提供保存命令。用真实键盘模块扩展工作簿测试，保留原有相邻面板断言。
- [日志及图形实测](evidence/v143-save/graphics/checks.json)逐一将出行时间改为“周五出发”。Ctrl+Shift+S 无原件写入，Ctrl+S 各写一次后读回。对日志、Mermaid、Draw.io 再[延迟真实写入的返回](evidence/v143-save/during/checks.json)，期间改成“周六再走”并再按一次保存，返回时第一版只写一次，[新内容仍提示未保存](evidence/v143-save/during/log-interim.png)，再保存才写入第二版。保存结果按发起时的文档和草稿核对。ODF 额外核对弹窗前后与写入期间的快照。
- ODS 首次双击失败。[首次点击后](evidence/v143-save/before/after-double.png)首格纵坐标由 146.8 变为 183.6，第二击落空。将可编辑 ODS 的[提示与样式栏](evidence/v143-save/odf/open-ods.png)固定在同一行。按原脚本从打开文件后第一次双击重测。[ODS、ODP](evidence/v143-save/odf/checks.json)各另存一个副本，读回 content.xml，原件逐字节未变。此处 writes 只记录 write_* 与 save_history_version，另存走 save_*_copy，按副本数量与内容验收。
- DOCX 的独立检查发现草稿说明缺失，补回[实际悬浮说明](evidence/v143-save/word/tip.png)。修改正文，组合键没有弹出覆盖提示，普通保存[取消后内容仍在](evidence/v143-save/word/checks.json)，确认后解包核对 word/document.xml。
- [12 组只读或无修改场景](evidence/v143-save/restricted/checks.json)包括库内 DOC、PDF、PNG、PPTX、XLSX 及库外 DOCX、XLSX、PPTX、ODS、ODP、PDF、PNG。两种按键均无原件变动。另打开[WebM、旋转图片及 PDF 批注](evidence/v143-save/media/checks.json)，从批注工具添加页评论，仅写一次附属数据，再按两组快捷键，读回批注未变。未将这些反例计为库内 PPTX/XLSX 修改后的正向验收。
- 复测中补全属性面板和批注页签点击，沿用可见控件与真实原生写入。生产前端构建、开发审计 722 通过（0 失败、0 跳过）、8 项专项检查、git diff --check 通过。工作簿测试按当前平台选择主修饰键后与保存快捷键组共 13 项通过。第一步远端任务因后续推送自动取消，[第二步累积检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/52099435311)完成。

## 04 真实 Office 文件、写入失败和安装版回归

- [Excel 工作簿](evidence/v143-save/workbook/checks.json)从公式栏编辑，组合键未覆盖，正常保存后[核对页面](evidence/v143-save/workbook/xlsx-done.png)与 XML。首个转换来源 PPTX 未找到可编辑文本，未记为通过。另用库内 PowerPoint、WPS、LibreOffice 真实生产者样本改首页标题为“周五出发”，组合键未写入，普通保存经明确确认后才覆盖。
- WPS 兼容说明曾宣称整个原包不会重写，与实际操作矛盾。更正为[未识别部件不可编辑并会核对保真](evidence/v143-save/office/protected-parts.png)。补 Rust 样本断言，重建宿主，重跑三种样本。[逐项解包](evidence/v143-save/office/pptx.json)分别比较 51、131、26 项，条目集合一致，唯一变化为 ppt/slides/slide1.xml。此前 [85ed73806 构建](https://github.com/Longyuyeee/Long_Editor/actions/runs/52101172493)仅留排查，不沿用其安装证据。
- 编辑“清单.txt”后给隔离样本设置 Windows 只读属性，按普通保存，[提示只读并保留未保存标志](evidence/v143-save/readonly/readonly.png)，[磁盘内容不变，周六的改动仍在](evidence/v143-save/readonly/checks.json)。测试结束恢复属性。记录中的 source 是开发起点，PPTX 和只读复测含本步未提交的提示修正。
- 安装测试新增库内 JSON 组合键、命令面板拦截、普通保存及切回标签核对，干净安装 Markdown 修改后另查组合键。两条流程先在隔离窗口实跑通过。原安装测试时长与其他断言保留。PPTX 专项 Rust 46 通过，rustfmt、git diff --check 通过。上步 [Quality Gate](https://github.com/Longyuyeee/Long_Editor/actions/runs/52101159696) 与 [Windows 键盘回归](https://github.com/Longyuyeee/Long_Editor/actions/runs/52103311042) 均通过。后续安装包需取本步新构建。

## 05 跨系统使用与旧版对照

- 搜索“报销上限”，分别从主搜索、命令面板和参考入口打开。原文件改名后，旧位置被占用，重新查找并[定位到新文件](evidence/v143-save/workflow/ref27-changed.png)。检查[大写 MARKDOWN](evidence/v143-save/workflow/now27alias11v6-external.png)在主窗口、外部窗口接续保存。DOCX [定位第 3 段](evidence/v143-save/workflow/now27docx9v6-check.png)后再次跳转，[草稿保留](evidence/v143-save/workflow/now27draft9v6-docx.png)。
- 分栏对照同一笔记，调宽到 45%，交换位置，改名“下周安排.md”，旧路径另建“新项目”。第一次在末尾已有换行时再加两个换行和“交通票已确认”，主区未出现新增文字，原断言失败。单独复测[明确提示无法准确同步](evidence/v143-save/workflow/refuse27-refusal.png)且两份文件不变，保留这项限制。另测[追加一个换行和正文](evidence/v143-save/workflow/regular27-input.png)可同步，保存、重开后新路径、位置和内容正确，旧位置文件未变。两项分开记录。
- [快速笔记草稿](evidence/v143-save/quick/draft.png)按组合键未新建，选择根目录保存，只增加一份，[主区可读](evidence/v143-save/quick/opened.png)。[历史差异](evidence/v143-save/history/compare.png)打开时 Ctrl+S 未写入，确认恢复后[原稿仍未落盘](evidence/v143-save/history/before-save.png)，[保存、重开后字节一致](evidence/v143-save/history/checks.json)。历史只保留 1 条时，在冲突弹窗选择磁盘版本后等待 61.5 秒，保留的[“车次待确认”草稿](evidence/v143-save/workflow/now27conflictOne3v6-after.png)仍未被替换。备份相关 Rust 用例 46 通过，正式包恢复另验。
- [本机长文复测](evidence/v143-save/workflow/measured.json)覆盖 225 个标题、167 张表，可见、最小化、托盘各 185 秒以上，进程树单核等效依次为 0.068%、0.110%、0.093%，新增帧回调与定时历史请求均为 0。两轮各 120 次滚轮输入，首个可见标题序号 0 → 24 → 0。两节点图谱静置 15 秒无新增帧，双窗冲突保留两份。未替代休眠或大图测试。
- 追加两个独立 Windows 任务，分别安装公开版和候选 EXE。仅使用新建的 TXT、JSON、CSV 及关闭定时自动保存的独立配置。旧版记录 Ctrl+Shift+S 的真实结果，候选要求组合键不落盘、草稿不丢失、普通 Ctrl+S 精确写入。原有 MSI、EXE 四组验证独立执行，升级场景仍保持自动保存。先在两版前端各跑相同输入，旧版三次写入，新版零误写、三次正常保存成功。Node 和 PowerShell 语法、YAML 解析及 git diff --check 通过。

- 已核对本轮产品提交 [a0beadf7d](https://github.com/Longyuyeee/Long_Editor/commit/a0beadf7d9fa60ada9addbf0d4d5a45dfa5fdd06) 的 [主线质量检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/52103994233) 和 [Windows 键盘焦点回归](https://github.com/Longyuyeee/Long_Editor/actions/runs/52104013754) 均通过。[候选构建](https://github.com/Longyuyeee/Long_Editor/actions/runs/52104010253)使用该产品提交，以下检查工具与文档更新不改变产品。

## 06 安装报告核验与发布状态分离

- 现有 [正式渠道规则](../scripts/lib/community-release-observation.mjs)禁止未发布时声称正式更新已通过。保留公开版 1.4.2 和对应的 pending 路径。真实 S4 与生产更新仍须各自取证。官方客户端只接受最新正式版，发布与生产观察的先后顺序仍需单独核对。
- [导入脚本](../scripts/import-community-release-review.mjs)在 1.4.3 要求显式选择模式。用 Node 22 的 `--permission --allow-fs-read=*` 配合 `--verify-only` 可在没有任何文件写权限下核对下载内容与原有报告。核对两个安装包的实际字节、构建回执、Rust 回归依据、公开版 EXE、安装后主程序、网络预检和报告归属。只读结果的 run ID 是输入，远程任务成功与归档摘要另查。
- `--stage-review` 另向 GitHub 核对工作流、主线、运行结果、来源及原构建步骤，只进入仓库既有的“安装测试通过，待最终审计”状态。拒绝新出现的未知门禁，不能导入后自动升为可发布。正式分发工作流额外检查已批准状态、产品提交、任务编号、安装包摘要和字节数，原有报告检查全部保留。
- 对照旧构建先在无写权限下重审 284 个文件，另测错误提交和省略模式，均被拒绝。独立目录试跑暂存，确认 releaseCandidate=false、生产观察 pending。首次开发审计中旧表格导入测试无法加载构建工具，改为只有远程暂存才加载，未删旧检查。两次完整开发审计均为 726 通过、0 失败、0 跳过。工作流 YAML 和内嵌 PowerShell 语法检查、发布报告与新增四项输入测试、git diff --check 均通过。上述旧包仅验证工具。

- [第五步主线检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/52105627513)已通过。[正式更新观察](../.github/workflows/windows-official-update.yml)仅在隔离的 GitHub 托管 Windows 上运行，目标须为已发布且已经核对的最新正式版。核对前后版本公开回执、标签、远端资产和摘要，复用既有管理升级与卸载检查。可见弹窗中点击一次“下载并安装”，重启后由实际版本按钮进入设置，再点“检查更新”。加入已安装主程序与当时安装验收摘要的精确比对。先走 1.4.1 → 1.4.2 作流程验证，不代替 1.4.2 → 1.4.3。未改变产品更新器或替换生产来源。

## 07 安装包与真实桌面复核

固定产品 [a0beadf7d](https://github.com/Longyuyeee/Long_Editor/commit/a0beadf7d9fa60ada9addbf0d4d5a45dfa5fdd06)，构建 [52104010253](https://github.com/Longyuyeee/Long_Editor/actions/runs/52104010253)。[原始回执](evidence/v143-save/installed-52104010253/installer-build-receipt.json)与 [Rust 完整回归依据](evidence/v143-save/installed-52104010253/backend-regression-proof.json)已保留。重新核对 GitHub 上冻结构建的 4 个步骤、原始归档摘要、两份安装包的字节和随附官方 1.4.2 EXE。产品代码、依赖和原生构建配置在后续测试提交中未变。

| 安装包 | 字节 | 安装包 SHA-256 | 安装后主程序 SHA-256 |
| --- | ---: | --- | --- |
| [EXE](evidence/v143-save/installed-52104010253/nsis-clean.json) | 68937286 | afb3e71405a3d5f1b7f8036fe1b14464dcad6b632903e95a3d22c0436379b22a | 198de91cd3fc70e382d3c32bfe8d20c89ed0f0caef5e7c42d337e0eaaf2de55c |
| [MSI](evidence/v143-save/installed-52104010253/msi-clean.json) | 78364672 | 50a31c5b89349e5c645086fbc920b1290f15424981ae91f74af98d30cf744db3 | 4713f5f6ed9408d3ce12a006e36428cf259890d552e8ba0a89c0d57579d2c00e |

- [安装与对照](https://github.com/Longyuyeee/Long_Editor/actions/runs/52106942461)使用测试提交 075f2e01a。两种首次安装均验证 .markdown 打开与[修改后组合键保护](evidence/v143-save/installed-52104010253/protected-markdown.png)，核对“出差安排，已改签”的完整字节，保存、[关闭重开](evidence/v143-save/installed-52104010253/reopen.png)和卸载后磁盘摘要相同。
- 两台独立测试机按相同步骤改出差日期、费用、交通方式。[公开版](evidence/v143-save/installed-52104010253/baseline-shortcuts.json) Ctrl+Shift+S 三次改写原件，[候选版](evidence/v143-save/installed-52104010253/candidate-shortcuts.json) 零误写，Ctrl+S 三次保存内容正确。对比 [v1.4.2 已同步](evidence/v143-save/installed-52104010253/baseline-json.png) 和 [v1.4.3 未保存](evidence/v143-save/installed-52104010253/candidate-json.png)，后者上方的成功提示明确属于刚保存的清单.txt。
- [真实休眠观察工具](../scripts/observe-v143-hibernate.ps1)现仅接受本次构建。两份旧包均被拒绝，两份新包均通过包校验且拒绝非编辑器进程。合成事件读取与 14 个拒绝用例通过，仅证明工具能识别这些记录。继续使用[第 22 步](V1_4_3_Development_and_Verification_2026-12-27.md#22-真实休眠取证准备与更新渠道复核)操作说明。当前账号没有虚拟机管理权限，未中断日常电脑。

### 正式渠道实测范围

[官方 1.4.1 → 1.4.2 独立实机流程](https://github.com/Longyuyeee/Long_Editor/actions/runs/52107423569)完成。核对 GitHub 正式版 ID、标签、安装包字节和摘要，在 Windows 托管虚拟机安装 1.4.1。[更新弹窗](evidence/v143-save/public-upgrade-52107423569/before-confirmation.png)出现时缓存为空，点击“下载并安装”后由原程序下载并启动管理升级。验证自启动新版本后从版本入口进入[设置再次检查](evidence/v143-save/public-upgrade-52107423569/after-relaunch.png)。[12 项检查记录](evidence/v143-save/public-upgrade-52107423569/managed-updater-lifecycle-result.json)含自动重启、原目录保留、缓存 SHA-256 与卸载后保留测试数据。重算安装后主程序与原版本安装验收、此次安装版对照均一致。历史发布回执保留原状。

这验证了原版更新器可以走通正式渠道。**1.4.2 → 1.4.3 仍待观察**。工具仅接受已发布、具备公开回执且为官方 latest 的目标版本。原有版本契约拒绝提前声称生产观察已通过。后续正式发布后再执行 `gh workflow run windows-official-update.yml --ref main -f target=1.4.3`，逐项核对下载、进程、重启和文件状态。此命令本身不会发布版本。

### 覆盖升级后的长文与草稿

6 个独立任务全部完成。两种升级从已公开的 1.4.2 安装，使用 Windows 10.0.26100.0、WebView2 158.0.4370.61。两份 [EXE 安装序列](evidence/v143-save/installed-52104010253/nsis-install.json)和 [MSI 安装序列](evidence/v143-save/installed-52104010253/msi-install.json)分别与官方前版、候选安装包及同格式全新安装后的主程序比对通过。根据原始进程号、启动时间和 CPU 计时重算单核等效百分比，保留各自的测量结果。不同机器的一次测量不可据此推论安装格式影响性能。

| 覆盖安装 | 可见 | 最小化 | 收到托盘 |
| --- | ---: | ---: | ---: |
| [EXE](evidence/v143-save/installed-52104010253/nsis-upgrade.json) | 0.4034% | 0.1681% | 0.0420% |
| [MSI](evidence/v143-save/installed-52104010253/msi-upgrade.json) | 0.5375% | 0.5295% | 0.3026% |

[长文](evidence/v143-save/installed-52104010253/long.png)各窗口状态连续测量超过 185 秒，帧回调增量均为 0，滚动两轮标题序号 0 → 24 → 0。[图谱](evidence/v143-save/installed-52104010253/graph.png)两节点静置超过 15 秒，帧回调增量 0。输入“>保存”后在[命令面板按 Ctrl+S](evidence/v143-save/installed-52104010253/protected-draft.png)，面板与草稿仍在。关闭面板后保存，[切回标签与磁盘一致](evidence/v143-save/installed-52104010253/saved-json.png)。最后从[双窗差异提示](evidence/v143-save/installed-52104010253/conflict.png)另存当前副本，确认原件和副本分别保住“改到周四”和“车次待确认”。

- [第六步主线检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/52107414363)通过。归档 ZIP 按 GitHub 提供的 SHA-256 核对并逐项解压校验。第一次复制实测截图时，临时工具的输出目录变量被循环复用，拷贝到同一路径报错。修复本地归档脚本，重读原始归档并重算全部数值，未重试应用操作或调整验收条件。

## 08 同包重启、回退与恢复

[复核 52106945975](https://github.com/Longyuyeee/Long_Editor/actions/runs/52106945975)成功。重新核对复核脚本 075f2e01a、产品 a0beadf7d、安装包和已安装 EXE 的摘要，逐项复算 284 个文件，另核对 R5K 归档中的 10 项。核验期间禁止 Node 写文件。另在独立目录复制所需的基线资料，试跑远程核验与报告暂存。本步发现开发状态名必须维持 candidate，修正暂存工具并补断言。安装进度单独保存在暂存目录的策略字段中。隔离副本通过社区发行契约，仍待最终验收。主仓库没有导入发布策略或生成正式发布回执。

- [报告清单与各项 SHA-256](evidence/v143-save/installed-52104010253/review-52106945975/review-summary.json)包含 30 组本版报告，共 299 条记录，含 11 个页面入口。75 组历史参考未计算在内。另核对[安装与回退 22 项](evidence/v143-save/installed-52104010253/review-52106945975/lifecycle-result.json)和[管理备份、索引与恢复 7 项](evidence/v143-save/installed-52104010253/review-52106945975/management-backup-index-evidence.json)，有交叉，不求和。
- [重启后](evidence/v143-save/installed-52104010253/review-52106945975/installed-v119-process-restart.png)主区“阅读39.txt”和参考区“阅读01.txt”同时可见。41 个现场文件，40 份阅读位置，重启后抽查首尾 340、457 像素，均与之前一致。[内容备份恢复](evidence/v143-save/installed-52104010253/review-52106945975/installed-v1112-restored.jpg)显示恢复到新目录的 7 个条目和重新绑定的 2 个历史条目。另完成回退后管理备份恢复、重建索引、重开代表文件及卸载保留数据。
- [设置页](evidence/v143-save/installed-52104010253/review-52106945975/installed-version-settings.jpg)显示已安装版本 1.4.3，[官方接口](evidence/v143-save/installed-52104010253/review-52106945975/installer-network-preflight.json)仍返回 v1.4.2。此处只表示未检测到更高版本。[安装前后主程序摘要](evidence/v143-save/installed-52104010253/review-52106945975/installer-payload-identity.json)与独立对照及升级一致。
- [9 份 GitHub 原始归档索引](evidence/v143-save/installed-52104010253/archives.json)列有运行号、归档 ID、摘要、字节数、到期时间。原 ZIP 在本机 `.local/idle143/preserved/<归档 ID>.zip`，未提交安装包。GitHub 给出的到期日均为 2027-01-10 UTC，最早 12:13:48 UTC。换机请在到期前保留原包。重新构建需重新验收。
- 本版没有封板或发布。待补齐真实 S4 前后的页面、草稿、恢复输入、手动保存、重开和原件证据，生产更新按正式渠道规则单独核实。旧的多余空行限制、时间与大小相同的外部替换风险仍见[原验收说明](V1_4_3_Unsigned_Community_Release_Audit_2026-12-27.md#仍需核实)。

### 复核命令

将原始构建归档 17975067925 和同包复核归档 17975559160 各解压到干净目录 build 与 review，从仓库根目录使用 Node 22 运行。与上方[归档索引](evidence/v143-save/installed-52104010253/archives.json)核对下载摘要与任务来源。下行只验证输入字节，不更改发布状态。

```powershell
node --permission --allow-fs-read=* scripts/import-community-release-review.mjs --verify-only --build-dir build --review-dir review --build-run 52104010253 --review-run 52106945975 --candidate-commit a0beadf7d9fa60ada9addbf0d4d5a45dfa5fdd06 --harness-commit 075f2e01ac4661e75fedd44e6a80c8e66c7984b7
```

- [第七步主线检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/52109001549)通过。末轮本机开发审计 726 通过、0 失败、0 跳过，输入、发布检查与更新观察 18 项专项通过（存在重叠），80 处本地文件引用可访问。检查开发版本、社区发布、更新器契约和 git diff --check 通过。
