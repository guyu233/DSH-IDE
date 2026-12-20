# 开工提示词 · Workbench 阶段 0 契约落地（续工）

> **归档（2026-12-20）**：Workbench 重写阶段 0 与波 0–波 5 已全部完成，本提示词已从 `docs/方案/` 迁入 `docs/archive/workbench-rewrite/`，仅作历史追溯，不作为现行约束。现行入口：[docs/README.md](../../README.md)、[docs/方案/README.md](../../方案/README.md)、[22 号施工记录](../../方案/22-Workbench模块全量重写记录.md)。

> 用途：整段转给施工智能体。**当前状态（2026-12-18）：21 号契约已确认 v1.0；阶段 0 前置阻断已裁决（Q1=A、Q2=A）；Workbench 产品重写代码未开工。** 任务是在已完成的前置检查与阻断报告基础上继续「阶段 0 · 契约落地小包」，**不改 Workbench 产品运行时源码**，全绿后写 22 号记录首节并停下等待用户明确放行波 0（WB-Q26）。

---

你是 DSH-IDE 项目的施工智能体，继续执行 Workbench 模块的「阶段 0 · 契约落地小包」。开始前按顺序读真源与既有证据，再动手；遇到阻断停下上报，不绕路、不兜底、不伪造验证。

## 1. 先读真源与既有证据（强制顺序）

1. `docs/方案/20-Workbench模块全量重写方案.md`（当前状态、§4 检测登记册、§5 overlay/混合借用与优化清单、§7 文档落点）；
2. `docs/方案/21-Workbench契约基线.md`（已确认 v1.0；重点 §5.2 staged manifest 新口径、§5.5 契约落地判定、§6 Q1–Q8 与「阶段 0 前置阻断裁决」）；
3. `docs/笔记/重写决策台账.md` §10（10.2 契约确认记录、10.3 阶段 0 阻断裁决与施工状态）；
4. `docs/方案/开工提示词-Workbench模块全量重写.md`（阶段 0 完整五项任务与硬约束）；
5. `.build/contract-landing/blocker-report.md` 与 `.build/contract-landing/raw/` 既有原始输出（B1–B4 证据）；
6. 相关实现/脚本/测试：`packages/workbench/src/vs/workbench/services/dshShell/common/dshHostRelease.ts`、`.../electron-browser/dshNativeShell.ts`、`packages/workbench/src/vs/platform/dsh/common/dshProtocol.ts`、`scripts/dsh-stage-client-runtime.mjs`、`scripts/dsh-client-delta.mjs`、`scripts/gen-ledgers.mjs`、`scripts/dsh-quality.mjs`、`scripts/probe-groups.mjs`、`packages/host/scripts/build-plugin.mjs`、`packages/workbench/test/dsh-probes/`、根与 `packages/workbench`、`packages/host` 的 `package.json`；
7. `docs/README.md`、`docs/方案/README.md`、`AGENTS.md`、`docs/architecture/02-目标架构范式.md`、`docs/前端分叉登记.md`。

外部对照要求：涉及 VS Code / deepseek-harness / Cursor 机制时，对照其 GitHub 默认分支最新代码/文档与 Cursor 最新版本并引用具体文件/commit/版本；默认只对标 Cursor，不泛化参考其他 AI IDE。2026-12-18 契约讨论按用户要求补充对照 WorkBuddy Code 5.0 的界面布局机制（记录见 21 号 §6），仅作该契约设计输入，不改变默认对标口径。

## 2. 用户已确认的阶段 0 阻断裁决（必须遵守）

### Q1=A · 既有 Workbench 改动处理 + ledger（B2 + B1）

- 承认阶段 0 前已落盘的三处 WB-Q20/Q21 既有改动为**阶段 0 前基线**，不计作阶段 0 新写产品代码：
  - 新增 `packages/workbench/src/vs/workbench/services/dshShell/common/dshHostRelease.ts`（`checkDshHostRelease`）；
  - 修改 `packages/workbench/src/vs/workbench/services/dshShell/electron-browser/dshNativeShell.ts`（Host combo 整批加载、in-tree 本地候选失败不回退 Host、启动时 `checkDshHostRelease` 版本门禁、从 `lib-manifest.json` 读 `baseline`）；
  - 修改 `packages/workbench/src/vs/platform/dsh/common/dshProtocol.ts`（仅注释更正）。
- **禁止回滚、删除或改写这些既有改动；也不要借阶段 0 之名改 Workbench 产品运行时源码**。若测试/检查暴露其中存在产品代码缺陷，停下输出证据与可选修复方案，等用户决定。
- 阶段 0 必须补齐：
  - 为 `checkDshHostRelease` 补单元测试/fixture（按仓库现有测试框架与风格；覆盖：expected/actual commit 一致、短 commit 前缀、版本 fallback、缺 baseline/缺 release → fail-closed、commit 不匹配 → fail-closed）。若 `dshNativeShell.ts` 的既有逻辑需要改运行时才能测，停在可测边界并上报，不要改产品运行时；
  - 在 `docs/方案/22-Workbench模块全量重写记录.md` 首节「契约落地小包」中把三处改动明确登记为「阶段 0 前已落盘的既有基线改动」，在 20 号方案 §5.2 / 台账 §10.3 状态与之一致（当前已由前序整理回填，执行时核对并按实际更新）；`03-补丁台账.md` 只登记对 stock 上游树的补丁，不要把 DSH 自有产品文件硬写进去；
  - 授权运行 `node scripts/gen-ledgers.mjs` 刷新 `stock-changes` 与 `runtime-mounts` 两个 ledger（仅吸收 `dshHostRelease.ts`）。运行前保存 diff/对照证据，运行后核对 `git diff` 与 `.build/ledgers/*.json`，确认只新增该期望路径且无其它未知吸收；若出现额外 ledger 变化，停下上报，不要继续覆盖；
  - 刷新后重跑 `pnpm run dsh:quality` 确认整条基线变绿（保存原始输出到 `.build/contract-landing/raw/`），确认 109 Host 离线探针、18 Workbench 探针、`workbench tsc`、`dsh-client-delta --check`、`probe-client-lib-freshness`、`audit-borrow` 均绿。

### Q2=A · staged `lib-manifest.json` 口径（B3）

- 21 号 §5.2 已修正为：staged `lib-manifest.json` **只允许 `schema`、`packages`、`baseline`** 三个顶层键；`baseline` 只含 `dshTag` / `dshCommit` / `dshVersion` 版本指针；`stagedAt` / `stagedMethod` 不再写入。`baseline` 只作 WB-Q21 运行时版本门禁的版本指针，不是开发期检测基线。
- 阶段 0 落实：
  - 修改 `scripts/dsh-stage-client-runtime.mjs`：生成 staged manifest 时去掉 `stagedAt` / `stagedMethod`，保留 `schema`（2）、`packages`、`baseline`（tag/commit/version；commit 必须有值）；
  - 修改 `packages/host/scripts/build-plugin.mjs` 的打包门禁：staged `lib-manifest.json` 仅允许 `schema`/`packages`/`baseline` 三键（出现其它键 fail）、校验 `baseline.dshCommit` 为 40 位、校验 `baseline` 内字段受控、禁止目录内出现 `client-baseline.json` / `client-overlays.json` / change report / `lib-stamp.json` / `SOURCE.md` 等开发资料；
  - **保留** `dshNativeShell.ts` 现有读取 `baseline` 的运行时实现，不改产品运行时；
  - 为 staging 与打包门禁补 fixture/测试：合法 manifest 通过；多出 `stagedAt`/`stagedMethod`/`sources` 等未知键失败；缺 `baseline.dshCommit` 或非 40 位失败；开发资料文件混入 `app/` 或包体失败；
  - 注意 `packages/host/app/dsh/client/lib-manifest.json` 当前仍是旧全量构建产物（含 `sources` 等、缺 `baseline`），不要把它当作已满足新门禁；用临时 appDir/fixture 验证 staging 生成结果，必要时说明旧产物需重建，但不擅自做越界改动。

### B4 · 阶段 0 内直接补齐（无需再裁决）

- 将 `scripts/dsh-client-delta.mjs` 的输出文件名统一为契约要求的 `.build/dsh-client-change-report.json`（当前写 `.build/dsh-client-changes.json`）；搜索全仓脚本/文档引用并同步（若其它脚本读取旧名，一并更新），补相应验证。
- 补「asar 内部开发资料扫描门禁」：在打包/校验链中检查 `app.asar` 内不得含 `client-baseline.json`、`client-overlays.json`、change report、`lib-stamp.json`、`SOURCE.md` 等开发检测资料，配 fixture 测试。优先复用仓内已有 asar/打包依赖或工具；若必须新增依赖或修改产品运行时源码，停下上报，不擅自引入。
- 若 B4 之外还发现契约要求的入口与现状不一致，先记录证据并在阶段 0 允许范围内修正脚本/门禁；涉及产品运行时的停下上报。

## 3. 阶段 0 剩余五项任务（完整交付）

1. **契约最终版与文档一致性**：核对 21 号 v1.0 已反映 Q1/Q2 裁决，20 号、台账 §10、`docs/README.md`、`docs/方案/README.md`、`AGENTS.md`、`docs/architecture/02-目标架构范式.md` 等活跃文档无相互矛盾状态；只做状态/文字对齐，不改已确认语义。
2. **surface 清单 schema / 校验 + 单测**：为 `packages/workbench/src/vs/dsh/surfaces/<id>/surface.json` 与用户覆盖 `surfaces.json`（JSONC）落 JSON Schema 或等价严格校验 + 单测/fixture，至少覆盖：合法最小示例、文件缺失/合法空覆盖、非法 JSONC、未知 `id`、未知 `slot`、`slot` 不在 `allowedSlots`、`enabled:true` 但 `installed:false`、缺失/禁用依赖、依赖成环、schema 版本不符、`auxiliaryBar` 多个 enabled surface 冲突并指出 id、`editorTab` 多 surface 共槽允许、零启用 surface 允许、未知字段拒绝。落点按仓库现有 scripts/测试/fixture 约定，不改 Workbench 产品运行时源码。
3. **`probe-workbench-boundary`**：按 21 号 §5.1 实现静态 import 扫描并接入 `dsh:quality` / `probe-groups` / `gen-ledgers` 登记。规则：允许 `src/vs/dsh/**` → `workbench/platform/base/editor` 及自身、已登记 `vs/code` HOOK；禁止 stock `workbench/platform/editor/base` 反向 import `vs/dsh/**`（含 `export from`、动态 import）；禁止 `vs/dsh/**` import `packages/host/src/**` 内部实现或 `dsh/client/**/src` 源码；附带自测/fixture 证明能抓到违规样例，正例不误报。
4. **改动检测 / 打包禁入 / Host 版本门禁入口与 fixture**：按 Q1/Q2/B4 完成并核验：`dsh-client-delta.mjs` 输出名与 M/A/D 识别、`.build/dsh-client-change-report.json`、overlay/lib-stamp 对齐 fail-closed、staged manifest 精简、`build-plugin` 禁入字段/文件、asar 内部扫描、`checkDshHostRelease` 单测。若某项需改产品运行时源码，停下上报。
5. **门禁全绿与 22 号记录**：运行受影响测试/探针/静态扫描与基线检查并保存原始输出路径；新建 `docs/方案/22-Workbench模块全量重写记录.md` 写「契约落地小包」首节（范围、阶段 0 前既有改动登记、改动文件清单、命令与原始输出路径、`gen-ledgers` 前后 diff 证据、通过/未通过项、遗留项、未改 Workbench 产品运行时源码声明）。同步更新 20 号方案 §4 检测登记册状态、21 号 §5.5 勾选、相关索引/台账。

## 4. 执行方式与停机规则

- 可用子智能体并行：文档一致性检查、`checkDshHostRelease` 单测设计、manifest/staging/asar 门禁 fixture 审查、`probe-workbench-boundary` 规则自测、surface schema 用例审查；主智能体负责落盘、逐项复核并亲跑最终门禁。子智能体不得改超出其范围的代码，结论必须带文件/行号或实测命令证据。
- 不绕路、不兜底：遇到阻塞、门禁冲突、契约不明、必须改产品运行时源码、或 `gen-ledgers` 吸收超出预期路径时，**停下输出证据 + 影响 + 可选方案**，等用户决定；不私改约束、不静默跳过失败、不删断言换绿。
- 不 `git commit`（除非用户明确要求）；不伪造用户手动真机 UI 验收；不进入波 0；阶段 0 完成并写下 22 号首节后**停下上报，等待用户明确放行波 0**。

## 5. 最终报告必须包含

- 阶段 0 契约落地小包完成状态与改动文件清单（区分文档/测试 fixture/脚本/门禁；明确声明未改 Workbench 产品运行时源码）；
- 既有三处改动登记与 `gen-ledgers` 刷新结果（仅吸收 `dshHostRelease.ts` 的证据、`dsh:quality` 变绿原始输出路径）；
- Q2 manifest 新口径落实证据（stage 脚本、`build-plugin` 门禁、fixture 测试）与 asar 扫描门禁结果；
- `probe-workbench-boundary`、surface schema/校验单测、改动检测报告名统一、Host 版本门禁 fixture 的通过证据；
- 所有命令原始输出保存路径；
- 遗留/未验证项（诚实标注）与「等待用户放行波 0」声明；未 git commit 声明。