# Long编辑 1.5.1 · 看清交接范围

当前开发目标：`1.5.2`。当前运行时版本：`1.5.1`。当前公开版本：`1.5.1`。当前阶段：**v1.5.1 已发布**。

Windows x64 社区版使用未签名 EXE 与 MSI（community-unsigned）。自动更新不可用时，保存并退出后可从正式发布页手动下载安装原类型软件包。企业签名渠道保持 releaseCandidate=false。

[本轮开发记录](V1_5_1_Project_Selection_2026-12-28.md) · [更新说明](RELEASE_NOTES_v1.5.1.md) · [开发路线](Foundation_Roadmap_1_5_1_to_1_5_3_2026-12-28.md)

## 范围

在打包窗口核对选中的文件与关联来源。筛选和翻页不得改变勾选结果。排除一篇文档后检查附件、手动关系与循环引用。真实 Windows S4 休眠与唤醒继续在发布后单独跟踪。

## 安装包验证

[源码](https://github.com/Longyuyeee/Long_Editor/commit/7529b7b7cca015c1e5581c45dcfdba54ea02233a) · [构建及完整回归](https://github.com/Longyuyeee/Long_Editor/actions/runs/52262781407) · [安装评审](https://github.com/Longyuyeee/Long_Editor/actions/runs/52266098815) · [Windows 安装版专项](https://github.com/Longyuyeee/Long_Editor/actions/runs/52266092084) · [报告与归档清单](evidence/v1.5.1-release/installed-audit.json)

- 4 项原生项目打包测试和 12 项现场与关联范围测试通过。浏览器用模拟文件命令检查 2,000 项清单，覆盖 480×520 和 1440×900 的布局、按目录查找、来源、筛选范围外仍勾选的项目、失去来源的附件、草稿隔离和失败重试。
- [独立 Windows 交接测试](https://github.com/Longyuyeee/Long_Editor/actions/runs/52266106975)在 EXE 安装环境中打开含 61 项的清单，在 680×560 下核对同名文件、筛选外已选数量和「查看已选」。排除笔记及失去来源的两项附件后，核对实际导出仅保留画布、手动关联的工作簿和关系记录。
- 完整项目通过原生命令指定目标目录、固定 PDF 页码和工作表。另一台安装 MSI 的主机从不同盘符导入该项目，使用工作台控件打开 Markdown、画布、Summary 工作表和 PDF 第 3 页。五份资料、手动关系与现场记录共七个文件的摘要一致，未携带未引用附件和私人搜索。
- 在同一对 EXE 和 MSI 上核对全新安装、编辑保存、重新打开、从 1.5.0 覆盖安装，以及卸载后保留用户文件。两份安装包的 SHA-256 与构建回执一致。
- 安装版使用真实工作簿和 JSONC，核对 Summary 的 B2、字段值选中、切换标签后保留查询和刷新后定位到 `$.items[0].city`。对照原件确认查找没有写入文件。
- TXT、JSON、CSV 的普通保存和组合键分别核对，PDF 延迟插入测试耗时 478 毫秒。文件定位测试保留了后台标签及 CSV 草稿。Windows Server 上确认打开正确目录并找到目标文件，文件是否高亮仍取决于资源管理器。
- 共 14 份 Actions 归档，最早到期时间为 2027-01-04（UTC）。安装评审的 148 张原图随归档保存，仓库记录文件摘要。仅使用测试资料。

### 空闲时的资源占用

GitHub 托管 Windows 上各观察一次，单核占用只代表本次样本。

| 安装包 | 窗口状态 | 观察秒数 | 单核占用 | 新增帧数 |
| --- | --- | ---: | ---: | ---: |
| EXE | 可见 | 186.1 | 0.55% | 0 |
| EXE | 最小化 | 186.0 | 0.59% | 0 |
| EXE | 托盘 | 186.0 | 0.60% | 0 |
| MSI | 可见 | 185.8 | 0.35% | 0 |
| MSI | 最小化 | 185.7 | 0.39% | 0 |
| MSI | 托盘 | 185.7 | 0.25% | 0 |

## 正式发布

[GitHub Release](https://github.com/Longyuyeee/Long_Editor/releases/tag/v1.5.1) · [发布回执](evidence/v1.5.1-release/release-receipt.json) · [最终安装包摘要](evidence/v1.5.1-release/SHA256SUMS.txt)

- **正式更新已通过。** [Windows 官方更新流程](https://github.com/Longyuyeee/Long_Editor/actions/runs/52422000811)从已安装的 1.5.0 EXE 在应用内确认，下载、核对并安装 1.5.1，自动重启成功。安装后与卸载后均保留测试资料和配置。[12 项检查报告](evidence/v1.5.1-release/managed-updater-lifecycle-result.json)。发布回执保留发布时尚未观察的状态，最终结果见[更新记录](../shared/v1-5-1-managed-updater-lifecycle-policy.json)。
