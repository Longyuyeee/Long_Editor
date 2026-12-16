# Long编辑 1.4.0 桌面版发布记录

当前开发目标：`1.4.1`。当前运行时版本：`1.4.0`。当前公开版本：`1.4.0`。当前阶段：**v1.4.0 已发布**。

## 发布范围

- [使用说明](RELEASE_NOTES_v1.4.0.md) · [项目操作与格式边界](V1_4_0_Project_Workflow_2026-12-15.md) · [界面实拍](design/v1.4.0/workspace-design/README.md)
- 从 1.3.16 直接升级。1.3.17 至 1.3.24 为开发步骤。此版本包含链接修正、打开文件夹、预览与手选集合、来源核对、对照工作区、打包交接及外观重构。
- Windows x64 使用未签名社区渠道 `community-unsigned`，企业签名候选标识维持 `releaseCandidate=false`。保留原安装标识、安装方式与 SHA-256 校验。旧版更新器仅接受原仓库路径，遇到地址校验失败需要手动下载安装。

## 功能验证

- 在临时资料库运行 `test-v1318-native-workflows.mjs`、`test-v140-native-workflows.mjs`。已检查连续预览、草稿、临时集合、重命名和移动、D9 来源定位、核对第二个引用、撤销、未保存工作簿的合并保护、分栏重启恢复，以及原库移走后在导出目录打开引用。
- 界面重构期间完成 96 组完整窗口检查，复查三种布局在 1440、920 和 780 像素宽度下的设置导航及减少动效。正常过渡随速度偏好变化，连续切换只保留当前指示线。
- 通过开发回归、Windows 输入修复版本检查、更新器检查及 38 项针对性测试。DOMPurify 更新至 3.5.1 后，生产依赖审计报告 0 个漏洞。首次使用旧锁文件的构建不用于发布。
- 已运行的工作区测试使用临时文件。用户现场的长文输入及跨机器交接未逐项重演，旧版经更新器自动升级的结果另行跟踪。

## 公开下载与复核

- [Windows v1.4.0](https://github.com/Longyuyeee/Long_Editor/releases/tag/v1.4.0) 对应提交 [67140f0d9](https://github.com/Longyuyeee/Long_Editor/commit/67140f0d94ae198e6535d3da337c96da5228da95)。在本机从发布代码构建 EXE 与 MSI。打包完成后的变更仅涉及测试、发布脚本和文档。发布后从公开链接重新下载两个安装包和 SHA256SUMS.txt，三份文件与本地逐字节一致。见[发布回执](evidence/v1.4.0-release/release-receipt.json)。
- [隔离安装验证](https://github.com/Longyuyeee/Long_Editor/actions/runs/49756247546) 使用本次上传的安装包。MSI 全新安装、EXE 从 1.3.16 覆盖升级，均检查已安装程序的哈希、WebView 来源和 Markdown 内容。升级、卸载、回退与保留数据共 22 项，工作区 18 项，路由 11 项，管理数据恢复 7 项。详见[安装验证清单](evidence/v1.4.0-release/artifact-manifest.json)。本轮采集了 25 类运行报告，历史报告单独列出。
- [质量检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/49756235873) · [Windows 输入与焦点](https://github.com/Longyuyeee/Long_Editor/actions/runs/49756236547)。本机 Rust 全量并行运行时，两项计时测试首次超时，单独复测均通过。复杂工作簿在高负载下写入约 7.3 秒，单项复测以略高于正常的进程优先级运行，第二次写入 5.421 秒，接近 5.5 秒上限。后续继续检查大文件保存耗时。
- 已验证安装包覆盖升级。尚未验证从 1.3.16 在应用内完成下载、安装和重启。上一版若无法识别仓库新地址，请先保存并退出，再从官方发布页手动下载安装。
