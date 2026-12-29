# Long编辑 1.5.3 · 查找与整理

当前开发目标：`1.5.4`。当前运行时版本：`1.5.3`。当前公开版本：`1.5.3`。当前阶段：**v1.5.3 已发布**。

Windows x64 社区版沿用未签名 EXE 与 MSI（community-unsigned）。自动更新不可用时，请保存文稿后退出，从正式发布页手动下载安装同类型软件包。企业签名渠道保持 releaseCandidate=false。

[设计图](design/v1.5.3/README.md) · [更新说明](RELEASE_NOTES_v1.5.3.md) · [开发路线](Foundation_Roadmap_1_5_1_to_1_5_3_2026-12-28.md)

## 范围

1. 打开文档清单支持目录和文件名组合查找，显示当前、上一份和未保存状态，Ctrl+Tab 切回上一份文稿。
2. 搜索预览保留原来的侧边参考，按方向键浏览已加载结果，Esc 恢复焦点，Enter 沿用原搜索打开路径。
3. 文件拖动同时显示具体目录和前后位置，取消后还原选择和展开目录。跨目录移动沿用原来的草稿、收藏和显示样式接续。

## 验证

浏览器使用独立样例库和模拟的本地文件接口。通过 16 个标签与 14 个搜索结果的切换、未保存内容保留、预览进退和焦点恢复测试。拖动测试覆盖同目录排序、跨目录移动、悬停展开、取消和无效目标。测试入口为 scripts/test-browse153-browser.mjs 和 scripts/test-file-tree-drag-browser.mjs。

真实 Windows 休眠（S4）恢复继续发布后专项跟踪。Windows Server 打开所在文件夹可能不会自动高亮文件。

## Windows 安装验证

[构建](https://github.com/Longyuyeee/Long_Editor/actions/runs/52482234979) · [同一批安装包复核](https://github.com/Longyuyeee/Long_Editor/actions/runs/52486559585) · [安装与升级场景](https://github.com/Longyuyeee/Long_Editor/actions/runs/52486553936) · [详细记录](evidence/v1.5.3-release/installed-audit.json)

产品提交 `dd86120bfa040ec88c999a5b7ccb06b8a8bfa7b7`。EXE 和 MSI 均完成全新安装、重新打开、卸载及从 1.5.2 覆盖升级。隔离测试资料库中验证了标签切换后的工作簿修改、撤销、搜索定位、文档冲突和已移动原文件的草稿保护。安装检查与浏览器中的新增交互测试分别记录。

[GitHub 正式版](https://github.com/Longyuyeee/Long_Editor/releases/tag/v1.5.3) 于 [发布任务](https://github.com/Longyuyeee/Long_Editor/actions/runs/52489764211) 完成公开下载回读。EXE、MSI 和 SHA256SUMS.txt 的大小及 SHA-256 与本地核验结果一致。

[从公开版本 1.5.2 升级到 1.5.3](https://github.com/Longyuyeee/Long_Editor/actions/runs/52490284031) 的 12 项检查全部通过。包括提示用户确认、覆盖安装、自动重启以及覆盖安装和卸载后的测试资料库与配置保留。详见[更新报告](evidence/v1.5.3-release/managed-updater-lifecycle-result.json)。
