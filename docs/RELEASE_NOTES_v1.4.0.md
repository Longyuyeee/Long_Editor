# Long编辑 v1.4.0 · 把一份项目放在手边

在原来的文件夹里选出资料，边看表格边写方案。数字有变化时，回到来源核对，只改你选中的那一处。交接时，把方案和用到的本地文件一起带走。

![在一个窗口里对照项目笔记和工作簿](https://raw.githubusercontent.com/Longyuyeee/Long_Editor/v1.4.0/docs/images/v1.4.0/split.png)

## 从资料到交接

- **先看再选**　在文件树选中文件按空格预览，方向键切换，Enter 打开。把分散在不同目录的资料加入临时集合，文件留在原处。
- **并排查表**　在 Markdown 旁边打开 XLSX，拖动中缝、交换两侧或合并。也可以对照同一份笔记的正文和源码，共用当前草稿。
- **带着来源复制**　右键工作簿单元格，选「复制值及来源」，粘贴到笔记后点击来源就能回到单元格。Markdown 段落、表格和 JSON 字段也支持记录来源。
- **只更新选中的引用**　右键「核对来源…」比较原值和现值，确认后仅修改当前草稿里的这一处，可以撤销。来源位置不明确时需要重新定位。
- **带走项目**　右键「更多操作 → 打包项目…」，预览本地引用、附件和关系，确认后生成独立文件夹。打包以已保存文件为准，请先保存要带走的草稿，并检查未纳入的项目。

## 按自己的习惯安排工作区

打开「设置 → 外观」试用浮岛、书页、工作站，或继续使用经典布局。主导航、资料库标签和操作按钮可分别调整，文件与正文外观也能单独设置。

侧栏跟随切换方向过渡，连续选择时指示线从当前位置接续。弹窗、下拉菜单和预览采用短过渡，支持减少动效。Markdown 持续掉帧时会自动收敛动效。

## 升级与下载

Windows 10/11 x64。日常安装选 **LongEdit_1.4.0_x64-setup.exe**，管理部署可选 **LongEdit_1.4.0_x64_zh-CN.msi**，任选一种即可。建议沿用原安装方式。

**从旧版升级**　仓库更名后，部分旧版可能无法验证新的下载地址。遇到这种情况，请先保存工作并退出旧版，从本页手动下载安装。v1.4.0 已更新检查和下载地址。

本次为未签名社区版，Windows 可能提示「未知发布者」。请从官方 GitHub Release 下载，并对照同页的 `SHA256SUMS.txt` 核验。

```powershell
Get-FileHash -Algorithm SHA256 .\LongEdit_1.4.0_x64-setup.exe
```

[图文操作指南](https://github.com/Longyuyeee/Long_Editor/blob/main/docs/V1_4_0_Project_Workflow_2026-12-15.md#试用一份项目) · [各布局实拍](https://github.com/Longyuyeee/Long_Editor/tree/v1.4.0/docs/design/v1.4.0/workspace-design) · [反馈问题](https://github.com/Longyuyeee/Long_Editor/issues)
