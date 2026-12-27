# v1.4.3 · PDF 来源与跨页草稿验证

沿用[第七轮评审](Source_and_Draft_Compatibility_Review_2026-12-27.md)。只使用合成资料及隔离窗口。以实际磁盘、页面与跨页状态为准，未发布。

## 01 原因复现与回归门槛

以 e68e7644b 为起点。Node 22 通过 CDP 在独立桌面用真实文件树进入已修改但未保存的 Markdown。转入 480 美元版 PDF，写页评论、整理、选择原草稿，核对插入后磁盘未被代存，Ctrl+S 后复读文件。然后在库外模拟 PDF 生成器追加原有修订字节，把 480 改成 620，重新从文件树打开。保留原 PDF、旧评论，并要求明确警告及禁止直接引用旧版。

首次展开系统下拉框后 CDP 按键无法选中目标，改用 Tab 聚焦和方向键，仍核对目标文件名。正式[回归流程](../scripts/lib/installed-pdf-drafts.mjs)在修复前得到[五项失败](evidence/v143-pdf-drafts/baseline.json)，插入、保存、警告、引用保护、编辑保护均未通过。原件和批注文件保持原样。纳入候选 EXE 与 EXE/MSI 升级测试，保留既有断言、等待时长和公开版对照。

## 02 原件与批注核对

在 d50d6de6a 基础上修改。小文件使用交给阅读器的同一组字节，大文件保留原来的分段读取，已有批注时或首次保存时流式计算，切页可取消未完成的读取。文件标记用于检查打开期间的变化，不能代替持久化的 SHA-256。批注和版本号来自同一组字节，首次写入不能覆盖，预览后复制、追加、另存均复核版本。旧批注只读，核对后走原有菜单“批注历史与保存 → 核对并关联旧批注”，备份完整旧记录到同级 .longedit-annotations-<记录摘要>.bak。文件大小或第一标识不符时不给关联入口。旧版客户端若丢失字段，下次仍须核对。

Windows WebView2 隔离调试窗口与生产前端，实查[新版警告](evidence/v143-pdf-drafts/changed.png)、[关联确认](evidence/v143-pdf-drafts/legacy.png)。[同长度同时间替换](evidence/v143-pdf-drafts/same.json)未写入过期评论，[离开后重开](evidence/v143-pdf-drafts/reopened.json)旧评论可见，禁止新增。[旧记录](evidence/v143-pdf-drafts/legacy.json)逐字节备份，预览时外改批注后拒绝复制。[分步回归](evidence/v143-pdf-drafts/after-source.json)仍有两项失败，提示不能代表内容已插入。Rust PDF 73 项通过，npm run build 通过。四个浏览器模拟桥按实测 PDF 字节提供新字段，原断言保留。截图之后另加强禁用按钮样式和离页收尾，随下一步复查。未将调试窗口计作安装包验收。
