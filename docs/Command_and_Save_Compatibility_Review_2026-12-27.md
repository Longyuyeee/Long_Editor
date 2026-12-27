# 第六轮设计评审 · 谁在保存、保存到哪里

2026-12-27 · Long编辑桌面 v1.4.3 · [代码基线 deea2335c](https://github.com/Longyuyeee/Long_Editor/commit/deea2335c7d035dc2df3af6d8265ad6b1cd9b9a6) · 公开版 v1.4.2

**建议正式启动保存安全专项，暂缓当前候选封板。** 先处理可能把“另存”意图变成覆盖原件的快捷键，再补齐外部 Markdown 和结构化文档的保存入口。沿用 Vue、Tauri、现有编辑器和写入保护。本轮仅研究、取证和提出验收要求，没有修改程序、发布策略或安装包。

[上一轮开发与验收](V1_4_3_Development_and_Verification_2026-12-27.md)已经跟进早期评审提出的历史、备份、定位、分栏与别名等问题。这一轮从[原计划第三批“统一操作判断”](Design_and_Compatibility_Review_2026-12-27.md#6-推荐推进顺序)切入。核心问题是同一份草稿从按钮、命令和键盘操作时，用户能否预知哪个文件会变。原始要求见 [FR-BASE-001、FR-CANVAS-002、FR-FORMAT-001](Product_Requirements_and_Development_Roadmap.md)。

## 一、用户真的会遇到什么

用隔离资料库模拟“出差改到周五，我先改行程和费用，再另存一份给同事”。下表的“写入”指读回磁盘正文时发现了刚才的编辑。“没有写入”只描述观察窗口，未从提示或按钮颜色推定结果。

| 使用场景 | 本轮观察 | 建议处置 |
| --- | --- | --- |
| 改完后按熟悉的 Ctrl+Shift+S，想留份原件 | 资料库内测试的 9 个样本中，TXT、JSON、JSONC、YAML、XML、SVG、TOML、CSV 共 8 个直接改写原文件。Markdown 此次未写回。[按键前](evidence/command-review-2026-12-27/json-shift-before.png) · [按键后](evidence/command-review-2026-12-27/json-shift-after.png) | **建议 P0，阻止发布**。即使不提供另存为，未绑定的组合键也不得触发原件保存。未观察到数据丢失或写到另一份文件 |
| 正在命令面板输入“>历史”，按 Ctrl+S | Markdown、TXT 和上述六种结构化文件全部写回，8 次焦点都在面板输入框，写完面板仍开着 | 建议让面板接管输入，只有明确选中并执行保存命令才写入。当前行为有歧义，原需求未定义面板内快捷键 |
| 编辑结构化文件后用 Ctrl+P 搜“>保存” | 六种均有可点的保存按钮，面板却无匹配结果。Markdown、TXT 能搜到。Esc 退出没有写盘，随后正常 Ctrl+S 在 8 个样本均成功 | 补齐各编辑器自己的命令。不得让资料库外壳对嵌入文件代存 |
| 单独打开库外同名 Markdown，改完按 Ctrl+S | 两轮分别等约 1.45 秒、3.1 秒都未写入，点击保存后写入成功。对照的库外 TXT、JSON 普通 Ctrl+S 成功，库内同名原件均不变。[快捷键后](evidence/command-review-2026-12-27/md-afterPlainS.png) · [点击后](evidence/command-review-2026-12-27/md-afterClick.png) | 复用已有外部保存函数及冲突检查，补快捷键与命令。保存状态应当明确 |
| 修改回执表格，再换几种方式保存 | 未改动时工具栏禁用，面板仍列出“保存表格”，执行后未改文件。改动后组合键把火车改为高铁，普通 Ctrl+S 改为飞机，面板改为客车，按钮改为轮船 | 区分“可以显示”和“现在可以执行”。保持单元格输入与撤销语义 |
| 保存 TXT 后马上切换到费用 JSON | [切换后的画面](evidence/command-review-2026-12-27/json-before.png)里有上一份文本的成功提示，同时当前文件未经保存 | 成功提示绑定文件名和发起操作的窗口，切走后不要让旧成功提示暗示新文档已保存 |

**同一查询的实页对比**　[TXT 有“保存文件”](evidence/command-review-2026-12-27/txt-palette.png) · [JSON 按钮可用却搜不到](evidence/command-review-2026-12-27/json-palette.png)。未修改的空白 Canvas 只检查了面板，不据此判断编辑后的保存能力。

### 可复核边界

- [37 条分组观察](evidence/command-review-2026-12-27/observations.json)包括命令查询 10 条、按键与焦点 16 条、CSV 5 条、外部文件 6 条。它们是场景记录，不能算作 37 个通过的测试。所有内容均为合成数据。没有接管日常桌面。
- Windows 独立桌面、独立配置与 WebView2 数据目录、Tauri 调试宿主加载生产前端，Playwright 通过 CDP 模拟焦点并发送按键。通过资料库文件树打开，先编辑，再核对源文件，按键后再读盘。组合键组先等约 1.34 秒、按键后约 1.16 秒，CSV 单独检查前后内容。使用 `Control+Shift+KeyS`，记录的事件为 `key=S, code=KeyS, ctrl=true, shift=true, trusted=true`，排除 Alt、Meta、输入法组合中及重复事件。早期小写字符探索没有对应按键记录，Markdown 也曾写入，不计入这 9 个样本。应按修饰键判断，不能依赖字符大小写。
- 外部组以 `open_external_file_window` 进入真实独立窗口，未测试资源管理器双击。第二轮先试组合键，Markdown 再发普通 Ctrl+S，最后点按钮。外部 JSON 两次观测到磁盘更新但监听器未捕获按键，不纳入资料库统计。此次未用物理键盘或正式安装包重跑，不能推断 8/9 是全部格式的发生率。
- [原候选 c9f2f0dc2](V1_4_3_Unsigned_Community_Release_Audit_2026-12-27.md)与评审基线的 src、src-tauri、shared 和依赖清单没有差异。对比 v1.4.2 标签，文本、表格和结构化处理器也已有同类按键条件。不能断言是本版引入，也不能据此声称已在公开版复现。

## 二、热门项目与成熟软件值得借鉴什么

[GitHub API 取样](evidence/command-review-2026-12-27/stars.json)时间为 2026-12-27 18:27:57 至 18:28:08（UTC+8）。选与项目有关的 12 个公开仓库，按当时 stargazers_count 从高到低排列。星数只作影响力参考，未统计增长速度，跨领域的项目不作质量排名。取舍要看能否解决上面的操作问题、保护本地文件和维持低空闲开销。

| 仓库与当时星数 | 官方设计与本项目取舍 |
| --- | --- |
| [VS Code · 194,763](https://github.com/microsoft/vscode) | [命令启用条件](https://code.visualstudio.com/api/extension-guides/command#enablement-of-commands)可以共用于菜单和快捷键，[Windows 默认另存为](https://code.visualstudio.com/docs/reference/default-keybindings)是 Ctrl+Shift+S。优先学动作条件共用和组合键严格匹配。Long编辑没有为所有格式承诺另存为，不应借用此键执行普通保存 |
| [Excalidraw · 138,166](https://github.com/excalidraw/excalidraw) | [captureUpdate](https://docs.excalidraw.com/docs/%40excalidraw/excalidraw/api/props/excalidraw-api)区分更新是否进入撤销历史。画布的选择、缩放与内容变更分开判断，另做持久化决定 |
| [Electron · 124,676](https://github.com/electron/electron) | [powerMonitor](https://www.electronjs.org/docs/latest/api/power-monitor)区分系统挂起与恢复。借鉴事件划分，沿用当前 Tauri 宿主。窗口最小化、失焦均不能证明发生过系统休眠 |
| [Tauri · 114,278](https://github.com/tauri-apps/tauri) | [按窗口限定能力](https://v2.tauri.app/security/capabilities/)适合审计主窗、快记与外部窗口。仍需 Rust 校验具体路径和授权。先列出实际调用，再收窄权限 |
| [Playwright · 103,567](https://github.com/microsoft/playwright) | [Trace Viewer](https://playwright.dev/docs/trace-viewer)回看操作前后与焦点。另存生成样本的前后文件内容、写入次数及历史差异，避免只看截图 |
| [Zed · 97,691](https://github.com/zed-industries/zed) | [快捷键上下文](https://zed.dev/docs/key-bindings)优先匹配更具体的视图。让面板、对话框、单元格和主编辑器有明确的优先级，防止按键穿透 |
| [AFFiNE · 83,362](https://github.com/toeverything/AFFiNE) | [白板里的多类内容](https://github.com/toeverything/AFFiNE#readme)提示我们，一块画布可引用多份资料。保留引用来源和编辑目标，避免一次保存改动所有引用对象 |
| [Joplin · 57,844](https://github.com/laurent22/joplin) | [冲突副本](https://joplinapp.org/help/apps/conflict/)保留可供比较的内容。接续现有草稿、历史和冲突处理，失败时保留用户输入，禁止静默强制覆盖 |
| [思源 · 47,863](https://github.com/siyuan-note/siyuan) | [块级引用与双链](https://github.com/siyuan-note/siyuan#readme)值得用于定位来源。现有 Markdown 沿用文件、段落与上下文核验，不向正文批量注入 ID |
| [Monaco · 47,091](https://github.com/microsoft/monaco-editor) | [模型与 URI](https://github.com/microsoft/monaco-editor#concepts)区分文档和可见编辑器。分栏共享文档身份，焦点与选择独立。保留已有编辑器 |
| [Tiptap · 39,391](https://github.com/ueberdosis/tiptap) | [can()](https://tiptap.dev/docs/editor/api/commands)用于预判动作能否执行。按钮、命令列表读取同一判断，不能在渲染或搜索时试写文件 |
| [XState · 30,703](https://github.com/statelyai/xstate) | [Guard](https://stately.ai/docs/guards)适合表达无副作用的条件。先用可测试的 TypeScript 函数表示，避免为这件事引入状态机依赖 |

**市面产品的分歧能帮助我们做选择。** [IntelliJ IDEA](https://www.jetbrains.com/help/idea/saving-and-reverting-changes.html)采用项目自动保存及 Save All。Long编辑的多标签与外部文件可能分属不同目录，Ctrl+S 应限于当前目标。[LibreOffice](https://help.libreoffice.org/latest/en-US/text/shared/01/01060002.html)的“保存副本”保留当前文件继续编辑，[Microsoft 365](https://support.microsoft.com/en-us/office/collab-files/save-a-copy-before-editing-to-prevent-changing-the-original-file)提醒启用自动保存时先创建副本以免改变原件。应明确区分“保存到当前文件”“另存后切到新文件”“生成副本并留在原文件”。涉及受限内容时参考 [Acrobat 的签名文档限制](https://helpx.adobe.com/acrobat/desktop/e-sign-documents/learn-about-signatures/signed-pdf-limitations.html)，继续保留本项目 PDF 原件永不覆盖的边界。常用动作可借鉴 [Obsidian 的命令置顶](https://help.obsidian.md/plugins/command-palette)，前提是命令已经准确可用。

## 三、现有实现能保留什么

1. **保留文档归属检查。** [contextCommands](../src/services/contextCommands.ts#L13)已有挂载令牌、归属检查和执行时重新查询。[命令面板](../src/components/CommandPalette.vue#L190)执行前检查、快照并恢复选择。[资料库](../src/views/LibraryMode.vue#L5687)遇到嵌入编辑器不提供主 Markdown 保存，防止写错。补命令应该在实际持有草稿的编辑器做。
2. **修正按键分散处理。** [文本](../src/views/TextEditorView.vue#L834)、[结构化](../src/composables/useStructuredSession.ts#L293)、[表格](../src/views/TableView.vue#L1403)只检查 Ctrl 或 Meta 加小写化后的 s，未排除 Shift。结构化还在捕获阶段拦截，已有弹窗排除未涵盖命令面板。[Markdown](../src/views/LibraryMode.vue#L4990)恰好比较小写 s，不能以此作为组合键保护。应对照 [Ctrl+P 入口](../src/App.vue#L395)明确匹配修饰键。
3. **对齐可用状态。** [结构化查找](../src/composables/useStructuredSearch.ts#L250)和[历史](../src/components/StructuredHistoryMenu.vue#L19)已有入口，共享会话可补保存。[表格命令](../src/views/TableView.vue#L1490)与[保存函数](../src/views/TableView.vue#L1229)对未修改状态的处理有差异。[快捷键标签](../src/components/CommandPalette.vue#L271)只按少数 ID 映射，容易遗漏专用命令。
4. **保留外部授权。** [外部 Markdown 按钮](../src/views/TempMode.vue#L252)已有加载路径、签名、保存中和冲突校验，没接通同等的快捷键。另有[面板说明](../src/components/CommandPalette.vue#L287)只提文本、代码和结构化文件，[系统选择器](../src-tauri/src/commands/files.rs#L448)实际按 edit 和 preview 过滤。说明可以从同一清单生成，明确读写区别。
5. **控制事件范围。** [应用层](../src/App.vue#L414)还有 command-save 的事件分支。新保存路径应直接调当前窗口的持有者，先追踪旧调用再逐步迁移。未观察到此次按键误写另一个窗口，不把潜在问题写成已证实事故。

## 四、全系统接入清单

[逐格式及原生模块清单](evidence/command-review-2026-12-27/coverage.json)核对了[格式注册表](../shared/file-formats.json)、[路由](../src/router/index.ts)、[嵌入白名单](../src/config/fileFormats.ts#L104)、[挂载组件](../src/views/LibraryMode.vue#L1069)、[独立窗口映射](../src-tauri/src/services/external_windows.rs#L9)和 Rust 模块声明。43 个格式 ID、92 个唯一扩展名，28 个命名路由。注册表用到 20 个路由，其中 19 个专用嵌入路由，另一个是资料库 Markdown。注册表声明可读 37 类、可编辑 36 类、可新建 28 类、可索引 32 类，各项独立。**页面能找到，不等于每个入口都已验证。**

| 资料库目标 | 格式数与范围 | 可接入的边界和下一条实测 |
| --- | --- | --- |
| 原件 · Markdown | 1，.md 和 .markdown | 主窗与库外 TempMode 分持目标。分栏两边改稿后只写一次，别名与同名文件不得串写 |
| 原件 · 文本及源码 | 16，纯文本、env、ini、properties、editorconfig、gitignore、JS、TS、Python、Rust、Go、JVM、C 系、Shell、SQL、网页源码 | 复用文本编辑器。测换行、编码、只读与大文件，保持敏感配置索引限制 |
| 原件 · 结构化 | 6，JSON、JSONC、YAML、XML、SVG、TOML | 接共享会话。分别核对诊断、冲突和格式保护，保留 SVG 预览限制，不能以渲染结果覆盖源码 |
| 原件 · 日志及表格 | 2，日志、表格（CSV、TSV、.table.json） | 日志限定显式编辑与确认。表格应提交当前单元格一次，保留分隔符。验证复合后缀不会落到 JSON |
| 原件 · 图形 | 4，Canvas、Draw.io、Mermaid、OPML | 只交给对应模型。区分拖动视口与修改节点，保存后重新打开，检查未知属性、引用和撤销 |
| 受限写回 | 3，DOCX、PPTX、XLSX | 库内沿用对象级限制及确认，库外预览。正常对象可存，复杂对象被拒时原件与草稿都要保留 |
| 副本或附属数据 | 4，PDF、图片、ODS、ODP | 区分批注、OCR 附属文件与新副本。图片仅适用已支持的子类型。库外预览和受限内容不增权。保存后比对原件字节 |
| 无原件保存 | 7，视频、旧 DOC/XLS/PPT、WPS 三类 | 视频播放和截图不更改视频。旧 Office 及 WPS 只提供已支持的导入、转换或外部应用入口，缺组件时解释限制 |

合计 29 类声明允许原件保存，仍须逐文件校验。外部策略单算为 29 edit、8 preview、6 import。前 37 类能映射独立窗口，后 6 类不能直接走此入口。额外 8 个路由是工作台、收集箱、临时/外部 Markdown、ODT、快速笔记、知识图谱、设置与能力页。ODT 存在组件及映射，当前注册表未登记，不计为第 44 类。图谱和工作台不会因为显示了文件就取得该文件的保存权。

### 每个子系统怎样接入

按 [55 个原生命令模块](../src-tauri/src/commands/mod.rs)逐个归入下表，另列 [37 个服务模块](../src-tauri/src/services/mod.rs)及 [39 个格式实现模块](../src-tauri/src/formats/mod.rs)。数字含条件编译声明和测试模块，不能据此声称所有命令、平台均已执行。清单中 nativeCommandGroups 可查每个模块的归属。

| 系统 | 接入方式 | 失败时必须保护的用户现场 |
| --- | --- | --- |
| 文件入口与工作区 | 文件树、标签、分栏和独立窗口持有各自窗口与文档身份 | 换库、同名标签、同路径重新加载时，过期操作失效 |
| 专用编辑与阅读 | 各格式提供操作、可用条件和保存实现，复用原有校验 | 预览、受限对象、冲突、失败不得回退到通用文本写入 |
| 图形与图谱 | 图谱负责导航，图形编辑器持有草稿 | 选中、缩放、定位不触发写盘，不丢撤销栈 |
| 发现与组织 | 搜索、索引、集合、标签负责定位或明确的元数据操作 | 旧结果、筛选及已删除目标不能使另一个标签被保存 |
| 引用与附件 | 双链、参考、附件及修复保持来源和目标分离 | 侧边参考不抢主稿，批量修复需单独预览与复核 |
| 快速记录 | 快记、模板、收集箱保留创建时选择位置的流程 | 不额外要求归档，取消不创建空文件，不触发主窗保存 |
| 位置与批量操作 | 移动、重命名、归档、跨库复制与操作历史接入变更通知 | 有未存稿或操作进行中先保护现场，旧路径命令不能落盘，失败可逐项核对 |
| 历史与会话 | 区分历史快照、恢复到草稿、提交原件三个动作 | 快照成功不冒充原件已存。恢复后可撤销，跨窗冲突不静默胜出 |
| 交付与恢复 | 项目包、写作交付、备份、内容恢复独立选择范围与目的地 | 不把导出当成原件保存，不携带范围外草稿，恢复前核对目标 |
| 外部协作 | AI、Git 保留独立用户动作和预览 | 查询命令、自动保存判断不得触发联网、提交或推送 |
| 应用与发行 | 配置、诊断、系统、生命周期、更新查询各窗口真实状态 | 保存失败、仍在写入或有未确认草稿时不得误报可以退出或更新 |

**窗口与平台边界。** [桌面授权](../src-tauri/capabilities/default.json)列出 main、quick-note、external-*。保留 [WorkspaceGuard](../src-tauri/src/services/workspace_guard.rs)、[外部文件授权](../src-tauri/src/services/external_file_access.rs)、[文档协调](../src-tauri/src/services/document_coordination.rs)及[可靠写入](../src-tauri/src/services/reliable_write.rs)。前端决定显示和意图，最终写入权在原生层。Android 预览版沿用[已声明的范围](../README.md#L210)，Android 10+、ARM64、WebView 111+，只在支持的文本、预览和 PDF 批注场景复用动作语义。按 [Android 文档授权](https://developer.android.com/training/data-storage/shared/documents-files)实测文件移动、授权失效与后台恢复。Windows 快捷键、文件路径和更新器不能直接搬用。macOS、Linux 尚无本轮运行证据。

**空闲占用。** 沿用[窗口可见性通知](../src/services/windowVisibility.ts)，监听焦点、窗口、草稿和授权变化，建议避免为显示命令新增持续轮询、后台全文比较或常驻装载所有编辑器。上次[双安装包升级实测](V1_4_3_Unsigned_Community_Release_Audit_2026-12-27.md#同包覆盖升级和空闲复核)每段至少 185 秒，可见、最小化、托盘六段进程树平均值为单逻辑核的 0.294% 至 0.538%。本轮未重测 CPU，六段数值仅用来选对照场景。新包仍需测长文、频繁开关面板、双窗、托盘与唤醒，分开看峰值、持续占用和内存，沿用现有要求。

## 五、正式开发方案与验收顺序

### 先统一判断，继续由原编辑器保存

每个持有草稿的编辑器给出现有命令 ID、动作种类、窗口与文档身份、加载代次、当前能否执行及原因。动作种类至少分为原件、受限原件、附属记录、副本、转换、无可用写入。静态格式声明给出能力上限，实际可用范围再取窗口授权、文件对象限制、焦点与草稿状态的交集。

- 判断函数只读已有状态，工具栏、命令面板、菜单、快捷键共享。未改动可显示“已保存”或禁用，明确只读与暂不可用的区别。保留现有菜单与专用操作，不另加一条工具栏。涉及界面改动先提供示意，再验证实际页面。
- 一个窗口内一次输入只交给一个接收者。原生对话框、冲突弹窗、命令面板优先于文档。单元格和输入法先完成本次编辑。只响应平台对应的保存键，检查 Shift、Alt、AltGraph、额外主修饰键、重复、组合输入及已消费事件。Ctrl+Shift+S 有独立实现才启用，否则不写入。禁用时不得触发 WebView 保存网页。
- 用户明确点选命令时保留打开面板前的目标，执行前复查。异步确认、选路径后以及真正写入前复核当前归属、文件版本和权限。写入期间又有新输入，只能确认已落盘的那一版，不能清除后来的未保存标记。切换文件后，完成通知仍要标明原目标。
- 旧入口分批接入，逐组可回退。保持原有快捷操作、单元格编辑、历史、备份和外部授权。不为格式支持率增加虚假保存，也不顺带重写全文编辑器。

### 可分开审计的步骤

| 顺序 | 工作内容 | 进入下一步的证据 |
| --- | --- | --- |
| 1 | 把本轮观察变成失败可复现的回归，先验证旧版是否同样受影响，再修正键盘判断 | 9 个资料库样本加外部同名文件。正常 Ctrl+S 只提交一次，未支持的组合键、面板输入、输入法候选、长按不误写。查原件、历史条数与草稿，不只看按钮 |
| 2 | 接入库外 Markdown、六种结构化格式，统一表格状态和成功反馈 | 点击、命令、快捷键分别改不同文本后重开核对。对比同名文件、跨窗切换、取消、磁盘冲突及保存中再次输入 |
| 3 | 逐类检查其他键盘入口，先做受限和只读反例，再推广 | [日志](../src/views/LogViewerView.vue#L582)、[DOCX](../src/views/DocxReaderView.vue#L1494)、[PPTX](../src/views/PptxReaderView.vue#L2536)、[XLSX](../src/views/WorkbookView.vue#L5139)、[ODF](../src/views/OdfContentReaderView.vue#L620)、画布与各图形页都要独立测。此处为静态排查项。另测 PDF 附属文件、图片副本、旧 Office 与视频不可覆盖 |
| 4 | 做跨系统联测，分批审计、提交、推送，核对对应提交的主线检查 | 搜索打开 → 编辑 → 分栏 → 改名 → 参考 → 历史恢复 → 关闭重开。另测快记、备份恢复、无权限和后台唤醒。复测资源样本，保留失败与修复前后证据 |
| 5 | 修复进入产品后重新生成候选，按原要求验证同一份安装包 | 重新绑定产品提交与 MSI、NSIS 摘要，跑首次安装、覆盖、生命周期、回退、恢复与发布前核验。旧包证据只留作对照，不移作新包通过凭据 |

### 发行流程另需两处调整

1. [报告导入脚本](../scripts/import-community-release-review.mjs#L697)会把除正式发布外的门禁标真并写入 ready 状态。建议拆出只读核验，单独检查未决项、产品提交和安装包摘要后才允许变更发布状态。[发布工作流](../.github/workflows/community-release-publish.yml)继续验证来源与报告，避免用脚本生成的状态代替独立证据。真实 Windows S4 仍需在可中断会话用[只读记录工具](../scripts/observe-v143-hibernate.ps1)核实。不得将合成事件计入。
2. [更新器](../src-tauri/src/commands/updater.rs#L217)读取[官方最新正式版](https://docs.github.com/en/rest/releases/releases#get-the-latest-release)，安装前再次核对。未发布包无法被公开版按生产流程发现。建议单独评审发布先后顺序，区分发布前同包安装验证与发布后立即进行的生产升级观察，事先准备失败时停止分发与回退的办法。预发布渠道只能做补充演练。**在原要求得到明确调整之前，生产全链路仍标记待核实。** 本轮没有修改该要求。

已知限制仍见[候选验收](V1_4_3_Unsigned_Community_Release_Audit_2026-12-27.md#仍需核实)，包括同时间同大小的文件替换、检查与写入之间的变化、分栏无法无损往返时拒绝变更。统一入口不能独自解决底层并发问题。

### 本轮复查命令

```powershell
node --experimental-strip-types --test scripts/test-context-commands.mjs scripts/test-v1136-installed-release.mjs scripts/test-command-palette-shortcut.mjs scripts/test-v1125-shortcut-lifecycle.mjs scripts/test-release-validation-profile.mjs scripts/test-community-publish-report-bindings.mjs
cargo test --locked --manifest-path src-tauri/Cargo.toml --lib services::external_windows::tests
```

相关 Node 测试 29 通过、0 失败、0 跳过，Rust 外部窗口测试 3 通过。另跑 `node scripts/check-current-development-audit.mjs`，TAP 汇总 718 通过、0 失败、0 跳过。测试组存在重叠，不合计。这些既有用例与本轮复现可以同时成立，下一步应增加实测场景作为回归，保留原断言和验收标准。
