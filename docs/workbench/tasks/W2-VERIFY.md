# 任务书 · W2-VERIFY（验证执行）

| 字段 | 内容 |
|---|---|
| 任务 ID | W2-VERIFY |
| 角色 | 验证执行 Agent |
| 归属 | ① `01-verification-checklist.md` 行 **V-01..V-13, V-18**；② 若失败则建议 DEV 行 |
| 输入 | 仓库根 `D:\DSH-IDE`；工作目录优先 `dsh-ide-plugin` 若脚本要求；产品文档只读 |
| 禁止 | 改任何源码/文档权威正文；不重跑已放行的 tear-gate 除非全红；回执不贴完整 log（摘要 + exit + 关键数字） |

## 命令级步骤（按序）

1. `pnpm run dsh:probe-plugin`（仓根）  
2. `pnpm run dsh:quality`  
3. `pnpm run dsh:build-plugin`  
4. `pnpm run dsh:size`  
5. 从步骤 1 输出确认子探针是否覆盖：`probe-ide-tools-contract`、`probe-config-cold-start`、`probe-g16-workspace-push`、`probe-boundary-*` / agent/catalog boundary、lifecycle 相关（若 probe-plugin 已含则注明，勿重复长跑）  
6. V-18：列出 `dist/dsh-ide-*.tgz` 内文件 vs `dsh-ide-plugin/package.json` 的 `files` 字段（可用 `tar -tf` 或既有 check 脚本）；关键 shipped 须在列、无越权  

原始 log 可写 `docs/workbench/receipts/_raw/W2-VERIFY-*.log`，回执只引用路径。

## 验收命令与期望

| checklist | 期望 |
|---|---|
| V-01 | exit 0；出现 passed 汇总；无 unexpected fail |
| V-02 | exit 0 |
| V-03 | exit 0；`dist/dsh-ide-*.tgz` + `SHA256SUMS.txt` 存在 |
| V-04 | 打印 packed/unpacked 字节与文件数 |
| V-05..V-06, V-11..V-13 | 随 V-01 子探针绿则标通过；否则失败+命令摘录 |
| V-18 | tgz 列表 ⊆ 或符合 `files` 白名单策略；结论可判读 |

## 回执格式（只写 `docs/workbench/receipts/W2-VERIFY.md`）

- 任务 ID / 产出物路径  
- 每条 V-xx：状态、命令原文一行、exit、关键数字一行  
- 结论：通过/失败/阻塞  
- 对工作台建议变更（checklist 状态；是否关闭 DEV-BASE-01）  
- 需主智能体裁决的问题  
