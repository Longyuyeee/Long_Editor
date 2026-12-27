# Long编辑第四轮设计评审 · 关掉软件、换电脑之后还能找回什么

2026-12-27 · [产品代码 31c75dad1](https://github.com/Longyuyeee/Long_Editor/commit/31c75dad11e6236f9969901be6f332a1362939f6) · 公开与运行时版本 1.4.2 · 开发目标 1.4.3

**建议正式启动历史、草稿与备份范围的专项修复。当前不能封板。** 核心问题是用户做出“保存、放弃、只带走这个目录”的选择时，界面承诺、磁盘文件、历史快照和备份清单给出的答案有时不同。保留现有原件写入、预检、恢复到新目录、改名联动和独立副本能力。本轮只改文档并留存实测结果。

沿用[内容备份初始需求](V1_1_12_Content_Backup_Development_2026-10-18.md)和[恢复接续计划](V1_1_32_Workspace_Restore_Continuity_Plan_2026-10-21.md)。[交付说明](V1_1_32_Workspace_Restore_Continuity_Development_2026-10-21.md)允许工作现场记录搜索、参考和缺失文件，方便重新定位。这个目标值得保留。但当用户主动缩小备份范围时，仍附带整个资料库的现场会让人误判。推荐把范围收窄到实际选中的文件，完整工作现场仍可单独导出。详见[新版使用指南](Content_Backup_User_Guide.md)。

## 一、实际看到的情况

[操作记录与 ZIP 核对结果](evidence/recovery-backup-2026-12-27/observations.json) · [重启后的界面](evidence/recovery-backup-2026-12-27/restart.png) · [子目录预检](evidence/recovery-backup-2026-12-27/scope.png) · [分类预检](evidence/recovery-backup-2026-12-27/categories.png)

| 用户场景 | 实际结果 | 产品判断 |
| --- | --- | --- |
| “我刚写了几句话，软件突然关了。” | 默认设置，输入后约 5 秒终止测试宿主。用同一资料库、配置及 WebView2 数据重新启动。原标签自动打开，正文回到磁盘版，编辑区和历史均未找到新句子 | 标签恢复不保证找回这段输入。这是明确的体验缺口。未检查其他取证途径，也没有模拟整机掉电 |
| “我写了一半，又补了第二句。” | 在隔离窗口把间隔调为 1 分钟。等第一句进入历史再写第二句，不手动保存。终止宿主并重启。原件仍是初始版本，历史面板能看到第一句，没有第二句 | 历史保护有时间窗口。不要把最近一次快照当成关闭前的完整内容 |
| “这段文字不要了，点放弃修改并关闭。” | 等过一次定时快照再点标签关闭。弹窗称关闭后无法恢复。确认后标签数为 0。重新打开，原件没有这段文字，历史里仍可看到。分别导出两份包，只有勾选历史的包能在恢复目录的历史中读到这段文字 | 不能承诺放弃后一定能找回，也不能承诺已彻底删除。保留既有历史，放弃的临时草稿不应在重启时自动弹回。选择携带历史时说明可能包含未手动保存的内容 |
| “只把交接文件夹的周报带走。” | 打开库根的安排.md，搜索“出差安排”，进入设置，只选交接子目录。预检列出交接/周报.md 一份。默认开启工作现场，ZIP 清单仍记录安排.md 及该搜索词。关闭工作现场再导出，相关字段消失 | 两个包中唯一的正文都是周报，目录外正文未进入包。文件名、搜索词也需要符合用户选择。预检应准确说明会附带哪些信息 |
| “改了文件名，又在旧位置新建一份。” | 在编辑页点文件名，把安排.md 改为工作日程.md，再用原名创建一份新文件。主标签跟随，两个历史版本跟随改名后的文件，原名新文件历史为空。导出含历史的包再恢复，归属仍正确 | 保留现有行为。仅覆盖应用内单文件改名，不能据此关闭目录移动后分栏、命名现场旧路径的问题 |
| “预检后我又修改了文件。” | 修改测试资料库中的文本再执行原导出计划，原生端要求重新预检，没有生成旧清单对应的 ZIP | 保留这项防护。不要为了减少确认而直接使用过期结果 |

### 一个目录、两份备份的差异

默认勾选工作现场的实验直接读回 ZIP。包内只有 `manifest.json` 和 15 字节的 `files/交接/周报.md`。清单中的活动文件和文件列表却是“安排.md”，搜索条件为“出差安排”。未进行搜索的对照组仍携带目录外文件名。关闭现场后，两组都只剩所选正文和一般包信息。

[现场捕获](../src/services/contentRestoreContinuity.ts#L12)从当前或已记住的库标签读取文件、视图、搜索和参考。[便携现场](../src/utils/portableWorkSession.ts#L108)支持写出这些字段。[预检](../src-tauri/src/commands/content_backup.rs#L179)将这份现场放进已选文件清单，再验证结构。当前没有要求所有现场路径必须属于本次文件清单。已有[旧包测试](../src-tauri/src/services/content_backup_tests.rs#L73)明确允许缺失文件。因此要区分旧包读取、新包导出、单独现场迁移三种用途。

另有两个容易忽略的细节。

- 包内还记录库目录名和未包含项的相对路径。[界面](../src/components/ContentBackupDialog.vue#L30)已说明完整排除清单在包内。关闭工作现场也不等于匿名包。即使正文不被打包，排除清单也可能暴露文件名。建议本机保留详细核对结果，新包默认仅携带分组数量与原因。
- [搜索](../src-tauri/src/services/search_scan.rs#L218)、[索引](../src-tauri/src/services/knowledge_index.rs#L194)和[现场定位](../src-tauri/src/commands/work_sessions.rs#L320)使用[敏感文件名规则](../src-tauri/src/formats/file_registry.rs#L227)。[内容备份](../src-tauri/src/services/content_backup.rs#L254)另列排除项。用内容均为 `{}` 加换行的合成文件验证，.env、.env.local、credentials.json 被排除，deploy-secrets.yaml、client_credentials.yml、secrets.json、secrets.yaml 进入包并恢复。普通对照 secretary-notes.md、credentialing.md 也可正常恢复。没有读取真实配置或凭据。建议以统一规则提示风险，不能把搜索排除等同于用户不想备份。对未预期进入包的配置，默认不随普通内容导出，预检明确列出缺项并保留用户自主备份途径。

## 二、43 类格式能否接入

把[共享格式表](../shared/file-formats.json)中 91 个扩展名分别生成小样本。点文件使用真实名称，其余使用“样本”加扩展名。每个样本分别通过原生默认类别、仅文档、仅附件三次预检，共 273 个分类观察值。[逐后缀结果](evidence/recovery-backup-2026-12-27/extensions.csv)可供后续回归。

| 实际归类 | 格式数 | 示例与结论 |
| --- | ---: | --- |
| 全部后缀归入文档 | 24 | Markdown、TXT、JSON、数据表、PDF、DOCX、XLSX、画布、OPML 等 |
| 全部后缀归入附件 | 10 | 位图和视频，以及 INI、properties、Go、JVM 源码、SVG 和三种 WPS 类型。这里的“附件”不代表没有专用打开入口 |
| 同一格式分在两类 | 6 | JavaScript、TypeScript、C 系、Shell、Web 源码、Draw.io。例如 .ts 与 .tsx、.drawio 与 .dio。用户取消附件时，文件可能随扩展名而漏选 |
| 样本被排除 | 3 | env、EditorConfig、gitignore 共 7 个以点开头的文件。保留隐藏项与敏感配置的明确边界，不要机械扩大范围 |

默认类别纳入 84 份，文档 39、附件 45。附件中 17 个扩展名为位图或视频，另有 28 个来自代码、配置、图形等。另做 14 文件交接目录往返，默认恢复 14 份，只选文档恢复 7 份。后者保留了 .drawio，未带走 .dio、.go、.ini、.svg、.vue、.wps、.png。恢复出的文件字节均符合预期。样本用于核对分类与传输，没有把后缀测试当成真实 Office、媒体的渲染验收。

**历史能否随文件迁移**　通过原生命令分别给 Markdown、TXT、JSON、JSONC、YAML、XML、TOML 建立一个带备注、已固定的测试快照。勾选历史导出后，七份原件均可恢复，只有 Markdown 和 TXT 在新路径下各有一条固定记录。[界面标注](../src/components/ContentBackupDialog.vue#L13)与[原生范围](../src-tauri/src/services/content_backup.rs#L321)一致。这是能力差异。先把原有两种格式的承诺做实，再决定是否支持其余五种，不能悄悄扩大备份内容。

**容量是否匹配**　注册表对日志、视频、PDF 的上限分别为 1,024、2,048、512 MiB。[内容备份](../src-tauri/src/services/content_backup.rs#L18)为单文件 128 MiB、总量 512 MiB、最多 10,000 条。用 128 MiB 加 1 字节的合成日志测试，混合目录预检被阻止，仅选小文件子目录通过。分目录只能解决部分总量问题，不能让单个超限文件进入包。建议先给出具体原因和处理办法，明确哪些文件未被保护。放宽限制前另测资源用量、取消、磁盘不足、分卷完整性与恢复。

## 三、旧版兼容要在设计阶段固定

用当前原生恢复流程读取匹配仓库路径 `docs/evidence/v*-candidate-lifecycle/installed-v1132-archive.zip` 的 61 个既有验收包，覆盖 1.1.32 至 1.3.9 间有样本的版本。全部通过预检及目标检查，分别恢复到新目录。每包 45 个文档、41 条现场文件记录，合计 2,745 份文档逐字节一致，有 225 个不同文件摘要。[样本版本、路径、ZIP 摘要与数量](evidence/recovery-backup-2026-12-27/legacy-restores.csv)可供复查。只统计一级候选验收目录，未把七份失败运行目录内的重复用途材料纳入样本。这批包使用同一类验收场景，不覆盖所有版本、历史、批注和附件组合，未逐一打开全部现场标签。

当前清单版本号为 1。[读取器](../src-tauri/src/services/content_backup.rs#L713)逐字比较排除说明，[分类校验](../src-tauri/src/services/content_backup.rs#L770)按当前函数重新判断旧条目类型。另做了三份合成对照包，均使用同样的重打包方法。

| 只改变一处 | 当前读取器的预检结果 |
| --- | --- |
| 保持清单原样 | 通过，99 个条目 |
| 将“未保存草稿”改成“未保存的草稿” | 拒绝，提示内容包隐私边界缺失或不支持 |
| 将一个 .dio 条目从附件调到文档 | 拒绝，提示文档路径、类型或选择范围不一致 |

**改进建议**　这组实验验证的是协议耦合，当前拒绝不符合约定的清单符合预期。后续不能为通过测试直接移除校验。

1. 冻结第一版清单的历史语义与读取规则。源文件筛选和旧包识别分别实现，不能把收紧新导出的排除规则直接套在旧包解析上。各版本始终验证路径、条目、数量、大小、摘要、源文件关系和目标目录。旧包中不再允许自动处理的项目应说明原因，避免静默恢复或静默漏掉。
2. 先在当前协议内处理现场筛选和提示。若需更改分类、排除清单或边界字段，增加显式协议版本，用稳定的类别和原因代码，文案留在界面。切换写出版本前先验证新读旧、旧读新提示和用户回退场景。旧客户端不能读取新包时需清楚标示，不宣称双向通用。
3. 新包预检要显示实际进入包中的文件、可携带的历史和现场信息。组件上限 200 项只影响抽样预览，入包核查必须基于全量清单。命名现场单独导出仍允许日后定位缺失文件。

## 四、开源设计及市售软件参考

2026-12-27 北京时间用 GitHub API 查询下列相关项目累计 Stars，另查 2026-11-29 至 2026-12-26 完整 28 个 UTC 日合并 PR 数，包括自动化 PR。[仓库查询样例](https://api.github.com/repos/laurent22/joplin) · [合并 PR 查询样例](https://github.com/laurent22/joplin/pulls?q=is%3Apr+is%3Amerged+merged%3A2026-11-29..2026-12-26)。这是按问题选取的横向样本，Stars 表示累计关注，PR 数受工作流影响，不能解释为增长榜、性能或质量排名。

| 项目 | Stars | 近 28 日合并 PR | 对本项目的具体启发 |
| --- | ---: | ---: | --- |
| [VS Code](https://github.com/microsoft/vscode) | 194,755 | 1,553 | [Hot Exit](https://code.visualstudio.com/docs/editing/codebasics#_hot-exit)会保护未保存修改。把打开哪些文件与临时正文分开，恢复草稿不自动覆盖原件 |
| [Neovim](https://github.com/neovim/neovim) | 104,594 | 223 | [交换文件恢复](https://neovim.io/doc/user/recover/)提示区分遗留现场和仍在使用的编辑实例。恢复前核对来源及磁盘状态 |
| [Playwright](https://github.com/microsoft/playwright) | 103,541 | 255 | [可控时钟](https://playwright.dev/docs/clock)覆盖快照前后和多窗口错峰。计时器逻辑可加速，原生退出和文件校验保留实测 |
| [Joplin](https://github.com/laurent22/joplin) | 57,839 | 115 | [旧版恢复为独立笔记](https://joplinapp.org/help/apps/note_history/)，当前内容保留。优先复用 Long编辑已有的恢复副本入口 |
| [restic](https://github.com/restic/restic) | 38,253 | 27 | [区分仓库结构检查和数据读取验证](https://restic.readthedocs.io/en/stable/045_working_with_repos.html)。预检、包内摘要、恢复结果和可打开分开记录 |
| [XState](https://github.com/statelyai/xstate) | 30,702 | 83 | [按状态生成路径](https://stately.ai/docs/graph)。用状态图找出失败重试、用户丢弃、进程中断、回执迟到等遗漏，无需整体替换 Vue 状态管理 |
| [Notepad++](https://github.com/notepad-plus-plus/notepad-plus-plus) | 30,268 | 1 | [会话列表和周期备份分开](https://github.com/notepad-plus-plus/npp-usermanual/blob/master/content/docs/preferences.md#backup)，只处理变更过的文件。适用于前几轮发现的空闲重复快照 |
| [Kopia](https://github.com/kopia/kopia) | 15,193 | 65 | [可抽样下载验证快照](https://kopia.io/docs/reference/command-line/common/snapshot-verify/)。长期样本库可分批巡检，不降低每个用户包现有的完整校验 |
| [BorgBackup](https://github.com/borgbackup/borg) | 14,153 | 23 | [试恢复](https://borgbackup.readthedocs.io/en/stable/usage/extract.html)与真正写入分开。保留当前新目录恢复、覆盖保护与再检查 |
| [fast-check](https://github.com/dubzzz/fast-check) | 5,495 | 194 | [模型测试](https://fast-check.dev/docs/guides/model-based-testing/)按用户命令生成操作序列。保留能回放的最小反例，并同步记录真实窗口证据 |

从用户体验看，[Word 的文档恢复](https://support.microsoft.com/en-gb/word/recover-your-word-files-and-documents)在异常退出后提供恢复项和时间线索，[macOS 的版本浏览](https://support.apple.com/en-ie/guide/mac-help/mh40710/mac)允许恢复副本，[Obsidian 文件恢复](https://obsidian.md/help/plugins/file-recovery)明确快照有范围和期限，需要独立备份。建议只在确有可恢复的新内容时提示，写清原件时间、可找回的时间和去向。正常启动不增加额外确认。正式调整界面前先提供示意，实施后核对实际页面。

## 五、系统接入与开发流程

承接[全系统矩阵](Design_and_Compatibility_Review_2026-12-27.md)、[历史与性能](History_Performance_and_Integration_Review_2026-12-27.md)、[多窗口评审](Multiwindow_Conflict_and_Recovery_Review_2026-12-27.md)。[标签存储](../src/store/app.ts#L586)有意仅写入元数据，[当前窗口草稿登记](../src/services/windowDrafts.ts)侧重运行期保护。两者不能直接充当可迁移的恢复正文。

| 系统 | 推荐接入方式 | 仍需单独验收 |
| --- | --- | --- |
| 库内与外部编辑、快速笔记、收集箱、模板 | 区分原件、每个编辑实例的可恢复草稿、历史版本。未命名草稿用创建实例识别。明确保存、放弃和被动中断的不同含义 | 新文件第一次保存、清空文本、输入法、多个窗口、磁盘满、失去授权、关闭中继续输入。临时草稿持久化先确定权限、期限、配额、清理和故障处理 |
| 标签、分栏、工作台、搜索、引用、集合、图谱 | 依照实际打包文件过滤接续位置。活动项不在范围时回到可用项。搜索词与参考查询只在明确选择相应上下文时迁移 | 改名、移动、文件复用、只选子目录、缺失目标重定位、旧包现场、取消与迟到回执。原有单独工作现场迁移保留 |
| 结构化文档、代码、配置、媒体、日志 | 共用格式登记与备份类别映射，区分隐藏项、敏感配置和普通文档。大文件有单独的限制提示 | 后缀别名、大小写、复合后缀、结构化历史、超过 128 MiB、分目录和未被选中项。敏感范围不自动扩大 |
| PDF、表格、工作簿、Office、图形和附件 | 只在源文件纳入时接续相关批注与旁文件。保留受限覆盖、专用副本、只读和外部程序依赖 | 真实文档重开，逐项检查公式、图形、页码、批注、图片与链接。包级字节通过不证明渲染和编辑正确 |
| 备份、恢复、更新、AI、Git、诊断、托盘和窗口 | 区分管理备份、资料内容包、工作现场、临时恢复。更新退出沿用草稿保护。外部修改须检查磁盘，诊断不采集正文和查询 | 停止与恢复、更新中断、正常退出、崩溃、后台写入、旧包兼容。AI 和 Git 不因共用文件身份自动获得其他授权 |
| 平台 | Windows 当前可先做专项修复。Android 可共用分类、文件集合和验收样本 | NSIS、MSI、WebView2、系统选择器、网络共享和 Android 授权 URI 需独立验收。未实测其他操作系统 |

### 交付顺序

1. **先建立反例测试。** 修复上轮历史归属脚本缺少测试上下文的问题，保留原断言。覆盖两窗交错、真实撤销、停止输入、草稿保护失败、用户主动放弃与重启。将本轮子目录加搜索的用例列为备份必测，不能仅凭条目数判定通过。
2. **优先保护原稿和范围。** 先解决上轮无修改重复提交和唯一历史条目被挤掉的问题。同时约束子目录工作现场、敏感文件筛选、历史和放弃提示。授权范围、控件选择、清单、实际 ZIP 和恢复结果逐层比较。单独审计、提交并推送每个可回退的改动。
3. **兼容读取先行。** 先锁定第一版读取回归，再为后缀类别、排除清单与历史范围选择迁移方案。保持旧包可安全恢复，失败时原库与草稿不变。自动化可采用 [GitHub Actions 测试矩阵](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/run-job-variations)分组覆盖入口、格式、时机与新旧清单，避免每次改动都串行重跑全部安装场景。
4. **单独评审异常恢复的成本。** 是否保留从未保存的正文、用户明确放弃后保留多久、如何处理敏感文档和空间不足，均须先定行为。首选只对发生变更且允许保护的编辑实例执行延迟写入，成功后确认对应修订。程序空闲时不反复读取全文。不可把每次输入都同步写回原件或默认加入可导出历史。
5. **发布前交叉验收。** 保留分栏迁移、.markdown 外部关联、七种格式历史、长文 CPU、休眠、托盘、升级和安装实测。发现旧窗口覆盖、已承诺保留的草稿消失、所选范围外信息意外出包或旧包无法安全恢复，停止封板并保留复现场景。

### 验证边界

- 本轮在 Windows 隔离桌面、临时资料库、独立 WebView2 数据下运行 Tauri 调试宿主和本地构建。重启实验结束本次测试宿主，复用同一测试目录，未点击正常关闭。没有让用户电脑断电。输入、关闭标签、改名、设置与子目录预检用实际页面。预检后用对应计划调用原生导出和恢复，跳过系统文件选择器。另有原生命令直测，默认类别实验省略工作现场，含现场的对照使用实际页面。未用真实工作资料。
- 新建 12 个完整内容包，共核对 178 个清单条目和包内摘要，逐字节比较 170 份恢复到文件目录的普通文件。计数按每包累计，含重复样本。8 个历史类条目另按场景检查历史首行或固定状态。旧包、容量、清单变体和三个类别预检单独计数。改名脚本首次选中输入框外层，改用真实 input 后复测，产品未更改。
- Node 22.22.0 用 `--experimental-strip-types --test` 运行 scripts 下 test- 前缀的 content-backup-ui-state、content-restore-continuity、work-sessions、work-session-transfer、portable-work-session、window-draft-snapshot、window-draft-lifecycle、library-recovery、work-session-context 九个 .mjs 脚本，51 项通过。已有本机 Rust 测试二进制单线程按模块筛选，内容备份 30、管理备份 5、现场 12、移动历史 16、移动日志 9、移动事务 22、格式登记 13，共 107 项通过，1,366 项未运行。未重新构建完整测试套件，未将上轮的 4 个失败计为通过。
- 当前备份组件、现场捕获与序列化、原生内容备份和共享格式表相对 v1.4.2 标签无源码差异。运行证据仍属于开发版。没有签发安装版验收结论。
