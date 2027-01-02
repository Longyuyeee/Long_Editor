<p align="center">
  <img src="design/brand/longedit-icon-v1.0.2.png" width="84" alt="Long编辑图标">
</p>

<h1 align="center">Long编辑</h1>

<p align="center"><strong>用现有文件夹建知识库，把不同格式的资料连起来。</strong></p>
<p align="center">在同一个工作区写 Markdown、编辑 XLSX、查阅 PDF 和图片。文件保留原目录和格式，表格、文档和图片都可以建立关系。</p>

<p align="center">
  <a href="https://github.com/Longyuyeee/Long_Editor/releases/download/v1.5.5/LongEdit_1.5.5_x64-setup.exe"><img src="https://img.shields.io/badge/%E4%B8%8B%E8%BD%BD-Windows%20x64-245bd6?style=for-the-badge" alt="下载 Windows x64 安装包"></a>
  <a href="https://github.com/Longyuyeee/Long_Editor/releases/latest"><img src="https://img.shields.io/badge/%E7%A8%B3%E5%AE%9A%E7%89%88-v1.5.5-166e5a?style=for-the-badge" alt="Windows 稳定版 v1.5.5"></a>
  <a href="#android-预览版"><img src="https://img.shields.io/badge/Android-%E9%A2%84%E8%A7%88%E7%89%88-54647b?style=for-the-badge" alt="Android 预览版"></a>
</p>

<p align="center">
  <a href="#操作指南"><strong>从一个文件夹开始</strong></a> ·
  <a href="#并排查表只更新一处引用">分栏与引用</a> ·
  <a href="#给不同格式的文件建立关系">跨格式文件关系</a> ·
  <a href="#功能亮点">功能亮点</a> ·
  <a href="#格式支持">格式支持</a> ·
  <a href="#下载安装">下载安装</a>
</p>

<p align="center">
  <a href="docs/images/readme/field-notes/workspace.png"><img src="docs/images/readme/field-notes/workspace.png" width="100%" alt="山野观察资料库。左侧按文件类型列出笔记、工作簿、PDF 和 JSON，正文用表格和待办编排观察路线"></a><br>
  <sub>同一个「山野观察」文件夹里的项目笔记、XLSX 记录表、PDF 手册与 JSON 配置</sub>
</p>

## 操作指南

可以用已有的项目文件夹跟着做。下面的「山野观察」资料库包含观察计划、记录表、调查手册和照片，点击界面截图可放大。

### 打开已有的项目文件夹

1. 在 **资料库** 点当前库名，选择 **打开文件夹…**。也可以直接点空白页上的 **打开文件夹…**。
2. 选中项目文件夹。左侧会列出其中的文件，原来的目录结构保持不变。
3. 从文件树打开文档，或点 **新建** 写第一篇笔记。按 <kbd>Ctrl</kbd> + <kbd>S</kbd> 保存，再从标签栏切换文档。

想给资料库另起名字或创建新目录？在 **设置 → 资料库** 填写库名，选择文件夹或输入新路径，点 **添加库**，再点 **切换**。

<p align="center">
  <a href="docs/images/readme/field-notes/add-library.png"><img src="docs/images/readme/field-notes/add-library.png" width="100%" alt="资料库设置。列表中的山野观察正在使用，下方的阅读资料已填好库名和目录，可以点击添加库"></a>
</p>

### 在同一个工作区编辑笔记和表格

打开「周末观察计划.md」，选择所见即所得、即时渲染或源码模式写路线和待办。再打开同目录的「观察记录.xlsx」，切换工作表、填写调查数据或修改公式。CSV、TSV 和 JSON 等资料也有对应的编辑界面，具体能力见[格式支持](#格式支持)。

<p align="center">
  <a href="docs/images/readme/field-notes/workbook.png"><img src="docs/images/readme/field-notes/workbook.png" width="100%" alt="深色主题下的观察记录 XLSX 工作簿。顶部有两个工作表标签，选中的合计单元格在公式栏显示 SUM 公式"></a>
</p>

### 查完数字，切回笔记接着写

在资料库中写到一半，点开 XLSX 标签就能查表。改完一个数字，可以直接切去另一份表，再点回笔记继续输入。想撤销刚才的数字，回到那份表按 <kbd>Ctrl</kbd> + <kbd>Z</kbd>。

**标签上的圆点表示这份文件还有修改。** 切换标签不会自动保存。点回要保存的文件，按 <kbd>Ctrl</kbd> + <kbd>S</kbd>。若保存失败，处理好文件占用或目录问题后，点原位置的 **重试保存**。退出前记得分别保存。

[查看六张交互设计图](docs/design/v1.5.2/README.md) · [查看冻结窗格修复前后对比](docs/design/v1.5.2/README.md#实际安装版对照)

### 文件改到一半，临时去做别的事

| 正在做什么 | 怎样接着做 |
| --- | --- |
| 想找刚写的半句话 | 按 <kbd>Ctrl</kbd> + <kbd>P</kbd> 搜正文。当前资料库里已打开的 Markdown 和 TXT 草稿也能找到，搜索不会把草稿写回文件。 |
| 想清理标签，又怕关掉草稿 | 右击标签，在关闭其他标签或右侧标签时只关已保存的文件。点 **已打开的文档 → 未保存** 查看剩下的草稿。 |
| 筛出几条记录后连续录入 | 在普通单元格按 <kbd>Enter</kbd> 进入同列下一条可见记录，<kbd>Shift</kbd> + <kbd>Enter</kbd> 返回上一条。 |
| 多个文件要按顺序改名 | 在文件树多选，按 <kbd>F2</kbd> 看预览。遇到重名，点 **需调整** 找到冲突，改好后点 **刷新预览**。 |
| 刚输入就误关了标签 | 在未保存提醒里选 **取消**，回到正文后按 <kbd>Ctrl</kbd> + <kbd>S</kbd>。如果提示磁盘文件已变化，选 **继续编辑** 保留本地内容，再核对两份版本。 |
| 查完报价表要切回笔记 | 表格和 JSON 的保存按钮固定在工具栏右侧。切走 CSV 时可选 **保存并切换**，保存失败会留在原表。 |
| 在工作台勾待办 | 用 **下一页** 继续看后面的任务。提示笔记正在编辑时，点 **回到笔记**，在原稿里处理。 |
| 把带图笔记移到其他文件夹 | 先核对文件树中的选中总数和折叠项。若要更新当前草稿里的引用，点 **保存并继续**，核对受影响文件后再确认移动。 |

<details>
<summary>查看操作示意图 · 保存、待办与文件整理</summary>

[![保存当前草稿后再移动带图笔记](docs/design/v1.5.4/move.png)](docs/design/v1.5.4/README.md)

[查看十个场景的宽窄窗口对照](docs/design/v1.5.4/README.md)

</details>

### 从一排同名文件中找到要改的那份

在标签栏右侧打开 **已打开的文档**，输入目录名、部分文件名，或将两者组合查找，例如 `第2期 活动`。清单会标出未保存的文档。按 <kbd>Ctrl</kbd> + <kbd>Tab</kbd>，可以在最近两份文稿之间来回切换。

| 想做什么 | 直接操作 |
| --- | --- |
| 只想看看内容 | 点搜索结果旁的眼睛，或聚焦文件名后按 <kbd>空格</kbd>。用 <kbd>↑</kbd> <kbd>↓</kbd> 连续翻看已加载的结果。 |
| 回到搜索结果，或打开文件 | 按 <kbd>Esc</kbd> 回到刚才的位置，按 <kbd>Enter</kbd> 打开。已经打开的文档会复用原标签。 |
| 整理文件时确认位置 | 拖动时看目标目录和前后顺序。「仅排序」表示文件留在当前目录，松手前按 <kbd>Esc</kbd> 可取消。 |

<details>
<summary>查看操作示意图 · 标签清单、搜索预览和拖动</summary>

[![宽窗口中按目录找文件](docs/design/v1.5.3/tabs.png)](docs/design/v1.5.3/README.md)

[查看 6 个场景的宽窄窗口对照](docs/design/v1.5.3/README.md)

</details>

### 并排查表，只更新一处引用

一份方案里有两处写着同一个数值。工作簿从 120 改成了 135，怎样保留原来的记录，只调整新方案？

1. 打开 Markdown 笔记，右键工作簿标签，选择 **在右侧打开**。拖动中缝可调节宽度。
2. 右键单元格，选 **复制值及来源**，粘贴到笔记里。点击来源就能回到对应工作表和单元格。
3. 源文件变化后，右键笔记中要修改的那一处，选 **核对来源… → 仅更新此处**。确认后仍可撤销，其他引用保持原样。

<p align="center">
  <a href="docs/images/v1.4.1/split.png"><img src="docs/images/v1.4.1/split.png" width="100%" alt="并排查看项目方案与角色属性表，核对 D9 单元格"></a><br>
  <sub><a href="docs/images/v1.4.1/review.png">查看核对弹窗</a> · <a href="docs/V1_4_0_Project_Workflow_2026-12-15.md">完整操作指南</a></sub>
</p>

### 从标签找到原文件

右键任意文档标签，选 **在资料库中定位**。文件树会展开并选中它，正在写的文档留在原处。定位后焦点在文件树，点回表格再按 <kbd>Ctrl</kbd> + <kbd>S</kbd> 保存。要在资源管理器中查看，选 **打开所在文件夹**。需要一份路径清单时，在文件树中多选后右键打开 **更多操作**，复制名称、完整路径或库内相对路径。

> 如果写到一半原件被移走或磁盘断开，保存时选 **选择位置另存副本**，把文本草稿保存到可用目录。取消后仍可继续写。

### 选出资料，打包交接

选中文件按 <kbd>空格</kbd> 预览，用方向键切换，按 <kbd>Enter</kbd> 打开。跨文件夹选资料时，可以先加入临时集合。

| 在原电脑上打包 | 在另一台电脑上接着读 |
| :--- | :--- |
| [![打包项目，核对文件和附件](docs/images/v1.5.1/package.png)](docs/images/v1.5.1/package.png) | [![在工作台核对收到的项目文件](docs/images/v1.5.0/import-project.png)](docs/images/v1.5.0/import-project.png) |
| 在文件树右键 **更多操作 → 打包项目…**，或从手选清单打包。核对附件，按需勾选 **携带阅读位置**。 | 将整个「交接项目」目录作为资料库打开。在 **工作台 → 管理现场 → 导入项目现场…** 核对并保存，点 **继续工作**。 |

**发送前核对**　点 **关联来源** 确认图片被谁引用。取消一篇笔记后，可以单独查看失去来源的附件。点 **查看已选** 核对完整清单，包括当前搜索范围外仍要发送的文件。[看图操作](docs/V1_5_1_Project_Selection_2026-12-28.md)

打包只复制已保存的内容。需要带走草稿时先保存，再点 **重新预览**。阅读位置默认不随项目分享，勾选后只包含选中且已保存的打开文件。[查看完整操作指南](docs/V1_5_0_Project_Handoff_2026-12-28.md)

### 给不同格式的文件建立关系

1. 打开「周末观察计划.md」，点文档工具栏的 **关系** 或 **添加关系**。
2. 选择「观察记录.xlsx」，将关系设为 **相关资料**，再点 **添加关系**。从 **知识图谱 → 添加关系** 也可以直接建立记录表与调查手册之间的关系，例如把手册设为记录表的 **参考依据**。
3. 打开 **知识图谱**，选中观察计划查看关联资料，双击文件节点打开原文件。

<p align="center">
  <a href="docs/images/readme/field-notes/knowledge-graph.png"><img src="docs/images/readme/field-notes/knowledge-graph.png" width="100%" alt="山野观察知识图谱。观察计划与路线纪要、物种清单、PDF 调查手册和 XLSX 观察记录相连"></a>
</p>

<details>
<summary>侧边参考与 PDF 批注</summary>

### 边看资料边写

1. 打开要写的 Markdown，点工具栏的 **参考 → 查找资料**。
2. 搜索文件名或正文关键词，在结果上点 **在侧边参考**。例如在「周末观察计划」旁打开包含观测台位置的「路线纪要」。
3. 先在笔记中点好插入位置，再选中参考文字，点 **插入到当前笔记**（按钮会显示笔记名）。也可以点 **复制选中文字及来源**，稍后粘贴。

<p align="center">
  <a href="docs/images/readme/field-notes/reference.png"><img src="docs/images/readme/field-notes/reference.png" width="100%" alt="周末观察计划仍在主编辑区，右侧参考栏打开路线纪要，显示观测台所在段落与摘录操作"></a>
</p>

### 把 PDF 批注整理成笔记

1. 从资料库打开 PDF，在正文里选中文字添加高亮，或用 **区域批注** 框选图表。
2. 打开侧栏的 **批注**，按页码或类型筛选，勾选要保留的条目。
3. 点 **整理为笔记**，预览摘录和来源，保存到 Markdown 笔记。之后可以顺着来源回到原页。

<p align="center">
  <a href="docs/images/readme/field-notes/pdf-annotations.png"><img src="docs/images/readme/field-notes/pdf-annotations.png" width="100%" alt="青岚溪调查手册的 PDF 阅读界面。左侧批注面板已选中摘录，可以点整理为笔记"></a>
</p>

</details>

<details>
<summary>更多常用操作与快捷键</summary>

| 我想做什么 | 从哪里开始 |
| --- | --- |
| 记下一个想法 | 点顶部 **快速笔记**，选择资料库和位置，写完保存。 |
| 区分同名文档，接着上次查找 | 同时打开两个「方案.md」，看标签上的上级目录。在正文中查找后，切回正文未改的标签可接着查看命中。 |
| 整理图片和链接 | 拖动文件，或右键选 **移动到…**、**重命名**。需要调整引用时先[核对受影响的笔记和画布](docs/images/v1.4.6/review-move.png)，再确认更新。遇到疑点可点 **查看原文**，按 Esc 返回。 |
| 找到报销金额或配置项 | 在资料库搜索金额或字段，点 **B2 · Summary** 这样的单元格地址，或 **$.items[0].name** 这样的 JSON 路径。原文件有变化时，点 **刷新搜索结果**。 |
| 保存常用搜索 | 打开资料库侧栏的 **智能集合**，按目录、标签或格式设置条件后保存。 |
| 整理项目文件 | 在文件树右键使用 **移动到**、**批量重命名** 或 **管理附件**。误删可以打开文件栏菜单里的 **回收站**。 |
| 恢复上次打开的文档 | 在 **工作台** 保存 **工作现场**，下次按名称打开。工作现场接续标签和视图，正文仍通过保存写入文件。 |
| 找回旧内容或迁移资料 | 从文档菜单进入 **历史与差异**。换电脑时可在 **设置 → 隐私与诊断** 导出 **资料内容备份**。 |

| 快捷键 | 操作 |
| --- | --- |
| <kbd>Ctrl</kbd> + <kbd>S</kbd> | 保存当前文档 |
| <kbd>Ctrl</kbd> + <kbd>P</kbd> | 打开命令面板 |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>T</kbd> | 重新打开最近关闭的文档标签 |
| <kbd>F11</kbd> | 切换专注模式 |
| <kbd>F2</kbd> | 重命名文件栏中选中的项目 |

[写作与导出](docs/Writing_Delivery_User_Guide.md) · [PDF 阅读笔记](docs/PDF_Reading_Notes_User_Guide.md) ·
[附件管理](docs/Attachment_Management_User_Guide.md) · [查找与替换](docs/Document_Find_Replace_User_Guide.md) ·
[结构化文件编辑](docs/Structured_Editing_User_Guide.md) · [轻量表格](docs/Lightweight_Table_User_Guide.md) ·
[XLSX 工作簿](docs/Workbook_Editing_User_Guide.md) · [备份与恢复](docs/Content_Backup_User_Guide.md)

</details>

## 功能亮点

### 查找资料，接着上次的工作

用文件名、正文搜索、标签或智能集合找资料。整理项目目录时，可以从文件树右键移动、批量改名或管理附件。需要暂停时，在工作台保存工作现场，下次恢复打开的文件和视图。

### 让工作区适合手头的任务

**左边切页面，右边切文件。** 标题栏左侧的实色按钮标出当前页面，右侧带顶线的标签标出当前文档。所有主题默认使用这个排列。需要更多阅读空间时，可以收起文件栏，文档标签仍留在顶部。

鼠标移到标签栏上滚动就能找文件。右键标签可以固定，中键关闭，按 <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>T</kbd> 重新打开最近关闭的文件。即使刚关掉最后一页也能用。已确认放弃的修改无法恢复。

在 **设置 → 外观** 可把主导航改到左侧，把文档标签放到底部或左栏。已手动选择的位置在切换主题后继续保留。

| 浮岛 · 分区浏览 | 书页 · 专注阅读 | 工作站 · 多文件对照 |
| :---: | :---: | :---: |
| [![浮岛](docs/images/v1.4.1/library-island-1440.png)](docs/images/v1.4.1/library-island-1440.png) | [![书页](docs/images/v1.4.1/library-folio-1440.png)](docs/images/v1.4.1/library-folio-1440.png) | [![工作站](docs/images/v1.4.1/library-studio-1440.png)](docs/images/v1.4.1/library-studio-1440.png) |

[外观设置](docs/images/v1.4.1/settings-island-1440.png) · [小窗口](docs/images/v1.4.1/library-studio-920.png) · [同时打开 12 个文件](docs/images/v1.4.1/crowded-600.png)

### 阅读与编辑的外观可以分别调整

- **文档与文件显示**　在「设置 → 外观」分别调整正文字体、行距和文件树的密度、图标、选中样式。

### 写作时把常用工具留在手边

| 想做什么 | 操作 |
| --- | --- |
| 让长文更好读 | 点击 **↔** 选择窄栏、中栏或全宽。资料库里它在「预览」旁，外部 Markdown 窗口里在「大纲」旁。编辑和预览共用上次选择。 |
| 换模式、导出、找回旧稿 | 看资料库 Markdown 格式栏右端。小窗口里三个图标依次是编辑模式、导出、历史，悬停可查看名称。 |
| 安静写作 | 按 <kbd>F11</kbd> 进入专注，底部可以调宽度、保存和退出。打开历史时会自动回到资料库侧栏。 |

<p align="center">
  <a href="docs/images/v1.4.2/width.png"><img src="docs/images/v1.4.2/width.png" width="100%" alt="资料库预览，点击返回编辑右边的双向箭头，选择窄栏、中栏或宽栏"></a><br>
  <sub><a href="docs/images/v1.4.2/compact.png">小窗口里的导出菜单</a> · <a href="docs/images/v1.4.2/focus.png">专注写作时的底部操作栏</a></sub>
</p>
- **高级定制**　选择舒展、轻快、华丽或减少动效。试着选中文件按空格，再用方向键连续切换，预览会跟着方向变化。

## 格式支持

桌面版注册了 **43 类格式、92 个扩展名**。同一文件夹里的笔记、表格、图片和配置可以在同一资料库里找到。

| 代表格式 | 主要操作 |
| --- | --- |
| Markdown · TXT · LOG | 编辑 Markdown 和纯文本、比较历史版本、查看日志 |
| JSON · YAML · XML · TOML | 在源码和结构视图中定位并编辑字段，支持大 JSON 渐进只读，按需分段加载 |
| CSV · TSV · Table | 网格编辑、筛选、冻结列、批量粘贴，Table 支持多视图 |
| XLSX | 切换工作表、编辑单元格和公式、使用筛选和样式 |
| PDF | 查目录、搜索、批注，整理摘录和来源 |
| DOCX · PPTX · ODS · ODP | 阅读及部分基础编辑，按文档能力提示只读或另存副本 |
| Canvas · OPML · Mermaid · Draw.io · SVG | 使用画布、思维导图、图表与矢量图形整理内容 |
| 图片 · 视频 | 浏览图片、调整后另存、播放视频与加载同名 VTT/SRT 字幕 |

可直接编辑、另存副本或只读，以实际打开文件时的提示为准。旧 Office/WPS 文件可能需要外部程序。[完整格式与保存能力](shared/release-capability-matrix.json)

## 下载安装

### Windows 稳定版

**v1.5.5** 支持 Windows 10/11 x64。 [查看更新说明](docs/RELEASE_NOTES_v1.5.5.md)

> 升级前请先保存文档并退出，沿用原来的 EXE 或 MSI 安装方式。真实 Windows 休眠（S4）唤醒后的草稿恢复尚未验证，休眠前请先保存重要内容。

旧版若提示更新地址无效，可从下表下载并手动升级。

| 安装方式 | 下载 |
| --- | --- |
| EXE · 推荐 | [LongEdit_1.5.5_x64-setup.exe](https://github.com/Longyuyeee/Long_Editor/releases/download/v1.5.5/LongEdit_1.5.5_x64-setup.exe) |
| MSI · 管理部署 | [LongEdit_1.5.5_x64_zh-CN.msi](https://github.com/Longyuyeee/Long_Editor/releases/download/v1.5.5/LongEdit_1.5.5_x64_zh-CN.msi) |
| 发布页与校验 | [Windows Release](https://github.com/Longyuyeee/Long_Editor/releases/tag/v1.5.5) · [SHA256SUMS.txt](https://github.com/Longyuyeee/Long_Editor/releases/download/v1.5.5/SHA256SUMS.txt) |

<details>
<summary>安装提示与校验方法</summary>

社区安装包未进行 Authenticode 签名，Windows 可能提示「未知发布者」。在下载目录运行 `Get-FileHash -Algorithm SHA256 .\LongEdit_1.5.5_x64-setup.exe`，对照发布页的 SHA-256 清单。自动更新会请求确认，并校验下载的安装包。

</details>

### Android 预览版

支持 **Android 10+ ARM64**，需要 Android System WebView 111 或更新版本。可打开手机本地资料库，读写 Markdown 和纯文本，浏览结构化文件或给 PDF 添加批注。

[下载 Android APK](https://github.com/Longyuyeee/Long_Editor/releases/download/android-v0.1.0-beta.1/LongEdit-Android-arm64.apk) · [安装说明与校验值](https://github.com/Longyuyeee/Long_Editor/releases/tag/android-v0.1.0-beta.1)

<details>
<summary>查看手机界面</summary>

<p align="center">
  <a href="design/brand/android-preview/library.png"><img src="design/brand/android-preview/library.png" width="30%" alt="Android 资料库和最近文档"></a>
  <a href="design/brand/android-preview/markdown.png"><img src="design/brand/android-preview/markdown.png" width="30%" alt="Android Markdown 阅读"></a>
  <a href="design/brand/android-preview/pdf-outline.png"><img src="design/brand/android-preview/pdf-outline.png" width="30%" alt="Android PDF 目录和书签"></a>
</p>

</details>

## 最近更新

| Windows 稳定版 | 更新 |
| --- | --- |
| [v1.5.5](docs/RELEASE_NOTES_v1.5.5.md) | 在草稿里搜正文，只关已保存的标签。筛选后连续填表，多选文件按 F2 批量改名。[查看交互设计](docs/design/v1.5.5/README.md) |
| [v1.5.4](docs/RELEASE_NOTES_v1.5.4.md) | 输入后立即关标签也能识别未保存内容。工作台待办可翻页，文件折叠后仍能核对选择范围。 |
| [v1.5.3](docs/RELEASE_NOTES_v1.5.3.md) | 按目录找同名标签，连续预览搜索结果，拖动文件时看清目标位置。 |
| [v1.5.2](docs/RELEASE_NOTES_v1.5.2.md) | 查表时保留每份修改，切回笔记接着写。需要对照时再分屏，保存失败可直接重试。 |
| [v1.5.1](docs/RELEASE_NOTES_v1.5.1.md) | 打包时查看附件来自哪里，找出不再需要的文件，核对筛选范围外仍会发出的内容。 |

[全部发布](https://github.com/Longyuyeee/Long_Editor/releases) · [历史发布记录](docs/README_Release_History.md)

## 开发与反馈

项目使用 Vue 3、TypeScript、Tauri 2 与 Rust。Windows 开发需要 Node.js 22、Rust stable、WebView2 和 Visual Studio C++ 构建工具。

```powershell
git clone https://github.com/Longyuyeee/Long_Editor.git
cd Long_Editor
npm ci
npm run tauri dev
```

反馈问题时可注明当前版本、文件格式和复现步骤。[问题反馈](https://github.com/Longyuyeee/Long_Editor/issues) · [开发指南](docs/Next_Development_Execution_Guide.md) · [AGPL-3.0 许可证](https://www.gnu.org/licenses/agpl-3.0.html)

如果 Long编辑 帮你理顺了手头的资料，欢迎在仓库顶部点个 **Star**，也欢迎分享你的使用方式。
