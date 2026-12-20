# 开工提示词・Workbench 波 0・基线冻结与对账

> **归档（2026-12-20）**：Workbench 重写阶段 0 与波 0–波 5 已全部完成，本提示词已从 `docs/方案/` 迁入 `docs/archive/workbench-rewrite/`，仅作历史追溯，不作为现行约束。现行入口：[docs/README.md](../../README.md)、[docs/方案/README.md](../../方案/README.md)、[22 号施工记录](../../方案/22-Workbench模块全量重写记录.md)。

> 用途：整段转给施工智能体。
>
> **当前状态（2026-12-18）：阶段 0 契约落地小包已完成并全绿（见 22 号 §0）；用户已明确放行波 0。**
>
>  波 0 只做基线冻结与对账，
>
> **不开始波 1 的产品重写**
>
> ；不改 
>
> `packages/workbench/src/vs/**`
>
>  产品运行时源码。全绿并写下 22 号 §1 后停下上报，等待用户明确放行波 1。



***

你是 DSH-IDE 项目的施工智能体，执行 Workbench 模块 **波 0・基线冻结与对账**。先按顺序读真源与当前证据，再动手；阻断先停下上报，不绕路、不兜底、不伪造数据。

## 1. 先读真源与当前证据（强制顺序）



1. `docs/方案/20-Workbench模块全量重写方案.md`（§4.1 旧真源对账、§4.2 18 探针、§4.4 性能 / 体积 / 资源基线、§4.5 检测 / 门禁、§4.6 M5 归属审计、§5 overlay / 借用路线、§6 波次计划）；

2. `docs/方案/21-Workbench契约基线.md`（已确认 v1.0；§3 契约与 §5 门禁边界）；

3. `docs/方案/22-Workbench模块全量重写记录.md` §0（阶段 0 改动、门禁证据、§0.7 遗留项）；

4. `docs/笔记/重写决策台账.md` §10（WB-Q1–WB-Q29 与 Q1–Q8；尤其 WB-Q3/Q7/Q8/Q16/Q20/Q21/Q25/Q26/Q27）；

5. 五份只读旧真源：`docs/archive/workbench-pre-rewrite/` 下 `DSH-IDE-形态重构-Cursor对齐.md`、`DSH-IDE-缺陷根因清单.md`、`known-issues.md`、`DSH-IDE-编辑器耦合.md`、`DSH-IDE-给DSH补充能力.md`，以及 `docs/archive/README.md`；

6. 当前客户端 /overlay 真源：`dsh/client/SOURCE.md`、`dsh/client/README.md`、`dsh/ide-overlays/client-overlays.json`、`docs/前端分叉登记.md`、`dsh/client/lib-manifest.json`、`dsh/client/client-baseline.json`、`dsh/client/lib-stamp.json`；

7. 脚本现状：`scripts/sync-dsh-client.ps1`、`scripts/fetch-dsh-upstream.mjs`、`scripts/materialize-dsh-client.mjs`、`scripts/seal-client-baseline.mjs`、`scripts/gen-client-overlays.mjs`、`scripts/sync-client-overlays.mjs`、`scripts/verify-client-overlays.mjs`、`scripts/build-dsh-client.mjs`、`scripts/gen-sync-package-list.mjs`、`scripts/dsh-client-delta.mjs`、`scripts/dsh-stage-client-runtime.mjs`、`scripts/dsh-scan-packaged-artifacts.mjs`、`scripts/dsh-size-audit.mjs`、`scripts/dsh-workbench-probes.mjs`、`scripts/dsh-quality.mjs`、`scripts/gen-ledgers.mjs`、`scripts/probe-groups.mjs`、`packages/host/scripts/build-plugin.mjs`、`packages/host/scripts/probe-client-lib-freshness.test.mjs`、`scripts/audit-borrow.mjs`；

8. 打包 / 启动 / 审计入口：`packages/host/README.md`、`packages/host/LAYERS.md`、根与 `packages/workbench` / `packages/host` 的 `package.json`、`scripts/dsh-adaptive-audit.mjs`、`scripts/dsh-settings-audit.mjs`、`scripts/dsh-perf-resize.mjs`、`scripts/dsh-launch-debug.mjs`；

9. `docs/README.md`、`docs/方案/README.md`、`AGENTS.md`、`docs/architecture/02-目标架构范式.md`、`docs/architecture/03-骨架与触点.md`、`docs/DSH-IDE-台账.md`。

外部对照硬约束：凡涉及架构 / 方案 / 版本结论，必须对照 VS Code 与 deepseek-harness 的 GitHub 默认分支最新代码 / 文档以及 Cursor 最新版本，并引用具体文件 /commit/ 版本；不凭记忆写版本号或 commit。波 0 的 rc.4 同步要先核验上游实际 tag/commit，把实测值写进 `SOURCE.md` 与 22 号记录。

## 2. 波 0 边界（严格遵守）

**允许做：**



* 旧真源逐条对账、M5 只读归属审计、检测登记册与文档落盘；

* **WB-Q7 DSH client 同步到&#x20;**`0.3.0-rc.4`：更新 `dsh/client/**`、`dsh/ide-overlays/client/**`、基线 /overlay registry/stamp、重新生成并构建 in-tree 包 `lib/**`、更新版本与分叉登记；

* 重建 `packages/host/app` staging 产物，使新 staged manifest/asar 门禁通过；执行真实打包与可自动化的隔离 / 启动验证；

* 性能 / 体积 / 资源基线的测量入口（低风险工具脚本 / 报告）与实测数据落盘；

* 因 rc.4 统一而必须同步的测试 fixture、版本元数据与文档（如 `engines.dsh` / `peerDependencies` /pin 文本，需有证据；涉及 Host 产品运行时源码时先停下上报）；

* 运行全部相关门禁、保存原始输出、写 22 号 §1。

**禁止做：**



* **不开始波 1**：不创建 `packages/workbench/src/vs/dsh/**`、不建 surface 装配框架、不改主题 / 快捷键 / 焦点、不剥离 stock AI、不做布局根 / 编辑器 AI 重构 /overlay 减面；

* **不改 Workbench 产品运行时源码**（`packages/workbench/src/**`，测试 fixture 除外；阶段 0 前既有基线改动不回滚不改写）；不改 `packages/host/src/**` 产品运行时源码；若 rc.4 同步或门禁暴露必须改产品源码才能通过，停下输出证据与方案；

* 不删除 / 弱化既有探针和断言换绿；不伪造真机 / 用户手动验收 / CDP / 性能数据；不 `git commit`（除非用户明确要求）；

* 不把开发检测资料带入 `app/`、asar、tgz；不静默跳过失败或静默改基线。

## 3. 波 0 任务清单（全部完成并留证据）

建议原始输出根：`.build/wave0/raw/`（gitignored）；保留阶段 0 的 `.build/contract-landing/raw/` 不移动、不覆盖。

### 3.1 波 0 开工基线快照

先跑并保存原始输出，记录当前 HEAD、`package.json` 版本、机器指纹（OS/CPU/ 内存 / Node/pnpm 版本）与时间：



* `pnpm run dsh:quality`

* `pnpm run typecheck-client`

* `node scripts/dsh-client-delta.mjs --check`

* `node packages/host/scripts/probe-client-lib-freshness.test.mjs`

* `node scripts/audit-borrow.mjs`

* `node scripts/gen-sync-package-list.mjs --check`

* 记录当前资产基线（改动前参照）：`pnpm run dsh:size` 与 `dsh/client` in-tree 包数 / 总字节、staged app 体积、asar 体积（若存在）。

### 3.2 旧真源逐条对账（20 号 §4.1）



* 对五份归档真源逐条给出结论并写入 22 号 §1 对账表（同时更新 20 号 §4.1 状态）：


  * `形态重构-Cursor对齐`：M0–M6、G1–G17、§0.3 壳所有权、§5 禁止项 → 逐条标「已关闭 / 保留进清单 / 被 WB 决策取代」，指向对应 WB-Q / 波次；

  * `缺陷根因清单`：33 项 `IDE-DEF-*` → 每条归波、给可重复断言 / 探针；已关闭项记证据，不重做；

  * `known-issues`：51 个 `WI-*`、17 个 `DSH-*` → 对照现状与最新决策给唯一状态口径，不另造第二本 issue 账；

  * `编辑器耦合`：显式附加、编辑器 AI、已落地项、G 表 → 按 WB-Q6/Q24 标保留 / 退场 / 改造，G 表归波次验收；

  * `给DSH补充能力`：HOST-TOOL / IDE-CAP / DROP → 与 Host 18/19 现行实现对齐复核，保留能力通道裁决。

* 只读对账，不因对账开始改产品代码；发现旧真源与现行决策冲突时以台账 / 20/21 为准并登记冲突项。

### 3.3 M5 跨模块归属审计（20 号 §4.6，只读）



* 审计 `packages/host/catalog/src`（7 个 TS 文件）与 Workbench DSH 层现状，按 M5 落位三问给：逐文件归属建议表（留 Host / 留 Workbench / 后续波搬迁）、理由、未来跨模块接口建议（只走 C1/C2/C3）。

* 波 0 不搬家、不改 Host 源码；需搬迁项列入 22 号 §1 后续波执行清单。

### 3.4 DSH client 同步 `0.3.0-rc.4`（WB-Q7，波 0 核心）



* 先核验 upstream `https://github.com/deepseek-ai/deepseek-harness` 的 `0.3.0-rc.4` 实际 tag/commit（`git ls-remote` / 临时 sparse clone 均可；不硬编码记忆值）。记录 tag、完整 40 位 commit、核验命令与日期到 22 号 §1；不得用猜测的 commit。

* 同步流程按仓库既有机制执行，**保护好现有 14 包 / 48 文件（42 patch + 6 fork）分叉**：

1. 把 **旧基线（alpha.1）与旧 overlay** 完整留档 / 备份（例如 `.build/wave0/backup-alpha1/`，gitignored）；先记住每一条分叉的原 reason 与意图；

2. 拉取 rc.4 pristine `packages/client` 源码（`.build/dsh-upstream` 必须保持 pristine，不叠我们的 overlay），核对 rc.4 实际包集合与旧 52 个同步包名单的增删变化；

* 注意：`sync-dsh-client.ps1` 当前复制后会立即调用 `verify-client-overlays`，尚未重放 overlay 时会失败；波 0 应采用「更新 `SOURCE.md` pin → `fetch-dsh-upstream` 拉 pristine rc.4 → 重放 overlay → `materialize-dsh-client` / `seal-client-baseline --seal` / `gen-client-overlays` / `sync-client-overlays`」的既有 materialize 流程（如确有需要可调整同步脚本的低风险工具逻辑，记录原因），不要绕过校验或手工改 `lib`；

1. 更新 `dsh/client/SOURCE.md` 到 rc.4 实际 tag/commit，保留 provenance 字段；把既有 overlay（`dsh/ide-overlays/client/**`）按原意逐个重放到 rc.4：

* `patch` 类：对比 alpha.1 与 rc.4 上游同名文件，把 IDE 改动等价重放到 rc.4；上游已吸收 / 替代的项，记录证据并更新 overlay/registry；

* `fork` 类：上游无同名文件则保留；若 rc.4 已新增同名文件或结构变化，按原意图适配并明确标 class；

* 上游 alpha.1→rc.4 的包重命名 / 删除 / 新增要反映到同步包清单（`gen-sync-package-list.mjs` 依赖 `lib-manifest.json`）；同步脚本 `sync-dsh-client.ps1` 的 `$PkgNames` 与默认 `-Ref` 也要保持一致；

* **禁止静默丢分叉**。若某分叉无法机械重放、需要改变产品行为、或上游 API 变化要求改 Workbench 运行时，停下列出文件与冲突，上报等用户决定；

1. 重新生成材料与基线：`materialize-dsh-client`、`seal-client-baseline --seal`、`gen-client-overlays`、`sync-client-overlays`、`verify-client-overlays`（source 阶段）、`build-dsh-client` 重建受影响 in-tree 包 `lib/**`、`verify-client-overlays`（lib 阶段）、`probe-client-lib-freshness`、`dsh-client-delta --check`、`audit-borrow`、`gen-sync-package-list --check`；

2. 更新 `docs/前端分叉登记.md`、`dsh/client/README.md`、`dsh/client/SOURCE.md` 等统计与版本文本；记录同步前后：包数、in-tree 包数、修改 / 新增 / 删除文件数、overlay 文件数、in-tree `lib` 总字节、`dsh/client` 总大小；

3. **Host 版本门禁匹配核查**：查清当前 Host boot manifest `release {version, commit}` 来源与实测值，确保与新 baseline（`lib-manifest.json` 的 `baseline{dshTag,dshCommit,dshVersion}`）一致；核查 `packages/host/package.json` 的 `engines.dsh` / `peerDependencies` 与 `packages/host/README.md`、`LAYERS.md`、`AGENTS.md` 中 pin 文本是否需要随 rc.4 更新（只改元数据 / 文档；如需改 Host/Workbench 产品运行时源码，停下上报）；相关测试 fixture 中代表 “当前基线” 的硬编码值一并核对，不能弱化断言；

4. 若 rc.4 构建 / 类型检查暴露上游 API 与现有 overlay 不兼容，停下上报冲突与可选方案，不擅自删功能或改产品运行时。

### 3.5 staging / 打包 / 隔离验证收口（阶段 0 遗留）



* 按现有打包入口重建 `packages/host/app` 的 staging（使用更新后的 stage 脚本与 rc.4 in-tree 包），确认其 `lib-manifest.json` 仅含 `schema/packages/baseline` 三键且 `baseline` 与实际 rc.4 commit 一致；

* 运行 `node scripts/dsh-scan-packaged-artifacts.mjs`（真实 `packages/host/app`），必须 **exit 0**（阶段 0 遗留的 3 个问题清零）；保存原始输出；

* 执行一次真实打包 `pnpm run dsh:build-plugin`（或仓库 README 规定的等价入口），保存日志与 `SHA256SUMS.txt`/tgz 结果路径；核验 tgz 不含开发检测资料（`client-baseline.json`、`client-overlays.json`、change report、`lib-stamp.json`、`SOURCE.md`、`.build` 等）；

* 执行波 0 可自动化的隔离 / 启动验证（按仓库现有启动 / 探针入口；若必须真实 Desktop 窗口或用户手动操作，明确区分可自动化证据与待用户手动项，不伪造结果）。`dshNativeShell` 的 combo 整批加载 / 本地不回退 /baseline 接线如可通过只读探针或启动验证覆盖，记录证据；需要改运行时才能测的项继续列为遗留；

* 验证 `probe-packaged-boot-assets` 等 18 探针保持通过。

### 3.6 性能 / 体积 / 资源基线（20 号 §4.4，WB-Q8/Q25）



* 用统一、可重复的命令 / 脚本在 rc.4 基线态实测并落盘（记录机器指纹、命令、时间、原始输出路径；耗时 / 资源类至少 3 次取中位数；若现有脚本不足，可在 `scripts/` 下新增低风险测量脚本 /fixture，不得改产品运行时）：

1. 冷启动到窗口 ready；冷启动到 DSH 表面可用（记录测量方式与是否 headless/CDP；若当前环境无法启动 GUI，明确列为未测阻塞项并停下上报，不能编数）；

2. 打开一个文件夹并打开会话后的稳态：进程数、内存、句柄数；空闲 CPU / 内存；

3. 包体：staged app 总体积、asar 体积、`dsh/client` in-tree 包数量与总字节、tgz 体积、内置扩展体积（有则记录）；

* 将结果写入 22 号 §1（表格 + 机器指纹 + 原始输出路径），并生成 / 登记可复跑的基线文件（不得写死未实测阈值；仅显式 `--record` 才刷新基线）；

* 保留同步前（alpha.1）与同步后（rc.4）对照，说明变化原因（rc.4 上游体积 / 依赖变化等）；不做波 1+ 的产品层优化。

### 3.7 探针 ×2 与门禁全绿



* 运行 `node scripts/dsh-workbench-probes.mjs` **连续两次**，18 个探针均全绿并保存两份原始输出；如有新登记探针需同步 `gen-ledgers` / `probe-groups`（无新增则确认 `--check` 通过）；

* 最终运行并保存：


  * `pnpm run dsh:quality`（必须 exit 0；记录完整步骤结果）

  * `pnpm run typecheck-client`（0 error）

  * 受影响 VS Code 单测（至少 dshShell 相关 mocha 单测，含 `dshHostRelease` 与 rc.4 同步相关包）

  * `node scripts/workbench-boundary-scan.mjs`（0 违规）

  * `node scripts/dsh-scan-packaged-artifacts.mjs`（exit 0）

  * `node scripts/dsh-client-delta.mjs --check` / `probe-client-lib-freshness` / `audit-borrow` / `verify-client-overlays --source-only` / `materialize-dsh-client --check` / `sync-client-overlays --check` / `gen-client-overlays --check`（视脚本实际参数）

* 若新增 / 修改探针或 ledger 登记，运行 `node scripts/gen-ledgers.mjs`（只允许吸收本次预期改动，运行前留 diff 对照，出现未知吸收停下上报）和 `probe-groups.mjs --check`。

### 3.8 记录与文档收口（不进入波 1）



* 在 `docs/方案/22-Workbench模块全量重写记录.md` 追加 **§1・波 0 基线冻结与对账（2026-12-18）**，包含：


  * 波 0 范围与边界声明（未进入波 1、未改 Workbench 产品运行时源码、未 git commit）；

  * 3.2 五份旧真源对账表（逐条结论 / 归属波次 / 证据）；

  * 3.3 M5 归属审计表与接口建议；

  * 3.4 rc.4 同步证据：实际 tag/commit、核验命令、overlay 重放 / 吸收 / 适配清单、同步前后包数 / 文件数 / 字节、Host 版本门禁 pin 核查；

  * 3.5 staging / 打包 / 隔离验证结果与遗留；

  * 3.6 性能 / 体积 / 资源基线表、机器指纹、测量命令、原始输出路径；

  * 3.7 命令矩阵（命令 /exit/ 原始输出路径）；

  * 遗留项（诚实列出未测 / 需用户手动项）与下一步仅「等待用户放行波 1」声明。

* 同步更新：`docs/方案/20-Workbench模块全量重写方案.md`（§4.1/§4.4/§4.5/§4.6/§5.2/§6 状态与实测数字、变更记录）、`docs/方案/21-Workbench契约基线.md`（若 pin / 阶段状态需对齐，不改已确认语义）、`docs/笔记/重写决策台账.md` §10.3（波 0 状态与实测基线指针）、`docs/README.md`、`docs/方案/README.md`、`AGENTS.md`（Host/client pin 若更新）、`docs/architecture/02-目标架构范式.md`、`docs/前端分叉登记.md`、`dsh/client/SOURCE.md`、`dsh/client/README.md`、`packages/host/README.md`、`packages/host/LAYERS.md` 中相关状态 / 版本 / 统计；`docs/DSH-IDE-台账.md` 如有 gen-ledgers 变化同步重生成。

* 完成后**停下上报**，等用户明确放行波 1；不要开始波 1 的任何代码。

## 4. 执行方式与停机规则



* 可用子智能体并行：五份旧真源逐条对账（可一文档一子任务）、M5 catalog 归属审计、rc.4 上游差异 /overlay 重放影响分析、性能基线测量方案审查、最终门禁复核；主智能体负责所有落盘、逐项复核并亲跑最终门禁。子智能体结论必须带文件路径 / 行号 / 命令实测证据。

* 遇到以下任一情况**立即停下上报**（证据 + 影响 + 可选方案），不自行绕路：


  * rc.4 某个 overlay 无法重放、上游改变行为 / API 导致必须改 Workbench 或 Host 产品运行时源码；

  * Host boot manifest release 无法与 rc.4 baseline 对齐，或必须改 Host 契约 / 生命周期；

  * 打包 / 扫描 / 隔离验证失败原因不明或需要改产品源码；

  * 性能基线因环境（无 GUI/CDP、缺打包依赖等）无法实测；

  * `gen-ledgers` 吸收超出预期路径、或门禁出现与本次改动无关的漂移；

  * 需要改变已确认契约 / WB-Q 决策。

## 5. 最终报告必须包含



1. 波 0 完成状态、范围边界声明（未进入波 1、未改 Workbench 产品运行时源码、未 git commit）；

2. 五份旧真源对账与 M5 审计结果摘要及记录位置；

3. rc.4 实际 tag/commit、overlay 重放结果（保留 / 吸收 / 适配 / 移除清单）、同步前后包数 / 文件数 / 字节、Host 版本门禁与 pin 核查结果；

4. staging 重建、真实 `build-plugin`、asar/app 扫描、隔离 / 启动验证结果（区分自动证据 vs 用户手动待验项）；

5. 性能 / 体积 / 资源基线（含机器指纹、测量方式、原始输出路径）与同步前后对照；

6. 18 探针 ×2、`dsh:quality`、`workbench tsc`、相关单测、边界扫描、检测门禁的 exit code 与原始输出路径；

7. 遗留 / 未验证项与「等待用户明确放行波 1」声明。