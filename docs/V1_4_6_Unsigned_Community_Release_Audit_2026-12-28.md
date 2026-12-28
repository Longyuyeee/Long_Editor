# Long编辑 1.4.6 · 整理文件前查看引用变化

当前开发目标：`1.5.0`。当前运行时版本：`1.4.6`。当前公开版本：`1.4.6`。当前阶段：**v1.4.6 已发布**。

Windows x64 社区版使用未签名 EXE 与 MSI（community-unsigned）。自动更新不可用时，保存并退出后可从正式发布页手动下载安装原类型软件包。企业签名渠道保持 releaseCandidate=false。

[本轮开发记录](V1_4_6_Reference_Impact_2026-12-28.md) · [更新说明](RELEASE_NOTES_v1.4.6.md) · [后续路线](Foundation_Roadmap_1_4_4_to_1_5_0_2026-12-28.md)

## 范围

资料库拖放、右键移动、改名和批量改名共用引用预览。关注取消、目标被占用、引用笔记被外部修改、未保存草稿、重试和撤销。真实 Windows S4 休眠与唤醒继续在发布后单独跟踪。

## 安装包验证

[源码](https://github.com/Longyuyeee/Long_Editor/commit/7e85ddba93584656c702f8e8c60b1e64b5c4c4ef) · [构建及完整回归](https://github.com/Longyuyeee/Long_Editor/actions/runs/52237362250) · [安装评审](https://github.com/Longyuyeee/Long_Editor/actions/runs/52241162172) · [Windows 安装版专项](https://github.com/Longyuyeee/Long_Editor/actions/runs/52241157492) · [报告与归档清单](evidence/v1.4.6-release/installed-audit.json)

- [第一次构建](https://github.com/Longyuyeee/Long_Editor/actions/runs/52235934315)停在 UX-36 的旧版错误格式断言。改名现在从结构化错误中取出具体原因。已同步检查引用预览参数和失败消息，保留了文件名校验及禁止覆盖的约束。
- 已在安装版用真实项目文件验证取消不写入、预览后外部修改会中止操作、重试重新检查、保留外部补写内容及更新相对链接。
- 在同一对 EXE 和 MSI 上核对全新安装、编辑保存、重新打开、从 1.4.5 覆盖安装，以及卸载后保留用户文件。两份安装包的 SHA-256 与构建回执一致。
- 安装版使用真实工作簿和 JSONC，核对 Summary 的 B2、字段值选中、切换标签后保留查询和刷新后定位到 `$.items[0].city`。对照原件确认查找没有写入文件。
- TXT、JSON、CSV 的普通保存和组合键分别核对，PDF 延迟插入测试耗时 538 毫秒。文件定位测试保留了后台标签及 CSV 草稿。Windows Server 上确认打开正确目录并找到目标文件，文件是否高亮仍取决于资源管理器。
- 共 11 份 Actions 归档，最早到期时间为 2027-01-11（UTC）。安装评审的 148 张原图随归档保存，仓库记录文件摘要。仅使用测试资料。

### 空闲时的资源占用

GitHub 托管 Windows 上各观察一次，单核占用只代表本次样本。

| 安装包 | 窗口状态 | 观察秒数 | 单核占用 | 新增帧数 |
| --- | --- | ---: | ---: | ---: |
| EXE | 可见 | 186.2 | 0.46% | 0 |
| EXE | 最小化 | 186.2 | 0.50% | 0 |
| EXE | 托盘 | 186.1 | 0.28% | 0 |
| MSI | 可见 | 186.1 | 0.46% | 0 |
| MSI | 最小化 | 186.0 | 0.50% | 0 |
| MSI | 托盘 | 186.0 | 0.24% | 0 |

## 正式发布

[GitHub Release](https://github.com/Longyuyeee/Long_Editor/releases/tag/v1.4.6) · [发布回执](evidence/v1.4.6-release/release-receipt.json) · [最终安装包摘要](evidence/v1.4.6-release/SHA256SUMS.txt)

- **正式更新已通过。** [Windows 官方更新流程](https://github.com/Longyuyeee/Long_Editor/actions/runs/52244787048)从已安装的 1.4.5 EXE 在应用内确认，下载、核对并安装 1.4.6，自动重启成功。安装后与卸载后均保留测试资料和配置。[12 项检查报告](evidence/v1.4.6-release/managed-updater-lifecycle-result.json)。发布回执保留发布时尚未观察的状态，最终结果见[更新记录](../shared/v1-4-6-managed-updater-lifecycle-policy.json)。
