# v1.4.3 · PDF 来源与跨页草稿验证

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
