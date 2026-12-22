> **归档（2026-12-22 文档整理轮）**：本提示词已被 [`../../方案/开工提示词-上游常青与Overlay架构重构.md`](../../方案/开工提示词-上游常青与Overlay架构重构.md) 的 **Phase 4** 取代——OV-1–OV-5 施工并入 35 号换轨方案统一执行，不再单独开工。规格真源仍为 [`../../方案/29-Overlay机制优化方案.md`](../../方案/29-Overlay机制优化方案.md)（冻结；待 Phase 4 收口后按 OV-7 一并归档）。本文件只作追溯，不作现行施工入口。

# 开工提示词 · Overlay 机制优化（改动流程合并 + materialize 防丢 + 登记表自动生成 + 上游升级冲突检测 + patch 视图）

> 用途：把下面整段发给接手 AI。方案真源 [`29-Overlay机制优化方案.md`](../../方案/29-Overlay机制优化方案.md)；决策真源 [`../笔记/重写决策台账.md`](../../笔记/重写决策台账.md) **§14（OV-1–OV-7，已冻结）**。状态：**已冻结、待施工**（本提示词只负责施工，不重新讨论已冻结决策；本轮文档冻结阶段未改代码）。

---

你接手 DSH-IDE（`D:\DSH-IDE`，远端 `origin/main`）的 **Overlay 机制优化**施工：只优化 DSH client overlay 的工具链与登记文档（`scripts/`、`package.json`、`dsh/ide-overlays/client-overlays.json` 的 reason、`docs/前端分叉登记.md`、相关文档/探针），**不改任何分叉源码与运行行为，不改分叉集合**（当前 15 包 / 67 文件 = 56 patch + 7 fork + 4 delete，以 `node scripts/gen-client-overlays.mjs --check` 实测为准），不改「15 in-tree / 37 host」混合借用路线。

开工前按顺序通读，一切以它们为准（冲突时以决策台账 §14 为准）：
1. `docs/笔记/重写决策台账.md` **§14（OV-1–OV-7）** —— 已冻结决策，逐条照做，不再询问
2. `docs/方案/29-Overlay机制优化方案.md` —— 目标形态、现状实测（§2）、施工范围 A–D（§3）、目标流程（§4）、验收口径（§5）、边界/风险（§6–§7）
3. 现有 overlay 脚本（先读后改，理解既有语义与 fail-closed 行为）：`scripts/fetch-dsh-upstream.mjs`、`scripts/seal-client-baseline.mjs`、`scripts/materialize-dsh-client.mjs`、`scripts/dsh-client-delta.mjs`、`scripts/gen-client-overlays.mjs`、`scripts/sync-client-overlays.mjs`、`scripts/verify-client-overlays.mjs`、`scripts/overlay-dsh-client-into-source.mjs`、`scripts/build-dsh-client.mjs`、`scripts/dsh-stage-client-runtime.mjs`、`scripts/dsh-opt-gates.mjs`
4. `dsh/ide-overlays/client-overlays.json`、`dsh/client/client-baseline.json`、`dsh/client/SOURCE.md`（基线 `dsh-v0.3.0-rc.4` = `22a53e17f6b4…`）、`docs/前端分叉登记.md`、`package.json`
5. `AGENTS.md`（§0.0 底线、门禁命令、文档同步纪律）与 `docs/方案/23-整体优化方案.md` / `24-整体优化记录.md`（工程纪律、删除边界、门禁现行来源）

## 已冻结的决策（OV-1–OV-7，细则见台账 §14 与 29 方案）

- **OV-1 单入口改动流程**：新增 `scripts/dsh-overlay-sync.mjs`（顺序执行 `gen-client-overlays.mjs` → `sync-client-overlays.mjs`，前一步非 0 即停并透传退出码，成功打印一行汇总）；`package.json` 新增 `dsh:overlay:sync`、`dsh:overlay:check`（gen --check && sync --check && delta --check）、`dsh:client:rebuild`；`build-dsh-client.mjs` 与 `dsh-stage-client-runtime.mjs` 的修复提示改指向 `pnpm run dsh:overlay:sync`。既有 gen/sync/delta 脚本语义与 `--check` 模式不变。
- **OV-2 materialize 防丢改动**：`scripts/materialize-dsh-client.mjs` 写入前先跑 `detectDshClientChanges` + `verifyOverlayRegistry`；发现 live 有注册表未登记的改动 / 未同步改动 / 注册表过期或缺失 → 默认拒绝（非 0）、列出问题文件并打印修复命令（`pnpm run dsh:overlay:sync`），不覆盖任何文件；显式 `--force` 才覆盖（升级重放如需独立模式施工期定名并登记）；`--check` / `--upstream-only` 行为不变。
- **OV-3 人读表自动生成 + 占位 reason 清零**：`gen-client-overlays.mjs` 同步渲染 `docs/前端分叉登记.md`（头部统计 + 逐项表由注册表派生，人工备注区保留在受控模板/标记块内不被抹掉），`--check` 同时校验该文件；补全 10 条 `see docs/前端分叉登记.md` 占位 reason（`ui-layout` 5 + `ui-sidebar` 5，逐文件文案进 `FILE_REASONS` / `PACKAGE_REASONS`）。
- **OV-4 上游升级三方冲突检测**：新增 `scripts/dsh-client-upgrade.mjs`（只读不写源码）：拿 `.build/dsh-upstream/packages/client`（按 SOURCE.md 新 commit 取的 pristine 上游）对比注册表旧 `baselineSha256`，逐行分类——`patch` 上游未动=OK / 上游也改=CONFLICT；`fork` 上游无同路径=OK / 上游新出现同名文件=CONFLICT；`delete` 上游已无=INFO 可下线 / 上游未动=OK / 上游已改=REVIEW；输出 stdout 摘要 + `.build/dsh-client-upgrade-report.json`，有 CONFLICT 时 exit 1。
- **OV-5 可审查 patch 视图**：新增 `scripts/dsh-client-patch.mjs`：按注册表输出覆盖层相对 pristine 上游的 unified diff（stdout；`--write <file>` 可选；`--pkg <pkg>` 可选）；`patch`=上游 vs 覆盖层、`fork`=`/dev/null` vs 覆盖层、`delete`=上游 vs `/dev/null`；缺 `.build/dsh-upstream` 报错并提示 `fetch-dsh-upstream`；无 `--write` 不写任何文件。
- **OV-6 双份源码单源化（本轮不做，仅留账）**：git 只留覆盖层 + 基线 hash、`dsh/client` 变生成物的方案不实现，不得顺手做。
- **OV-7 验收/文档/边界**：新增 `scripts/probe-overlay-tooling.test.mjs`（临时目录夹具，不得真实改 `dsh/client`）覆盖 OV-1–OV-5 全部行为（含失败短路、`--force`、`--check` 漂移、六类分类、缺上游报错、不写文件）；`node scripts/dsh-opt-gates.mjs <label>` 全绿（当前口径 18/18；若新增门禁项同步更新并如实记账 N/N）+ `node scripts/gen-ledgers.mjs`；文档回写见下；不改 `dsh/client` 分叉集合与任何分叉源码；不改既有门禁语义（0 字节级 patch / 只从源码编译 / 检测不打包 / 混合借用）；不新增第三方依赖、不联网、不引入守护/服务。

## 施工范围（不是步骤，是必须覆盖的四块）

- **A. 日常改动流程（OV-1/OV-2/OV-3）**：`scripts/dsh-overlay-sync.mjs` 单入口 + `package.json` 三个脚本 + 报错提示改指向；`materialize-dsh-client.mjs` 默认拒绝未同步改动 + `--force`；`gen-client-overlays.mjs` 生成 `docs/前端分叉登记.md` 并纳入 `--check` + 补全 10 条占位 reason。
- **B. 上游升级工具（OV-4/OV-5）**：`scripts/dsh-client-upgrade.mjs`（六类分类、报告 JSON、冲突 exit 1、不写源码）；`scripts/dsh-client-patch.mjs`（unified diff 输出，patch/fork/delete 三类，缺上游报错）。
- **C. 留账边界（OV-6）**：不改 git 中 `dsh/client` 的双份布局，不做单源化。
- **D. 验收/文档（OV-7）**：新探针/单测、全量门禁 `node scripts/dsh-opt-gates.mjs <label>` + `gen-ledgers`、四条 overlay 只读校验（`materialize --check` / `dsh-client-delta --check` / `gen --check` / `sync --check`）继续绿；文档回写：台账 §14 续写 OV-8+（施工新增决策）、新建 `docs/方案/30-Overlay机制优化记录.md`（前值 → 后值 → 证据路径 → 门禁 → 提交号）、`docs/README.md`、`docs/方案/README.md`、`docs/笔记/README.md`、`AGENTS.md`、`.github/copilot-instructions.md` 同步、`docs/前端分叉登记.md` 由生成器产出、收口后 29 方案与提示词归档 `docs/archive/overlay-optimization/` 并更新 `docs/archive/README.md`。

## 纪律（不得自行放宽）

- **不绕路、不兜底、根治不打补丁**；遇到越过台账 §14 / 29 方案边界（例如要改分叉源码、改门禁语义、做 OV-6）的障碍，停手上报证据与选项，不擅自放宽、不伪造结果。
- **并行施工纪律**：工作区里可能已有 27 号方案（工具面融合）施工中的未提交改动（`dsh/client/ui-sidebar-*` 等）。不要回退、覆盖、乱 `git add` 这些文件；本方案只动 `scripts/`、`package.json`、overlay 注册表 reason 与文档/探针；发现要改的文件已被 27 改动则停下确认。若 27 先落地改变了分叉集合/计数，以实际 `gen-client-overlays` 与 `sync-client-overlays` 结果为准，不先改统计。
- 外部对照硬约束：施工开工时按 `AGENTS.md` 复核 VS Code 与 deepseek-harness 默认分支最新代码/文档及 Cursor 最新版本（本地 DSH client 基线 `dsh-v0.3.0-rc.4`=`22a53e17f6b4…`）；本方案只动本仓工具脚本，若发现可借鉴机制按新决策回填台账 §14。
- 单测只用临时目录夹具/可注入路径，不改真实 `dsh/client` 或 `.build/dsh-upstream`；不把开发机绝对路径写进脚本。
- git：每个可独立验证的块完成且门禁绿即 `git commit` + `git push origin main`（Windows schannel 握手失败用 `git -c http.sslBackend=openssl push`）。
- 纯工具链改动无 UI 行为变化，真机手动验收不适用（如实记录即可，不代签）。

从通读文档与复核 29 方案 §2 的实测数据（15 包 / 67 文件、四条只读校验全绿、10 条占位 reason、materialize 无保护）开始，一直做到 A–D 全部落地、全量门禁绿、文档回写并推送。