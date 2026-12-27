# v1.4.3 保存安全专项开发记录

接续[第六轮评审](Command_and_Save_Compatibility_Review_2026-12-27.md)。原安装包不再对应修复后的源码。公开版仍为 v1.4.2，原有安装、恢复、真实休眠和生产升级要求保留。下列记录中的 source 为测试时的父提交，改动与证据一起提交。使用生成的出差行程、费用和回执，独立 Windows 桌面、WebView2、独立配置与资料库、调试宿主和生产构建前端。Playwright 经 CDP 模拟焦点，未接管日常桌面。文件写入计数来自 WebView2 实际发出的原生请求，同时读回文件。开发记录不能替代安装版验收。

## 01 保存快捷键

- [v1.4.2 标签前端对照](evidence/v143-save/tag142/checks.json)在 1.4.3 调试宿主中用 Ctrl+Shift+S 修改了 TXT、JSON、CSV 原件。旧版安装包仍需单独检查。与[上轮记录](evidence/command-review-2026-12-27/observations.json)一致。
- 在挂载页面前安装窗口捕获保护，组合键、重复、输入法、弹窗、命令面板及已消费事件不交给文档保存。普通保存由实际编辑器认领，已消费事件不能再次认领。此次接入资料库 Markdown、文本、结构化与表格，保留原写入函数和冲突保护。
- [复测](evidence/v143-save/shortcuts/checks.json)逐份修改 9 个样本，按 Ctrl+Shift+S、Ctrl+Alt+S、小写组合键，补充模拟组合输入、重复、229 和已消费事件。Ctrl+P 输入“>历史”再 Ctrl+S，[面板仍在且编辑未丢失](evidence/v143-save/shortcuts/panel.png)。上述操作零写入。Esc 后普通 Ctrl+S 各一次写入并核对内容，见 [JSON](evidence/v143-save/shortcuts/json-saved.png)与[回执](evidence/v143-save/shortcuts/csv-saved.png)。7 份支持文本版本的文档均从 0 到 2 条。SVG 和 CSV 的 list_history 明确拒绝，对两者验证拒绝和无历史写入。库外 3 个同名样本保持库内原件不变，外部 Markdown 在本步用按钮正向验证。
- 第一次历史检查在 SVG 遇到真实的格式限制，随后将拒绝也纳入断言。单测发现捕获监听移除问题，改用对称的 capture 选项。首次开发审计因结构化测试运行环境缺少新增导入失败，已接入真实模块，原断言保留。
- npm run build、node scripts/check-current-development-audit.mjs（721 通过，0 失败，0 跳过）、node scripts/check-format-contract.mjs 和 git diff --check 通过。新增 scripts/test-save-shortcut.mjs 纳入开发审计。

## 02 对齐命令、按钮和普通快捷键

- 结构化会话按实际持有的文档和加载代次提供保存命令，复用已有诊断、签名及历史流程。外部 Markdown 快捷键与命令共用按钮的写入函数。无未保存内容时文本、结构化与表格不再提供空的保存命令，保存反馈带文件名。[费用 JSON](evidence/v143-save/commands/json-command.png) · [保存后](evidence/v143-save/commands/json-saved.png) · [外部 Markdown](evidence/v143-save/commands/outside-md-command.png)。
- 首轮实测发现 Vditor 在撤销延迟后才通知输入，外部 Markdown 输入后 450 毫秒按钮仍不可点。改为正文输入立即标记，保留延迟回调核对撤销与原文。未延长验收等待。另发现[命令面板阻挡外部确认](evidence/v143-save/before/outside-csv-confirm.png)，命令通过校验后先关闭面板再由编辑器处理。[修复后的同一场景](evidence/v143-save/commands/outside-csv-confirm.png)可以真实点击取消和确认。修正测试定位时同时识别按钮的“已保存”和“保存”状态。
- [实测 11 组](evidence/v143-save/commands/checks.json)覆盖库内 TXT、JSON、JSONC、YAML、XML、SVG、TOML、CSV 和三个库外同名文件 MD、CSV、JSON。改成周五、周六、周日或三种交通方式，依次用面板、按钮、快捷键，每次确认后只有一条原件写入请求。全部重新加载并核对正文。外部 CSV 另测取消不写入、保留草稿后重试。
- 结构化会话回归增加加载中、保存中、未修改、只读、旧命令、写入期间继续输入与卸载检查。修复构建中发现的模板字符串与文件名类型问题后，npm run build、开发审计 722 通过（无失败或跳过）、外部工作区与格式契约、git diff --check 通过。
