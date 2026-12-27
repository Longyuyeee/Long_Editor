# 第七轮设计评审 · PDF 批注、阅读笔记与跨页面草稿

2026-12-27 · 公开版 1.4.2 · 评审基线 [ca1660120](https://github.com/Longyuyeee/Long_Editor/commit/ca16601209da6e47d764adbef7594945f16d7386) · 该版本的 src、src-tauri、shared 与前端依赖清单和候选产品 a0beadf7d 一致。

**可以正式开始两项修复，建议暂缓当前候选封板。** 用户先写笔记，再去 PDF 摘录，回到同一篇笔记时刚插入的内容会消失。另一条路径可以成功保存，却把上一版的评论指向了修订后的 PDF。两个问题需要分别处理。修好第一个问题会让更多用户遇到第二个问题，交付前应同时验证。现有架构能承载修复，暂不增加同步服务、常驻扫描或新工作区。

本轮只做研究、隔离实测和开发交接。没有修改产品、测试标准、版本、发布状态或用户资料。下方优先级为评审建议。沿用[前五轮问题的修复与验收记录](V1_4_3_Development_and_Verification_2026-12-27.md)和[第六轮保存安全专项](V1_4_3_Save_Safety_and_Validation_2026-12-27.md)，已验证的历史去重、搜索定位、快捷键等不重复立项。

## 一、从用户操作复现

[原始观察记录](evidence/source-and-draft-review-2026-12-27/observations.json)包含 18 组代表性操作，其中 17 组用当前前端，1 组用旧标签前端。另有调用栈复测和性能探针。Windows 独立桌面、临时资料库、独立 WebView2 数据目录、Tauri 调试宿主、生产前端构建。Playwright 经 CDP 操作真实页面，使用焦点模拟。观察状态时读取 Pinia，未用它修改草稿。手动保存动作使用 Ctrl+S，随后另读磁盘。未操作用户当前桌面。未用这些实测替代正式安装包验收。

### A · 我明明点了插入，为什么回去什么都没有

1. 在文件树打开“安排.md”，再打开“预算.pdf”。给第 1 页加一条评论“这里的 480 美元已经确认过了”。不用修改 PDF，也不用多开窗口。
2. 全选筛选结果，点“整理为笔记”，在[插入目标](evidence/source-and-draft-review-2026-12-27/direct28-target.png)选“安排”，点“插入草稿”。
3. 主区切回“安排”，出现[已追加提示](evidence/source-and-draft-review-2026-12-27/direct28-draft.png)。看正文末尾，原稿最后一段下面没有阅读笔记。手动保存后[显示已保存](evidence/source-and-draft-review-2026-12-27/direct28-saved.png)，文件仍与插入前逐字节一致。

| 对照 | 观察到的结果 |
| --- | --- |
| direct28，最短路径 | Pinia 草稿一度为 1,556 个字符且包含批注，随后退回 86 个字符。保存前后编辑器、草稿及磁盘均无批注 |
| two28single 和 long28，写好评论后再打开目标并回到 PDF | 最后打开的 Markdown 就是插入目标时，.md、.markdown 两种后缀都复现 |
| dirty28，事先加上“周五要发给客户”但不保存 | [旧草稿保住了](evidence/source-and-draft-review-2026-12-27/dirty28-draft.png)，新插入的评论消失。1,565 → 95 个字符，手动保存后保留了用户加的字。没有证据表明原笔记被删除 |
| two28unchanged，先打开目标，再看“另一份.md”，最后回 PDF 插入目标 | 来源未变，目标不再是上一个 Markdown。插入后磁盘未动，草稿、编辑器和手动保存结果都有正确评论与链接，另一份未动 |
| compare28，旧前端对照 | v1.4.2 标签前端配本版调试宿主，同样退回 86 个字符。不能据此断言旧正式安装版已复现 |

[调用栈复测](evidence/source-and-draft-review-2026-12-27/stack.json)确定了顺序。[PDF 页](../src/views/PdfView.vue#L2484)通过 [appendReadingDraft](../src/utils/pdfReadingNote.ts#L44)修改标签并激活目标。切换到内嵌 PDF 时，[资料库](../src/views/LibraryMode.vue#L5661)保留隐藏的 Vditor。切回目标的 [loadFileToEditor](../src/views/LibraryMode.vue#L3219)再次调用 [rememberMarkdownSession](../src/views/LibraryMode.vue#L2979)。这时标签已更新且标为有改动，隐藏编辑器还是原文。后者把旧正文写回标签，并将旧会话当成最新版本保存。堆栈里对应 Jo → Si。此时 Ctrl+S 收到的已经是旧正文。

**修复方案**　同一窗口里让一个草稿持有正文和修改序号，视图只提交自己确实产生的输入。离开 Markdown 时先确认真实输入及输入法组合状态，再封存该视图的版本。通过 PDF 追加时核对资料库、标签实例、路径、源批注版本及目标草稿版本，追加一次后递增修改序号。旧视图无新输入时只恢复滚动和选区，不能覆盖新正文。若两边都变了，保留双方并让用户复核。同步检查[窗口快照](../src/views/LibraryMode.vue#L2347)、重新读取、分栏、撤销及延迟回调。目标编辑器确认收到对应笔记块后才提示成功，显示插入位置，保留一次撤销。失败保留预览，重试同一操作不能重复追加。不能靠等待更久、强制另存或清空撤销记录解决。

### B · 我确认的是 480 美元，为什么引用却指向 620 美元

用 PyMuPDF 2.3 在隔离目录生成单页 [A 版](evidence/source-and-draft-review-2026-12-27/before.pdf)，加 480 美元的评论，离开该页。独立进程改写页面内容流并用 saveIncr 做增量保存得到 [B 版](evidence/source-and-draft-review-2026-12-27/after.pdf)。保留 A 的全部 808 字节，追加修订后为 1,124 字节。PDF 第一个标识保留，第二个变化。这个场景未伪造修改时间。

| 操作 | 实际结果 |
| --- | --- |
| ext28，重新打开，搜索“已经确认过了” | [正文已是 620，搜索和批注仍为 480](evidence/source-and-draft-review-2026-12-27/ext28-search.png)。没有版本变化提示，仍允许添加评论。[整理预览](evidence/source-and-draft-review-2026-12-27/ext28-preview.png)继续引用这条旧评论 |
| two28incremental，先打开目标和另一篇文稿，增量修改后重开 PDF，再整理并插入目标 | 避开问题 A。[手动保存成功](evidence/source-and-draft-review-2026-12-27/two28incremental-saved.png)。[落盘内容](evidence/source-and-draft-review-2026-12-27/note.md.txt)含旧评论，链接 sha256 等于 B 的 abfbd7a9…，不等于 A 的 ac203e0f…。[批注源记录](evidence/source-and-draft-review-2026-12-27/annotations.json)仍写着 808 字节。两版 PDF 未被应用写回 |
| pdf28closed，另生成同长度不同时间、第一标识不变的修订 | 重开仍可写，无警告。pdf28newid 更换第一标识后[正确进入只读](evidence/source-and-draft-review-2026-12-27/pdf28newid-reopen.png)，但只读提示和绿色“批注已保存”同时出现 |
| pdf28normal，输入评论期间外部改写，修改时间随之变化 | [正确拦截保存](evidence/source-and-draft-review-2026-12-27/pdf28normal-comment.png)，仍可核对评论。批注文件未记入新评论 |
| pdf28same，同一操作但保持文件长度及修改时间 | 写入了批注记录，[重开时 620 旁仍显示 480](evidence/source-and-draft-review-2026-12-27/pdf28same-reopen.png)。这次是同长度同时间边界测试，与常规增量保存单独计算 |

**为何能通过现有校验。** [PDF 规范 14.4](https://pdf-issues.pdfa.org/32000-2-2020/clause14.html)描述了文件标识与更新标识的差别，[PDF.js](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib-PDFDocumentProxy.html)也说明指纹不保证唯一。[读取批注](../src-tauri/src/commands/pdf.rs#L2998)返回当前文件大小和时间构成的签名。[界面](../src/views/PdfView.vue#L1126)比较本次打开时的两个签名和第一指纹，没有核对批注诞生时的 PDF 内容。[批注格式](../src-tauri/src/formats/pdf_annotations.rs#L9)记录名称、大小、秒级修改时间和可选指纹，没有内容摘要。写入时已检查[批注文件版本](../src-tauri/src/commands/pdf.rs#L3019)，但 PDF 仍只比较元数据。

[生成笔记](../src-tauri/src/commands/pdf_reading.rs#L128)对整理前后 PDF 做摘要，检查批注文件在整理期间没变化，随后用当前 PDF 摘要生成链接。[再次插入前](../src/views/PdfView.vue#L2491)还会校验 PDF。这能防止操作中途换源，却无法证明更早写的评论属于这一版。已有正确旧链接在[回跳时会重验](../src-tauri/src/commands/pdf_reading.rs#L99)，不能把本次问题扩大成所有旧链接都会错跳。

### C · 同样的外部改写，其他页面怎么办

生成不同内容，保持字节数相同，外部写入后精确恢复并回读修改时间。另保留一份用户未保存的草稿。[Markdown](evidence/source-and-draft-review-2026-12-27/same28md-conflict.png)、[TXT](evidence/source-and-draft-review-2026-12-27/same28txt-conflict.png)、[JSON](evidence/source-and-draft-review-2026-12-27/same28json-conflict.png)都显示两边差异。三份磁盘外部版本和三个草稿均保留。[CSV](evidence/source-and-draft-review-2026-12-27/same28csv-conflict.png)也没有覆盖外部“汽车”，界面保留“高铁”，但只提示重新加载。建议给表格提供可保留草稿的复核或另存入口，并保留分隔符和编码。原始记录中 dialog 只采集特定组件，空字符串不代表没有自定义比较窗口。

[文本签名](../src-tauri/src/formats/text.rs#L386)在传入预期签名时读取文件内容，[表格](../src-tauri/src/commands/table.rs#L183)也计入内容。应纠正“所有文件只比时间和大小”的概括。仍有[旧 Markdown 命令](../src-tauri/src/commands/files.rs#L345)和[旧批注命令](../src-tauri/src/commands/pdf.rs#L3044)注册，未找到当前主界面通过它们保存的证据。迁移前核对调用者，避免旧入口绕开新校验。进程内协调和[同目录可靠替换](../src-tauri/src/services/reliable_write.rs#L105)不能完全排除外部程序在最后检查后再次改写。故障注入和新目标竞争需另测。

search28same 和 search28normal 分别保留和改变修改时间。把“修改预算”换成“核实行程”，再查询，[新词命中](evidence/source-and-draft-review-2026-12-27/search28same-new.png)、旧词归零。刷新列表后重复，结果仍正确。[增量索引](../src-tauri/src/services/knowledge_index.rs#L1421)确实通过大小和时间筛选，但[搜索调用方](../src-tauri/src/commands/index.rs#L1402)有回退扫描。不能从静态条件推出搜索一定失效。尚未覆盖丢失监听事件、网络盘、离线切换和大型已缓存索引。

## 二、热门方案和市售软件可以借鉴什么

2026-12-27 北京时间 21:01 至 21:13，通过 GitHub 仓库 API 读取 stargazers_count。按相关性选取 20 个仓库，排除两个已归档仓库和 Obsidian 的发行仓库。以下 17 个按累计星数降序排列，包含开发工具和终端产品。它反映所选样本的关注度，不代表全站热榜、近期增长、性能或可用性排名。[逐仓库时间与排除项](evidence/source-and-draft-review-2026-12-27/github.json)。

| 项目 | Stars | 从设计到本项目的决定 |
| --- | ---: | --- |
| [VS Code](https://github.com/microsoft/vscode) | 194,769 | [同一资源一个文档模型、多个视图](https://code.visualstudio.com/api/extension-guides/custom-editors)。优先用于同窗草稿、分栏、PDF 插入，独立窗口仍可有各自未保存内容 |
| [Tauri](https://github.com/tauri-apps/tauri) | 114,289 | 核对[窗口权限范围](https://v2.tauri.app/security/capabilities/)，原生命令也校验调用窗口、资料库和目标。共享状态不能扩大写入权 |
| [Playwright](https://github.com/microsoft/playwright) | 103,579 | 用[操作前后快照](https://playwright.dev/docs/trace-viewer)定位切换时序，再比对保存字节和重启结果。只用生成资料录制 |
| [Zed](https://github.com/zed-industries/zed) | 97,695 | [失焦保存是独立策略](https://zed.dev/docs/reference/all-settings)。我们继续把切页、留草稿、保存原件分开，避免隐式覆写 |
| [Syncthing](https://github.com/syncthing/syncthing) | 92,221 | [监听与复查互补](https://docs.syncthing.net/users/syncing.html)。桌面端只失效受影响路径，在具体操作时重验，不照搬定时全库扫描 |
| [AFFiNE](https://github.com/toeverything/AFFiNE) | 83,363 | 文稿、白板、计划之间的切换值得借鉴。先统一返回位置和选中对象，不转换用户原始文件 |
| [Git](https://github.com/git/git) | 64,981 | [元数据难以区分的变更](https://git-scm.com/docs/racy-git)要进一步对照内容。借鉴分级核对，不把 Git 的时间窗口直接用作本产品判定 |
| [Joplin](https://github.com/laurent22/joplin) | 57,843 | [冲突时保留本地内容](https://joplinapp.org/help/apps/conflict/)。表格应能保留当前输入，避免用户只能选择重载 |
| [PDF.js](https://github.com/mozilla/pdf.js) | 54,323 | 保留渐进阅读，指纹用于识别线索，内容版本单独核对 |
| [思源](https://github.com/siyuan-note/siyuan) | 47,865 | 参考知识对象组织。回跳携带批注 ID、源版本和页码，原生 Markdown 默认保持可移植 |
| [Logseq](https://github.com/logseq/logseq) | 46,096 | 参考本地知识图谱。图谱、反链和搜索读取同一种来源状态，避免一个页面只读而另一个允许直接引用 |
| [Tiptap](https://github.com/ueberdosis/tiptap) | 39,391 | [节点标识可配置为不更新原文](https://tiptap.dev/docs/editor/extensions/functionality/uniqueid)。沿用已有阅读笔记块标识，拒绝为了查找而改写所有段落 |
| [restic](https://github.com/restic/restic) | 38,264 | [区分快速检测和强制复查](https://restic.readthedocs.io/en/stable/040_backup.html)。备份记录关联状态，恢复时按内容核对，保留原包 |
| [Zotero](https://github.com/zotero/zotero) | 16,321 | [从选中批注进入笔记并返回来源](https://www.zotero.org/support/pdf_reader)。成功标准延伸到保存后重开和正确回跳 |
| [Vditor](https://github.com/Vanessa219/vditor) | 11,493 | 保留编辑体验，覆盖所见、IR、源码三种模式和延迟输入。当前证据指向宿主会话回写，换内核没有针对性 |
| [ONLYOFFICE](https://github.com/ONLYOFFICE/DesktopEditors) | 6,062 | 沿用按格式区分操作的方式。文稿、表格、幻灯片和 PDF 共用来源判断，各自处理保真验证 |
| [notify](https://github.com/notify-rs/notify) | 3,510 | [不同编辑器的替换方式和网络盘事件不同](https://docs.rs/notify/latest/notify/)。监听作为提示，遗漏时仍需在关键动作前复核 |

### 用户能感受到的变化

- **阅读与摘录。** [Zotero 将外来批注默认设为只读](https://www.zotero.org/support/kb/annotations_in_database)，[Acrobat 可比较两版 PDF](https://helpx.adobe.com/acrobat/desktop/share-and-review-documents/review-documents/compare-documents.html)。建议在来源不一致时保留原文和旧批注，可查看、复制旧评论。标明“这条评论来自旧版 PDF，请核对第 1 页”，暂停生成指向新版的链接。只有持有两版时才提供对照。正常摘录保持原步骤。
- **冲突处理。** [IntelliJ IDEA](https://www.jetbrains.com/help/idea/file-cache-conflict.html)提供查看差异、保留内存或加载磁盘的选择。[Obsidian](https://help.obsidian.md/sync/troubleshoot)与 [Dropbox](https://help.dropbox.com/organize/conflicted-copy)提供保留冲突文件的思路。沿用已有差异窗，在表格中优先显示受影响的行列，用户需要时才创建副本，避免自动生成被索引的重复文件。
- **恢复与路径。** [Obsidian 文件恢复](https://help.obsidian.md/plugins/file-recovery)提醒用户快照与绝对路径相关。我们的改名、移动、跨库复制、恢复到新目录都应核对原内容和来源关系。相同内容可保留来源证明，单纯路径复用不继承证明。

## 三、所有系统如何接入

本轮重读[注册表](../shared/file-formats.json)、[路由](../src/router/index.ts)、[内嵌映射](../src/views/LibraryMode.vue#L1069)和原生模块声明，并与上轮清单逐项比对。[完整清单](evidence/source-and-draft-review-2026-12-27/coverage.json)中 observed 仅指该格式参与了哪些样本，空数组表示没有本轮动态证据。包含 43 类格式、92 个扩展名、28 个命名路由、55 个命令模块、37 个服务模块、39 个格式实现模块。模块计数含测试及条件编译。注册表引用 20 个路由，其中 19 个有内嵌映射，Markdown 直接走主区。OdtReader 有独立路由和内嵌声明，但当前注册表没有指向它的格式，须先追溯旧链接和入口，不能算成已支持 ODT 或直接删除。

**共用四项判断**　当前是哪一个窗口和标签，界面读到哪一版草稿，磁盘或来源是否变化，本次操作允许写到哪里。判断结果由原生层和编辑器分别提供。对查看、追加草稿、保存原件、另存副本、写附属文件分别校验。预览类只消费状态，不能因此获得保存能力。声明的库内保存方式为 29 类覆盖、3 类受限覆盖、4 类副本、7 类无保存。库外另有 29 类编辑、8 类预览、6 类导入。不同口径不可互推。

| 互斥格式组 | 数量 | 复用点和待验内容 |
| --- | ---: | --- |
| Markdown | 1 | 修复草稿归属，测两种后缀、三种模式、隐藏编辑器、分栏、独立窗口、撤销重做 |
| 普通文本、代码、日志和结构化文本 | 22 | 保留各自编码、诊断、只读边界与保存策略。TXT、JSON 仅实测了冲突。大文件预览不能走普通保存 |
| 环境变量 | 1 | 继续遮罩，不进索引、截图和诊断正文，不因复用历史或草稿而外泄 |
| CSV、TSV | 1 | 保留分隔符、引号、换行和编码。CSV 已复现冲突交互差异，需测 TSV 和撤销 |
| Canvas、Draw.io、Diagram、OPML | 4 | 保留[画布签名](../src-tauri/src/commands/canvas.rs#L68)、[图形](../src-tauri/src/commands/diagram.rs#L40)与[思维导图](../src-tauri/src/commands/mindmap.rs#L111)各自语义。视口和选择变化不写入正文 |
| PDF | 1 | 原件、批注、OCR、摘录分开核对。复制、脱敏、水印、表单等仍走原预览和副本限制 |
| DOCX、PPTX、工作簿 | 3 | [文稿](../src-tauri/src/commands/docx.rs#L1183)、[幻灯片](../src-tauri/src/commands/pptx.rs#L1250)有输出摘要与复读，[工作簿](../src-tauri/src/commands/workbook.rs#L222)有源内容校验。补打开后外部修订、预览后再改、失败回退，不放宽保真限制 |
| 图片、ODS、ODP | 3 | [图片](../src-tauri/src/commands/media.rs#L456)和 [ODF](../src-tauri/src/commands/odf_content.rs#L155)继续写副本，原件、预览、目标分别检查 |
| 视频、旧 Office、WPS 三类格式 | 7 | 维持查看、导入或外部交接。外部应用返回后原路径须核对，不开放通用写入 |

### 工作流和平台

| 系统 | 可保留 | 需要补齐的兼容验证 |
| --- | --- | --- |
| 工作台、文件树、标签、命令和临时窗口 | 主区打开、侧边参考、独立授权 | 同名文件、换库、失焦、目标已关闭或改名，迟到结果不可改错页。参考区不夺草稿 |
| 文稿、表格、图形和专用编辑 | 原编辑器持有输入和撤销 | 用版本核对跨页插入、AI 应用、历史恢复和分栏回写。只允许一次成功回执 |
| 图谱、索引、标签、集合 | 搜索预算和图谱定位 | [PDF 索引](../src-tauri/src/services/pdf_index.rs#L151)解析批注后未绑定原文摘要。过期批注可查，但以“旧版批注”标识，不能算当前正文或当前有效引用 |
| 参考、关系、附件与批量修复 | 保留源、目标、范围分离 | 摘录插入、回链、更新已有阅读笔记、旧地址复用都验证同一来源版本。修复前预览 |
| 快速记录、模板、收集箱 | 用户首次选位置，直接创建 | 重名独占创建、换库取消、重试不重复。保持[新建不覆盖](../src-tauri/src/services/reliable_write.rs#L16)，验证不支持硬链接的介质失败时能保留输入 |
| 移动、撤销、归档、批量改名、跨库复制 | [移动](../src-tauri/src/services/file_move_transaction.rs#L247)携带批注及 OCR、保留其他字段 | [跨库复制](../src-tauri/src/commands/cross_library_copy.rs#L532)检查源文件名和大小。迁移时保留原证据，避免把旧批注重新标为有效 |
| 历史、草稿、工作会话 | 继续按窗口和输入版本去重 | 切页不能制造虚假历史。恢复为草稿、载入磁盘和保存原件分别验证，旧快照不能写回已前进的草稿 |
| 写作交付、项目包、内容备份和恢复 | [备份](../src-tauri/src/services/content_backup.rs#L855)已核对名称、大小和秒级时间 | 统一关联验证规则，明确记录未核对或排除原因。包内保持旧版可读，恢复到新目录后验证回跳 |
| Git、外部应用和 AI | 继续由用户明确触发 | 切分支、外部修改、建议返回时复查所用版本。不能自动提交、联网或以旧结果覆盖 |
| 设置、诊断、退出、更新和发行 | 保留窗口保护和发行证据 | 诊断只含状态、计时和脱敏标识，更新不能吞掉未确认草稿。候选与正式版本分开验证 |

**Android 有可复用实现。** 单独核对 [Android 预览版标签](https://github.com/Longyuyeee/Long_Editor/tree/android-v0.1.0-beta.1)。[原生存储层](https://github.com/Longyuyeee/Long_Editor/blob/bee052ec15818a61b489851dde38efc2935a8ccf/src-tauri/plugins/mobile-storage/android/src/main/java/StoragePlugin.kt#L1307-L1332)在 20 MiB 范围内计算 PDF 内容摘要，同时核对批注文件版本，仅手机私有库可写。[手机界面](https://github.com/Longyuyeee/Long_Editor/blob/bee052ec15818a61b489851dde38efc2935a8ccf/src/mobile/MobilePdfAnnotations.vue#L168)重开还检查大小、指纹和页数。桌面可以借用双重核对。旧批注跨次打开仍可能缺少原始内容证明。桌面支持更大文件，需独立实现流式核对。Android 的目录授权不能换成桌面路径权限。手机真机双向往返、macOS、Linux、网络盘均待测，不能宣称全平台已兼容。

## 四、开发设计与验证顺序

### 先把来源判定做对，同时控制空闲占用

| 方案 | 取舍 |
| --- | --- |
| 只靠大小、时间、PDF 第一或第二标识、文件监听 | 便宜，适合作为需要复查的信号。已有反例或来源保证不足，不能用来批准写入或建立引用 |
| 打开每一页、输入每个字或定时遍历时全量计算摘要 | 会读大量无关数据。与渐进阅读、最小化和托盘低占用目标冲突 |
| 复用已读字节，原生层在需要建立或确认关联时核对，编辑期间由同一个任务负责同一份输入 | 推荐。区分“已核对、旧版、尚未核对、核对失败”。只允许已核对的同版内容产生当前引用，不确定时保护用户输入 |

本机用[现有 verify_pdf_reference](../src-tauri/src/commands/pdf_reading.rs#L54)走主窗原生调用，生成单页 PDF 加等长注释行并调整交叉引用。每个尺寸预热一次，串行实测五次并检查摘要返回。[原始毫秒数](evidence/source-and-draft-review-2026-12-27/timing.json)的中位数分别为 4 MiB 级 65.9 ms、64 MiB 级 924.1 ms、256 MiB 级 3,681.4 ms。包含 IPC、文件读取和校验，调试构建、热缓存、单机结果，不能当作正式版耗时、CPU 百分比或 2 GiB 的预测。当前整理还会前后各核对一次。不要在普通输入回调中附加全量读取。

1. [小文件打开](../src-tauri/src/commands/pdf.rs#L113)已读全量字节，优先对同一批字节计算来源摘要。大于 4 MiB 时保留分段阅读、首段 256 KiB 和 2 GiB 上限。首次需要批注或核对旧批注时，使用可取消的后台流式任务与同一打开代次绑定。核对前后检查文件句柄和当前路径，来源在计算中变化、无法证明与已展示页面一致时提示重新读取。不能把后来计算的摘要直接认作用户看到的版本。
2. 用户输入时仅更新独立草稿，按现有保存节奏合并写入。对同一打开代次合并进行中的重复检查，区分来源摘要和批注记录版本。在将批注标记为已保存、生成或应用摘录、更新旧笔记之前重验两者。任务完成若输入又前进，保留新输入。不能仅靠路径和时间复用上次结果。大文件核对慢时明确显示“正在核对，评论仍在草稿中”，保证关闭或恢复时可找回。
3. 用兼容字段记录来源内容摘要和算法，保留路径、原指纹及现有链接。旧版无摘要不能在打开时自动补为可信。保留其可读性，允许找回原 PDF 或主动对照后迁移，原记录留存。用旧桌面、手机、跨库复制重写文件后检查新字段，若旧序列化器丢字段，重新处于未核对状态。无法无损往返时停止写入并保留副本。
4. [OCR](../src-tauri/src/commands/pdf.rs#L2908)没有传入相同的两项预期版本，[PDF 索引缓存](../src-tauri/src/services/pdf_index.rs#L65)主要依赖元数据。二者先做同条件对照，再按结果接入，不把潜在风险写成已复现故障。改名、恢复、切库、外部替换和真实唤醒作废受影响的任务，空闲不新开定时轮询。正式包同机复测冷启动、快速连续输入、滚动、取消、磁盘读取量、内存、可见/最小化/托盘 CPU。保留[原性能测量口径](V1_4_3_Save_Safety_and_Validation_2026-12-27.md#覆盖升级后的长文与草稿)。

### 分步开发与发布判断

| 顺序 | 要交付的内容 | 审计通过条件 |
| --- | --- | --- |
| 1 | 先固化两条失败路径及成功对照，核对当前候选安装包 | 主窗文件树真实切页。分别断言草稿、编辑器、成功提示、手动保存前后磁盘、重启及回链。记录失败结果，不能用“出现过一次”替代稳定结果 |
| 2 | 先补 PDF 来源、批注版本和旧记录读取 | 测同名不同内容、同时间同长度、增量保存、换第一标识、同内容只改时间、预览期间再改批注。旧批注可读，不能自动变成新证据。对照版正常可写 |
| 3 | 修复草稿追加和旧视图回写 | .md 和 .markdown，目标为上一份或另一份，干净或未保存，所见、IR、源码。插入恰好一次，原文保留，撤销重做可用。未按保存磁盘不变，保存后重开和来源回跳一致。覆盖组合输入、连续插入、快速切页与取消 |
| 4 | 补齐搜索、参考、OCR、图谱、移动、复制、备份和手机往返 | 新旧版本明确区分。校验失效只影响该来源。原件不被代存，过期批注不丢失，旧版本和联动失败可恢复。涉及界面先评审示意、再查看实页 |
| 5 | 检查性能和重新验收 | 每步审计、按范围提交推送。构建新包，按新产品提交和摘要重做 EXE/MSI 同包安装与升级、回退、恢复及全部原有检查。增加两条新路径。不能用旧验收包给新代码作证 |

Node 22 下，四个 PDF 相关脚本共 16 项通过、0 跳过。主线开发审计 726 项通过、0 跳过。两组范围有重叠，不相加。[工具函数测试](../scripts/test-pdf-reading-note.mjs#L21)覆盖追加动作本身。[历史安装流程](../scripts/lib/installed-v1-1-13-workflow.mjs#L38)包含另一种导航与编辑模式。它们通过时仍可复现本轮缺陷。后续应保留原断言并增加实际文件树切页和手动保存后复读，不修改已有判定标准。

```powershell
node --test scripts/test-pdf-reading-continuity.mjs scripts/test-pdf-reading-note.mjs scripts/test-v1129-installed-release.mjs scripts/test-v1113-installed-release.mjs
node scripts/check-current-development-audit.mjs
```

[上一轮 6 组安装验证](https://github.com/Longyuyeee/Long_Editor/actions/runs/52106942461)及[同包复核](https://github.com/Longyuyeee/Long_Editor/actions/runs/52106945975)仍是原范围证据。真实 Windows S4 休眠恢复尚待可中断环境。生产更新器的 1.4.2 → 1.4.3 仍须依赖正式 latest，[观察脚本](../scripts/lib/community-release-observation.mjs#L19)拒绝给未发布候选记通过。保留两项未决状态，不提前发布，不自行变更前后顺序。

### 换机复核

使用全新的测试库，不要覆盖真实资料。为重现来源错配，将 before.pdf 单独复制为“预算.pdf”，将 annotations.json 的副本命名为“预算.pdf.annotations.json”。先看原版，再切到其他标签并用 after.pdf 替换测试库里的“预算.pdf”。从文件树重开，查看评论、搜索、整理预览。核对已保存结果时，note.md.txt 是原始测试笔记的字节副本，链接只应与它对应的原始批注一起检查。另测问题 A 时用正常界面新建评论，不必使用旧批注文件。请保留原测试证据。

```powershell
$e = 'docs/evidence/source-and-draft-review-2026-12-27'
Get-FileHash -Algorithm SHA256 -LiteralPath @("$e/before.pdf", "$e/after.pdf", "$e/note.md.txt")
Get-Content -Encoding utf8 -LiteralPath "$e/note.md.txt" | Select-String 'sha256=|480'
```

观测记录的 checks 保存实际结果，包括失败行为。errors 仅表示页面脚本异常。commands 仅观察部分原生写入请求。referencesNewBytes 和 referencesOldBytes 在两版相同的对照里会同时为真。可用 two28incremental 的 originalDigest、newDigest、saved.diskSha256 与上述三个文件比对。样本与截图全部来自生成资料。
