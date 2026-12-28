# Long编辑 1.4.5 · 从搜索结果回到原文

当前开发目标：`1.4.6`。当前运行时版本：`1.4.5`。当前公开版本：`1.4.5`。当前阶段：**v1.4.5 已发布**。

Windows x64 社区版使用未签名 EXE 与 MSI（community-unsigned）。自动更新不可用时，保存并退出后可从正式发布页手动下载安装原类型软件包。企业签名渠道保持 releaseCandidate=false。

[本轮开发记录](V1_4_5_Search_Positions_2026-12-28.md) · [更新说明](RELEASE_NOTES_v1.4.5.md) · [后续路线](Foundation_Roadmap_1_4_4_to_1_5_0_2026-12-28.md)

## 范围

复用现有搜索结果按钮和资料库刷新工具，覆盖 XLSX、JSON、JSONC、Markdown 和普通文本。对照真实工作簿检查原始行列，核对 JSON 键和值、刷新后的定位、返回列表和待确认输入。沿用 1.4.4 的文件、保存、双窗口、资料库、备份和工作现场验证。

真实 Windows S4 休眠与唤醒仍按发布后专项跟踪，不包含在常规安装或托盘恢复验证中。

## 安装包验证

[源码](https://github.com/Longyuyeee/Long_Editor/commit/50f79e54171a74a35a5de1dee079f605f70a5e19) · [构建及完整回归](https://github.com/Longyuyeee/Long_Editor/actions/runs/52227601814) · [安装评审](https://github.com/Longyuyeee/Long_Editor/actions/runs/52231265214) · [Windows 安装版专项](https://github.com/Longyuyeee/Long_Editor/actions/runs/52231261012) · [报告与归档清单](evidence/v1.4.5-release/installed-audit.json)

- 已安装应用通过 18 项工作区检查和 11 条页面路径，详见[安装验证清单](evidence/v1.4.5-release/artifact-manifest.json)。
- 在同一对 EXE 和 MSI 上核对全新安装、编辑保存、重新打开、从 1.4.4 覆盖安装，以及卸载后保留用户文件。两份安装包的 SHA-256 与构建回执一致。
- 安装版使用真实工作簿和 JSONC，核对 Summary 的 B2、字段值选中、切换标签后保留查询和刷新后定位到 `$.items[0].city`。对照原件确认查找没有写入文件。
- TXT、JSON、CSV 的普通保存和组合键分别核对，PDF 延迟插入测试耗时 460 毫秒。文件定位测试保留了后台标签及 CSV 草稿。Windows Server 上确认打开正确目录并找到目标文件，文件是否高亮仍取决于资源管理器。
- [首次检查](https://github.com/Longyuyeee/Long_Editor/actions/runs/52231261012/job/161519410152)在 Ctrl+S 后轮询 CSV 时遇到一次 ENOENT。写入路径会先移走旧文件再放入新文件，恰好在两次改名之间读盘可能短暂找不到原路径。仅复跑该任务，安装包和检查脚本均未更改，复跑通过了写入内容、后台定位及未保存修改保护检查。1.4.6 的检查将等保存回执再读盘，保留逐字节核对。
- 共 10 份 Actions 归档，最早到期时间为 2027-01-11（UTC）。安装评审的 148 张原图随归档保存，仓库记录文件摘要。仅使用测试资料。

### 空闲时的资源占用

GitHub 托管 Windows 上各观察一次，单核占用只代表本次样本。

| 安装包 | 窗口状态 | 观察秒数 | 单核占用 | 新增帧数 |
| --- | --- | ---: | ---: | ---: |
| EXE | 可见 | 186.0 | 0.49% | 0 |
| EXE | 最小化 | 186.0 | 0.48% | 0 |
| EXE | 托盘 | 186.0 | 0.29% | 0 |
| MSI | 可见 | 185.9 | 0.52% | 0 |
| MSI | 最小化 | 186.1 | 0.39% | 0 |
| MSI | 托盘 | 185.9 | 0.04% | 0 |

## 正式发布

[GitHub Release](https://github.com/Longyuyeee/Long_Editor/releases/tag/v1.4.5) · [发布回执](evidence/v1.4.5-release/release-receipt.json) · [最终安装包摘要](evidence/v1.4.5-release/SHA256SUMS.txt)

- **正式更新已通过。** [Windows 官方更新流程](https://github.com/Longyuyeee/Long_Editor/actions/runs/52234563906)从已安装的 1.4.4 EXE 在应用内确认，下载、核对并安装 1.4.5，自动重启成功。安装后与卸载后均保留测试资料和配置。[12 项检查报告](evidence/v1.4.5-release/managed-updater-lifecycle-result.json)。发布回执保留发布时尚未观察的状态，最终结果见[更新记录](../shared/v1-4-5-managed-updater-lifecycle-policy.json)。
