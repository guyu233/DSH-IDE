# 35 · 上游常青与 Overlay 架构重构方案（全项目换轨：上游只读 + 薄分叉 + 生成式 Workbench）

> 状态：**已拍板（2026-12-22 用户：「整个项目都重来，改成这种更好的机制」）**；**未改代码**；施工按 [`开工提示词-上游常青与Overlay架构重构.md`](./开工提示词-上游常青与Overlay架构重构.md)。
> 决策真源：[`docs/笔记/重写决策台账.md`](../笔记/重写决策台账.md) §15 **AO-18（已修订为全项目 Overlay 化）**、§14 OV-1–OV-7；数据与背景：[`31-整体架构优化方案.md`](./31-整体架构优化方案.md) §16/§17、[`32-整体架构优化记录.md`](./32-整体架构优化记录.md) §9–§11；关联：[`33-多窗口与无窗口IDE能力方案.md`](./33-多窗口与无窗口IDE能力方案.md)、[`29-Overlay机制优化方案.md`](./29-Overlay机制优化方案.md)、AO-14/15/16/17。
> 本方案**取代** 31 §16 原「保持 `packages/workbench` 就地分叉 + 逐文件三方合并」的实施路线；保留 AO-18 的目标（上游常青、随时可升、语言包版本跟随 VS Code 版本、当前升级目标 1.151.1），把整个项目的维护机制改成 **Overlay 架构**。

---

## 1. 定稿决策

**全项目采用「上游源码只读 + 本地 Overlay 为唯一真源 + materialize 生成构建树 + 产品层独立 + CI `patch budget` 防护」机制。**

- VS Code Workbench：上游原树只读；本地改动拆分为 `prune.globs`（声明式裁剪）、`patches/`（少量 seam 补丁）、`fork/`（极少量整文件替换）、`new-files/`（产品自有代码）、`transforms/`（构建期机械变换）；`packages/workbench` 成为 materialize 生成的构建目录，不再手改。
- DSH client：沿用并正式化现有 overlay（`dsh/ide-overlays` + 混合借用），补全 29 号 OV 工具（同步单入口、materialize 防丢、三方冲突报告、patch 视图），把 DSH 基线指针纳入同一 `upstream.lock.json` 与同一同步流程；`packages/host` 等自有产品层不在上游树内，天然不受影响。
- 升级任何上游（VS Code stable tag / DSH release）= **改一个基线指针 + materialize/重放 overlay + 跑门禁**；冲突只可能出现在少数 seam 补丁上；产品进度与上游路径隔离，升级失败只停在 sync 分支，主线不回退；**不冻结基座**（lock 只是当前快照指针，想换就换）。
- 「整个项目重来」= **换轨**，不是放弃已有功能和设计：AO-14/15 等已落代码、DSH 产品层、DSH client overlay、既有文档与门禁全部保留，只是换存放与维护形态。

---

## 2. 背景与实测数据（为什么必须换轨）

AO-18 的 `scripts/dsh-workbench-upgrade.mjs --apply` 试跑 1.148.0 → 1.151.1（`.build/dsh-workbench-upgrade-report.json`，已完整回退，32 §10）：

| 分类 | 文件数 | 说明 |
|---|---:|---|
| 扫描总数 | 22,202 | `src / build / extensions / resources / test` |
| same | 8,384 | 未变 |
| keep-deleted | 7,552 | 本地删除；上游未变 |
| review-deleted-upstream-changed | 2,763 | 本地删除；上游改过 → 逐个审查 |
| fast-forward / add-upstream / skip-pruned | 1,443 / 519 / 646 | 可自动处理 |
| **keep-local（本地改 / 上游未变）** | **519** | stock 上游文件被本地修改 |
| **conflict（两边都改）** | **190** | 其中 chat 约占 130（§10 记 129，按路径统计 134） |
| merged-clean（两边都改但可自动合） | 164 | — |
| delete-upstream / 其他 | 20 / 2 | — |

结论：本地改过上游文件 ≈ **873**（keep-local + conflict + merged-clean），本地删除上游文件 ≈ **10,315**（keep-deleted + review-deleted）。这是一个 **fat in-place fork**：每次升级都要逐文件重放上千个修改与上万个删除，代价近似重写，不是合并算法问题。

同时本地 `keep-local` 改动里包含大量「机械删功能 / 路径改写 / 移除菜单」类改动（例：移除 MCP 账号菜单、删 chat 动作分支等），以及 129/134 个 chat 文件在调用链上的「CUT/PEEL 化」修改——这些本应通过声明式裁剪或构建期变换完成，而不是修改上游源码。

---

## 3. 目标与非目标

### 3.1 目标

- **上游常青、不冻结**：任意时刻可把 VS Code stable tag / DSH release 指针改到新版本；想更新就更新；不需要每次追每周 release，但更新成本与上游改动量脱钩。
- **进度不后退**：产品层（自有新路径 / `packages/host` / overlay）与上游路径物理隔离；base 更新走独立 sync 分支，失败不推进指针、不影响主线；任何未完成的迁移以分支/开关隔离。
- **升级成本可预期**：prune 的目录自动忽略上游变化；未改文件自动快进；冲突只出现在 `patches/`（目标 ≤ ~40 个上游文件，每处小 diff；chat 目录 0 直接改动）；升级从「190 冲突 + 10k 删除审查」收敛到「换指针 + 少量 seam 适配 + 全量门禁」。
- **统一机制**：VS Code Workbench 与 DSH client 共用 `upstream.lock.json` + overlay + materialize/verify/sync 工具链（DSH 现有 overlay 被纳入）；DSH 更新不再四处散改。
- **可维护性**：CI `patch budget` / `verify-overlay` 门禁防止分叉面反弹；`docs/上游Overlay登记.md`（或扩展 `前端分叉登记.md`）机器生成、人可读。

### 3.2 非目标

- 不承诺零冲突：只要仍对 VS Code 做深度定制（DSH shell/surface、进程与生命周期、DSH 浏览器/文档预览、account 登录等），少量 seam patch 必须存在；只是把它压到最小且可审。
- 不退回纯扩展路线（无法实现 DSH shell/进程级融合）；不碰 DSH 本体与第三方插件源码；不引入云 agent / detached daemon。
- 不在本方案内实现 AO-17 P0–P2、AO-16、AO-18 升级本身；它们在本方案换轨完成后按原方案/提示词继续，后续涉及上游路径的改动一律走 overlay 规则。
- 不删除 `.git` 历史；迁移前打 tag / 分支保留完整旧树回溯。
- DSH client 的 OV-6 单源化仍作为可选后续（见 §7 Phase 4）：当前 23 包 / 78 文件 overlay 已很小，先把工具链统一、升级可用；若仓库重量成为痛点再按同一 materialize 模型启用。

---

## 4. 目标仓库布局

```text
dsh/
  upstream.lock.json             # 上游基线指针（不是冻结：记录当前 tag/commit/校验，随时可 bump）
  workbench-overlays/
    manifest.json                # schema + patches/forks/transforms 清单 + 元数据（id/reason/owner/tests）
    prune.globs                  # 目录/文件级声明裁剪（逐行 glob，带原因注释）
    patches/<id>.patch           # 仅针对上游 seam 文件的最小 unified diff
    fork/<dest-rel-path>         # 极少量完整替换的上游文件（优先用 patch；确需整文件才用）
    new-files/<dest-rel-path>    # 产品自有新文件（映射到构建树同路径）
    transforms/<name>.mjs        # 构建期确定性变换（peel/alias/import 重写/路径改写等）
  ide-overlays/                  # 现有 DSH client overlay（dsh/ide-overlays 的映射/软链/保持原路径）
packages/
  workbench/                     # 【生成目录】materialize 输出；不再手改；不进 git 真源
  host/                          # 自有产品层（与上游无关，保持现状）
scripts/
  dsh-upstream-materialize.mjs   # upstream@lock + prune + transforms + new-files/fork + patches → packages/workbench
  dsh-upstream-verify.mjs        # --check：干净重生成比对、防手改、patch budget、碰撞检查
  dsh-upstream-sync.mjs          # --tag/--to <tag> --dry-run|--apply：换基线指针 + 重放 overlay + 冲突报告
  dsh-upstream-doctor.mjs        # 诊断：cache/lock/materialized 漂移、patch 统计
  dsh-client-* / dsh-overlay-*   # 29 号 OV 工具（sync/check/upgrade report/patch view）
docs/
  上游Overlay登记.md             # 机器生成：prune 范围、patch/ fork/ new-files/transforms 清单与理由
  ...（既有索引/方案）
```

约定与规则：

- **单一真源**：`dsh/upstream.lock.json` + `dsh/workbench-overlays/**`（+ DSH 既有 overlay）是源码真源；`packages/workbench`、`out/`、stage 产物都是生成物。
- **互斥规则**：同一个上游相对路径只能属于 `prune` / `patches` / `fork` / `transforms` 之一（`new-files` 目标不得与上游同路径；若上游新增同名文件 → `verify`/`sync` 报 CONFLICT）；transform 不得改写已被 patch/fork 的文件。
- **prune 优先**：命中 `prune.globs` 的上游文件不进入构建树；上游在 prune 范围内任何新增/修改/删除自动忽略（不产生 review 文件）。
- **patch 元数据**：每条 patch 在 manifest 中登记 `id`、`target`、`reason`、`owner`、`tests`、`lastVerifiedTag`；禁止无登记修改。
- **上游缓存**：`.build/vscode-upstream/<tag>/`（纯净树）由 `dsh-upstream-materialize`/`sync` 按 `upstream.lock.json` 的 tag/commit 拉取或复用；缓存缺失且无网络时明确报错；记录归档 sha256 以便复现；CI 缓存该目录。DSH 侧沿用 `.build/dsh-source` / `.build/dsh-upstream`。
- **开发/构建入口**：`packages/workbench` 保持原路径（脚本/tsconfig/IDE 路径零改）；bootstrap 需先运行 `dsh-upstream-materialize`（package.json 加 `dsh:upstream:materialize` / `dsh:upstream:check` / `dsh:upstream:sync`）。干净 clone 后必须先 materialize 再 install/typecheck/build（与 OV-6 同类 tradeoff，明确写入 README/AGENTS）。

### 4.1 初始分类策略（迁移输入）

`dsh-workbench-upgrade-report.json` 与 `.build/vscode-upstream/1.148.0` 对照是现成 inventory。迁移时把所有本地差异分入五桶：

1. **prune**：本地整目录/整文件删除且不再被引用的上游区域 → `prune.globs`（初版候选：`src/vs/platform/agentHost/**`、`extensions/copilot/**`、`src/vs/sessions/**`、stock chat/AI 相关目录、按平台资源、测试资产等；以构建/边界扫描验证后定稿）。10,315 个删除项由此消失。
2. **transforms**：机械性重复变换（路径/import 重写、去掉某功能分支、peel 清单等）→ 构建期确定性脚本，不再手改 stock 文件。
3. **new-files**：本地新增的文件（含 DSH 产品层 ~152 文件与其他新路径）→ `new-files/`。
4. **patches**：真正不可替代的 seam 修改（入口装配、app/windows/preload/ipc/utility/lifecycle 等）→ 最小 unified diff；目标 **≤ ~40 个上游文件**，chat 目录零直接修改。
5. **放弃 / 恢复上游原样**：无必要保留的本地上游改动直接恢复（逐项 review，不得丢功能/回归）。

---

## 5. 工作流与门禁

### 5.1 日常开发规则（换轨后立即生效）

- 要改上游文件行为 → 只允许编辑 `dsh/workbench-overlays/patches/`（或 `fork/`、`transforms/`）；直接编辑 `packages/workbench` 会被 `dsh-upstream-verify --check` 判为漂移（除非在临时调试；必须回写 overlay）。
- 新增自己的代码 → `new-files/`（或在 `packages/host` / `dsh/ide-overlays` 等自有产品层）；不要放在上游已存在路径。
- 移除/禁用上游整个功能 → 用 `prune.globs` + 引用检查（边界扫描）；不要删 `packages/workbench` 里的文件。
- DSH client 修改 → 只走 `dsh/ide-overlays` + overlay 注册表/同步流程（29 号 OV 工具）。

### 5.2 命令（落地时可在 package.json 加别名；行为以本节为准）

- `node scripts/dsh-upstream-materialize.mjs [--tag <tag>]`：以 `upstream.lock.json` 为默认，复制上游缓存 → prune → 按顺序 transforms / new-files / fork / patches → 输出 `packages/workbench`；打印统计与耗时。
- `node scripts/dsh-upstream-verify.mjs --check`：在临时目录从上游缓存+overlay 干净重生成，与 `packages/workbench` 字节比对；校验 manifest 完整性、冲突/碰撞、patch budget（文件数/行数上限，超限失败并输出 Top N）、prune 无泄漏、生成文档最新。
- `node scripts/dsh-upstream-sync.mjs --to <tag> --dry-run|--apply`：更新上游缓存与 lock 前先生成报告（fast-forward、prune 忽略、transforms、new-files 碰撞、patches 3-way 结果/冲突列表）；`--apply` 只更新 `dsh/workbench-overlays` 的冲突文件与 `upstream.lock.json`，不直接覆盖上游源码；失败不改 lock（进度不后退）。
- `node scripts/dsh-upstream-doctor.mjs`：状态诊断（lock 与缓存、materialized 是否漂移、patch/forks 计数、prune 文件引用）。
- DSH 侧：`dsh:overlay:sync` / `dsh:overlay:check` / `dsh-client-upgrade.mjs --dry-run`（29 号 OV-1–OV-5 落地后）+ 其报告。

### 5.3 上游同步流程（想更新时）

1. 选上游 stable tag（不追 main；近期约每周 minor，可按需选，如当前目标 1.151.1）。
2. `dsh-upstream-sync --to <tag> --dry-run`：查看冲突报告（预期仅 patches 文件；prune 区域零条目）。
3. 只在 overlay 里修冲突：改对应 `patches/*.patch`（必要时升级为 fork/transform）；不手改生成树。
4. `dsh-upstream-materialize` + 全量门禁：typecheck → `dsh:quality` → 边界扫描 → `dsh-opt-gates` 18/18 → gulp + stage + `dsh:build-plugin` → CDP 审计 / 资源采样。
5. 更新锁定与版本点（由 overlay/patch 或 manifest 指定）：`version/distro`（如 1.148.0→1.151.1）、Electron 目标决策（沿用 DSH 借用 44.11.5 + 真机验证）、pnpm/lockfile、`dsh/upstream.lock.json`；语言包按 AO-16 跟随新 VS Code 版本；`docs/方案/03-补丁台账.md` 基线表与 `上游Overlay登记.md` 重新生成；记录 `36-...记录.md` 与台账续写。
6. 全绿后合并 sync 分支；若失败保持旧指针，主线不受影响。
7. 可选：CI 定时 `upstream-watch` 只做 dry-run 报告（新 tag 出现时建分支评论，不自动合并）。

### 5.4 CI / 本地门禁

- `clean checkout → materialize（带缓存）→ typecheck/build/gates` 必须通过；`dsh-upstream-verify --check` 必须绿；禁止提交手改的 `packages/workbench`。
- `patch budget` 阈值在迁移后钉死（初拟：patched upstream files ≤ 40；patches 总增删行设上限；chat 目录直接 patch 数 = 0；新 patch 需 manifest 理由）；超限 fail，必须说明并另获批准或改写为 new-files/transforms/prune。
- 现有 18/18 门禁、三条共存探针、CDP 六审计、真机手动验收不降级。

---

## 6. 换轨实施阶段（一次性，全部做完才切主线）

### Phase 0：冻结与保护（先做）

- 检查 `git status`，整理提交当前全部未提交改动（含 AO-14 登录适配、AO-15 已落代码、阶段 1 测量脚本、文档、未跟踪文件等；**不得回退已有工作**）；打 tag `pre-overlay-migration`。
- 新建分支 `overlay-migration` 上施工；主线不受影响。
- 保留旧树回溯：tag/旧分支保留；确认 `.git` 历史不动。

### Phase 1：Overlay 工具链与等效验证（base = 1.148.0）

- 实现 `dsh/upstream.lock.json`、`dsh/workbench-overlays/manifest.json`、materialize / verify / sync / doctor 脚本；支持本地 `.build/vscode-upstream/1.148.0` 缓存（已有）；必要时实现 fetch+sha256 校验。
- **先用「快照等效」方式**把当前树完整表达成 overlay（哪怕先包含较多 fork/patches），materialize 到临时目录与当前 `packages/workbench` 逐字节比对一致；证明不丢任何现有行为。
- 固化 `packages/workbench` 生成目录策略：先临时 materialize 到 `.build/workbench-materialized` 验证；随后切换到 `packages/workbench`（从 git index 移除手改源码、`.gitignore` 生成目录；脚本路径保持不变）。更新 bootstrap 文档与 package.json 脚本。
- 门禁：现有 `dsh:quality`、边界扫描、`dsh-opt-gates` 等跑绿（在生成树上）。

### Phase 2：Workbench 瘦身（把 873 改 / 10k 删压成薄分叉）

按 §4.1 五桶拆分，分批提交、每批门禁绿：

1. **prune.globs**：把删除的目录/文件改成声明（候选清单从报告自动生成并人工确认）；重建验证无引用、无类型错误；删掉对应本地删除负担。目标是 10,315 个删除/审查项变零。
2. **new-files**：把本地新增文件（含 DSH 产品层等）移入 `new-files/`；确保上游同名路径冲突会 fail。
3. **transforms**：把机械变换（路径/import 改写、移除 MCP 菜单、CUT/PEEL stock chat 装载等）改为构建期确定性 transform/alias；补单测。
4. **patches**：把剩余 seam 修改改为最小 patch 并登记元数据；逐项 review 519 个 keep-local + 190 conflict + 164 merged-clean，能下沉 transforms/new-files/prune/恢复原样的全部下沉；**Phase 2 出口标准：`patched upstream files ≤ 40`（目标；以迁移后实际清单为准），chat 目录 0 patch，`verify --check` 通过。**
5. **验证等效**：关键行为+门禁全绿；生成树不再手改；`patch budget` 门禁启用。

### Phase 3：AO-18 升级到 1.151.1（走新机制）

- `dsh-upstream-sync --to 1.151.1 --dry-run` → 仅 seam patch 冲突 → 在 overlay 修复 → materialize → 更新版本点（`version 1.151.1`、`distro`、pnpm/lockfile、Electron 决策）→ 语言包按 AO-16 取 1.151.1（7 非英文包 + en，单列记账）→ 全量门禁 + CDP + 真机手动验收清单。
- 更新 `03-补丁台账.md` 基线表、`上游Overlay登记.md`、台账/32/36 记录；合并/打 tag。
- 若用户急需 1.151.1，可在此阶段提前并行做，但必须基于新 overlay 流程，不允许回退到 fat fork 硬解 190 冲突。

### Phase 4：DSH client overlay 正式纳入统一机制

- 落地 29 号 OV-1–OV-5 脚本（`dsh-overlay-sync`、materialize 防丢校验、`gen-client-overlays` 渲染分叉登记、`dsh-client-upgrade` 三方报告、`dsh-client-patch` 视图）并测试；把 DSH 基线写入 `dsh/upstream.lock.json`（`dsh-v0.3.0-rc.4` / commit `22a53e17…`），统一文档。
- 保持现有 23 包 / 78 文件 overlay 只减不增；升级 DSH release 走同一 dry-run/apply/门禁流程（不需要冻结基座）。OV-6 单源化作为可选后续（若做，用同一 materialize/lock 模型）。
- `packages/host` 不动；继续通过 C1–C4 适配层隔离 DSH 内部变化。

### Phase 5：文档、生成器与 CI 固化

- 更新 `AGENTS.md` / `docs/README.md` / `docs/方案/README.md` / `docs/笔记/README.md` / `docs/architecture/01/03`：写明「`packages/workbench` 是生成物，编辑 overlay；bootstrap 需 materialize；升级流程」。
- 更新/新增生成文档：`docs/上游Overlay登记.md`（或纳入 `gen-ledgers`/`gen-client-overlays` 流程）；`docs/方案/03-补丁台账.md` 基线表更新；`docs/前端分叉登记.md`。
- 加 CI/脚本：`patch budget` gate、`verify --check`、可选 `upstream-watch`；package.json 脚本别名；README/bootstrap。
- 全量收口门禁、记录 `docs/方案/36-上游常青与Overlay架构重构记录.md`（前值 → 后值 → 差 → 证据 → 门禁 → 提交号）、真实手动验收清单。

---

## 7. 现有资产保留与影响面

| 资产 | 换轨后归属 | 说明 |
|---|---|---|
| DSH 产品层（`src/vs/dsh/**`、`platform/dsh/**`、`contrib/dsh/**`、`services/dsh*`、`dshSurface` 等 ~152+ 文件） | `workbench-overlays/new-files/` | 上游没有这些路径；原样保留，零冲突；产品继续在这里开发 |
| DSH client overlay（23 包 / 78 文件，含 AO-14 `ui-settings-account`） | `dsh/ide-overlays`（不变） | 纳入统一 lock/流程；补 OV 工具；不丢 AO-14 两 patch |
| AO-15 主题宿主已落代码 | 作为 workbench overlay 的 patches/new-files 捕获 | 先写入当前树，Phase 2 按五桶归类；不丢代码/测试 |
| AO-17（33 号方案）未来代码 | 一律走 overlay（new-files/patches） | 其 P0–P2 在换轨后执行；提示词中「改 packages/workbench」按 overlay 规则理解 |
| AO-16 语言包/构建脚本 | 构建脚本引用 materialized 树；语言包项按 AO-16 在 Phase 3 做 | `dsh-stage-slim-app.mjs` 等脚本路径如受影响，随 materialize 策略调整 |
| `packages/host` / `AGENTS` / 脚本 / 文档 | 产品层/仓库自有 | 不属上游；仅更新与 workbench 生成路径相关引用 |
| `packages/workbench/build/**` 本地改动 | patches/fork/transforms（依来源） | 上游 build 脚本适配走 overlay；不可手改生成树 |
| 既有 `scripts/dsh-workbench-upgrade.mjs` | 并入/替换为 `dsh-upstream-sync.mjs` 引擎 | 保留历史文档记录；新脚本为唯一入口 |
| 既有 29 号 OV 方案 | Phase 4 落地（OV-6 可选） | 与 35 号统一，不再另立施工轮 |

---

## 8. 风险与回退

- **迁移丢改动**：Phase 0 提交+tag，Phase 1 做「快照等效」逐字节对比，Phase 2 分批小步且每批门禁；旧树在 tag/分支可回溯。
- **上游获取**：fresh clone / CI 需联网或 `.build/vscode-upstream` 缓存；脚本做 sha256 校验、缓存失效提示；离线环境提前同步缓存（现有本机已有 1.148.0 / 1.151.1 缓存）。
- **开发体验变化**：不能直接改 `packages/workbench`（会被 verify 拒绝）；提供 bootstrap 文档、doctor、生成目录标记；本地调试可临时改但必须回写 overlay。
- **`packages/workbench` 退出 git 追踪的一次性操作风险**：在分支做完、备份 tag 后再做；确认 `.gitignore`/workspace 安装顺序/打包路径；如遇脚本硬编码跟踪路径，逐项改脚本（路径本体不变，影响可控）。
- **Patch 顺序/互斥违规**：manifest 校验 + verify 报错；CI 阻止。
- **patch 面反弹**：patch budget 门禁 + 评审；新 patch 必须给理由/测试。
- **DSH 工具链不完整**：Phase 4 明确做 OV-1–OV-5；在完成前保持现状混合借用可构建（不阻塞 Workbench 换轨）。
- **回退**：整个迁移在分支；若失败回退到 tag `pre-overlay-migration`；不触碰 `.git` 历史。

---

## 9. 验收标准

- **机制**：`dsh/upstream.lock.json` + `dsh/workbench-overlays/**` 为唯一真源；`packages/workbench` 可由 `materialize` 从上游缓存+overlay 干净重建；`dsh-upstream-verify --check` 绿（含 patch budget、prune 无泄漏、无碰撞）。
- **规模**：Phase 2 出口 `patched upstream files ≤ 40`、chat 目录直接上游补丁 0、transforms/prune/new-files 覆盖其余本地差异；10,315 个删除审查项消失。
- **升级**：Phase 3 用 `dsh-upstream-sync --to 1.151.1` 完成升级，冲突仅限 seams；语言包 1.151.1（AO-16 的 8 语种策略）；AO-14/AO-15 保留；`dsh:quality`、边界扫描、`dsh-opt-gates` 18/18、CDP 审计、打包门禁全绿；真机手动验收清单交付。
- **DSH**：`dsh/ide-overlays` 注册表/登记/升级报告/防丢校验工具齐备；用当前 DSH 基线 dry-run/verify 通过；后续 DSH bump 走同一流程。
- **文档/CI**：AGENTS、docs README、方案 README、architecture 说明、`03-补丁台账` 基线表、生成式登记、`36-...记录.md`、台账 §15 同步；`gen-ledgers --check` 通过。

---

## 10. 关联文档

- 背景/数据：[`31-整体架构优化方案.md`](./31-整体架构优化方案.md) §16（AO-18 原案）与 §17（本提案来源）；[`32-整体架构优化记录.md`](./32-整体架构优化记录.md) §9–§11。
- 决策：[`docs/笔记/重写决策台账.md`](../笔记/重写决策台账.md) §15 AO-18（已修订）、§14 OV-1–OV-7。
- 施工提示词：[`开工提示词-上游常青与Overlay架构重构.md`](./开工提示词-上游常青与Overlay架构重构.md)。
- 并行待办：AO-15（已落代码）/ AO-16（语言统一）/ AO-17（33 号方案）/ AO-18（Phase 3 升级 1.151.1）/ AO 阶段 2–5（31 §8）。
- 施工记录落点（施工时新建）：`docs/方案/36-上游常青与Overlay架构重构记录.md`。