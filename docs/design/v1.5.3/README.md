# 1.5.3 · 在打开的文件、搜索结果和目录之间切换

以下是实现前的整窗设计示意。左侧为 1380 × 820，右侧为 860 × 570。沿用原有主题、导航位置与工具栏，示意图简化了无关控件。点击图片可看大图。

## 1. 多标签切换

从标签栏末端打开清单，默认选中上一份，输入文件名或目录缩小范围。Ctrl+Tab 快速返回上一份。

| 宽窗口 | 窄窗口 |
| --- | --- |
| [![多标签切换](tabs.png)](tabs.png) | [![多标签切换窄窗口](tabs-compact.png)](tabs-compact.png) |

## 2. 浏览搜索结果

文件名旁的眼睛用于预览。原有标题、命中位置仍可直接打开。

| 宽窗口 | 窄窗口 |
| --- | --- |
| [![浏览搜索结果](results.png)](results.png) | [![浏览搜索结果窄窗口](results-compact.png)](results-compact.png) |

## 3. 在结果中连续预览

用方向键上下翻看，Esc 留在最后查看的一项，Enter 打开。已有参考资料不变。

| 宽窗口 | 窄窗口 |
| --- | --- |
| [![在结果中连续预览](preview.png)](preview.png) | [![在结果中连续预览窄窗口](preview-compact.png)](preview-compact.png) |

## 4. 移到文件夹

拖动时显示相对于资料库的目标目录，同名文件夹也能分清。

| 宽窗口 | 窄窗口 |
| --- | --- |
| [![移到文件夹](move.png)](move.png) | [![移到文件夹窄窗口](move-compact.png)](move-compact.png) |

## 5. 同目录排序

只有同目录调整顺序才显示「仅排序」。跨目录同时说明移入位置和前后顺序。

| 宽窗口 | 窄窗口 |
| --- | --- |
| [![同目录排序](order.png)](order.png) | [![同目录排序窄窗口](order-compact.png)](order-compact.png) |

## 6. 无效位置和取消

不能移到自身或子目录时显示具体原因。按 Esc 取消，不改顺序和选择。

| 宽窗口 | 窄窗口 |
| --- | --- |
| [![无效位置和取消](blocked.png)](blocked.png) | [![无效位置和取消窄窗口](blocked-compact.png)](blocked-compact.png) |
