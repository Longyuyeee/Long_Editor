# v1.4.3 · PDF 来源与跨页草稿验证

> 这是 2026-12-27 的阶段记录，旧包仅用于问题复盘。以[1.4.3 最终安装包](V1_4_3_Unsigned_Community_Release_Audit_2026-12-27.md)为准。真实 S4 尚未验证，已转为发布后跟踪。

沿用[第七轮评审](Source_and_Draft_Compatibility_Review_2026-12-27.md)。只使用合成资料及隔离窗口。以实际磁盘、页面与跨页状态为准，未发布。

## 01 原因复现与回归门槛

以 e68e7644b 为起点。Node 22 通过 CDP 在独立桌面用真实文件树进入已修改但未保存的 Markdown。转入 480 美元版 PDF，写页评论、整理、选择原草稿，核对插入后磁盘未被代存，Ctrl+S 后复读文件。然后在库外模拟 PDF 生成器追加原有修订字节，把 480 改成 620，重新从文件树打开。保留原 PDF、旧评论，并要求明确警告及禁止直接引用旧版。

首次展开系统下拉框后 CDP 按键无法选中目标，改用 Tab 聚焦和方向键，仍核对目标文件名。正式[回归流程](../scripts/lib/installed-pdf-drafts.mjs)在修复前得到[五项失败](evidence/v143-pdf-drafts/baseline.json)，插入、保存、警告、引用保护、编辑保护均未通过。原件和批注文件保持原样。纳入候选 EXE 与 EXE/MSI 升级测试，保留既有断言、等待时长和公开版对照。

## 02 原件与批注核对

在 d50d6de6a 基础上修改。小文件使用交给阅读器的同一组字节，大文件保留原来的分段读取，已有批注时或首次保存时流式计算，切页可取消未完成的读取。文件标记用于检查打开期间的变化，不能代替持久化的 SHA-256。批注和版本号来自同一组字节，首次写入不能覆盖，预览后复制、追加、另存均复核版本。旧批注只读，核对后走原有菜单“批注历史与保存 → 核对并关联旧批注”，备份完整旧记录到同级 .longedit-annotations-<记录摘要>.bak。文件大小或第一标识不符时不给关联入口。旧版客户端若丢失字段，下次仍须核对。

Windows WebView2 隔离调试窗口与生产前端，实查[新版警告](evidence/v143-pdf-drafts/changed.png)、[关联确认](evidence/v143-pdf-drafts/legacy.png)。[同长度同时间替换](evidence/v143-pdf-drafts/same.json)未写入过期评论，[离开后重开](evidence/v143-pdf-drafts/reopened.json)旧评论可见，禁止新增。[旧记录](evidence/v143-pdf-drafts/legacy.json)逐字节备份，预览时外改批注后拒绝复制。[分步回归](evidence/v143-pdf-drafts/after-source.json)仍有两项失败，提示不能代表内容已插入。Rust PDF 73 项通过，npm run build 通过。四个浏览器模拟桥按实测 PDF 字节提供新字段，原断言保留。截图之后另加强禁用按钮样式和离页收尾，随下一步复查。未将调试窗口计作安装包验收。

## 03 追加到草稿、编辑器接收与保存

在 d5440fc1e 基础上，进入嵌入页先捕获离开的 Markdown 会话，再释放旧编辑器写入权。目标标签接受追加后，编辑器从原文和原撤销记录恢复，整段只占一次撤销，实际回读相符才提示成功。失败回到原草稿。所见和 IR 视图隐藏独立的阅读笔记生成标记，源码仍显示。实页发现[源码模式失败](evidence/v143-pdf-drafts/source-failure.json)，修复 Vditor 自动增补换行导致的内容差异，保留完全相等校验。

- 新增安装脚本检查成功提示、隐藏标记、撤销重做、无自动保存、回链选中原评论和切回仍仅一份。隔离实机[七项复核](evidence/v143-pdf-drafts/roundtrip.json)及[编辑页](evidence/v143-pdf-drafts/editor.png)、[改版后警告](evidence/v143-pdf-drafts/revised.png)通过。一次原生通信通道报连接失败后回退成功，未当作安装包证据。
- [所见](evidence/v143-pdf-drafts/wys32.json)、[IR](evidence/v143-pdf-drafts/ir32.json)、[源码](evidence/v143-pdf-drafts/sv32.json)三个窗口分别通过。插入后 1 份、撤销 0 份、重做 1 份，均保留“周五要发给客户”。Ctrl+S 前磁盘未变，保存后摘要和条数一致。
- [上一个标签](evidence/v143-pdf-drafts/direct31.json)、[另一标签](evidence/v143-pdf-drafts/two31.json)、[.markdown](evidence/v143-pdf-drafts/long31.json)、[未保存标题](evidence/v143-pdf-drafts/s3dirty.json)分别核查标签、正文、原件和目标磁盘。[新进程复读](evidence/v143-pdf-drafts/restart.json)使用干净测试库的保存结果副本，点击来源[选中原批注](evidence/v143-pdf-drafts/jump.png)。npm run build 和阅读连续性 12 项通过。连续追加、输入法组合及快速切页等补测仍需单列。

## 04 OCR、索引与关联文件

在 6c9c13907 基础上，用受控的同一真实 PDF 构造一页 OCR 模型，在两次原生请求之间外改识别记录并追加新版原件。旧实现[未阻止覆盖且搜索未区分版本](evidence/v143-pdf-drafts/ocr-before.json)。修复后两次写入均被拒绝，旧内容可查并标注“待核对”。在阅读器[查看旧结果](evidence/v143-pdf-drafts/ocr-stale.png)后点识别当前页，确认备份，真实离线引擎[识别出 Budget USD 620](evidence/v143-pdf-drafts/ocr-replaced.png)。[复读记录](evidence/v143-pdf-drafts/ocr-after.json)证明原 PDF 未变，旧版备份等同原始字节，旧关键词已清除。引擎仍有不识别部分配置参数的警告。实页与两条主路径再次通过。

索引对有批注或 OCR 的文件在原 64 MiB 预算内共享一次摘要核对。超预算、缺少摘要或版本不符的记录保留查阅标签，避免把它们合并进当前 PDF 的图谱检索正文。缓存和增量源记录增加文件变更标记。跨库复制及内容备份核对已有的原件摘要，旧格式仍按原有条件携带，不能由此自动升为可信。OCR 每页成功保存后才更新界面。手机真机、网络盘和其他桌面平台未实测。

本机 npm run build 通过。Rust 库 1474 通过、0 失败，原有 Office 生产器相关 5 项标记忽略。全量开发审计首次遇到 4 项回调测试缺少编辑器宿主状态，补入当前页、已加载路径，另加隐藏编辑器反例，原有断言保留。重新运行 727 通过、0 失败、0 跳过。

## 05 文件流转、连续输入与实际开销

本步在 [7dd0f5bd8](https://github.com/Longyuyeee/Long_Editor/commit/7dd0f5bd869f705c7f019a4b204d73c9d9df57a5) 上复测。[主线质量检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/52118768262)通过。下列实页来自隔离 Windows WebView2，使用调试宿主和生产前端。安装包另列。未使用日常桌面或真实资料。

- **“这条先不要了，等我核对后再摘两次。”** [组合输入、取消和快速切页](evidence/v143-pdf-drafts/repeat.json)使用 CDP 组合输入事件模拟中文输入，取消后未插入，明确追加两次后撤销剩一份，重做及手动保存后[正好两份](evidence/v143-pdf-drafts/twice.png)。保存之前目标磁盘未变，PDF 未改。另有[单次追加与换版回归](evidence/v143-pdf-drafts/regression.json)通过。未涵盖所有实体输入法。
- **“改个名字，再放进出差文件夹。”** [流转记录](evidence/v143-pdf-drafts/transfer.json)通过主窗调用真实原生命令，逐次读取落盘字节。改名、移动、内容包导出及恢复均保留 PDF、批注和 OCR 内容，原件摘要一致。[从文件树打开移动后的文件](evidence/v143-pdf-drafts/moved.png)，展开批注列表，评论可见，页评论可用。当前跨库复制携带批注，单独选择 PDF 时未携带 OCR。文件等长换版后，跨库预览在对应项报告不匹配，执行后目标递归清单无新增，原副本内容不变。备份预检也拒绝了错配。初测漏点“批注列表”，又把逐项错误当作整次请求异常，且清单漏算原有操作日志。修正操作和取证后比对前后完整清单，未变更产品或放宽写入限制。
- **“换到手机补一句，再回电脑。”** 取 [Android 预览版原始编码代码](https://github.com/Longyuyeee/Long_Editor/blob/bee052ec15818a61b489851dde38efc2935a8ccf/src/mobile/pdfAnnotations.ts)，Node 22 跑读取、修改、序列化，桌面原生层再读、改、写，回手机代码复读。[评论和摘要双向保留](evidence/v143-pdf-drafts/mobile-codec.json)。去掉摘要重试，桌面拒绝直接写入，[旧评论仍可查阅](evidence/v143-pdf-drafts/mobile-legacy.png)。只覆盖格式，未运行 Android 存储插件、真机目录授权及手机界面。
- 五个浏览器脚本[共 38 项](evidence/v143-pdf-drafts/browser.json)，使用模拟原生桥，涵盖历史、批量、筛选恢复、整理和更新。首次恢复脚本在 page.goto 等待 25 秒超时，原脚本原等待限制重跑通过。该组不计入本机原生或安装包检查。

### 大文件阅读与异常样本

[约 100 MiB 项目基准](evidence/v143-pdf-drafts/large-standard.json)在真实窗口首屏 871 ms，首段以外再请求一段。阅读阶段未请求全量来源摘要，连续输入四次，观察到一次摘要请求和一次带原件复查的写入，3162 ms 后保存完成，文本完整，随后 3 秒未增加摘要请求。此处统计命令次数，不等同于磁盘遍数。[独立原生调用热缓存](evidence/v143-pdf-drafts/speed.json)预热一次后各测五次，4、64、256 MiB 级文件中位数为 58、860.9、3461.6 ms。含调试开销，不能用于推断安装版 CPU。

[增加 64 MiB 注释行](evidence/v143-pdf-drafts/large-leading.json)，每行 1024 字节，放在对象之前并更新交叉引用，实页首屏 10650 ms，256 次范围请求，随后批注和保存正常。将同样的行移到页对象和交叉引用表之间并更新 startxref，**两次实页均在原 18 秒观察窗口超时**。[第二次截图](evidence/v143-pdf-drafts/slow.png)仍是空白页，记录到 63 次读取。此项未通过，不能用项目标准样本替代。

[内存对照](evidence/v143-pdf-drafts/parser.json)直接将上述文件交给 PDF.js，禁用自动预读和流式下载。首段及后续按需块均为 256 KiB。前置样本取出文本约 252 ms，后置样本约 230462 ms。后者约 8 ms 已拿到文档句柄，该时点尚不能阅读。去掉应用界面和原生传输仍可复现慢解析。

仅在内存实验中让连续请求的第 4 次起返回最多 8 MiB，后置样本约 8765 ms，标准样本仍只请求一次。后置样本累计返回 67110204 字节，超过首段之后的实际文件大小，存在重复读取。该方式超出原生单次 1 MiB 限制，并依赖解析器接收超出请求终点的内容，未引入产品。后续需处理连续缺页时的重复解析，保持精确范围、原件换版保护、离页取消和内存约束，复跑同一压力样本。原项目基准 2 秒要求没有调整。

另用同一 104857505 字节样本，首次[正在核对并保存](evidence/v143-pdf-drafts/saving.png)时立即转入 Markdown。磁盘保留四次输入，一次写入。再次打开时在读取过程中切走，观察到取消命令，磁盘没有重写。第三次打开，首测把评论可见当作来源已核对，立即检查编辑按钮失败。复测分开记录首帧与核对后状态，首帧禁用，[核对后可编辑](evidence/v143-pdf-drafts/ready.png)，[完整评论、调用数和原件不变](evidence/v143-pdf-drafts/leave.json)。截图中的临时文件名“基准64.pdf”只是测试名称，以上述实测字节数为准。

## 06 侧边参考复查发现另一条可误引旧评论的路径

5de804853 上复现。主区编辑「出差安排，别改我的原稿」，换成 620 版 PDF 后搜索“美元已经确认”，点“在侧边参考”。批注标记为待核对。三击整段时浏览器选区越出正文，两个按钮不可用，容易误判。改用鼠标只拖选命中的 6 个字，[两个按钮都可用](evidence/v143-pdf-drafts/reference-before.json)，点插入后[实际出现来源链接](evidence/v143-pdf-drafts/reference-before.png)。此前产品 7dd0f5bd8 的安装验证仅作历史对照。

沿用现有参考栏。原生层从解析时的同一份字节记录批注和 OCR 版本，提供原件摘要。仅对明确打开的 PDF 预览补算必要摘要。待核对的文字保留查阅，禁用携带来源的插入和复制。点击时再次核实原件和对应的附属文件，失败要求刷新。异步返回还要匹配当前资料、选文和目标路径。新来源链接附带 SHA-256，回跳沿用原来的核对逻辑。手动选字功能保留。没有为此在后台轮询。

| 真实 WebView2 操作 | 结果 |
| --- | --- |
| 拖选[旧版批注](evidence/v143-pdf-drafts/reference-stale.png)或[旧 OCR](evidence/v143-pdf-drafts/reference-ocstale.png) | 两个操作均禁用，主稿不变。图谱原件节点不再包含旧文字，[原批注节点可查，标明待核对](evidence/v143-pdf-drafts/reference-stale.json) |
| 插入已核对的[评论](evidence/v143-pdf-drafts/reference-good.png)和[OCR](evidence/v143-pdf-drafts/reference-ocgood.png) | 分别只有一个来源链接，[批注位置与摘要](evidence/v143-pdf-drafts/reference-good.json)、[识别页码与摘要](evidence/v143-pdf-drafts/reference-ocgood.json)正确。均未代存 |
| 预览后修改[批注](evidence/v143-pdf-drafts/reference-swap.png)、[OCR](evidence/v143-pdf-drafts/reference-ocswap.png)或[原文件](evidence/v143-pdf-drafts/reference-swappdf.png) | 逐项拦住，提示刷新参考，链接数为零。附属文件只增加一个空格也会拒绝 |

[安装脚本](../scripts/lib/installed-pdf-drafts.mjs)保留原断言，新增鼠标真实拖选、两个操作均禁用及草稿未被代存。隔离调试宿主[八项通过](evidence/v143-pdf-drafts/reference-suite.json)，[检查实页](evidence/v143-pdf-drafts/reference-suite.png)。一次 IPC 自定义协议失败，回退成功，无页面异常。对真实系统剪贴板没有写入，复制分支和同名笔记切换的迟到响应由组件测试覆盖。初次类型检查发现禁用属性返回提示字符串，改为布尔值后 npm run build 通过。引用专项 25 项、开发审计 733 项通过，0 跳过，两组有交叉。Rust 1474 通过，0 失败，沿用 5 项忽略。

## 07 搜索应能只读选中旧批注

7dd0f5bd8 的[6 组安装及连续性任务](https://github.com/Longyuyeee/Long_Editor/actions/runs/52122260595)通过，但[同包复核 52122264548](https://github.com/Longyuyeee/Long_Editor/actions/runs/52122264548)在原生搜索中失败。[原始截图](evidence/v143-pdf-drafts/search-failure.jpg)显示“多批注.pdf”已打开，8 条批注均未选中。该图来自 GitHub 归档 17982385991（SHA-256 e4d638d0914c611c0387b7c8a3378630f61351eb28408a32bacf450b6c74ff3d），内容为脚本生成的脱敏测试资料。复核时已核验归档摘要。3c093d460 的[主线检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/52123701886)通过，同一问题在该版[本地复现](evidence/v143-pdf-drafts/locate-before.json)，[构建 52123719841](https://github.com/Longyuyeee/Long_Editor/actions/runs/52123719841)不用于封板。

[原始测试数据](../scripts/lib/v118-native-search-fixture.mjs)没有摘要，声称 PDF 长度为 1 字节。用户可以查找旧评论，但不能把它画在现版的页面上。原来只读分支提前返回，连评论本身也没定位。保留[原验收脚本](../scripts/capture-v118-native-user.mjs)及样本不变。从搜索打开时依据 ID 在侧栏选中、翻组并显示旧评论，在原件核实前不按旧页码跳转、不绘制标注、不允许改写或引用。已核实来源仍可按原逻辑定位。

- 使用原始生成器的测试文件、独立测试库、实际文件树与搜索栏。输入“预算位置3”后点命中，[第 1 页，批注-3 与评论文本对应](evidence/v143-pdf-drafts/locate.png)。[复读检查](evidence/v143-pdf-drafts/locate.json)包括主稿保留、引用禁用、无页面标注及两份原文件未改。没有用调试窗口冒充 GitHub 安装验收。
- 在原有的 480 → 620 案例继续从搜索打开，确认[只读选中](evidence/v143-pdf-drafts/readonly.png)和[九项检查](evidence/v143-pdf-drafts/readonly.json)。构建及本地开发审计 733 项通过，未跳过。本步未改变 Rust。

浏览器模拟桥复查前四个成功脚本共 31 项。恢复脚本两次在 Vite 服务刚启动时等待 page.goto 超过原有 25 秒，未改限时。单独记录已有服务上的复测，不能据此认定冷启动通过。

## 08 增加安装版慢页复现

第 07 步补测恢复脚本，已启动的服务上 7 项通过。开发目录下 Vite 冷启动，HTML 约 324 ms、入口模块约 42101 ms。只指定入口仍等了 34180 ms，另一次关闭文件监听也等了 29288 ms。首次提取干净目录时漏了 tsconfig.node.json，补齐项目的两个 tsconfig，使用同一版本源码、同一依赖和全新缓存，未改变脚本或超时，入口 1270 ms、7 项通过。不同目录有多项差异，未把时间归因于单一因素。这是开发服务器数据。

[新样本生成器](../scripts/lib/pdf-range-fixture.mjs)逐字节复原第 05 步两次超时的后置文件，67109534 字节，SHA-256 41865c3f2ba86c5aeda86466f85d10cd7b87f04640a3e9e5ce8182eb701d8837。给[安装检查](../scripts/lib/installed-pdf-drafts.mjs)追加从已保存笔记切换到该 PDF、检查首屏内容、18 秒限制与原件不变。从 1625f5a99 的生产前端开始，已有 9 项仍通过，新检查在实际 WebView2 上复现[空白页](evidence/v143-pdf-drafts/range-failure.jpg)，错误为 first page with trailing comments。[构建 52125597398](https://github.com/Longyuyeee/Long_Editor/actions/runs/52125597398)未纳入最终验收。

## 09 读取一个对象后停止多余的预读

PDF.js 6.2.108 通过交叉引用表读取单个非压缩对象，内部解析器在读到 endobj 时还会预取下一个词。第 08 步的长注释在此位置。每次缺页后重试又扫描已经读过的注释。构建时[只约束这一次对象解析](../scripts/lib/pdf-worker.mjs)，保留许可、版本标识和变更说明，版本或代码位置不符时中止。没有改依赖目录、用户文件、分段大小、返回范围、取消或换版检查。压缩对象、交叉引用表、内容流和恢复扫描的独立解析器沿用原行为。

- [回归测试](../scripts/test-pdf-range-worker.mjs)在首段 256 KiB 之后只允许精确读取 [66846720, 67109534) 并要求读到 Budget USD 480，另测版本及解析代码变化必须报错。标准 100 MiB 基准首屏提取 62 ms，一次后续读取，限时仍为 2 秒。
- 27478c912 上叠加本步修改，生产前端、隔离调试宿主和真实 WebView2。文件树切到[附件](evidence/v143-pdf-drafts/range-open.png)用时 [590 ms](evidence/v143-pdf-drafts/range-open.json)，先前 9 项同时通过。另开独立窗口复测[连续批注](evidence/v143-pdf-drafts/range-comment.png)，[956 ms、四次输入、一次核对和写入](evidence/v143-pdf-drafts/range-comment.json)，静置 3 秒没有新增摘要请求。调试宿主日志出现自定义 IPC 请求失败回退 postMessage，页面无未捕获异常。数据中的 source 为本步提交前基线。
- npm run build 通过。干净前端目录使用同一源码改动和新缓存，开发模式五组浏览器脚本 38 项全部通过，含首先运行的恢复 7 项，保留 25 秒限制。开发审计 735 项通过、0 跳过，新增的 2 项已计入。后端无改动，等待同一产品提交构建和安装。

## 10 解析兼容与大文件静置

[f43436f35](https://github.com/Longyuyeee/Long_Editor/commit/f43436f35442d066705acbc87789fe91be55492b) 的[主线质量检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/52128146303)通过。在两个独立 Node 22 进程中分别载入上游压缩版和本地构建后的 worker，使用同一版本的 PDF.js API，关闭 Wasm。按 git ls-files 的顺序逐个比较仓库中的 333 个 PDF 文件，按 SHA-256 去重后 92 个。首次在原版遇到 [18 字节占位文件](../fixtures/post-v115-m0/workspace/research/paper.pdf)停止，核实只有测试标记，补测两端均须拒绝同一摘要且错误一致。其余 91 份共 1571 页，[页数、指纹、页面尺寸和方向、正文条目、批注及绘制指令类型顺序逐项一致](evidence/v143-pdf-drafts/corpus.json)。此处比较全量输入和解析结果，未对全部页面逐像素比图。

同一提交的本机生产前端和调试宿主，独立 Windows 桌面与焦点模拟，打开 104857505 字节项目样本，首屏 472 ms。四段连续输入后核实[评论已保存](evidence/v143-pdf-drafts/idle-comment.png)。读取阶段不做全量来源核对，后续一次摘要请求、一次批注写入。从提交评论后开始输入到观察到保存为 4107 ms。点击最小化、还原、关闭并选最小化到托盘，Win32 检查窗口状态。每次切换后等 4200 ms 再量，监测进程树两端的用户态和内核态累计 CPU，复算[单核等效与内存](evidence/v143-pdf-drafts/idle-checks.json)。

| 窗口 | 秒 | 单核等效 | 合计工作集 MiB，起止 | 合计私有内存 MiB，起止 |
| --- | ---: | ---: | --- | --- |
| 可见 | 185.26 | 0.0253% | 567.9 → 546.0 | 810.6 → 517.7 |
| 最小化 | 185.25 | 0.0759% | 403.0 → 116.7 | 697.9 → 679.2 |
| 托盘 | 185.38 | 0.0759% | 209.7 → 170.5 | 609.7 → 600.4 |

三个区间均未观察到新增应用动画帧回调或所监测的 PDF 读取、摘要及批注写入命令。磁盘批注未重写，[恢复后](evidence/v143-pdf-drafts/idle-restored.png)读回评论和源文件摘要均相符。工作集合计可能重复计算共享内存，私有内存仍有优化空间。单次调试宿主计时有量化误差，不能据此推出所有文件、正式包或其他机器的占用，也未发生系统休眠。

## 11 安装包与升级

[构建 52128162442](https://github.com/Longyuyeee/Long_Editor/actions/runs/52128162442)、[6 组安装验证](https://github.com/Longyuyeee/Long_Editor/actions/runs/52131560917)均成功。产品与验收脚本均为 f43436f35442d066705acbc87789fe91be55492b。由[后端记录](evidence/v143-save/installed-52128162442/backend-regression-proof.json)确认本次没有复用历史测试。GitHub 原始构建归档 17983669935 共 216273339 字节，普通下载慢，另用分段补齐后逐字节拼接，SHA-256 与 GitHub 一致，随后停止冗余下载。逐个核对 6 份安装归档的长度、摘要和完整性，并重新计算两份未签名安装包及核对[构建回执](evidence/v143-save/installed-52128162442/installer-build-receipt.json)。本次运行环境为 Windows x64 10.0.26100.0，WebView2 158.0.4370.61。

| 安装方式 | 安装包 SHA-256 | 干净安装与覆盖升级的主程序 SHA-256 |
| --- | --- | --- |
| [EXE](evidence/v143-save/installed-52128162442/nsis-clean.json) | b6359f796bcb1f60057dd6213e4d5a51b8485cf823c7a0aef7b6f3f15725efd6 | 0ba5c167dd8d3b246654bac0fbd0949c397eba347de0d1b7503e8b3280234c0f |
| [MSI](evidence/v143-save/installed-52128162442/msi-clean.json) | 7edd7b91db7c6c39349971cd40936fb91e673446fee2671e1bfe1f6389ba03c3 | 9987aa99d48bd6a479e80f8cc8d73f63638f63f8dcd2622bc74a767164cdec63 |

- 从文件树把评论插入未保存的“出差安排”，查看[确认且只追加一份](evidence/v143-save/installed-52128162442/nsis-pdf-draft.png)。撤销、重做、手动保存、回链，外部修改 480 为 620。[警告](evidence/v143-save/installed-52128162442/nsis-pdf-changed.png)、[侧边参考禁止引用](evidence/v143-save/installed-52128162442/nsis-pdf-reference.png)、搜索命中只读查看旧评论（[EXE](evidence/v143-save/installed-52128162442/nsis-pdf-readonly.png)、[MSI](evidence/v143-save/installed-52128162442/msi-pdf-readonly.png)）实页已复核。三份九项报告均全真，分别为[独立 EXE](evidence/v143-save/installed-52128162442/candidate-pdf-drafts.json)、[升级 EXE](evidence/v143-save/installed-52128162442/nsis-pdf-drafts.json)、[升级 MSI](evidence/v143-save/installed-52128162442/msi-pdf-drafts.json)。
- 上述三次打开同一 67109534 字节慢页，原件摘要均匹配。独立 EXE [485 ms](evidence/v143-save/installed-52128162442/candidate-pdf-range.json)、升级 EXE [386 ms](evidence/v143-save/installed-52128162442/nsis-pdf-range.json)、升级 MSI [533 ms](evidence/v143-save/installed-52128162442/msi-pdf-range.json)。分别看过[第一张](evidence/v143-save/installed-52128162442/candidate-pdf-range.png)、[第二张](evidence/v143-save/installed-52128162442/nsis-pdf-range.png)、[第三张](evidence/v143-save/installed-52128162442/msi-pdf-range.png)，均显示 Budget USD 480。18 秒限制不变。
- TXT、JSON、CSV 在[旧版](evidence/v143-save/installed-52128162442/baseline-shortcuts.json)按 Ctrl+Shift+S 均意外写入，[新版](evidence/v143-save/installed-52128162442/candidate-shortcuts.json)均未写入且普通保存写入成功。两种安装包均完成 [Markdown 另开与重读](evidence/v143-save/installed-52128162442/reopen.png)，卸载后仍保留改后文件。查看[双窗冲突](evidence/v143-save/installed-52128162442/conflict.png)与[图谱](evidence/v143-save/installed-52128162442/graph.png)。图谱两次静置均无新增动画帧，长文滚动视区 0 → 24 → 0。
- 两种升级均从此前正式发布的同格式 1.4.2 开始。按进程 ID、起始时间与两端累计 CPU 重新计算下表，窗口句柄与系统可见、最小化状态一致，全部 6 个区间内应用动画帧计数未增加，静置未新增历史。此处是安装版长文，与第 10 步机器、场景、宿主不同，不能直接比较。

| 长文静置 | 可见，秒 / 单核等效 | 最小化 | 托盘 |
| --- | ---: | ---: | ---: |
| [EXE](evidence/v143-save/installed-52128162442/nsis-upgrade.json) | 185.859 / 0.3363% | 185.813 / 0.4204% | 185.813 / 0.2607% |
| [MSI](evidence/v143-save/installed-52128162442/msi-upgrade.json) | 186.063 / 0.6046% | 185.969 / 0.4957% | 186.000 / 0.5628% |

[休眠记录工具](../scripts/observe-v143-hibernate.ps1)仅接受本次安装包及对应已安装程序，两个旧包均被拒绝，两个新包均通过包校验并拒绝错误进程。两份干净安装报告均匹配测试笔记“出差安排.markdown”的初始字节。PowerShell 合成正例及 14 个拒绝用例通过，不包含任何真实休眠。仍需在可中断的 Windows 环境中按[第 22 步](V1_4_3_Development_and_Verification_2026-12-27.md#22-真实休眠取证准备与更新渠道复核)操作。

## 12 同包复核与剩余验收

2026-12-28（UTC+8）。[同包复核 52131564401](https://github.com/Longyuyeee/Long_Editor/actions/runs/52131564401)成功。只读验证安装包、回执、报告和脚本来源。在隔离副本运行远端来源核验与暂存。没有改动主仓库发布策略、公开标签和安装包，也未把暂存当作封板。复核工作流实际保留两份归档，初次本地辅助脚本假设只有一份而停止，按工作流声明拆开后分别验证。独立保留的两个构建报告均与原构建逐字节一致。

- [复核摘要](evidence/v143-save/installed-52128162442/review-52131564401/review-summary.json)覆盖 284 个清单文件，另核对 R5K 归档内的 10 项。30 组当前报告共 299 条记录，含 11 个页面入口。另有[安装、卸载和回退 22 项](evidence/v143-save/installed-52128162442/review-52131564401/lifecycle-result.json)及[备份、索引和恢复 7 项](evidence/v143-save/installed-52128162442/review-52131564401/management-backup-index-evidence.json)。检查之间有交叉，不累加，75 组历史报告不计入。
- 复查第 07 步失败项。原始 installed-v118-user.json 明确记录第 1 页、批注-3、预算位置3，原生桥未替换。[实际搜索结果](evidence/v143-save/installed-52128162442/review-52131564401/user-pdf-annotation.png)中旧记录已选中，主稿保留。图中英文为仓库生成的测试字符串。所用脚本、旧批注样本和原搜索断言均未放宽。
- 查看[重启后页面](evidence/v143-save/installed-52128162442/review-52131564401/installed-v119-process-restart.png)，主区为阅读39.txt，参考区为阅读01.txt。现场 41 个文件，40 份位置记录，重启前后首尾抽样仍为 340 与 457 像素。查看[恢复目录和历史](evidence/v143-save/installed-52128162442/review-52131564401/installed-v1112-restored.jpg)以及[安装版更新页](evidence/v143-save/installed-52128162442/review-52131564401/installed-version-settings.jpg)，[官方接口](evidence/v143-save/installed-52128162442/review-52131564401/installer-network-preflight.json)返回 HTTP 200 和 v1.4.2。
- [9 份原始归档索引](evidence/v143-save/installed-52128162442/archives.json)记录归档 ID、字节数、SHA-256 和过期时间。全部已核对。在本机 .local/idle143/preserved 下按归档 ID 保留原始 ZIP，安装包没有提交入库。GitHub 最早到期时间为 2027-01-10 15:38:18 UTC。换机时须核对归档摘要，重建包须重新验收。

从原始归档 17983669935 和 17985443177 分别解压到独立目录 build 和 review，在仓库根目录使用 Node 22 只读复查。此命令仅核对传入文件，运行来源需与上方 GitHub 记录比对。

~~~powershell
node --permission --allow-fs-read=* scripts/import-community-release-review.mjs --verify-only --build-dir build --review-dir review --build-run 52128162442 --review-run 52131564401 --candidate-commit f43436f35442d066705acbc87789fe91be55492b --harness-commit f43436f35442d066705acbc87789fe91be55492b
~~~

### 封板判断

1. **仍是候选。** 真实 Windows S4 尚未验证。本机支持休眠，但当前账号无法管理 Hyper-V，仓库自托管运行器为 0。未中断用户电脑。需要在可安全中断的测试机上用第 11 步的原包，完成[第 22 步](V1_4_3_Development_and_Verification_2026-12-27.md#22-真实休眠取证准备与更新渠道复核)，核实系统日志、未保存草稿、继续输入、保存后重开、历史、长文位置和恢复后静置。普通睡眠、重启进程、最小化和合成事件均不能替代。
2. 生产更新观察按[现有契约](../scripts/lib/community-release-observation.mjs)保持 pending。当前官方 latest 为 v1.4.2，[更新工作流](../.github/workflows/windows-official-update.yml)必须在目标正式发布后才能核验 v1.4.2 到 v1.4.3，不能将覆盖升级计为应用内升级。没有提前发布或调整门槛。
3. 合成场景没有覆盖所有产品输入。手机往返只验证序列化，Android 真机、其他桌面系统和网络盘不在本轮 Windows 包的实机证据内。PDF.js 的构建期改动绑定 6.2.108，升级依赖时须重新验证，包含上述正常样本、慢页和旧来源场景。调试宿主的内存观察待进一步拆分。

### 最后审计

[安装证据与休眠记录工具提交 dbdf8569b](https://github.com/Longyuyeee/Long_Editor/commit/dbdf8569b62a11ad565df15a439ea1a8d30a0ff5)的[主线质量检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/52133521663)通过。本机开发审计 735 通过，0 失败，0 跳过。自 f43436f35 后产品代码没有变化。检查文档本地引用、归档、报告、工作树差异和 git diff --check，通过。本步只保留合成证据和交接记录，不导入发布资格。
