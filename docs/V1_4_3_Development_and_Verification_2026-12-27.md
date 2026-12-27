# 1.4.3 开发与验收记录

公开及运行时基线 1.4.2。按[第五轮评审](Search_Navigation_and_File_Identity_Review_2026-12-27.md)进入修复。每步分别保留实际测试范围与未验证项，未完成安装验收前不封板。

## 01 历史测试恢复执行

基线 f93c05214。Node 22.22.0 运行 scripts/test-history-ownership.mjs，1 项通过、4 项在执行断言前因缺少 computed 报错。测试环境补入 Vue 自带的 computed 和表示主编辑区的空 activeEmbeddedEditor。保留原有时间戳相同、切换文档、只读、并发保存、删除与草稿保护断言。单组 5 项及 npm run test:template-transfer 全组 15 项通过。历史归属和读取协调两组加入主线开发检查。此步仅恢复测试执行，尚未修复应用行为。
