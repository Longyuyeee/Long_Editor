# v1.5.5 封板后专项复测 · 2026-12-31

[原始封板记录](V1_5_5_Unsigned_Community_Release_Audit_2026-12-30.md)对应产品 `f717a6307`、构建 `52827521774`、复核 `52841521246`。这里单独记录补测，原报告和安装包不变。所有工作资料都为临时构造。

## 1. 休眠前的核对

现有观察器只接受 1.4.3。保留原入口的版本和发布校验，共用只读采样程序。新增 [1.5.5 观察入口](../scripts/observe-v155-hibernate.ps1)，核对构建、复核、干净安装报告、安装包和进程文件。两个封板包分别通过包校验，并都拒绝了错误进程。早期构建 `52815795757` 的两份同版本包及 1.5.4 EXE 均被拒绝。`pwsh -File scripts/test-hibernate-observation.ps1` 的合成正例和 14 个反例通过。

**真实 S4 未验。** 本机支持休眠，但无权限使用独立 Hyper-V 测试机。保持日常电脑在线。后续只在可中断的测试机安装上述原包，按[第 22 步](V1_4_3_Development_and_Verification_2026-12-27.md#22-真实休眠取证准备与更新渠道复核)准备原始笔记和未保存修改，运行 `pwsh -File scripts/observe-v155-hibernate.ps1 -EditorProcess <应用PID> -Installer <安装包路径> -Fixture <出差安排.markdown路径>`。记录仅核对进程、磁盘及一次真实 S4 事件，另须检查唤醒后的草稿、光标、继续输入、撤销、保存重开、历史和阅读位置。

## 2. 回车选字会提前改名，重新开板

在原生 WebView2 里选中文件名的前两个字，输入 huiyi。组合输入时按下 Process（229），确认“会议”后松开 Enter，松键事件已经没有 isComposing。旧界面在松键时提交。原先的“参考.md”已被改成“会议.md”，带两处引用的“方案.md”则提前打开了引用确认框。构建 52827521774 暂停发布，社区候选退回质量检查阶段。

改为只在独立按下 Enter 时提交，跳过正在组词、229、已经处理及长按重复事件。保留按钮和原有引用确认。修复后用 `node scripts/test-v140-native-workflows.mjs --ime-enter` 在临时资料库验证。当前电脑使用专属隐藏桌面和本地前端服务端口，未操作日常桌面。

- [选词后](design/v1.5.5/ime-confirm.png)仍能续写文件名，磁盘保留原名。再按一次 Enter 才改名。[引用确认](design/v1.5.5/ime-rename-review.png)前逐字核对引用原文，确认后两条链接都使用 URL 编码指向新文件，笔记正文未改。初次测试误把中文原字当作链接的存储格式，查明实际编码后，仍逐字比较完整文件。
- JSON [重命名](design/v1.5.5/ime-json-preview.png)和复制字段各自等待第二次 Enter 才显示差异，取消后文件字节不变。设置页使用测试替身计数，选词没有调用保存，独立回车调用一次，未写入系统凭据。另查两份 CRLF 笔记取消候选、确认后立即按 Ctrl+S 或点保存、关闭重开，正文及换行相符。
- 本地发布检查通过。以上模拟 Windows 输入事件序列。隔离窗口虽加载搜狗模块，但定向按键只产生拉丁字母，WebView2 模拟的 compositionend 也不带受信任标记。第三方输入法原生候选窗仍未验，不计为通过。

## 3. 外部 Office 实测

固定产品提交 `25f7443c6`。默认后端任务中需外部软件的 5 项仍按原规则跳过，本次单独以 `cargo test --locked --manifest-path src-tauri/Cargo.toml --lib <筛选名> -- --ignored --nocapture` 运行，四组为 2、1、1、1 项，失败 0。[测试名、程序版本与校验值](evidence/v155-extended/office.json)均来自本地隔离样本，不改变托管任务的计数。

| 实际操作 | 核对结果 |
| --- | --- |
| 把旧 DOC、XLS、PPT 交给产品转换 | 通过产品隔离目录转为 DOCX、XLSX、PPTX，检查输出和原件 |
| 修改 ODS 中被公式引用的数值，再用 Calc 打开 | 原有公式和缓存 50 保留。Calc 重算为 92.5，命名样式的填充色、文字色符合预期，原件未变 |
| 分别在 Impress 和 PowerPoint 制作 ODP，导出并保存新副本 | 两种输出路径的文件逐字节校验一致。PowerPoint 重开找到新文字和未修改文字，原标记消失，演讲者备注保留。Impress 可将两份副本渲染成 PDF。复杂页拒绝编辑，已有文件拒绝覆盖 |

工具来自通过签名和 SHA-256 核验的 LibreOffice 26.8.4.1，解压至临时目录，仅测试进程通过 PATH 发现。PowerPoint 16.0 采用一个无窗口实例，未接管已有文稿。旧脚本退出后立即重启应用时，两次被额外的进程占用检查拦下。改用同一实例分别关闭并重开文稿。沿用 [ODS 断言](../scripts/run-post-v115-m1cc-ods-formula-style-audit.ps1)和 [ODP 断言](../scripts/run-post-v116-m5-2-odp-simple-slide-copy-audit.ps1)，调整本地工具路径和输出目录，额外为导出测试分配独立目标。仅提交本轮实测字段，不沿用旧里程碑的开发结论。
