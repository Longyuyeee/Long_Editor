# Long编辑 1.5.0 · 项目打包与接续

当前开发目标：`1.5.1`。当前运行时版本：`1.5.0`。当前公开版本：`1.5.0`。当前阶段：**v1.5.0 已发布**。

Windows x64 社区版使用未签名 EXE 与 MSI（community-unsigned）。自动更新不可用时，保存并退出后可从正式发布页手动下载安装原类型软件包。企业签名渠道保持 releaseCandidate=false。

[本轮开发记录](V1_5_0_Project_Handoff_2026-12-28.md) · [更新说明](RELEASE_NOTES_v1.5.0.md) · [开发路线](Foundation_Roadmap_1_4_4_to_1_5_0_2026-12-28.md)

## 范围

核对接收方仅需副本目录即可恢复阅读位置，原资料库离线时仍可查看文件、关系与附件。打包仅使用磁盘上保存的内容。复制出错不发布半成品目录。真实 Windows S4 休眠与唤醒继续在发布后单独跟踪。

## 安装包验证

[首轮跨机验证](https://github.com/Longyuyeee/Long_Editor/actions/runs/52252494511)发现接收端先定位到 PDF 第 3 页，随后又应用发送端的旧滚动距离，导致显示第 1 页。已修正为页码优先，仅在旧位置仍对应同一页时恢复偏移。[页面回归](../scripts/test-pdf-handoff-browser.mjs)覆盖两个窗口尺寸、适合宽度和有效页内偏移。另一次资源管理器测试因系统查询超过 25 秒中断，已延长等待时间，保留实际目录和文件检查。首轮安装包未发布。

[源码](https://github.com/Longyuyeee/Long_Editor/commit/01263a698c6d2b2b7e1775e9720d479df0286abc) · [构建及完整回归](https://github.com/Longyuyeee/Long_Editor/actions/runs/52253148123) · [安装评审](https://github.com/Longyuyeee/Long_Editor/actions/runs/52256992287) · [Windows 安装版专项](https://github.com/Longyuyeee/Long_Editor/actions/runs/52256987425) · [报告与归档清单](evidence/v1.5.0-release/installed-audit.json)

- 项目打包、工作现场和附件共 24 项 Rust 测试通过。2,000 项压力用例涵盖同名文件、缺失附件和补回后超限，另有复制中途源文件消失后重试的用例。
- [独立 Windows 交接测试](https://github.com/Longyuyeee/Long_Editor/actions/runs/52256996954)从 EXE 创建项目，在另一台安装 MSI 的主机上改名接收。发送端打开打包预览并检查阅读位置默认关闭。自动化使用实际原生命令指定输出目录及固定页码、工作表样本。接收端通过工作台真实控件导入后确认 Markdown、画布、Summary 工作表和 PDF 第 3 页。校验选中的五份资料、手动关系与现场记录共七个文件，摘要均相同，没有携带未引用附件和私人搜索。
- 在同一对 EXE 和 MSI 上核对全新安装、编辑保存、重新打开、从 1.4.6 覆盖安装，以及卸载后保留用户文件。两份安装包的 SHA-256 与构建回执一致。
- 安装版使用真实工作簿和 JSONC，核对 Summary 的 B2、字段值选中、切换标签后保留查询和刷新后定位到 `$.items[0].city`。对照原件确认查找没有写入文件。
- TXT、JSON、CSV 的普通保存和组合键分别核对，PDF 延迟插入测试耗时 371 毫秒。文件定位测试保留了后台标签及 CSV 草稿。Windows Server 上确认打开正确目录并找到目标文件，文件是否高亮仍取决于资源管理器。
- 共 14 份 Actions 归档，最早到期时间为 2027-01-04（UTC）。安装评审的 148 张原图随归档保存，仓库记录文件摘要。仅使用测试资料。

### 空闲时的资源占用

GitHub 托管 Windows 上各观察一次，单核占用只代表本次样本。

| 安装包 | 窗口状态 | 观察秒数 | 单核占用 | 新增帧数 |
| --- | --- | ---: | ---: | ---: |
| EXE | 可见 | 186.0 | 0.43% | 0 |
| EXE | 最小化 | 185.9 | 0.44% | 0 |
| EXE | 托盘 | 185.9 | 0.45% | 0 |
| MSI | 可见 | 185.9 | 0.40% | 0 |
| MSI | 最小化 | 185.8 | 0.38% | 0 |
| MSI | 托盘 | 185.8 | 0.45% | 0 |

## 正式发布

[GitHub Release](https://github.com/Longyuyeee/Long_Editor/releases/tag/v1.5.0) · [发布回执](evidence/v1.5.0-release/release-receipt.json) · [最终安装包摘要](evidence/v1.5.0-release/SHA256SUMS.txt)

- **正式更新已通过。** [Windows 官方更新流程](https://github.com/Longyuyeee/Long_Editor/actions/runs/52261396270)从已安装的 1.4.6 EXE 在应用内确认，下载、核对并安装 1.5.0，自动重启成功。安装后与卸载后均保留测试资料和配置。[12 项检查报告](evidence/v1.5.0-release/managed-updater-lifecycle-result.json)。发布回执保留发布时尚未观察的状态，最终结果见[更新记录](../shared/v1-5-0-managed-updater-lifecycle-policy.json)。
