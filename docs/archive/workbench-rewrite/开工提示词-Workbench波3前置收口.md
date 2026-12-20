# 开工提示词・Workbench 波 3 前置收口（可整段转发）

> **归档（2026-12-20）**：Workbench 重写阶段 0 与波 0–波 5 已全部完成，本提示词已从 `docs/方案/` 迁入 `docs/archive/workbench-rewrite/`，仅作历史追溯，不作为现行约束。现行入口：[docs/README.md](../../README.md)、[docs/方案/README.md](../../方案/README.md)、[22 号施工记录](../../方案/22-Workbench模块全量重写记录.md)。

> 执行范围：
>
> **波 3 产品搬迁之前的前置收口**
>
> 。本提示词不授权开始波 3 的 surface 拆分、M5 文件搬迁、编辑器 AI 入口调整或 stock Chat 残留删除。
> 前置全绿后必须停下上报，等待用户明确放行波 3（WB-Q26 / WB-Q31）。未放行前，不得进入波 3 产品代码。

## 0. 当前状态与真源



* 阶段 0、波 0、波 1、波 2 已完成并全绿；波 2 后分叉账本为 **13 包 / 47 文件（41 patch + 6 fork）**。

* 源码基线：上游 tag `dsh-v0.3.0-rc.4` = `22a53e17f6b4c38096bfa655da76c46f2f9887b3`；Host 版本门禁接受已核验官方 release build id `63fc956`，且必须版本等值。

* 先读：

1. [20-Workbench模块全量重写方案.md](./20-Workbench模块全量重写方案.md)

2. [21-Workbench契约基线.md](./21-Workbench契约基线.md)，重点 §2 跨模块契约（含 C4）、§3 surface 契约、§5 门禁、§6 裁决记录

3. [22-Workbench模块全量重写记录.md](./22-Workbench模块全量重写记录.md) 波 1、波 2 与 “波 3 前置收口决策”

4. [../笔记/重写决策台账.md](../笔记/重写决策台账.md) WB-Q1–WB-Q31

5. 波 0 只读交付：`.build/wave0/reconcile/reconciliation.md`、`.build/wave0/m5/ownership-audit.md`

6. 波 2 原始证据：`.build/wave2/raw/`、`.build/wave2/cdp/`

* 证据不足时标【待确认】；不得凭印象补版本、commit、命令 id、探针结果或性能数字。

## 1. 硬边界



* 不新增第二个 Agent runtime、ChatService、微服务、独立守护进程或远程 agent。

* 不改 C1/C2/C3 既有信封、错误码闭集、超时 / 取消语义；不新增第四类运行时通道。

* C4（`__DSH_IDE__`）波 3 前置阶段只登记现状，不加字段、不加方法、不加事件。

* 默认不改 `packages/host/src/**`；确属 Host 问题并经用户批准后才做最小修复，否则用 Workbench 适配层隔离。

* 不调整旧 `send*` 命令、Inline Edit、终端 Cmd+K；这些留波 4。

* 不做 stock Chat 残留大规模删除；本轮只补残留依赖清单，波 4/5 清理。

* 不伪造用户手动真机 UI 验收；自动化隔离证据不等同人工验收。

* 不提交 `.build/` 原始证据、隔离 profile、node\_modules/runtime 副本、tarball、asar、大体积 CPU profile 或截图。

## 2. 执行任务

### 2.1 只读 git 分类与基线清单



1. 跑只读 `git status --short`、必要的 diff stat 与未归属改动识别。

2. 把当前工作树分成：源码 / 脚本 / 探针 / 契约文档、构建产物、`.build/` 证据三类。

3. 列出哪些文件应进入基线 commit，哪些是可重建产物或 gitignored 证据。

4. 未归属的本地调试 / 临时改动先单列；不默认提交，不丢弃，等用户确认。

5. 不先 commit；门禁全绿并形成提交说明后，按已批准口径打成一个基线 commit。

### 2.2 完整门禁复核

提交基线前重新跑，不沿用波 2 历史日志：



* `pnpm run typecheck-client`：0 error；

* `pnpm run dsh:quality`：exit 0；

* `node scripts/dsh-client-delta.mjs --check`；

* `node packages/host/scripts/probe-client-lib-freshness.test.mjs`；

* `node scripts/audit-borrow.mjs`；

* overlay /materialize/gen-overlays /sync-overlays/gen-sync-package-list /ledger/probe-groups 既有入口；

* `node scripts/dsh-scan-packaged-artifacts.mjs`；

* 受影响单测与新增探针。

任何失败先定位根因；不删断言、不改阈值、不静默回退门禁换绿。

### 2.3 连接态性能基线

在隔离真实 Host 窗口补测，3 轮取中位数，保存机器指纹、命令与原始日志：



* 冷启动到 DSH 表面可用 `dshUsableMs`；

* 窗口 ready 时间；

* 进程数；

* 工作集 / 内存；

* 句柄数；

* 空闲 CPU。

测不到的指标如实标未测并写原因；不用波 1 数字顶替。未显式 `--record` 不刷新长期基线。

### 2.4 运行时回归探针

新增并接入 `dsh:quality`、自动分组与 ledger，覆盖：



1. ViewPane 重挂载不二次 boot；

2. 不叠加第二棵 `.dsh-shell-surface` / `#root`；

3. `vscode-file:` 本地 manifest 不走 Host fallback；

4. 空 rightbar/settings pane 不残留 dockkit strip；

5. 禁用 surface 不残留容器、命令或视图。

探针必须可重复运行；新增 / 替换断言要在 22 号记录登记 “原断言语义 → 新断言 / 原因”。

### 2.5 旧布局与状态恢复只读核验

只读检查，不先改产品代码：



* 既有 persisted view/editor id 未被改名；

* 重启后会话盒、设置页、rightbar 页签可按清单恢复；

* 无代码调用已删除的 main/sidebar canvas API；

* 旧状态数据不会产生空句柄、空白面板或报错。

发现 persisted 状态不兼容时：不改 persisted id；必须改状态格式先走契约变更；未兼容前不进入 M5 搬迁。

### 2.6 C4 现状清单

为 `__DSH_IDE__` 产出现状清单：



* 提供方（Host catalog / 注入时机）；

* 消费方（Workbench 表面 / 服务 / 适配器）；

* 现有字段、方法、事件与调用点；

* 生命周期：安装、挂载、卸载、隐藏、重开；

* 未决类型、错误态、返回值边界。

波 3 前置阶段只把清单和禁止事项写入 21 号契约、台账与 22 号记录；类型签名、错误态、生命周期细节留波 4 补全。发现 C4 缺口时停下上报，允许 Workbench 适配层隔离旧调用，C4 本身不现场扩口。

### 2.7 波 3 搬迁边界预登记

为波 3 后续搬迁只读预登记，不在本轮执行：



* `30-catalog-ui.ts`：纯 React/DOM 设置部分 → Workbench；Desktop 菜单壳留 Host；

* `40-composer.ts`：chips/quote/composer DOM 辅助 → Workbench；桥接壳留 Host；

* `50-face-dnd.ts`：IDE MIME DnD adapter → Workbench；

* `20-workspace-launch.ts`、`10-i18n.ts`、`00-prelude.ts`、`60-bridge-apply.ts` 保持现有归属；

* 路由常量列入构建期共享路径表候选，波 3 开工时再做生成 / 校验，不改运行时协议。

## 3. 出口报告

前置收口完成后，在 22 号记录追加：



1. 基线 commit 范围、文件分类、提交说明；

2. 完整门禁命令与原始输出路径；

3. 连接态性能 3 轮中位数对比与未测项；

4. 新增探针清单、分组与 ledger 结果；

5. 旧布局 / 状态恢复核验结论；

6. C4 现状清单与未决项；

7. 波 3 搬迁边界预登记；

8. 遗留未测项、用户手动验收项、风险与下一波依赖。

## 4. 完成判定

前置阶段只有同时满足以下条件才可停上报：



* `typecheck-client` 0 error；

* `dsh:quality` exit 0；

* 分叉 / 借用 /overlay/ledger/ 探针门禁全绿；

* 回归探针接入门禁并通过；

* 性能基线有实测或如实未测说明；

* 旧布局 / 状态恢复核验有结论；

* C4 现状与禁止事项落盘；

* 打包 /asar 扫描通过；

* 未执行波 3 产品搬迁。

## 5. 子智能体使用



* 只读调查、证据清点、外部对照、缺陷映射可拆子智能体并行；主智能体负责契约、边界、diff 与最终验收。

* 子智能体不得新增通道、扩 C4、弱化探针、刷新性能基线、执行 `git commit` 或删除断言。

* 实现切片必须先冻结接口和文件归属；并行改动不得互相改目录边界。