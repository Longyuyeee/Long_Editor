# 1.4.0 · 从写方案到交接项目

当前开发目标：`1.4.1`。当前运行时版本：`1.4.0`。当前公开版本：`1.4.0`。当前阶段：**v1.4.0 已发布**。

2026-12-16 · Windows 桌面版 · [分版清单](Foundation_Deepening_Roadmap_1_3_17_to_1_4_0_2026-12-15.md) · [当前版本记录](../shared/development-version-policy.json)

[下载 Windows 版](https://github.com/Longyuyeee/Long_Editor/releases/tag/v1.4.0) · [界面与布局实拍](design/v1.4.0/workspace-design/README.md) · [验证记录](V1_4_0_Unsigned_Community_Release_Audit_2026-12-16.md)

## 试用一份项目

1. **选资料**　在资料库打开已有项目文件夹，选中文件按空格预览，用方向键切换。把方案、属性表和地图选中，右键放进临时集合，之后可命名保留。
2. **找出处**　打开方案，在「关系」里看相关资料和哪些文件引用了它。同一文件里的多处引用可以展开。手动关系沿用原有编辑入口，修改正文链接要回到相应位置。
3. **带着来源复制**　在 Markdown 所见模式右键段落或选中文字。也可以在「角色属性.xlsx」的「战士」工作表右键 D9，选「复制值及来源」，粘贴到方案。正文显示数值、文件名和位置。点来源返回单元格。表格和 JSON 字段也有该入口。插入地图可在文件树右键图片选「插入当前笔记」。
4. **只改一处**　当 D9 从 120 改为 135，右键方案中的第二个引用，选择「核对来源…」。比较前后值，点「仅更新此处」后检查第一处仍为 120。可以撤销，保存仍由用户决定。来源变动或位置不明确时，请重新定位，在来源中复制新位置后粘贴到核对框。
5. **对照编辑**　右键工作簿标签选「在右侧打开」，也可拖到窗口边缘。拖中缝、交换两侧或合并。对当前笔记执行同一命令，另一侧显示共享草稿的 Markdown 源码。合并前若工作簿有修改，先保存或撤销。
6. **交接**　在文件树选中方案，右键「更多操作 → 打包项目…」，或从手选集合进入。确认所需附件、引用和关系，检查排除项和未保存提示，再选择输出目录。生成后从新目录打开方案。需要带走草稿时，请先自行保存，再重新预览。

## 桌面实测画面

工作簿中的 D9 已变成 135，笔记里的两处引用仍为 120。

![并排查看方案和属性表](images/v1.4.0/split.png)

右键第二处引用核对数值。确认后只更新选中位置。可以使用 Ctrl+Z 撤销。

![核对来源时对比引用值与当前值](images/v1.4.0/review.png)

[窄窗口分栏](images/v1.4.0/split-narrow.png) · [查看两处引用](images/v1.4.0/relations.png) · [交接前选择要带走的文件](images/v1.4.0/bundle.png)

## 本地实现与范围

| 步骤 | 处理方式 | 边界 |
| --- | --- | --- |
| 1.3.19 | [关系列表](../src/components/DocumentRelations.vue)合并同一目标，图谱接入可识别的本地正文链接 | 反查基于已保存的来源，当前文档可以查看草稿里的正向链接 |
| 1.3.20 | [引用格式](../src/utils/projectCitation.ts)使用 Markdown 相对链接，片段记录来源位置和复制时的值 | 段落按内容比对，重复或改写后需要确认。复杂排版的磁盘核对可能提示重新定位 |
| 1.3.21 | [值读取](../src/services/citationValues.ts)支持工作表与单元格、Table 行列标识、CSV 上下文、JSON 字段路径 | XLSX 以坐标和首列辅助核对，空白或重复首列无法证明行身份。数组缺少唯一标识时采用保守比对 |
| 1.3.22 | [核对弹窗](../src/components/CitationReview.vue)提交时再次读取来源、检查草稿和原引用 | 每次只处理当前引用，用户确认后才写入草稿 |
| 1.3.23 | [布局记录](../src/services/splitWorkspace.ts)按资料库保存，接入工作现场 | 支持笔记与 XLSX 或同篇笔记对照。不同格式任意两两分栏不在本轮范围内 |
| 1.3.24 | [本地导出](../src-tauri/src/commands/project_bundle.rs)按相对路径生成独立目录，复核文件变化，保留两端都入选的手动关系 | 以已保存文件和可解析的本地 Markdown 依赖为准。库外路径、无法解析的引用和未纳入的资料需查看预览提示 |

## 验证记录

- `node scripts/check-current-development-audit.mjs` 退出码为 0，各组测试合计报告 693 次通过。包含历史版本凭据与脚本检查。安装与升级以[本次发布记录](V1_4_0_Unsigned_Community_Release_Audit_2026-12-16.md)为准，升级起点为 1.3.16。

- 1.4.0 的 Vue 类型检查、Vite 生产构建、Tauri 调试编译和开发版本一致性检查通过。相关 Rust 测试通过 60 项，引用、文件、链接与工作现场等前端测试通过 42 项，另有一项旧版资料库状态迁移测试通过。
- [文件管理桌面回归](../scripts/test-v1318-native-workflows.mjs)在 1.4.0 重新运行，覆盖预览、多选、改名移动、保留清单和未保存笔记。预览与手选清单覆盖六种风格和两种尺寸。
- 1.4.0 桌面实测发现并修正首篇文档打开时编辑模式不同步、交换分栏后标题拥挤、JSON 定位早于解析完成的问题。复测完成两处反查、复制段落、切换到「法师」后从引用返回「战士」D9、只更新第二处并撤销、未保存工作簿阻止合并、同文撤销、CSV 返回、JSON 选中 120、打包预览及显式保存后重启恢复分栏。分栏在 1420 × 870 和 960 × 640 检查了可见范围。

- [引用测试](../scripts/test-v140-citations.mjs)覆盖相对路径、两处相同引用、失效位置、稳定行标识、数组重排和跨库粘贴保护。
- [桌面流程](../scripts/test-v140-native-workflows.mjs)使用临时资料库与独立 WebView2 配置。测试数据由脚本生成，剪贴板仅在测试窗口模拟。使用预览端口 19627 和独立 Tauri 调试程序，运行前须先构建前端到 `.tmp/v140-web`。
- Rust 的 `project_roundtrip` 测试导出独立目录后移走原库，核对笔记、图片、配置和手动关系，同时检查无关文件未被复制。
- 桌面交接测试在保存后从方案自动找到 XLSX、CSV 与 JSON，直接调用原生导出命令并核对工作簿字节。移走原库，再用新配置打开交接目录，点击方案中的旧引用仍会选中「战士」D9，读取 135。未选的参考笔记未复制。系统目录选择器和跨电脑迁移仍待实测。

### 本地复现

在 Windows 项目根目录执行，需安装项目依赖、Rust 构建环境、Python 的 openpyxl 和 Playwright。可通过 `LONGEDIT_PLAYWRIGHT_MODULE` 指向本机 Playwright 模块。调试程序只用于本地测试，运行桌面脚本时由脚本启动临时预览服务。

```powershell
node --experimental-strip-types --test scripts/test-v140-citations.mjs
node node_modules/vue-tsc/bin/vue-tsc.js --noEmit
node node_modules/vite/bin/vite.js build --outDir .tmp/v140-web
$env:TAURI_CONFIG='{"identifier":"com.longyuye.mdreader.dev1317","build":{"devUrl":"http://127.0.0.1:19627"}}'
cargo test --manifest-path src-tauri/Cargo.toml --locked --lib -- project_roundtrip commands::graph::tests commands::file_relations::tests services::archive_dependencies::tests
cargo build --manifest-path src-tauri/Cargo.toml --locked --bin tauri-app
$env:LONGEDIT_WEB_DIST='.tmp/v140-web'
node scripts/test-v1318-native-workflows.mjs
node scripts/test-v140-native-workflows.mjs
```

## 界面与发布

界面重构增加了浮岛、书页、工作站三套布局，保留经典布局和已有设置。可从「设置 → 外观」切换，按需调整导航、标签和按钮文字。查看[真实窗口对比](design/v1.4.0/workspace-design/README.md)和[发布验证记录](V1_4_0_Unsigned_Community_Release_Audit_2026-12-16.md)。
