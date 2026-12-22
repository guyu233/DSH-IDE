# 29 · Overlay 机制优化方案：改动流程合并、materialize 防丢、登记表自动生成、上游升级冲突检测与 patch 视图（已冻结，待施工）

> **状态：已冻结、待施工（2026-12-21；本批只落文档/方案/提示词，未改代码、未提交）**。**2026-12-22 更新：OV-1–OV-5 的施工并入 [`35-上游常青与Overlay架构重构方案.md`](./35-上游常青与Overlay架构重构方案.md) Phase 4 统一执行**（全项目 Overlay 换轨拍板后不再单独开工）；独立施工提示词已归档 [`../archive/overlay-optimization/开工提示词-Overlay机制优化.md`](../archive/overlay-optimization/开工提示词-Overlay机制优化.md)。本方案保留为 DSH client overlay 工具的**规格真源**；Phase 4 收口后记录落 `docs/方案/30-Overlay机制优化记录.md`（编号仍预留），本方案按 OV-7 归档到 `docs/archive/overlay-optimization/`。
> 决策真源：[`../笔记/重写决策台账.md`](../笔记/重写决策台账.md) **§14（OV-1–OV-7）**；施工入口：[`开工提示词-上游常青与Overlay架构重构.md`](./开工提示词-上游常青与Overlay架构重构.md) **Phase 4**（原独立提示词已归档）。冲突时以台账 §14 为准。
> 关联：overlay 机器真源 `dsh/ide-overlays/client-overlays.json`、封存基线 `dsh/client/client-baseline.json`、人读表 [`../前端分叉登记.md`](../前端分叉登记.md)、脚本 `scripts/{fetch-dsh-upstream,seal-client-baseline,materialize-dsh-client,dsh-client-delta,gen-client-overlays,sync-client-overlays,verify-client-overlays,overlay-dsh-client-into-source,build-dsh-client,dsh-stage-client-runtime}.mjs`。与 27 号方案（台账 §13，工具面融合）独立、互不阻塞。

## 1. 目标形态

本方案**只优化 DSH client overlay 的工具链与登记文档**：不改任何分叉源码与运行行为，不改分叉集合与「15 in-tree / 37 host」混合借用路线（当前 15 包 / 67 文件 = 56 patch + 7 fork + 4 delete，落地以 `gen-client-overlays --check` 实测为准）。要达成的目标：

1. **日常改动一条命令**：编辑 `dsh/client/<pkg>/src/...` → `pnpm run dsh:overlay:sync`（gen + sync 一步完成）→ `pnpm run dsh:client:rebuild -- --only <pkg>` → `pnpm run dsh:overlay:check`。
2. **`materialize-dsh-client.mjs` 不再会静默吞掉 live 未同步改动**：默认拒绝并提示，`--force`（或专用重放模式）显式覆盖。
3. **`docs/前端分叉登记.md` 由生成器产出**，不再手工回填；注册表占位 reason 清零。
4. **上游升级有冲突检测**：整文件替换下，上游对同一文件的改动能被明确报出来（双方都改 → CONFLICT 人工合并），而不是被 materialize 静默盖掉。
5. **可审查的 patch 视图**：一条命令输出覆盖层相对 pristine 上游的 unified diff，供 review 与升级重放。
6. **双份源码单源化（git 只留覆盖层）**：本轮不做，仅作为 OV-6 留账（触发条件与代价见 §6）。

## 2. 现状基线与实测（2026-12-21，只读）

- **分叉集合**：15 包 / 67 文件 = 56 patch + 7 fork + 4 delete；`dsh/ide-overlays/client` 有 63 份副本（delete 行无字节）+ `client-overlays.json` = 64 文件 / 0.80 MB。
- **工作树**：`dsh/client` 磁盘 4814 文件 / 48.86 MB；git 跟踪 4747（其中 `src/` 1175、`lib/` 2082、其它 1490）。67 个未改包占 5334 文件（`src` 993、`lib` 2714、其它 1627）。
- **四条只读校验全绿**：`materialize-dsh-client.mjs --check`（up to date, 15 packages with overlays）、`dsh-client-delta.mjs --check`（15 forked / 56 modified + 7 added + 4 deleted；baseline `dsh-v0.3.0-rc.4` `22a53e17f6b4`）、`gen-client-overlays.mjs --check`（15 packages / 67 files）、`sync-client-overlays.mjs --check`（OK 63 files）。
- **reason 覆盖**：10 行是占位 `see docs/前端分叉登记.md`（`ui-layout` 5 + `ui-sidebar` 5）；其余为包级文案或文件级文案（来源：`gen-client-overlays.mjs` 的 `PACKAGE_REASONS` / `FILE_REASONS`）。
- **`package.json`**：没有任何 overlay 快捷脚本（只有 `dsh:build-host` / `dsh:probe-plugin` / `dsh:build-plugin` / `dsh:quality` / `dsh:audit-*` / `dsh:perf-resize` / `dsh:size` / `dsh:clean` / `dsh:r5-check` / `dsh:launch-debug`）。
- **现有 overlay 门禁**（`scripts/dsh-opt-gates.mjs`）：`client-delta`、`lib-freshness`、`gen-client-overlays-check`、`sync-client-overlays-check`、`verify-client-overlays`（共 18 项门禁的一部分）。
- **materialize 风险点**：`scripts/materialize-dsh-client.mjs` 第 3 步直接 `rmSync(liveSrc)` → 从 `.build/dsh-upstream` 重拷 → 重放覆盖层；写入前只校验覆盖层副本的摘要，不检查 live 是否有尚未同步进覆盖层的改动。若改了 `dsh/client/<pkg>/src` 但还没 gen/sync 就误跑它，改动被静默覆盖。
- **改动面样本**：布局重构提交 `bbd6a432` 共 97 个文件，其中 `dsh/client` 58 个、`dsh/ide-overlays` 18 个（同一改动两处各记一遍 + lib/stamp/manifest/docs）。
- **人读表**：`docs/前端分叉登记.md` 手工维护（头部自述「`gen-client-overlays` 不改本文件」）。
- **上游升级缺口**：注册表每行存有旧 `baselineSha256`，但没有任何脚本拿它对比新上游；整文件替换下 `materialize` 会直接盖掉新上游对同名文件的更新。

## 3. 问题清单与施工范围（A–D）

### A. 日常改动流程（OV-1 / OV-2 / OV-3）

- **A1 单入口脚本 `scripts/dsh-overlay-sync.mjs`**：依次执行 `gen-client-overlays.mjs` → `sync-client-overlays.mjs`；前一步非 0 立即停止并透传退出码；成功打印一行汇总（包数 / 文件数 / updated）。`gen-client-overlays.mjs`、`sync-client-overlays.mjs` 本身语义与 `--check` 模式不变（现有 gates 继续单跑它们）。
- **A2 `package.json` 脚本**：新增
  - `dsh:overlay:sync` = `node scripts/dsh-overlay-sync.mjs`
  - `dsh:overlay:check` = `node scripts/gen-client-overlays.mjs --check && node scripts/sync-client-overlays.mjs --check && node scripts/dsh-client-delta.mjs --check`
  - `dsh:client:rebuild` = `node scripts/build-dsh-client.mjs`（参数透传，如 `pnpm run dsh:client:rebuild -- --only ui-chat`）
  - `build-dsh-client.mjs:124`、`dsh-stage-client-runtime.mjs:93` 的修复提示改为指向 `pnpm run dsh:overlay:sync`（可同时保留旧命令作后缀说明）。
- **A3 `materialize-dsh-client.mjs` 防丢改动**：写入前先跑 `detectDshClientChanges` + `verifyOverlayRegistry`；发现 live 有注册表未登记的改动 / 未同步进覆盖层的改动 / 注册表过期或缺失 → 默认拒绝（非 0）、列出问题文件并打印修复命令（`pnpm run dsh:overlay:sync`），**不覆盖任何文件**；显式 `--force` 才覆盖；上游升级重放场景如需独立开关，施工期定名（如 `--replay`）并登记。`--check` 与 `--upstream-only` 行为不变。
- **A4 `gen-client-overlays.mjs` 同步生成 `docs/前端分叉登记.md`**：头部统计（包数 / 文件数 / patch·fork·delete 计数 / 基线 tag·commit）+ 逐项表由注册表派生；人工备注区保留在受控模板或标记块内（生成不抹掉人工备注，备注也不进入生成区）；`gen-client-overlays.mjs --check` 同时校验该文件是否最新（漂移即失败）。补全 10 条占位 reason（`ui-layout` 5 + `ui-sidebar` 5，逐文件文案写进 `FILE_REASONS` / `PACKAGE_REASONS`），注册表 reason 不再出现 `see docs/前端分叉登记.md`。

### B. 上游升级工具（OV-4 / OV-5）

- **B1 新增 `scripts/dsh-client-upgrade.mjs`**：三方冲突检测，只读不写源码。
  - **输入**：`.build/dsh-upstream/packages/client`（按 `dsh/client/SOURCE.md` 新 commit 由 `fetch-dsh-upstream.mjs` 取回的 pristine 上游）+ 当前 `dsh/ide-overlays/client-overlays.json`（旧 `baselineSha256`）。
  - **逐行分类**（以注册表行类为准）：

    | 行类 | 新上游状态 | 结论 |
    |---|---|---|
    | `patch` | 新上游 hash == `row.baselineSha256` | 上游未动，可重放（OK） |
    | `patch` | 新上游 hash != `row.baselineSha256` | **CONFLICT**：上游也改过该文件，必须人工合并覆盖层 |
    | `fork` | 新上游存在同路径 | **CONFLICT**：上游新出现同名文件 |
    | `fork` | 新上游无同路径 | 可重放（OK） |
    | `delete` | 新上游已无该文件 | 该行可下线（INFO，非冲突） |
    | `delete` | 新上游仍存在，hash == 旧基线 | 保持 delete（OK） |
    | `delete` | 新上游仍存在，hash != 旧基线 | 提示上游已改该文件，需复核删除（REVIEW） |
    | 其它 | 新上游新增的文件/包（不在旧基线） | INFO，IDE 无需处理 |

  - **输出**：stdout 分类摘要 + `.build/dsh-client-upgrade-report.json`；有 CONFLICT 时 exit 1；不修改任何源码、注册表或基线。
- **B2 新增 `scripts/dsh-client-patch.mjs`**：按注册表输出覆盖层相对 pristine 上游的 unified diff（stdout；`--write <file>` 可选落盘；`--pkg <pkg>` 可选过滤）。`patch` = 上游 vs `dsh/ide-overlays/client/<pkg>/<rel>`；`fork` = `/dev/null` vs 覆盖层；`delete` = 上游 vs `/dev/null`。要求 `.build/dsh-upstream` 存在（缺失即报错并提示 `node scripts/fetch-dsh-upstream.mjs`）；不写任何文件（除非 `--write`）。

### C. 双份源码单源化（OV-6：本轮不做，仅留账）

- 目标形态（未来可选）：git 只留覆盖层 + 基线 hash（当前 64 文件 / 0.80 MB），`dsh/client` 整棵成为生成物（当前磁盘 4814 文件 / 48.86 MB、git 跟踪 4747）。
- 代价：破坏 R-14「checkout 即可构建」约定；clone 后必须 bootstrap（联网 `fetch-dsh-upstream` + `materialize-dsh-client` + `link-dsh-client-tsconfig`）；CI 需要上游缓存。插件包体积不受影响（tgz 本来就只带 15 个 in-tree 包的 lib）。
- 触发条件：仓库重量或上游升级频次实际成为痛点时再立项；本轮不实现。

### D. 验收与文档（OV-7）

- **单测/探针**：新增 `scripts/probe-overlay-tooling.test.mjs`（临时目录夹具或注入路径；不得用真实改 `dsh/client` 的方式测试），覆盖：A1 单入口成功/失败短路、A2 脚本存在且可调用（或等价断言）、A3 拒绝 + `--force` + `--check` 行为、A4 `--check` 漂移检测 + 生成一致、B1 六类分类 + 冲突退出码 + 不写源码、B2 patch 输出（patch/fork/delete 三种）+ 缺上游报错。若新增门禁项，同步更新 `scripts/dsh-opt-gates.mjs` 并如实记账门禁总数 N/N。
- **门禁**：`node scripts/dsh-opt-gates.mjs <label>` 全绿（当前口径 18/18）+ `node scripts/gen-ledgers.mjs`；四条 overlay 只读校验继续绿。
- **文档回写**：台账 §14 续写 OV-8+（施工新增决策）；新建 `docs/方案/30-Overlay机制优化记录.md`（前值 → 后值 → 证据路径 → 门禁 → 提交号）；`docs/README.md`、`docs/方案/README.md`、`docs/笔记/README.md`、`AGENTS.md`、`.github/copilot-instructions.md` 同步；`docs/前端分叉登记.md` 由生成器产出；收口后 29 方案与提示词归档 `docs/archive/overlay-optimization/` 并更新 `docs/archive/README.md`。
- **git**：每个可独立验证的块绿即 `git commit` + `git push origin main`（Windows schannel 握手失败用 `git -c http.sslBackend=openssl push`）。
- **并行纪律**：工作区可能有 27 号方案施工中的未提交改动——不修改、不回退、不 `git add` 他人改动；若 27 先落地改变了分叉集合/计数，一切以实际 `gen-client-overlays` 与 `sync-client-overlays` 结果为准。

## 4. 目标流程

### 4.1 日常改一个 DSH 客户端文件

1. 编辑 `dsh/client/<pkg>/src/...`（删文件即删除；新增文件直接放进 `src`）。
2. `pnpm run dsh:overlay:sync`（gen 重算注册表并同步覆盖层副本；新文件 reason 在 `PACKAGE_REASONS` / `FILE_REASONS` 登记，未登记会落到占位文案）。
3. `pnpm run dsh:client:rebuild -- --only <pkg>`（新分叉包或 manifest 变化用全量 `node scripts/build-dsh-client.mjs`）。
4. `pnpm run dsh:overlay:check` 与 `node scripts/verify-client-overlays.mjs`；`docs/前端分叉登记.md` 已由 gen 同步。

### 4.2 上游升级

1. 改 `dsh/client/SOURCE.md` 的 commit/tag（新上游）。
2. `node scripts/fetch-dsh-upstream.mjs`（按 SOURCE.md 取回新 pristine 到 `.build/dsh-upstream`）。
3. `node scripts/dsh-client-upgrade.mjs` → 看 CONFLICT / REVIEW 清单；CONFLICT 逐个人工合并到 `dsh/ide-overlays/client` 对应文件（或按新上游调整行类）。
4. `node scripts/seal-client-baseline.mjs --seal` 重封基线。
5. `pnpm run dsh:overlay:sync`（或按新基线重放：必要时 `materialize-dsh-client.mjs` 的显式重放模式，施工期定名并登记）。
6. `node scripts/build-dsh-client.mjs`（全量重建；`verify-client-overlays` 断言标记）+ `pnpm run dsh:overlay:check` + `gen-ledgers`。

### 4.3 审阅 patch

- `node scripts/dsh-client-patch.mjs` → 覆盖层相对上游基线的 unified diff（`--pkg <pkg>` 过滤，`--write <file>` 落盘）。

## 5. 验收口径

| 决策 | 验收证据（施工时实测填 30 记录） |
|---|---|
| OV-1 | 未同步编辑后 `pnpm run dsh:overlay:sync` 一次完成注册表 + 覆盖层副本更新；gen 失败时 sync 不执行（退出码透传）；`gen/sync/delta --check` 仍独立可用且绿的 |
| OV-2 | 有未同步 live 改动时直接跑 `materialize-dsh-client.mjs` → 非 0、列出文件、live 字节不变；加 `--force` 才覆盖；`--check` / `--upstream-only` 行为不变 |
| OV-3 | `gen-client-overlays.mjs --check` 能抓到 `docs/前端分叉登记.md` 漂移；生成后与注册表一致；注册表 0 条 `see docs/前端分叉登记.md` 占位 reason；人工备注区未被抹掉 |
| OV-4 | 夹具覆盖六类分类（含 CONFLICT/REVIEW/INFO）；有冲突 exit 1 且 stdout + `.build/dsh-client-upgrade-report.json` 列表一致；脚本不写源码/注册表/基线 |
| OV-5 | patch/fork/delete 三类 unified diff 输出正确；缺 `.build/dsh-upstream` 非 0 并给 fetch 提示；无 `--write` 时不写任何文件 |
| OV-6 | 本轮不做（仅文档留账），不计验收 |
| OV-7 | 新单测通过；`node scripts/dsh-opt-gates.mjs <label>` 全绿 + `gen-ledgers`；文档回写与归档完成；真机无需（纯工具链，无 UI 行为变化） |

## 6. 边界与不做

- 不改 `dsh/client` 分叉集合与任何分叉源码（仍为 15 包 / 67 文件，以实测为准）；不改整文件替换语义（`patch` / `fork` / `delete`）。
- 不改变 R-13/R-14/R-15/R-19 既有门禁语义（0 字节级 patch、只从源码编译、检测不打包、混合借用）。
- 不新增第三方依赖；B1/B2 只读本地 `.build/dsh-upstream`，不联网。
- 不引入守护/服务/CI 改造；`docs/DSH-IDE-台账.md` 仍只由 `gen-ledgers.mjs` 生成。
- OV-6（git 只留覆盖层）本轮不做。

## 7. 风险与注意

- **自动生成文档**：手写备注区与生成区的边界要明确（模板或标记块）；改造前后 diff 人工核对一遍，确认历史备注（布局重构 LY 备注等）没有丢。
- **materialize 拒绝逻辑**：升级/首次物化场景可能合法地让注册表暂时过期，需显式 `--force`/重放模式并在单测覆盖，避免把正常运维路径堵死。
- **并行施工**：27 号方案施工中的未提交文件不碰；overlay 脚本不在 27 文件清单内，若遇冲突停手上报。
- **计数口径**：分叉数、门禁数一律实测回填，不先改统计。

## 8. 外部对照基线

本方案只改本仓构建脚本与文档，不涉及上游接口/运行行为，不改 DSH client 分叉源码；对照基线沿用 `dsh/client/SOURCE.md` 冻结的 `dsh-v0.3.0-rc.4` = `22a53e17f6b4c38096bfa655da76c46f2f9887b3`。按硬约束，施工开工时仍复核 VS Code 与 deepseek-harness 默认分支最新代码/文档及 Cursor 最新版本是否已有可借鉴的 overlay/patch 机制；若引入新做法，按新决策回填台账 §14。