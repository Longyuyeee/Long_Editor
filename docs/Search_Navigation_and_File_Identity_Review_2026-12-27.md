# Long编辑第五轮设计评审 · 从搜索结果到真正编辑的那一段

2026-12-27 · Windows 开发版 · [应用代码 31c75dad1](https://github.com/Longyuyeee/Long_Editor/commit/31c75dad11e6236f9969901be6f332a1362939f6) · 公开与运行时 1.4.2 · 开发目标 1.4.3

**建议现在正式启动有明确验收条件的修复。尚不能封板。** 最值得先做的是避免让用户看错文件、改错段落、找不回草稿。现有框架能承载这轮工作，暂时没有理由更换编辑器、索引引擎或引入新的常驻服务。本次只做研究、隔离实测和文档交接，未修改产品行为。

沿用[参考写作要求](V1_0_26_Reference_Writing_Loop_2026-10-10.md)和[工作区标签要求](Workspace_Tabs_and_Responsiveness_2026-12-17.md)。单击搜索结果在主区打开，显式点“在侧边参考”才预览。切换标签保持原顺序，常用操作不增加确认。下面对照现有承诺，另列建议扩展的能力。

## 一、两处可能让用户用错资料的操作

### 1. 搜出来的是一千，打开的却是八万

在独立资料库写一份未保存的出差安排。华东和华南文件夹各有一份“方案.md”，各有五处“报销上限”。先点华东的正文片段，再点编辑区文件名，把它改为“项目额度.md”。不修改搜索词，保留左边的结果。

| 紧接着做的事 | 实际结果 |
| --- | --- |
| 通过已打开的参考区刷新 | 标签、参考标题和参考路径跟到新名字，参考仍是华东预算。左侧仍列旧路径，[同屏可见](evidence/search-navigation-2026-12-27/renamed.png) |
| 保持旧路径空缺，点击旧结果 | 确认改名后约 6.55 秒仍能点。新开一个[读取失败的空标签](evidence/search-navigation-2026-12-27/missing.png)，再等 3.2 秒仍处于活动状态 |
| 在原路径另建一份没有该词的新文件 | 点旧结果先打开“第二个项目”，再[提示当前内容无匹配](evidence/search-navigation-2026-12-27/no-hit.png) |
| 在原路径另建一份也有该词的新文件 | [点击前](evidence/search-navigation-2026-12-27/old-result.png)显示华东首批为 1 千。[点击后](evidence/search-navigation-2026-12-27/wrong-file.png)主区为第二个项目的八万元，命中 1/1，采样时未见警告。两个独立资料库均复现 |
| 返回尚未保存的安排，点旧结果的“在侧边参考” | 草稿仍在，[右侧却展示第二个项目](evidence/search-navigation-2026-12-27/wrong-reference.png)。未执行摘录插入或保存 |
| 改搜“华东三批” | 得到新路径。原文件改名后字节相同，草稿没有被自动代存。现有证据指向可操作的旧卡片，不能据此认定磁盘损坏或索引永久失效 |

![左侧仍提示一千，主区打开同一旧路径下的新文件并选中八万元](evidence/search-navigation-2026-12-27/wrong-file.png)

**验收标准**　改名成功后旧结果立即失效。主区、参考、命令面板都不能拿旧卡片打开后来占用原路径的文件。原文件仍匹配时，新结果指向新位置。新文件也匹配时，必须以自己的新摘要出现。不存在时保留原稿和焦点，不创建失败标签。用户不需要重新输入关键词。

### 2. 搜到 DOCX 第三段，编辑面板却选中第一段

用[仓库 DOCX 样本](../src-tauri/tests/fixtures/legacy-doc/longedit-e2b-libreoffice-output.docx)搜索 preservation，点“段落 3”，直接点“页面编辑”。地址中的定位是 docx-block-3，但是页面蓝框、编辑目标下拉框和替换文本都指向第一段。[现场截图](evidence/search-navigation-2026-12-27/docx-selection.png)可同时看到三个位置。未输入或保存替换，磁盘副本与原样本逐字节相同。

[打开时默认选首个可编辑对象](../src/views/DocxReaderView.vue#L1558)，[搜索定位只负责滚动](../src/views/DocxReaderView.vue#L1507)。二者单独都能工作，连续操作容易改错。建议在目标唯一、可编辑且用户尚未手选其他段落时，打开面板自动对应命中段。只读、表格多单元格、复合对象或版本已变时标明命中位置，等用户明确选定再允许替换。已有编辑草稿不得被迟到的定位重置。验收要对照原件及导出副本中真正变化的段落。

## 二、同名、返回和分栏

- **保留已做好的部分。** 写到一半点“在侧边参考”，原标签仍带未保存标记。点正文片段才切入华东主区。点两次“下一处”到 3/5，再返回刚才的结果，焦点确实落回对应卡片。切回原稿后编辑内容还在。
- **同名标签需要能分辨。** 华东停在第三批，华南停在第二批。鼠标切回华东、方向键再到华南都恢复了可见选区。但[两个标签](evidence/search-navigation-2026-12-27/same-title.png)都显示“方案”，读屏名称和关闭按钮名称也相同。回到华东后，左侧仍选华南，正文的命中计数和上下一处消失。明确区分上次搜索结果和当前文件，保留有效的每标签查找状态。只在重名时先补扩展名，再补能区分的最短父目录。垂直、底部和窄窗布局同步验证，不靠悬停辨认。
- **同篇对照在改名后丢失。** 在活动标签右键“在右侧打开”，交换左右，按左方向键把宽度调到 45，再把安排.md 改成下周安排.md。[改名前](evidence/search-navigation-2026-12-27/split-before.png)左右都存在，[改名后](evidence/search-navigation-2026-12-27/split-after.png)对照消失，本地分栏项也被清除。文件改名成功且内容相同。与[第一轮目录移动后保存的旧路径](Design_and_Compatibility_Review_2026-12-27.md)分别留用例。活跃视图和已保存现场都要跟随。

[查看操作记录、选区、提示与磁盘核对](evidence/search-navigation-2026-12-27/observations.json)

## 三、43 类登记格式逐类核对

以[当前格式登记表](../shared/file-formats.json)为准。32 类允许索引的格式，每类至少一个内容样本，均从资料库实际搜索、点击命中按钮并核对活动标签路径。另测 CSV、TSV 和 OPML 文档标题。11 类不索引格式做排除对照。详见[逐类样本、搜索词、路由参数、调用位置](evidence/search-navigation-2026-12-27/coverage.json)。

| 格式与数量 | 本轮观察 | 下一步与限制 |
| --- | --- | --- |
| Markdown、TXT 共 2 类 | 都显示 1/1 并选中测试词。TXT 跳到[第 186 行](evidence/search-navigation-2026-12-27/txt-186.png) | 保持原文与渲染视图的区别。大文件只承诺已加载范围。修改后重新校验命中 |
| INI、properties 和十类源码，共 12 类 | 同样经过 TextEditor，当前点击正文片段仅传路径。与 TXT 字节相同的 [JS 仍停在第 1 行](evidence/search-navigation-2026-12-27/js-186.png) | 最适合先复用[已有文本定位](../src/views/TextEditorView.vue#L631)。覆盖中英文、组合字符、换行、只读、编码和分段加载 |
| JSON、JSONC、YAML、XML、SVG、TOML 共 6 类 | 正文结果能打开文件，未携带搜索词或结构位置 | 接入各自已有的源码查找和返回。优先源码选区，无法定位时保持原视图。保留注释和 SVG 安全预览 |
| 日志、Draw.io、Mermaid 共 3 类 | 本次结果只传路径 | 日志轮转、截断后重新核对。图形源码词不一定对应可见图元，不能猜节点 |
| 数据表、工作簿共 2 类 | 内部表命中 task-row-1 并选中。CSV、TSV 只开文件。XLSX 定位到 Summary 表 | 不将工作表定位描述为单元格定位。行重排按稳定行标识处理，外部表先确认版本和行内容 |
| PDF、DOCX、PPTX、ODS、ODP 共 5 类 | PDF [第 2 页](evidence/search-navigation-2026-12-27/pdf-page.png)，DOCX 第三段，PPTX 第一张，ODS [Notes 表 A1](evidence/search-navigation-2026-12-27/ods-cell.png)，ODP 第一张均有相应参数 | 分开验证路由、实际可见位置、编辑对象和保存能力。DOCX 见上文。保留只读及副本保存限制 |
| OPML、Canvas 共 2 类 | OPML 搜节点备注能传 [graph 节点](evidence/search-navigation-2026-12-27/opml-node.png)。搜同时出现在标题和节点的词，第一项为文档级结果。Canvas 文本样本显示 JSON 片段，只传路径 | 将文档命中和节点命中区分开。有可靠节点 ID 才定位，折叠节点按需展开。避免展示 JSON 引号和属性名干扰判断 |
| env、EditorConfig、gitignore 共 3 类 | 相同内容词只搜到对照 Markdown | 延续不索引边界，不将敏感值复制到搜索、历史或诊断报告 |
| 图片、视频、旧 Office 三类、WPS 三类，共 8 类 | 用相同文件名词只搜到 Markdown 对照。视频用了空 WebM 占位 | 只核对本次搜索排除行为，不代表媒体解码、转换、外部软件和写回通过 |

**范围说明**　32 类均可从样本结果打开。32 类主样本中，10 类携带查找词或对象位置，22 类只传文件位置。参数到达不保证选中正确编辑对象。侧边参考按钮仅在 Markdown、纯文本、PDF 样本出现，与[现有原生预览范围](../src-tauri/src/commands/index.rs#L375)一致。不是所有格式都应开放侧边预览、分栏编辑或覆盖原件。以上覆盖每类一个代表入口，未逐一实测 91 个后缀和所有视图组合。

## 四、开源项目与成熟产品怎么选

按相关性选取编辑器、检索、工作区、查询与路由项目。表内按累计 GitHub 星数排序，另计 2026-11-29 至 12-26 两端均含的 28 个自然日内合并的 PR，含自动化提交。数据来自 2026-12-27 的 [GitHub API 快照与查询条件](evidence/search-navigation-2026-12-27/repositories.json)。这是相关样本，不能据此推断全站排名、活跃用户、质量或性能。底层库与整套产品的合并节奏也不同。

| 仓库 | Stars | 合并 PR | 原有设计与取舍 |
| --- | ---: | ---: | --- |
| [VS Code](https://github.com/microsoft/vscode) | 194,756 | 1,553 | [预览标签可复用](https://code.visualstudio.com/docs/editing/userinterface)。借鉴预览与固定打开的区分，保留 Long编辑明确的主区打开和右侧参考，绝不复用未保存标签 |
| [Neovim](https://github.com/neovim/neovim) | 104,594 | 223 | [跳转列表](https://neovim.io/doc/user/motion/)记录位置。只在有效跳转后保留前一位置，失败不挤掉可用记录 |
| [Zed](https://github.com/zed-industries/zed) | 97,680 | 302 | [窗格前进与后退命令](https://zed.dev/docs/all-actions)。回到原稿、返回列表、切换对照分别处理，参考滚动不污染正文位置 |
| [fzf](https://github.com/junegunn/fzf) | 85,045 | 5 | [预览窗口按选择更新](https://github.com/junegunn/fzf/blob/master/ADVANCED.md)。预览请求允许取消，未激活参考时不提前解析所有候选文件 |
| [ripgrep](https://github.com/BurntSushi/ripgrep) | 71,285 | 1 | [结果区分行内容和子匹配的字节偏移](https://docs.rs/grep-printer/latest/grep_printer/struct.JSON.html)。精确定位要写明原文版本与坐标单位，UTF-8 字节不能直接当作 JS 字符位置 |
| [Joplin](https://github.com/laurent22/joplin) | 57,839 | 115 | [笔记链接按 ID 打开](https://joplinapp.org/help/apps/external_links/)。借鉴身份与显示名分离，普通文件继续支持相对路径。不为此给全部原件加隐藏字段 |
| [TanStack Query](https://github.com/TanStack/query) | 50,886 | 85 | [按查询键作废结果](https://tanstack.com/query/latest/docs/framework/vue/guides/query-invalidation)。将现有请求序号覆盖到改名、移动和删除，避免全库频繁重扫 |
| [Telescope](https://github.com/nvim-telescope/telescope.nvim) | 20,005 | 9 | [选择、预览和分屏命令分离](https://github.com/nvim-telescope/telescope.nvim)。将主区、参考、同篇对照作为不同意图，同享目标检查 |
| [TanStack Virtual](https://github.com/TanStack/virtual) | 7,273 | 70 | [列表项使用稳定标识](https://tanstack.com/virtual/latest/docs/api/virtualizer)。刷新分页和排序后按匹配对象找回焦点，禁止按列表序号直接恢复 |
| [Vue Router](https://github.com/vuejs/router) | 4,726 | 72 | [区分取消、中止和重复导航](https://router.vuejs.org/guide/advanced/navigation-failures)。已有依赖可直接用。路由成功后还要等编辑器加载和校验 |

另有两项适合直接落到产品上。[IntelliJ IDEA 的同名标签选项](https://www.jetbrains.com/help/idea/settings-editor-tabs.html)只在名称重复时附带父目录，[最近位置](https://www.jetbrains.com/help/idea/recent-files-and-changes.html)还区分编辑过的位置。可保留当前紧凑布局，把信息加在重名项和返回操作上，键盘遵循[横排与竖排标签规范](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/)。[Obsidian 的分组标签](https://obsidian.md/help/tabs)和[改名更新内部链接](https://obsidian.md/help/Linking%20notes%20and%20files/Internal%20links)说明布局与链接可以分别维护。先同步应用拥有的状态，正文引用仍遵循既有预览、授权和撤销规则，不擅自改写资料。

## 五、接入现有系统的做法

[文件导航](../src/services/fileNavigation.ts)已经统一了很多入口。按 src 中 Vue 和 TS 文件内直接调用 openManagedFile 或 openManagedObject 的行统计，共 16 个文件、49 行。另有直接跳路由、点击文件树和只读参考等入口，不能用这 49 行代表全部操作。优先扩展现有服务，沿用各格式自己的加载与写入逻辑。

| 涉及系统 | 现有实现或风险 | 接入与回归要求 |
| --- | --- | --- |
| 搜索、标签筛选、智能集合、索引、命令面板 | [搜索请求已有序号和库判断](../src/views/LibraryMode.vue#L5527)，[返回逻辑会迁移选择信息](../src/composables/useSearchReturn.ts#L107)。[改名刷新](../src/views/LibraryMode.vue#L4302)更新已开参考和文件树，当前实测仍能点旧卡片 | 改名成功同步作废受影响结果及进行中的请求，再按原筛选、排序和已加载页数重查。集合保留集合来源，不直接调用会清空集合 ID 的普通搜索。待查时只停用失效项，避免全页闪烁 |
| 主区、文件树、工作台待办、最近、收藏、收集箱、快捷打开、标签与外部窗口 | [当前结果点击先记返回位置](../src/views/LibraryMode.vue#L2622)。[快速笔记](../src/App.vue#L599)已有读前后验证资料库与请求期限的示例 | 统一校验资料库、目标、打开意图和请求序号。读取失败或切库保留原活动页。临时文件仍受外部授权限制。快速笔记保存成功但跳转失败，应保留文件并准确反馈 |
| 参考、摘录、关系、引用、图谱、脑图与画布 | [参考按钮单独设置来源](../src/views/LibraryMode.vue#L1446)。用旧卡片再次预览和刷新已打开的参考走不同路径 | 两条路径同验来源版本，摘录前再次检查来源和插入目标。对象可用才定位，不把图谱节点、文件标题和正文匹配混作同一种结果。引用修复仍可取消、撤销 |
| 工作区、分栏、会话、移动、回收与撤销 | [标签先换路径](../src/views/LibraryMode.vue#L4278)，[观察器发现旧副栏路径不在标签内时合并](../src/views/LibraryMode.vue#L4911)。[分栏存储](../src/services/splitWorkspace.ts)与[阅读位置迁移](../src/services/fileReadingContinuity.ts)分离 | 在标签观察器清理前更新同库布局两端及会话，保留宽度、方向和滚动。移动失败不迁移，撤销使用反向映射，跨库复制获得独立身份。保留同篇和 MD＋XLSX 现有限制，禁止代存未保存工作簿 |
| 各编辑器、历史、冲突、另存、备份和恢复 | 打开成功、精确定位、选中编辑目标、实际保存是四个结果 | 每一层单独核对。原库和恢复副本即使同名也不能互接历史。保留[历史与多窗口审计](Multiwindow_Conflict_and_Recovery_Review_2026-12-27.md)和[备份范围与旧包读取](Recovery_Backup_and_Development_Review_2026-12-27.md)的要求 |
| 设置、模板、附件、项目打包、导出、诊断与更新 | 不是每个页面都需要文件搜索 | 仅在选择路径、打开产物、导出清单时复用目标校验。设置和主题不改变目标，诊断只记录类别和结果。授权范围、备份范围、更新及回退独立验收 |
| 平台与性能 | 本轮为 Windows 隔离开发窗口。已有[静置与托盘实测](Idle_Resource_Usage_2026-12-27.md) | 变更按现有文件事件合并，隐藏时记失效，恢复或用户打开前刷新。避免定时轮询、逐项全文读取和每次键入重算全库。Windows 安装和升级另测。Android 预览版只复用语义，另验目录 URI、撤权和后台回收。其余平台见[平台边界](Design_and_Compatibility_Review_2026-12-27.md)，未声明已兼容 |

### 打开一份资料时应发生什么

1. **结果产生时**记录所属资料库、查询版本、相对路径、可用的文件版本依据和匹配位置。区分主区打开、只读参考、分栏和返回。优先利用已有的原生文件变更通知、读取结果及版本信息。通常不持久化正文片段。
2. **路径变化时**以原生操作成功通知为准，递增相关查询版本，作废旧操作。已确认的应用内改名才迁移既有状态。外部替换、身份不明、路径回收再用时刷新并等待用户选新结果。仅路径存在、时间戳相同或关键词相同都不足以证明来源。
3. **点击后**使用现有授权读取并核对实际返回的文件，避免只在读取前做一次存在性检查。库、查询、请求、来源或目标编辑实例已变就放弃迟到结果。路径和版本都可靠但锚点失效时，可停在正确文件并说明未能精确定位。确认不了是哪份文件时保留原稿。
4. **加载完成后**按实际结果提交活动标签、焦点和返回位置。只读参考不改变正文编辑目标。重试只处理当前请求。对话框或图标的正式改动按原约定先给示意图，再在真实页面核对，优先利用已有状态和消息区域。

## 六、开发流程与开工顺序

**可以立刻进入第一批修复。** 当前设计足够明确，下一步应让反例进入回归测试。以下是建议实施顺序，未变更公开版本，也不把后续体验增强全部塞进同一补丁。

| 顺序 | 可独立审计与回退的改动 | 通过条件 |
| --- | --- | --- |
| 1 | 先修复[历史测试上下文](History_Performance_and_Integration_Review_2026-12-27.md)，将旧路径复用、第三段编辑、改名丢分栏加入独立用例 | 原断言保留。修前能稳定复现，修后检查行为。测不到环境、脚本异常和业务失败分别记录 |
| 2 | 保护现有数据。多窗口历史去重与冲突草稿、子目录备份范围分别提交 | 两窗交错、上限一版、撤销、失败与重启均能核对归属。排除范围外的文件名和搜索词，恢复旧包时不破坏原库 |
| 3 | 搜索失效、主区与参考共用打开校验，DOCX 目标单独修复 | 三种旧路径场景均不误开，急速切换和重查无焦点抢占。DOCX 选中、替换预览、实际保存和重开同指目标，已有草稿受保护 |
| 4 | 修复活跃分栏和已存会话，补 .markdown 系统关联一致性 | 改名、目录移动、失败、撤销、旧址复用、重启、切库、外部打开都核对。分栏不能让同一原件产生两个独立写入者 |
| 5 | 同名标签和查找返回，文本定位先接 12 类。其他格式逐组验证后扩展 | 不重排、不挤占正文。鼠标、键盘、窄窗、深浅色和辅助名称可确认目标。按每种格式的能力宣称定位精度 |
| 6 | 对每个准备发布的候选进行安装验收 | 同一候选的 NSIS、MSI、升级、托盘、休眠、长文、多窗口冲突场景和长期 CPU 复测。留存实际提交、包摘要、结果及失败现场，未验证项不计通过 |

### 持续集成的改进

[现有工作流](../.github/workflows/quality-gate.yml)跑前端补丁质量检查和 Rust 回归。[package.json](../package.json)已有导航、文件阅读接续和查找测试。按 ci:patch-release 显式 npm run 链检查，未见 test:template-transfer 中的 test-history-ownership.mjs 和独立的 test:reference-link-editor 脚本。不能从一次主线绿色推断这些专项或跨窗口场景已覆盖。

- 每个修复先补原场景，再跑纯函数与受影响页面，读回原件、目标和会话。对用户可见状态采用[Playwright 的可重试断言](https://playwright.dev/docs/best-practices)，异步检查等明确状态，给失败设上限，避免用固定等待充当通过条件。
- 合并前用小样本覆盖两份同名文件、旧路径复用、编辑选区、跨库取消。定期跑完整格式矩阵、跨窗口和大文件。Windows 原生行为需真实 Tauri 和 WebView2，参考 [Tauri 原生测试](https://v2.tauri.app/develop/tests/webdriver/)，继续隔离资料库和窗口。
- 发布前借鉴 [VS Code 冒烟测试与版本匹配](https://github.com/microsoft/vscode/blob/main/test/smoke/README.md)。安装包、测试脚本和基线对应同一版本。每步检查改动、回归与证据后独立推送。历史版本验收和本轮观察都不能抵扣新候选验收。
- 提议的性能检查单独记录初建索引、改名后首次点击、快速换词、滚动、静置、失焦、最小化及托盘。按同机同数据比较延迟分布、进程树 CPU 和磁盘读取次数，跨过多个历史快照周期。无变更时新增的搜索刷新应为零。此轮没有新的 CPU 对比结论。

### 本轮证据怎么复核

使用临时合成资料库、独立配置与 WebView2 数据目录、已有 Windows Tauri 调试构建及本地前端构建，在隔离桌面通过 Playwright 点真实界面，读取活动标签、可见文字、焦点、路由、本地布局和测试文件字节。没有接管用户桌面。使用测试入口、降低动效并模拟窗口聚焦，不能据此推断系统级焦点、动画或正式安装包表现。

1. 改名组使用两份同名 Markdown，在每一批报销记录之间加入 48 段填充文字。各组新建资料库。改名成功后另建文件使用独占创建，避免覆盖原件。旧卡片打开后约 0.9 秒与再等 3.2 秒分别核对。时间是取样点，不作为产品完成时限。
2. 文本组使用相同的“月末复盘甲”。TXT 和 JS 前 185 行相同，第 186 行才出现该词。对象组用记录中的仓库样本副本。切换目标后核对路径，定位字段和所见内容分开判断。排除组保留同词 Markdown 作为正对照。
3. Node 22.22.0 的 23 个非浏览器脚本共 **195 项通过**。在 scripts 目录选择以 test- 加下述前缀开头的 .mjs 文件，排除名称含 browser 者。前缀为 search-、structured-search-、structured-navigation-、file-reading-continuity、file-move-protection、link-source-history、pdf-reading-continuity，使用 node --experimental-strip-types --test 运行。
4. 另一个[引用编辑器脚本](../scripts/test-reference-link-editor.mjs)初次找不到 Playwright，指定本机模块后因 Windows 分支固定选择本机缺少的 msedge，原脚本未跑到断言。仅在临时副本切换 Chromium 通道，所见、IR、源码三种模式各四种链接共 **12 组通过**。Edge 仍待执行，未修改仓库脚本。隔离探针首次按按钮 title 寻找 DOCX 编辑入口超时，改用可见“页面编辑”重跑，确认目标错位。
5. 已有 Rust 单元测试二进制以 commands::index::search_、commands::search::tests:: 和 services::file_move_ 筛选，单线程 **153 项通过**，其余 1320 项未运行。本轮没有重新编译或执行整套发布工作流。上轮历史脚本的四项失败仍待解决。

前四轮分别见[总设计与平台](Design_and_Compatibility_Review_2026-12-27.md)、[历史与空闲开销](History_Performance_and_Integration_Review_2026-12-27.md)、[多窗口冲突](Multiwindow_Conflict_and_Recovery_Review_2026-12-27.md)、[备份与重启](Recovery_Backup_and_Development_Review_2026-12-27.md)。
