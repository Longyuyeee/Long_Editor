# LongEdit 开发设计、兼容性与开工评审

> [第二轮实窗复核与接入评审](History_Performance_and_Integration_Review_2026-12-27.md)补充了历史额度、默认间隔恢复失败和后台请求的实际证据。建议先处理恢复正确性，再深化性能。下文为第一轮判断。

2026-12-27 · Windows 主线 [31c75dad1](https://github.com/Longyuyeee/Long_Editor/commit/31c75dad11e6236f9969901be6f332a1362939f6) · 公开版和运行时基线 v1.4.2 · 开发目标 v1.4.3 · 研究记录，未改变发布状态

## 决策摘要

**可以正式开始有明确验收标准的修复和小范围验证。暂不建议全面改造编辑器、承诺所有格式通用分栏，或宣布封板。** 已有两处可以复现的不一致，长期 CPU 数据和安装版恢复验证也还缺失。

| 用户正在做什么 | 当前判断 | 首先应该做的事 |
| --- | --- | --- |
| 打开一份方案，去开会，回来继续写 | 开发版已消除几组空闲帧循环。短时间静置无法覆盖定时历史、睡眠和唤醒 | 延长取样，分清主程序、渲染进程与 GPU 进程，保留未保存草稿和窗口通信 |
| 左边写方案、右边核费用，移动文件夹后继续 | 标签和参考路径随移动更新，保存的分栏可能失效 | 先补失败用例，同步迁移两个分栏记录，再做真实重启验证 |
| 从资源管理器打开同事发来的 .markdown | Windows 关联声明与应用识别不一致 | 对齐别名、外部打开、分栏、索引与保存，保留 .md 为默认新建后缀 |
| 用同一条搜索结果写作、对照、交接 | 现有搜索、引用、工作会话各自可用，能保留的位置精度不同 | 先统一来源定位和失效反馈，避免每个入口各写一种跳转逻辑 |

判断依据以[版本策略](../shared/development-version-policy.json)、[需求文档](Product_Requirements_and_Development_Roadmap.md)、[基础能力路线](Foundation_Deepening_Roadmap_1_3_17_to_1_4_0_2026-12-15.md)和实际实现为准。旧路线中的阶段记录保留作历史。产品方向继续围绕用户已有的本地文件，减少操作、守住草稿、保留全部入口和专用编辑能力。快速记录时就能选保存位置，不增加必经的二次整理流程。

## 1. 有哪些成熟方案可以借鉴

以下为 2026-12-27 约 12:29–12:31（UTC+8）通过 GitHub 仓库 API 读取的 stargazers_count 快照。按用途分组、组内按星数降序。选样要求与本地编辑、多视图、关系可视化或现有 UI 技术相关。星数反映累计关注度，不能代表最近增速、性能、移植成本或全站名次。竞品依据公开源码和官方文档研究，未做相同机器上的竞品性能跑分。

### 编辑器与工作区

| 项目 | Stars | 借鉴点 | 在 LongEdit 的落点与取舍 |
| --- | ---: | --- | --- |
| [VS Code](https://github.com/microsoft/vscode) | 194,752 | [同一资源的文档模型可对应多个视图](https://code.visualstudio.com/api/extension-guides/custom-editors) | 一个文件只有一个权威编辑状态，各视图独立保留光标、滚动和缩放。先解决 Markdown 与工作簿分栏的路径和保存归属 |
| [Excalidraw](https://github.com/excalidraw/excalidraw) | 138,147 | [场景更新可以控制是否记录到撤销历史](https://docs.excalidraw.com/docs/%40excalidraw/excalidraw/api/props/excalidraw-api) | 图谱平移、缩放、选中与画布真正改动分开。试验标准是浏览十次后一次撤销仍能撤掉上次内容编辑 |
| [Zed](https://github.com/zed-industries/zed) | 97,680 | [增量处理文本与摘要](https://zed.dev/blog/zed-decoded-rope-sumtree) | 先用修订号跳过无变化的快照和校验。仅显示装饰参考 [CodeMirror 可见范围](https://codemirror.net/docs/ref/#view.EditorView.visibleRanges)，全文检索、导出和保存仍须完整 |
| [AFFiNE](https://github.com/toeverything/AFFiNE) | 83,352 | 同一工作内容在文档和画布中组织 | 画布卡片引用本地来源和定位，必要时明确标出静态快照。保留原始文件及现有离线工作流 |
| [Joplin](https://github.com/laurent22/joplin) | 57,839 | [发生冲突时保留可对照的版本](https://joplinapp.org/help/apps/conflict/) | 磁盘被外部改写时先保全草稿，再提供比较、另存和重新读取。二进制格式保留原件，不做无依据的合并 |
| [思源笔记](https://github.com/siyuan-note/siyuan) | 47,857 | 块级引用与反向链接 | 借鉴细粒度定位。优先使用既有段落、行号、行标识和工作表坐标，禁止为建图批量改写用户原文 |

### 界面与交互

| 项目 | Stars | 适合借鉴 | 本项目决定建议 |
| --- | ---: | --- | --- |
| [shadcn/ui](https://github.com/shadcn-ui/ui) | 131,712 | [组合可维护的小组件](https://ui.shadcn.com/docs) | 以已有菜单、弹窗、字段、状态条为单位收敛重复实现，保留各格式的操作和快捷键 |
| [Ant Design](https://github.com/ant-design/ant-design) | 100,785 | [全局主题和组件变量分层](https://ant.design/docs/react/customize-theme/) | 全局给出密度和语义色，编辑器保留排版、文件自定义样式和专用控件例外 |
| [Fluent UI](https://github.com/microsoft/fluentui) | 20,493 | [基础值与语义别名](https://fluent2.microsoft.design/design-tokens) | 文件选中、悬停、键盘焦点、冲突各用独立语义。用边线或图标区分状态，避免覆盖用户背景色 |
| [Radix Primitives](https://github.com/radix-ui/primitives) | 19,880 | [键盘导航、焦点和可访问名称](https://www.radix-ui.com/primitives/docs/overview/accessibility) | 右键菜单、下拉和提示只由一处管理当前焦点。Esc 先关顶层，焦点回到触发按钮，中文输入法组词不被命令截走 |
| [Naive UI](https://github.com/tusen-ai/naive-ui) | 18,653 | 现用 Vue 3 组件体系 | 保留并复用[现有组件入口](../src/services/naiveComponents.ts)和[样式入口](../src/styles/workspace-design.scss)。上述方案取设计原则，不引入第二套框架 |

### 市售软件中最有价值的细节

- [Obsidian 的固定标签](https://help.obsidian.md/tabs)允许在查资料时保留当前文档。LongEdit 已要求普通搜索结果进入主区。建议只给显式固定的参考区保留来源，换主文档时不抢走参考，不改变普通单击行为。
- [Word 的并排对照和同步滚动](https://support.microsoft.com/en-us/word/view-and-compare-documents-side-by-side)把两项操作分开。同一份文稿的源码和预览可测试锚点联动，方案与费用表默认分别滚动，避免滚动比例相同却显示无关内容。
- [Notion 的多视图筛选与排序](https://www.notion.com/help/views-filters-and-sorts)适合已有智能集合。收藏查询只保存条件、范围、排序与展示方式，用户改名或移动后重新求值。交接时另选是否需要冻结结果。
- [Typora 的专注与打字机模式](https://support.typora.io/Focus-and-Typewriter-Mode/)可独立切换。保持现有专注模式不改变正文占位，光标居中作为可选偏好，长表格、输入法和减少动效模式单测。

**优先顺序**　先修文件接续与 CPU 归因，再做来源定位、菜单焦点和可读性，最后评估同步滚动等可选功能。全量更换编辑器、引入协作数据库和给每种格式增加一套工具栏，本轮都缺少足够收益证据。

## 2. 全系统接入核对

核对范围为[路由](../src/router/index.ts)、[前端格式识别](../src/config/fileFormats.ts)、[资料库嵌入入口](../src/views/LibraryMode.vue)、[Rust 格式识别](../src-tauri/src/formats/file_registry.rs)、[外部窗口](../src-tauri/src/services/external_windows.rs)、[格式登记](../shared/file-formats.json)、[发布能力矩阵](../shared/release-capability-matrix.json)及下列服务。这里的“可接入”指可复用某项契约，不代表所有操作都通过了安装包实测。

### 2.1 全部登记格式

- 桌面端共 28 个命名路由。43 类登记格式对应 20 个格式路由，另有工作台、收集箱、临时模式、快速笔记、图谱、设置、能力页和受限 ODT 入口。
- 使用实际 TS 识别函数逐项输入 91 个后缀的大写样本，均匹配预期类别，包括复合后缀 .table.json。每类在发布矩阵中恰有一条记录。路由与嵌入映射做了静态比对，Markdown 单独走主编辑器。该检查覆盖登记表内的值，不能发现表外别名，也不能证明写回无损。
- 矩阵标记为已验证 30 类、有限制 7 类、外部依赖 6 类。能力分级为完整编辑 13、基础编辑 23、仅预览 1、外部打开 6。允许创建 28 类，允许索引 32 类。保存策略为覆盖 29、受限覆盖 3、副本 4、不可写 7。外部入口另分编辑 29、预览 8、导入 6。各维度独立，不能由“可编辑”推断可在任意入口覆盖源文件。

| 现有格式组 | 类数 | 可以共享 | 仍要单独处理和验证 |
| --- | ---: | --- | --- |
| Markdown | 1 | 主编辑、位置、草稿、历史和段落来源 | 资料库与临时打开分流，分栏镜像只保留一个写入者，后缀别名见下节 |
| 纯文本、env、INI、properties、EditorConfig、gitignore | 6 | 文本编辑、编码、换行、冲突检测 | env、EditorConfig、gitignore 不纳入索引。敏感值保护不能因新增统一检索而绕过 |
| JS、TS、Python、Rust、Go、JVM、C 系、Shell、SQL、Web 源码 | 10 | 文本视图、局部查找、保存 | 保留轻量功能边界，不把高亮当作可执行、可调试或完整语言服务 |
| JSON、JSONC、YAML、XML、SVG、TOML | 6 | [结构化会话](../src/composables/useStructuredSession.ts)、查找返回、变更预览 | 按各格式验证注释、层级、命名空间和 SVG 安全显示。JSON 规则变动要核对当前文档修订 |
| 日志 | 1 | 位置、可见性、操作命令 | 只在用户启用且查看时刷新。恢复后检查文件轮转与截断，不能打断编辑 |
| 数据表、工作簿 | 2 | 定位、来源引用、列宽和视图 | .table.json、CSV、TSV 归为数据表。XLSX 受限覆盖，检查公式、格式、多个工作表及大文件；分栏现有工作簿保护须保留 |
| PDF | 1 | 页码、批注定位、参考 | 批注旁文件、原 PDF 和导出副本分别管理，移动与恢复时验证签名和批注可读 |
| DOCX、PPTX | 2 | 工作区外壳、能力提示、位置 | 仅安全范围可覆盖。外部预览入口保留限制，含不支持对象时保护原件 |
| ODS、ODP | 2 | 预览、定位、导出反馈 | 副本保存，原始文件字节不变。[ODT](../shared/odt-read-contract.json)另有检查点，未获发布许可，不计入 43 类 |
| 旧 DOC、XLS、PPT 及 WPS 三类 | 6 | 外部打开或导入、依赖检查 | 验证用户未安装依赖、拒绝打开或转换失败时可返回；不伪装成内置可写 |
| Canvas、Draw.io、Diagram、OPML | 4 | 视口、缩放、选择、导航与动效调度 | 各自保留图形语义和序列化；按内容变更入撤销栈，平移和浏览单独记忆 |
| 位图、视频 | 2 | 媒体预览、位置、资源释放 | 图片保存副本，视频仅预览。区分主动播放与闲置，避免切换窗口后意外继续播放 |

### 2.2 共享业务系统

以下为接入评审和待验收场景，非全部已实现的功能清单。原生功能范围可从[命令目录](../src-tauri/src/commands/)和[服务目录](../src-tauri/src/services/)追溯。

| 系统 | 已有接口或边界 | 接入判断与必测场景 |
| --- | --- | --- |
| 工作台、资料库、文件树、最近、标签页、临时窗口 | [文件导航](../src/services/fileNavigation.ts)、[视图状态](../src/services/workspaceViewState.ts) | 统一资源身份，保留不同打开权限。同名跨库、仅大小写变化、长路径、UNC、切库后迟到回调都不能串文件 |
| 快速笔记、收集箱、模板、附件 | 目标资料库、保存目录和模板由用户选择 | 共用目标校验。目标失效保留输入，禁止静默改存别库。模板和附件失败可重试，记录不重复 |
| 搜索、索引、智能集合、标签、收藏 | [搜索返回](../src/composables/useSearchReturn.ts)、[智能集合](../src-tauri/src/services/smart_collection.rs) | 共用范围与定位，分别管理实时结果和固定选择。重建索引后回到同一条，跨库与敏感文件仍受原权限限制 |
| 参考、引用、文件关系、链接修复 | [参考区](../src/services/workspaceReference.ts)保存路径、标题、查询、页和批注标识；[引用](../src/utils/projectCitation.ts)支持段落、表格行列、工作表坐标、JSON 指针 | 可共享定位描述，不能假定所有格式支持引用值复核。来源变了要区分移动、内容变化、歧义与缺失。未保存值由[当前读取逻辑](../src/services/citationValues.ts)保护 |
| 工作会话、分栏、跨机导入 | [本机会话](../src/utils/workSessions.ts)、[分栏](../src/services/splitWorkspace.ts)、[可携带会话](../src/utils/portableWorkSession.ts)各有存储 | 局部适配。当前支持 Markdown 自身对照或 Markdown 搭配 XLSX。便携 v1 不带分栏布局。若要补充，采用可选、经校验的相对路径并保留旧包读取，禁止携带草稿和绝对私有目录 |
| 知识图谱、脑图、画布 | [图谱语义](../shared/graph-semantics.json)有 19 类对象和 12 类关系，和文件类别并非一一对应 | 共享对象导航和按需绘制，保留语义与布局。检查拖动不误开、搜索后视口稳定、孤立点较多、最短路径高亮和隐藏恢复 |
| 改名、移动、跨库复制、归档、回收、撤销 | [文件事务](../src-tauri/src/services/file_move_transaction.rs)、[移动日志](../src-tauri/src/services/file_move_journal.rs)、[阅读接续](../src/services/fileReadingContinuity.ts) | 事务成功后再同步位置。复制产生新目标，不能把原会话迁走。部分失败需能逐项核对，原有未保存保护继续生效 |
| 保存、历史、差异、草稿、多窗口、备份恢复 | [窗口草稿](../src/services/windowDrafts.ts)、[写入协调](../src-tauri/src/services/document_coordination.rs)、[可靠写入](../src-tauri/src/services/reliable_write.rs) | 协调只覆盖同进程参与者，外部改写还要校验磁盘版本。测试另一个窗口正在保存、磁盘不可写、取消关闭、恢复失败和二次恢复 |
| 项目打包、写作交付、内容备份 | [项目打包](../src/components/ProjectBundle.vue)、[内容备份](../src-tauri/src/services/content_backup.rs) | 区分预览中的草稿与磁盘交付内容。导出前复核版本，检查漏附件、重名、排除项及在新空目录中还原 |
| 命令、快捷键、设置、主题、显示、专注、辅助功能 | [上下文命令](../src/services/contextCommands.ts)在执行前重新核对当前对象 | 让菜单、工具栏、命令面板共用可用条件。切换文档后旧命令不可误写。验证全主题、键盘、输入法、窄屏、高缩放、减少动效和焦点回落 |
| AI、Git、外部应用、凭据、诊断 | [AI](../src-tauri/src/commands/ai.rs)、[Git](../src-tauri/src/commands/git.rs)、[诊断](../src-tauri/src/commands/diagnostics.rs)经独立原生命令处理 | 可共用任务状态和取消反馈，权限单独判断。离线、未配置或用户取消仍可本地写作。不因索引、恢复或诊断而自动外发正文、密钥或私有路径 |
| 窗口、托盘、升级、迁移、能力页 | [应用外壳](../src/App.vue)、[更新服务](../src/services/appUpdater.ts)、[原生资源管理](../src-tauri/src/services/window_resources.rs) | 保留多窗口草稿检查、升级校验与拒绝路径。最小化、托盘、唤醒和更新取消后能继续原任务。能力页与实际入口逐项交叉比对 |

### 2.3 操作系统边界

| 范围 | 可复用 | 需单独验证 |
| --- | --- | --- |
| Windows 10/11 x64 稳定版 | 已有 Tauri、WebView2、Vue 3 和 Rust 文件服务 | NSIS 与 MSI 分开验收，覆盖首次安装和升级、文件关联、托盘、缩放、输入法、可写性和应用内更新。不得用开发服务器结果替代 |
| [Android 预览版](https://github.com/Longyuyeee/Long_Editor/releases/tag/android-v0.1.0-beta.1) | Markdown、纯文本读写，结构化浏览和 PDF 批注。可共享格式定义、定位语义和样本 | 另查了该标签的[移动端入口](https://github.com/Longyuyeee/Long_Editor/blob/android-v0.1.0-beta.1/src/mobile/MobileApp.vue)与[存储插件](https://github.com/Longyuyeee/Long_Editor/blob/android-v0.1.0-beta.1/src-tauri/plugins/mobile-storage/android/src/main/java/StoragePlugin.kt)。Android 10+ ARM64、系统 WebView 111+。按[系统授予的目录 URI](https://developer.android.com/training/data-storage/shared/documents-files)处理撤权、重新授权、后台回收、提供方不支持改名等情况。本轮未跑手机 |
| macOS、Linux、iOS | 可先复用纯数据契约与测试样本 | [各平台 WebView 不同](https://v2.tauri.app/reference/webview-versions/)。没有对应安装、权限、文件名大小写、快捷键和回归证据，当前不承诺兼容 |

## 3. 两个能复现的接入问题

以下用真实前端模块、内存 localStorage 与模拟窗口事件验证。没有移动用户文件，也没有用此结果代替 Windows 双击或重启安装版验证。

### A. 移动目录后部分布局仍指向旧位置

1. 在 C:/资料 下用 [captureWorkSession](../src/utils/workSessions.ts) 创建“项目”，标签为 策划/方案.md 和 策划/费用.xlsx，活动文件和参考为前者。
2. 经 persistSplit 保存主文档和侧面工作簿，宽度 45，左右互换为真，滚动值 100。按[会话栏](../src/components/WorkSessionBar.vue)的保存方式把 readSplit 也写入命名会话。
3. 调用 continueFileReading，根目录为 C:/资料，旧目录为 C:/资料/策划，新目录为 C:/资料/归档，documents 为空数组。再读回 readWorkSessions 和 readSplit。
4. 实得警告数为 0，两个标签和参考都指向“归档”，但 session.split 和 longedit.split.v1 中的两条路径均还在“策划”。新标签中找不到旧分栏路径。恢复时要求两个文件均就绪，故有丢失对照布局的风险。此次观察没有证明正文丢失。

**修复范围**　移动成功后，复用同一映射更新当前分栏、持久分栏和命名会话的 primary 与 side；比较同库范围并防止旧异步事件将路径写回。映射冲突、文件移出当前库或元数据损坏时，只降级受影响的视图并报告原因。不得自动保存工作簿，也不能借布局迁移绕过移动保护。

**验收**　覆盖只改主文档名、只改右侧名、整目录移动、移动失败、撤销移动、同文档镜像、切库、已有未保存工作簿、旧会话读取和退出重开。检查文件数量、活动标签、参考路径、左右顺序、宽度、滚动与草稿。便携会话没有分栏字段属于单独的兼容设计，不与本次缺陷混为一谈。

### B. 系统文件关联与应用内部识别不一致

[Windows 打包配置](../src-tauri/tauri.conf.json)声明 md 和 markdown；共享格式表只登记 .md。实际输入“项目.MD”得到 markdown 且允许外部打开，“项目.markdown”未命中且外部打开检查为 false。Rust 的 by_path 也依赖登记表最长后缀。另一方面，[历史](../src-tauri/src/commands/history.rs)、[附件](../src-tauri/src/commands/attachments.rs)和[章节链接](../src-tauri/src/services/chapter_links.rs)已接受两者，[分栏读取](../src/services/splitWorkspace.ts)只接受 .md 主文件。

**建议**　将 .markdown 作为同一个 markdown 类型的别名，默认创建仍用 .md。先核对扫描、外部授权、图标、模板、引用修复、分栏、索引与备份的后缀判断。为系统声明的每个后缀增加反向检查，不能只从登记表向外验证。若某一入口确实不能支持，需明示限制并同步安装器声明。

**验收**　全新安装与升级后分别检查资源管理器打开、应用内打开、保存、历史、外部窗口和重启。加入中英文文件名、大小写混合、.md.bak、.table.json、敏感 .env.local 和未开放 .odt 的反例。禁止把任意未知文件按 Markdown 处理。

## 4. 建议的整体设计

最小改造顺序是让现有接口对齐，再根据重复程度抽取公共层。下图为建议的职责划分，虚线代表受限能力，不代表已全部接通。

~~~mermaid
flowchart TD
  A["文件树、搜索、图谱、外部打开"] --> B["识别资源、所属资料库、权限与打开意图"]
  B --> C["按格式和当前状态判断能力"]
  C --> D["可编辑文档、修订号、草稿、写入归属"]
  C --> E["只读预览、导入、外部应用"]
  D --> F["标签、主区、分栏、参考各自保留视图位置"]
  E --> F
  D --> G["显式保存、冲突检查、历史与写入回执"]
  F --> H["工作会话、来源定位、移动后恢复"]
  H -. "仅经许可的相对位置" .-> I["便携会话与交接"]
  J["宿主可见性、页面和视口状态"] --> F
~~~

1. **资源与意图分开。** Windows 本地文件用库范围与规范化身份，原路径用于显示和实际打开。Android 用授权 URI。入口明确要求主区打开、侧边参考、同文档镜像、独立编辑或外部预览。不能把路径字符串直接当作跨平台权限。可参考 [VS Code 虚拟工作区](https://code.visualstudio.com/api/extension-guides/virtual-workspaces)。
2. **能力由操作发生时的状态决定。** 由格式上限、入口权限、文件实际特征、未保存状态及外部依赖共同决定。按钮、菜单与快捷键使用同一结果，返回不可用原因。原生写入仍独立校验权限、版本和格式。优先在 Markdown、XLSX、PDF、旧 Office 各验证一条不同路径。
3. **每份内容有明确的写入者。** 先复用当前文档和专用编辑器，不要求各格式改用同一个数据模型。只有匹配文档、编辑实例和提交修订的保存回执才能清除相应未保存状态。其他视图只记录选择、页码、缩放等。会话元数据不能承担草稿备份职责。
4. **导航允许有精度差异。** 支持精确位置的先复用已有定位信息，无法唯一匹配时回到对应文件并解释“位置待确认”。跨库未获授权则停在来源提示。禁止猜到相似行后直接覆盖引用值。
5. **逐步拆分主页面。** [LibraryMode](../src/views/LibraryMode.vue)同时管理文件入口、编辑器、分栏、保存和恢复。先把分栏路径变换提取成可测的纯函数，再收敛保存归属和命令可用性。避免重写整个主页面导致快捷键、已有主题和文件特性一起回归。

### CPU 的已知结果与待验证原因

[现有开发版对照](Idle_Resource_Usage_2026-12-27.md)记录了 Markdown 静置 5.4 秒从 324 次帧回调变为 0 次，输入五个字的主线程任务时间由 4.201 秒降到 1.046 秒。但两轮长滚动进程树 CPU 时间为 2.719 秒和 2.688 秒，收益不明显。0 次页面帧回调也不代表整个软件 CPU 为零。目前不足以判断用户机器上偶发的高占用已消失。

**本次补测发现重复工作。** [前端默认值](../src/store/app.ts)和[原生默认配置](../src-tauri/src/commands/config.rs)都将历史快照间隔设为 3 分钟。在无头 Chromium 加载仓库自带的 Vditor 所见模式，使用[合成长文](../scripts/lib/markdown-performance-fixture.mjs)，不做任何输入。分别取出两个页面的实际 startShadowSaveTimer 函数，拦截定时注册和原生调用，每个函数连续手动触发 3 次，重新启动浏览器复测一轮。两轮均捕获到 180,000 毫秒的注册间隔。

| 入口 | 每轮请求数 | 单次正文 UTF-8 字节 | 第一轮三个回调耗时（毫秒） | 第二轮三个回调耗时（毫秒） |
| --- | ---: | ---: | --- | --- |
| 资料库 | 3 | 123,751 | 75.4、109.7、68.7 | 75.7、67.7、68.1 |
| 临时外部文档 | 3 | 123,751 | 62.7、61.8、64.5 | 66.8、64.9、62.3 |

每组三次正文完全相同，仍生成了三份发送给历史命令的全文参数。每轮每个入口累计 371,253 字节。[原生历史逻辑](../src-tauri/src/commands/history.rs)会比对最近一版，不能据此推断写入了三份副本。计时含测试端 UTF-8 计数，不含真实 IPC、磁盘或等待间隔。它证实了可以省掉的重复取值，尚不能解释持续高 CPU。第一步应验证在已有可靠修订号的情况下，后两次能否安全跳过；切文档、清空历史或写入失败后必须重新判断。

| 需要验证的假设 | 代码依据 | 实验与边界 |
| --- | --- | --- |
| 长文不动时，历史定时器仍处理全文 | [资料库](../src/views/LibraryMode.vue)与[外部文件](../src/views/TempMode.vue)达到历史间隔后会取全文，原生端再比较相邻历史 | 记录连续三个历史周期内取全文、跨进程传输字节与磁盘读取。若有峰值，只跳过已确认记录且未变的修订。保留首次记录、失败重试、撤销回原文和空文档策略。历史不自动写回原件 |
| 操作图谱后某些模式仍频繁请求绘制 | [GraphView](../src/components/GraphView.vue)有单独的焦点、页面隐藏和动画控制，现有常规空闲样本表现良好 | 单独测试最短路径、拖动中失焦、最小化、托盘及恢复。先测再决定是否复用[宿主可见性](../src/services/windowVisibility.ts)。失焦但可见的分屏仍须可读 |
| 用户感觉 CPU 高来自窗口外的工作 | 已有[可见时轮询](../src/composables/useVisiblePoll.ts)、[Markdown 动效](../src/composables/useAdaptiveMarkdownMotion.ts)、[画布采样](../src/views/CanvasView.vue)；索引、文件操作和原生任务另行执行 | 参考 [VS Code 性能定位流程](https://github.com/microsoft/vscode-wiki/blob/main/Performance-Issues.md)，先区分进程，再按任务记录耗时。只记录计数和时长，不采集文件名、查询、正文或密钥 |

[WebView2 性能指南](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/performance)说明挂起渲染器会暂停脚本。主窗口还负责草稿回执和快速记录，不能直接整体挂起。建议暂停不可见的绘制、动画和无效轮询，保留明确要求的保存、协调和恢复任务。播放、导出和用户主动索引分别衡量。

**拟采用的对照方法**　同机、相同资料库副本、相同 WebView2、相同发布构建设置，对比 v1.4.2 和候选构建。冷启动建索引与稳定后分开。前台静置、失焦可见、最小化、托盘各测至少 10 分钟且跨过三个实际配置的历史周期，每项独立三轮。保留每秒 CPU 时间增量、中位数、P95、峰值对应的任务、内存与恢复首次可编辑耗时。单核等效百分比按进程树累计 CPU 秒数增量除以墙钟秒数乘 100 计算，若要折算整机再除以逻辑处理器数。单独报告 GPU 使用率。

拟定通过条件为稳定静置无遗留装饰帧循环、隐藏后不继续刷新日志或全文校验、无变化文档不重复传输已确认历史、恢复时不重复监听、用户草稿和可撤销操作完整。持续 CPU、长滚动和恢复时延须与基线一起呈现，差异落在自然波动内就标为未证实。具体数值门槛待基线稳定后确定。

## 5. 开发与验证流程

### 本次已取得的证据

- 代码基线 [Windows Quality Gate #2007](https://github.com/Longyuyeee/Long_Editor/actions/runs/52056750569) 通过。[工作流](../.github/workflows/quality-gate.yml)执行 ci:patch-release 与 Rust 功能回归。现有 [package.json](../package.json) 有 647 个脚本，主检查串有 109 段以 && 分隔的命令。段数并不等于功能覆盖率。
- 在本机用 Node 22.22.0 补跑下列 34 个脚本，首次报告 **213 项，199 通过、14 失败**。保留该结论，以下隔离诊断不计入原始通过数，也没有修改仓库测试、产品实现或历史验收基线。
- 其中 [Markdown 保存测试](../scripts/test-main-text-save-lifecycle.mjs) 11 项失败。测试提取的 saveCurrentFile 已读取 activeEmbeddedEditor，测试上下文没有提供该状态。仅在临时副本补入普通 Markdown 场景的空状态后该组 13 项通过。正式修正还需覆盖专用编辑器处于活动状态时主保存逻辑不可重复写入。
- [引用链接编辑](../scripts/test-reference-link-editor.mjs) 1 项因未找到指定 msedge 通道失败。临时副本使用 Playwright Chromium 通过，仅验证替代浏览器，Edge 仍待复核。
- [图谱接续](../scripts/test-v1111-graph-continuity.mjs)和[性能](../scripts/test-v1111-graph-performance.mjs) 2 项首次连接 9021 被拒绝。独立启动 Vite、改用独立输出目录，首次冷启动接续页仍触发 18 秒超时，预热后两份原脚本均通过。8 项接续检查无页面错误，180 和 1,200 节点静置新增绘制均为 0，绘制 P95 分别为 3.2 和 5.5 毫秒。该测试使用浏览器模拟原生接口，结果不能推及安装版、冷启动或所有图谱模式。

<details>
<summary>补跑范围与复核说明</summary>

脚本名均按 scripts/test-名称.mjs 组合。使用 node --experimental-strip-types --test 加脚本路径执行。先准备指定浏览器和隔离的图谱服务，用 LONGEDIT_V1111_URL 指向服务地址，并令 LONGEDIT_V1111_CONTINUITY_OUTPUT 与 LONGEDIT_V1111_PERF_OUTPUT 指向独立临时目录。默认路径会写入历史证据目录，不能直接用它充当新结果。

~~~text
command-palette-shortcut  content-restore-continuity  file-reading-continuity
graph-hit-test  graph-labels  graph-refresh
graph-topology  local-image-continuity  main-text-load-lifecycle
main-text-save-lifecycle  pdf-reading-continuity  portable-work-session
reference-link-editor  structured-navigation-forward  structured-navigation-return
structured-position-state  structured-savepoints  table-save-lifecycle
text-save-lifecycle  v1111-graph-continuity  v1111-graph-performance
v1120-session  v1125-shortcut-lifecycle  v140-citations
window-close-lifecycle  window-draft-lifecycle  work-session-context
work-session-transfer  work-sessions  workspace-design
markdown-idle-performance  search-return  structured-search-history
structured-search-return
~~~

</details>

### 后续每一步采用相同的交付方式

参考 [VS Code 的迭代与收尾阶段](https://github.com/microsoft/vscode/wiki/Development-Process)，按风险划分开发和稳定期，不强行借用月度节奏。

1. **先记录用户任务和现状。** 每项保留一个真实操作故事、失败样本、受影响的入口、原有功能与明确的不改项。以版本合同为唯一当前版本来源，旧路线只引用当前入口，避免多个文档各自写“当前版本”。
2. **先复现，再修正。** 格式规则双向比对系统声明和登记表。路径或写入先做服务层失败测试，再验证实际窗口。改 UI 前先给出示意图，核对入口和快捷键，改后实看宽窄屏、不同主题、缩放、中文输入和键盘操作。使用隔离资料库，不接管用户的日常窗口。
3. **按风险安排检查。** 每次提交运行影响范围内的契约、单元和用户流程测试。主线保留现有完整门禁，增加受影响入口对应的浏览器或原生测试。测试启动器负责依赖、端口就绪、隔离目录和清理，分开记录环境失败、功能失败与冷启动超时。可用 [Playwright Trace](https://playwright.dev/docs/trace-viewer)保存脱敏样本的失败过程。不得删除失败断言、降低阈值或把替代环境计为正式验收。
4. **一次只交付一个可核对的变化。** 同步开发文档、失败与复测结果、代码差异和回退点，独立审计、提交、推送后核对 CI。旧会话、旧配置和历史格式必须可读取，发生问题可回退到旧入口。改动涉及用户数据时额外核对原件及草稿。
5. **封板单独判断。** 使用同一候选构建完成 Windows 干净安装、从公开版升级、应用内更新、长编辑、休眠唤醒、托盘、不同格式保存重开、卸载保留用户数据等检查。记录版本、提交、系统、WebView2 版本、构建方式和各安装包独立摘要。封板后才能按已验收产物更新 Release 和 README 末尾的变更说明。

## 6. 推荐推进顺序

仅 v1.4.3 是当前登记目标。以下后续批次为评审建议，未预占新版本号，未授权全量重构。

| 顺序 | 本次范围 | 何时可以继续 |
| --- | --- | --- |
| 1 · 当前性能收尾 | 先补齐测试环境，复核历史定时器、图谱和长滚动，核对长编辑、唤醒、托盘、更新。若发现历史或草稿受损，立即按发布阻断处理 | 真实安装版的资源曲线与文件正确性均有证据，失败已分类闭环。不得用本次短样本单独宣布完成 |
| 2 · 接续正确性 | 分两个独立改动解决分栏路径迁移和 .markdown 别名。若发现是本轮回归或影响原文件，提前纳入本轮修复 | 第 3 节正反例通过，重开、撤销和安装升级有记录 |
| 3 · 统一操作判断 | 用 Markdown、XLSX、PDF、旧 Office 验证编辑、受限覆盖、副本、外部依赖四种路径，补视频只读反例 | 各入口不会夸大能力或写错对象，再推广到其他格式。已有专用编辑器可独立回退 |
| 4 · 深化来源与界面 | 对齐搜索返回、参考、图谱和跨格式引用，再按用户验证结果完善主题、键盘和焦点 | 从搜索到引用再回原稿的位置正确，无多余步骤；完成已确认方案的实页复核 |
| 5 · 跨机与移动端 | 先验证便携会话相对路径和旧包兼容，再在 Android 单独验证授权、后台恢复和文件一致性 | Windows 与 Android 各自出具证据，按实际能力开放；其他平台另立评审 |

**最终判断**　现有架构足以支撑第一、二批工作。可以开始小范围正式开发，不需要等待一个抽象的“完美方案”。在接续问题、保存保护、长时间资源占用与目标平台验收有证据前，不作全系统无条件兼容或正式发版的承诺。
