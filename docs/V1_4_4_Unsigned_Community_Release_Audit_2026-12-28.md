# Long编辑 1.4.4 · 文件定位与草稿保护

当前开发目标：`1.4.5`。当前运行时版本：`1.4.4`。当前公开版本：`1.4.4`。当前阶段：**v1.4.4 已发布**。

Windows x64 社区版采用 community-unsigned，系统可能提示「未知发布者」。企业签名渠道保持 releaseCandidate=false。自动更新无法完成时，保存并退出后可从官方发布页手动下载安装同类型软件包。

[本轮开发记录](V1_4_4_File_Management_2026-12-28.md) · [更新说明](RELEASE_NOTES_v1.4.4.md) · [后续路线](Foundation_Roadmap_1_4_4_to_1_5_0_2026-12-28.md)

## 检查范围

保留上版文件、备份、历史、工作现场、DOCX 及安装后工作流检查。使用全新 Windows 环境分别安装 EXE 和 MSI，核对从 1.4.3 覆盖升级、双窗口冲突、移动后另存入口、保留草稿、资源管理器选中目标和空闲表现。核对后仅发布经过测试的原包。

## 安装版结果

[冻结源码](https://github.com/Longyuyeee/Long_Editor/commit/9e42ae236091585e424ce6d1f6ce262d266f8459) · [构建与 Rust 回归](https://github.com/Longyuyeee/Long_Editor/actions/runs/52218025003) · [安装流程](https://github.com/Longyuyeee/Long_Editor/actions/runs/52221957491) · [安装后实际操作](https://github.com/Longyuyeee/Long_Editor/actions/runs/52224138100)

- 首次构建在结构化编辑的测试环境中缺少共用冲突识别模块。补齐真实模块加载后重新构建，未跳过保存检查。
- 安装评审通过 22 项安装生命周期检查、18 项工作区检查、11 条页面路径、7 项回滚检查，失败 0 项。
- Windows x64 的 EXE 与 MSI 均完成全新安装、重新打开和卸载后文件检查。从 1.4.3 覆盖升级后，长文继续输入、结构化文件保护、双窗口保留双方修改，以及原件被移走后继续编辑均通过。
- 首次标签验证在 CSV 写盘后、界面收到保存回执前取了标签文字。[修正检查](https://github.com/Longyuyeee/Long_Editor/commit/bd242c17e28443e7bfce00228d1bb55ea4c21251)等待上一次保存完成，再单独输入新值。沿用同一安装包，确认右键后台标签定位时前台 CSV 的新输入及未保存标记保留、原文件未改，焦点在文件树时不会误写，回到单元格按 Ctrl+S 后才写回。TXT、JSON、CSV 分别检查了 Ctrl+Shift+S 不写回和 Ctrl+S 正常保存。
- 另存入口与保留草稿在安装程序中核对。原生保存窗口的确认和取消用模拟调用覆盖，新副本和拒绝覆盖用文件系统单元测试核对。未对真实用户资料执行移动、卸载或休眠。

- 资源管理器分开记录打开目录和选中文件。Windows Server 26100 安装版从其他目录打开了目标目录，目录内已找到目标文件，但 Shell 没有报告高亮选中。早期测试要求两者同时满足，因此未通过。调整后仍要求桌面版选中目标，服务器需打开准确目录并能按名称找到同一个文件。Windows 11 家庭版 26300 另用项目锁定的 tauri-plugin-opener 2.5.3，调用 reveal_items_in_dir 验证普通路径和扩展路径各一个中文文件。两次在独立的测试目录中都只选中了指定文件。这是本机插件验证，未在本机覆盖安装。
- [先前的一次 EXE 升级任务](https://github.com/Longyuyeee/Long_Editor/actions/runs/52221953478)在最小化采样后调用 Runtime.evaluate 发生 20 秒超时，没有确认原因。随后同一包的覆盖升级、托盘恢复和继续输入均通过，保留观察。

下表记录每种状态连续至少 180 秒的单核占用比例和新增帧数。运行环境为 GitHub 托管 Windows，数据仅代表本次样本。

| 安装包 | 窗口可见 | 最小化 | 托盘 |
| --- | --- | --- | --- |
| EXE | 0.50% · 0 帧 | 0.44% · 0 帧 | 0.54% · 0 帧 |
| MSI | 0.49% · 0 帧 | 0.45% · 0 帧 | 0.24% · 0 帧 |

[安装记录和归档校验值](evidence/v1.4.4-release/installed-audit.json)包含九份归档的摘要。安装评审的 148 张截图保存在原始 GitHub Actions 归档，仓库记录文件摘要与验证报告。

## 发布后跟踪

- 真实 Windows S4 休眠唤醒未验证。需在允许中断的测试机上核对未保存文字、光标、继续编辑、保存和撤销。[跟踪步骤](Foundation_Roadmap_1_4_4_to_1_5_0_2026-12-28.md#持续跟踪)
- **正式更新已通过。** [Windows 官方更新流程](https://github.com/Longyuyeee/Long_Editor/actions/runs/52226237840)从已安装的 1.4.3 EXE 在应用内确认，下载、核对并安装 1.4.4，自动重启成功。安装后与卸载后均保留测试资料和配置。[12 项检查报告](evidence/v1.4.4-release/managed-updater-lifecycle-result.json)。发布回执保留发布时尚未观察的状态，最终结果见[更新记录](../shared/v1-4-4-managed-updater-lifecycle-policy.json)。
