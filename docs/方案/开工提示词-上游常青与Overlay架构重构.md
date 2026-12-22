# 开工提示词 · 上游常青与 Overlay 架构重构（全项目换轨）

> 说明：本文件是 **35 号方案的全量施工入口**，覆盖用户 2026-12-22 拍板「整个项目都重来，改成这种更好的机制」；覆盖 VS Code Workbench + DSH client 两条上游的常青维护机制。AO-17 专项子提示词另有 [`开工提示词-多窗口与无窗口IDE能力.md`](./开工提示词-多窗口与无窗口IDE能力.md)（其代码必须按本提示词的 overlay 规则落）。
> 方案真源：[`35-上游常青与Overlay架构重构方案.md`](./35-上游常青与Overlay架构重构方案.md)；决策真源：[`../笔记/重写决策台账.md`](../笔记/重写决策台账.md) **§15 AO-18（已修订为全项目 Overlay 化）**、§14 OV-1–OV-7；背景：[`31-整体架构优化方案.md`](./31-整体架构优化方案.md) §16/§17、[`32-整体架构优化记录.md`](./32-整体架构优化记录.md) §9–§11；并行方案：[`33-多窗口与无窗口IDE能力方案.md`](./33-多窗口与无窗口IDE能力方案.md)、[`29-Overlay机制优化方案.md`](./29-Overlay机制优化方案.md)。
> 状态：**施工中（2026-12-22 文档整理轮核对 git）**：Phase 0 完成（tag `pre-overlay-migration` / `pre-vscode-1.151.1`，分支 `overlay-migration`）；Phase 1 完成（`8856482e` 工具链 + 等效种子、`2c27d3a1` workbench 转生成树）；Phase 2 批次 1–2 完成（`a06138a4` patches 866→661、`a34a4a12` prune 收敛 142 目录 glob + 1104 文件）；**续工入口以 36 号记录最新进度为准**（本轮复核时 Phase 4 OV-1–OV-5 工具已落地）。进度与待办见 [`36-上游常青与Overlay架构重构记录.md`](./36-上游常青与Overlay架构重构记录.md)。不要重新讨论已定稿决策。

---

你接手 DSH-IDE（`D:\DSH-IDE`，Windows，PowerShell；远端 `origin/main`）的 **全项目换轨施工**：把项目从「就地修改上游源码树的 fat fork」改造成「**上游只读 + Overlay 为唯一真源 + materialize 生成构建树 + 产品层独立 + CI patch budget**」；VS Code Workbench 与 DSH client 统一此机制；现有本地改动全部迁入 overlay 并保留功能；换轨后通过新机制把 VS Code 升到 1.151.1（AO-18 目标）并让 DSH 更新也可重复。

## 0. 开工前必读（按顺序；冲突时以 35 号方案与台账 §15 为准）

1. `docs/方案/35-上游常青与Overlay架构重构方案.md`（全文，唯一方案真源）
2. `docs/笔记/重写决策台账.md` §15 **AO-18**（含 2026-12-22 修订：全项目 Overlay 化）与 AO-1–AO-17、§14 OV-1–OV-7；Q23/Q4/Q8 等底线
3. `docs/方案/31-整体架构优化方案.md` §16（原 AO-18 背景）与 §17（Overlay 化提案/换轨来源）；`docs/方案/32-整体架构优化记录.md` §10（升级试跑数据）+ §11（提案）；`docs/方案/33-多窗口与无窗口IDE能力方案.md`（后续代码的 overlay 规则）
4. `docs/方案/29-Overlay机制优化方案.md`（DSH client OV-1–OV-5 规格真源，由本提示词 Phase 4 落地；OV-6 参考）；原独立提示词已归档 [`../archive/overlay-optimization/开工提示词-Overlay机制优化.md`](../archive/overlay-optimization/开工提示词-Overlay机制优化.md)（被本提示词取代，只作追溯）
5. `AGENTS.md`（§0.0 底线、门禁命令、产品事实）；`docs/architecture/03-骨架与触点.md`、`04-Workbench契约基线.md`；`docs/方案/03-补丁台账.md`；`docs/README.md` / `docs/方案/README.md`
6. 现有工具/数据：`scripts/dsh-upstream-materialize.mjs` / `dsh-upstream-verify.mjs` / `dsh-upstream-sync.mjs` / `dsh-upstream-doctor.mjs`（Phase 1 已落，package.json `dsh:upstream:*`）、`dsh/upstream.lock.json`、`dsh/workbench-overlays/**`（当前 patches 661 / forks 8 / new-files 541）、`scripts/dsh-workbench-upgrade.mjs`（AO-18 旧试跑，仅背景数据）、`.build/dsh-workbench-upgrade-report.json`、`.build/vscode-upstream/1.148.0`、`.build/vscode-upstream/1.151.1`；`scripts/gen-client-overlays.mjs`、`sync-client-overlays.mjs`、`verify-client-overlays.mjs`、`overlay-dsh-client-into-source.mjs`、`materialize-dsh-client.mjs`（若存在）、`scripts/dsh-opt-*.mjs`、`scripts/dsh-opt-gates.mjs`、`scripts/gen-ledgers.mjs`；`packages/workbench`、`packages/host`、`dsh/client`、`dsh/ide-overlays`

> **工作树保护（第一件事）**：当前 `git status` 很可能包含并发/未提交改动（AO-14 登录适配代码、AO-15 已落代码、阶段 1 测量脚本、文档、未跟踪文件等）。**先检查 `git status`，整理提交全部现有改动，打 tag `pre-overlay-migration`，再新建分支 `overlay-migration` 施工**；不得回退、覆盖、丢弃任何既有改动或用户文件。若同一工作区有并行会话在改文件，先停下核对/协调，不要互相覆盖。

> **在途保护（2026-12-22 核）**：Phase 0 的 tag/分支已存在，**勿重做**；当前未提交的 `dsh/workbench-overlays/prune.globs`（+219 行）与 `scripts/dsh-upstream-verify.mjs` 属并发施工会话的 Phase 2 批次 3，**不得回退/覆盖**；`docs/DSH-IDE-台账.md` 是 gen-ledgers 生成视图，勿手改。

## 1. 已定稿原则（不得偏离）

- **产品形态铁律（台账 Q59，2026-12-22 用户定死，不可谈判）**：DSH-IDE 是、且永远是 **DSH 桌面端（DeepSeek Harness Desktop）的一个插件**（Host 插件 `dsh-ide`；一个 tgz 内带 IDE `app/`，npm/tgz 装进 DSH profile；运行期借本机 DSH Desktop 的 Electron/Node，不自带 exe）；DSH Host 是唯一 Agent 运行时，一棵进程树、一个生命周期权威（插件 fiber，Q23 零残留）；B1/B2/B3 共存 + P1–P4 安装可移植。**不做独立 IDE 产品/独立安装包/独立 Agent 运行时/独立常驻服务/云端 agent**；任何与此冲突的方案、施工、外部对照或「性能优化」默认拒绝（fail-closed），只有用户本人显式重新拍板才可修订。 换轨只改维护机制，不改插件交付形态（tgz 内带 `app/`、`engines.dsh` pin、借用 DSH 运行时、B1/B2/B3 + P1–P4 + Q23 全部不变）。
- **上游只读**：VS Code 上游（`.build/vscode-upstream/<tag>` 或缓存）与 DSH 上游源树只读；不手改、不提交上游原文件；`packages/workbench` 是 **materialize 生成目录**，不是源码真源。
- **Overlay 是唯一真源**（VS Code）：`dsh/upstream.lock.json` + `dsh/workbench-overlays/**`（`manifest.json`、`prune.globs`、`patches/`、`fork/`、`new-files/`、`transforms/`；目录名可在方案约束内定，但须写进文档并一次定死）。
  - `prune.globs`：目录/文件级声明裁剪（如 agentHost / copilot / sessions / stock chat-AI / 非目标平台资源 / 测试资产等，最终清单以构建与边界扫描验证为准）；上游在 prune 内的变化自动忽略。
  - `patches/`：**仅上游 seam 文件**的最小 unified diff + manifest 元数据（id/target/reason/owner/tests/lastVerifiedTag）；目标 ≤ ~40 个上游文件、chat 目录直接 patch = 0。
  - `fork/`：极少量整文件替换（优先 patch；确需才用）。
  - `new-files/`：产品自有代码（DSH 产品层等），目标路径上游不得同名；同名碰撞 fail。
  - `transforms/`：构建期确定性机械变换（module alias / peel / import 重写 / 路径改写等），取代手改 stock 文件；同一上游文件只能属于 prune/patches/fork/transforms 之一。
- **DSH client**：沿用 `dsh/ide-overlays` 注册表 + 混合借用，落地 29 号 OV-1–OV-5 工具（单入口同步、materialize 防丢、登记表自动生成、上游三方冲突报告、patch 视图）；DSH 基线纳入 `dsh/upstream.lock.json`；升级走同一 dry-run/apply/门禁流程；现有 23 包 / 78 文件 overlay 只减不增；AO-14 `ui-settings-account` 两 patch 保留；OV-6 单源化可选后续（不在本提示词硬性验收内）。
- **进度不后退**：`packages/workbench` 的产品代码放 `new-files/`；base bump 先 dry-run，失败不推进 `upstream.lock.json`；整个迁移在 `overlay-migration` 分支，绿后合并；不冻结版本（lock 只是当前快照指针，想换就换）。
- **不丢现有功能/决策**：AO-14/15 等已落代码、DSH 产品层、DSH client overlay、既有门禁全部保留；不碰 DSH 本体/第三方插件源码；无隐藏窗口、无模型 C、无 detached daemon、无云 agent；B1/B2/B3 + P1–P4 + Q23 不破。
- **Rust / 原生加速（不遗漏，不阻塞换轨）**：沿用 31 §6 AO-5/AO-6 与 BC-3——无测量不立项（当前 A 级 0 / B 级 5：R-C1–R-C5；本轮新增观察候选 R-C6 LSH sidecar、R-C7 overlay 工具链）；DSH 插件层只能 TS/JS，Rust 只能 NAPI（默认 `packages/host/native` 单 crate `dsh-ide-native`）或过测量闸的 sidecar（进进程账/零残留/tgz 称重）；renderer 侧 Rust 默认 WASM，不建 Workbench 第二 crate；不重写语言分析、不替换上游原生件、不换渲染栈。Rust 源码/产物归产品层，不写进 `workbench-overlays/patches`（只有 native loader 入口这类极小 seam 才用 patch/transform 登记）；升级上游若已有原生/WASM 实现优先复用。详见 35 §10。
- **不承诺零冲突**：目标是把冲突限制在少数 seam patch；任何未登记的上游路径修改必须被 verify 拒绝。
- **外部成熟实践对照（35 §11）**：本机制与 Debian quilt / pnpm patchedDependencies / VSCodium / Yocto devtool / GitLab Web IDE fork（submodule + format-patch + `git am -3`）同构。施工建议（待验证，非已定稿）：materialize 当前用 `git apply`（无三方回退），可评估 `git apply -3` 等价三方合并减少手工解冲突，升级留 `git range-diff` 审计轨迹；先测再改，不阻塞换轨。

## 2. 施工阶段与验收（详细步骤见 35 号方案 §6）

**Phase 0 · 冻结与保护（已完成，勿重做）**
- `git status` 整理提交 → tag `pre-overlay-migration` → 分支 `overlay-migration`；确认不丢任何未提交/未跟踪改动。
- 产出 inventory：用 `.build/dsh-workbench-upgrade-report.json` + `.build/vscode-upstream/1.148.0` 对比当前 `packages/workbench`，列出本地新增/修改/删除文件与 873 改 / 10,315 删的分类底稿。

**Phase 1 · Overlay 工具链与等效验证（base 1.148.0）（已完成：`8856482e` + `2c27d3a1`）**
- 实现 `dsh/upstream.lock.json`（schema；记录 vscode tag/commit/distro/electron 目标、DSH client tag/commit、materializeRoot；**不是冻结**）。
- 实现 `dsh/workbench-overlays/manifest.json` + materialize / verify / sync / doctor 脚本（或等价命名；写进 package.json 与文档）：
  - materialize：上游缓存 → prune → transforms → new-files/fork → patches → `packages/workbench`；
  - verify `--check`：临时目录干净重生成 + 与 `packages/workbench` 比对、manifest 完整性、碰撞/互斥、patch budget、生成登记最新；
  - sync `--to <tag> --dry-run|--apply`：换基线前报告 fast-forward / prune 忽略 / transforms / new-files 碰撞 / patches 3-way 结果与冲突；失败不写 lock。
  - 上游源：复用 `.build/vscode-upstream/<tag>` 缓存（本机已有 1.148.0 / 1.151.1）；提供 fetch + sha256 校验；缓存缺失/无网络明确报错。文档写清 bootstrap 顺序。
- **快照等效验证**：先把当前全部本地改动完整表达进 overlay（允许先用较多 fork/patches），materialize 到临时目录与当前 `packages/workbench` 逐字节比对一致；证明不丢行为。
- 切 `packages/workbench` 为生成目录（先临时输出验证，再切换；从 git 跟踪移除手改源码并 `.gitignore`，保持路径不变以免改大量脚本/tsconfig；处理 workspace/install 顺序）。更新 bootstrap 说明与 package.json 脚本别名。
- 验收：在生成树上现有 typecheck / `dsh:quality` / 边界扫描等门禁绿。

**Phase 2 · Workbench 瘦身（873 改 / 10k 删 → 薄分叉）（进行中：批次 1–2 完成，patches 661 / forks 8 / new-files 541；从批次 3 续，出口 ≤ ~40）**
- 五桶拆分：prune / transforms / new-files / patches / 恢复上游原样；每批提交、每批门禁绿：
  1. `prune.globs` 替换 10,315 个删除/审查项（验证无引用/无类型错/边界扫描绿）；
  2. 本地新增文件迁入 `new-files/`（含 DSH 产品层）；
  3. 机械修改改 transforms/alias（如路径改写、MCP 菜单移除、stock chat CUT/PEEL 装载）；
  4. 剩余 seam 改最小 patches 并登记元数据；逐项 review 519 keep-local + 190 conflict + 164 merged-clean；能下沉的全下沉；
  5. 验证等效 + 全量门禁。
- **出口标准**：patched upstream files ≤ ~40（以清单为准；不得把大量改动藏进 fork）、chat 目录直接上游 patch 数 = 0、prune 无泄漏、`verify --check` 绿、`patch budget` CI/门禁启用；`packages/workbench` 可干净 materialize 重建。

**Phase 3 · AO-18 升级到 1.151.1（走新机制）**
- `dsh-upstream-sync --to 1.151.1 --dry-run` → 只在 `patches/`/必要时 `fork/`/`transforms/` 修冲突 → materialize → 版本点（`version`/`distro`/pnpm `12.16.0→12.26.0`/lockfile；Electron 沿用 DSH 借用的 44.11.5 + 真机验证，若上游要求 45.x 再上报）→ 上游新 AI 入口（Agents window / Agent Host）按 prune/transform/peel 处理，不手改 stock 文件。
- 语言包按 AO-16 取 1.151.1（7 非英文包 + en；tgz 增量单列记账、先称重后钉数）；`installPrepare` 播种逻辑保留。
- 全量门禁（typecheck / `dsh:quality` / 边界扫描 / `dsh-opt-gates` 18/18 / gulp + stage + `dsh:build-plugin` / CDP 审计 / 资源）→ `03-补丁台账.md` 基线表 + 生成登记 + `gen-ledgers` + 记录 `36-上游常青与Overlay架构重构记录.md`（前值 → 后值 → 差 → 证据 → 门禁 → 提交号）+ 用户真机手动验收清单。
- 若用户催 1.151.1 可提前并行做，但必须基于新 overlay 流程，不得回到 fat fork 硬解 190 冲突。

**Phase 3.5 · Rust 原生加速轨道（可并行/后置，不阻塞换轨与升级）**
- 完成 B 级候选逐项测量与升降表（R-C1 asar、R-C2 ensureHostPeers、R-C3 docpreview、R-C4 工程脚本、R-C5 已倾向降 C、R-C6 LSH sidecar 等）；同一 AO 口径（stage 1 / wholeStack / S1–S6）。
- 达阈值者才按 AO-5/AO-6 立项：默认在 `packages/host/native` 单 crate 加 NAPI 模块；sidecar 需经 BC-3 测量闸 + 进程账 + 零残留 + 包体称重 + 回退；renderer 侧候选优先 WASM/复用上游原生件；未达标降 C 如实留账；A 级为空就写 0。
- 产出 Rust 候选测量/升降表与（如有）实现，不阻塞 Phase 4–5 收口。

**Phase 4 · DSH client overlay 统一**
- 落地 29 号 OV-1–OV-5：`dsh-overlay-sync`（gen → sync）、materialize 防丢校验、`gen-client-overlays` 渲染 `docs/前端分叉登记.md` 且 `--check` 校验、`dsh-client-upgrade`（pristine 上游 + 注册表旧 baseline hash 分类：patch/fork/delete 的 OK/CONFLICT/REVIEW，只读不改源码）、`dsh-client-patch` 视图；加测试（临时目录夹具，不真实改 `dsh/client`）。
- DSH 基线与 VS Code 一起进 `dsh/upstream.lock.json`；更新文档说明 DSH bump 流程（fetch pristine 上游 → upgrade dry-run → 修 overlay → verify → 重建 lib/staged app → 门禁）；保持 23 包 / 78 文件 overlay 只减不增、AO-14 patch 保留；OV-6 单源化可后续。
- 验收：`dsh:overlay:check` / OV 测试绿；当前基线 dry-run 通过；不改动 DSH 本体/第三方插件源码。

**Phase 5 · 文档、CI 固化与收口**
- 更新 `AGENTS.md`、`docs/README.md`、`docs/方案/README.md`、`docs/笔记/README.md`、`docs/architecture/01-现状架构.md` / `03-骨架与触点.md`（写明：上游只读、overlay 目录、materialize 生成 `packages/workbench`、bootstrap、patch budget、升级流程）；新增 `docs/上游Overlay登记.md`（生成式）或并入 gen-ledgers。
- CI/脚本：`verify --check`、`patch budget` 门禁、可选 `upstream-watch` dry-run 报告任务；package.json 别名；bootstrap/README。
- 全量收口：全量门禁 + 长期基线 `--record`（如涉及）+ `gen-ledgers --check`；写 `36` 记录；台账 §15 AO-18 续写完工状态；提交并推送（OO-12：绿即 commit + push；Windows schannel 失败用 `git -c http.sslBackend=openssl push`）。

## 3. 纪律与门禁（不得放宽）

- **产品形态铁律（Q59）优先于一切**：DSH-IDE 永远是 DSH 桌面端的一个插件；换轨/升级不得改变插件交付形态，不得引入独立产品/安装包/独立运行时/常驻守护；冲突默认拒绝、停手上报。
- 不绕路、不兜底、根治不打补丁；不碰 DSH 本体与第三方插件源码；Host 保持 additive；凭据只在 main/Host；Q23 不破；无隐藏窗口、无模型 C、无 detached daemon、无云 agent、不新增独立 Agents Window。
- **唯一入口**：换轨后任何上游路径改动只能通过 overlay（patches/fork/transforms/prune/new-files）；`packages/workbench` 手改被 `verify --check` 拒绝；CI 必须从干净 checkout + 缓存上游 materialize 后构建通过。
- **Rust 纪律**：无测量不立项；NAPI 单 crate 优先；sidecar 过测量闸（BC-3）。
- **体积纪律**：tgz 只降不升（AO-16 语言包增量单列豁免/记账）；新增上游缓存文件不进 tgz；DSH overlay 只减不增。
- **门禁**：`typecheck`（相关）→ `dsh:quality`（含 `probe-host-isolation` / `probe-plugin-coexistence` / `probe-desktop-ide-coexistence`）→ 边界扫描 → `dsh-opt-gates` 18/18（扩展场景则如实记账）→ gulp + stage + `dsh:build-plugin` → CDP 审计；`gen-ledgers --check`；真机手动验收由用户手动、不代签、不伪造。
- **阶段提交**：每阶段/每批绿后按 OO-12 提交推送；迁移在 `overlay-migration` 分支，未全绿不合主线；任何失败保留旧树/tag 可回退。
- **停手上报条件**：发现会丢现有功能或无法等效的改动、上游缓存/网络不可用导致无法复现、patch budget 无法压到目标且需要修改验收口径、需要改 DSH 本体/第三方源码、需要动未拍板边界（如 Electron 45.x 升级/新增外部依赖）、迁移影响 `packages/host`/B1–B3/P1–P4/Q23——报证据与选项，不擅自放宽。

## 4. 交付物

- 代码/工具：`dsh/upstream.lock.json`、`dsh/workbench-overlays/**`、materialize/verify/sync/doctor 脚本、package.json 脚本、CI/patch budget 检查；DSH OV-1–OV-5 工具与测试；`packages/workbench` 生成目录机制与 bootstrap 文档。
- 升级成果：VS Code 1.151.1（Phase 3）+ 语言包 1.151.1（AO-16 保持拍板参数）+ AO-14/15/17 已有/后续改动按 overlay 规则保留；全量门禁绿 + `36-上游常青与Overlay架构重构记录.md` + 真机手动验收清单。
- 文档：AGENTS/docs/architecture/台账/索引/生成登记全部同步；Rust 轨道交付物为 §10 候选测量/升降表（如有达标项：NAPI 模块/sidecar、测试/探针/预算/回退）。

从 **第 0 步（提交现状 + tag `pre-overlay-migration` + 建 `overlay-migration` 分支 + inventory）** 开始，按 35 号方案 §6 的 Phase 0→5 一路做到收口、反照门禁全绿、文档回写并推送。