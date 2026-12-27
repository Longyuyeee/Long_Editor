# v1.4.3 保存安全专项开发记录

接续[第六轮评审](Command_and_Save_Compatibility_Review_2026-12-27.md)。原安装包不再对应修复后的源码。公开版仍为 v1.4.2，原有安装、恢复、真实休眠和生产升级要求保留。下列记录中的 source 为测试时的父提交，改动与证据一起提交。使用生成的出差行程、费用和回执，独立 Windows 桌面、WebView2、独立配置与资料库、调试宿主和生产构建前端。Playwright 经 CDP 模拟焦点，未接管日常桌面。文件写入计数来自 WebView2 实际发出的原生请求，同时读回文件。开发记录不能替代安装版验收。

## 01 保存快捷键

- [v1.4.2 标签前端对照](evidence/v143-save/tag142/checks.json)在 1.4.3 调试宿主中用 Ctrl+Shift+S 修改了 TXT、JSON、CSV 原件。旧版安装包仍需单独检查。与[上轮记录](evidence/command-review-2026-12-27/observations.json)一致。
- 在挂载页面前安装窗口捕获保护，组合键、重复、输入法、弹窗、命令面板及已消费事件不交给文档保存。普通保存由实际编辑器认领，已消费事件不能再次认领。此次接入资料库 Markdown、文本、结构化与表格，保留原写入函数和冲突保护。
- [复测](evidence/v143-save/shortcuts/checks.json)逐份修改 9 个样本，按 Ctrl+Shift+S、Ctrl+Alt+S、小写组合键，补充模拟组合输入、重复、229 和已消费事件。Ctrl+P 输入“>历史”再 Ctrl+S，[面板仍在且编辑未丢失](evidence/v143-save/shortcuts/panel.png)。上述操作零写入。Esc 后普通 Ctrl+S 各一次写入并核对内容，见 [JSON](evidence/v143-save/shortcuts/json-saved.png)与[回执](evidence/v143-save/shortcuts/csv-saved.png)。7 份支持文本版本的文档均从 0 到 2 条。SVG 和 CSV 的 list_history 明确拒绝，对两者验证拒绝和无历史写入。库外 3 个同名样本保持库内原件不变，外部 Markdown 在本步用按钮正向验证。
- 第一次历史检查在 SVG 遇到真实的格式限制，随后将拒绝也纳入断言。单测发现捕获监听移除问题，改用对称的 capture 选项。首次开发审计因结构化测试运行环境缺少新增导入失败，已接入真实模块，原断言保留。
- npm run build、node scripts/check-current-development-audit.mjs（721 通过，0 失败，0 跳过）、node scripts/check-format-contract.mjs 和 git diff --check 通过。新增 scripts/test-save-shortcut.mjs 纳入开发审计。
