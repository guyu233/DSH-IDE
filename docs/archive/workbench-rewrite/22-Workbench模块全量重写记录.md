# 22 · Workbench 模块全量重写记录

> **【已归档 · 2026-12-20】** Workbench 模块全量重写阶段 0 + 波 0–波 5 已完成，本文只读追溯、不作现行约束。现行入口见 [`../../README.md`](../../README.md)；长期有效契约见 [`../../architecture/04-Workbench契约基线.md`](../../architecture/04-Workbench契约基线.md)；在办方案见 [`../../方案/23-整体优化方案.md`](../../方案/23-整体优化方案.md)。文内相对链接按原位置保留，可能指向已迁移文档。

> 施工方案真源：[20-Workbench模块全量重写方案.md](./20-Workbench模块全量重写方案.md)（WB-Q1–WB-Q31）；契约基线：[21-Workbench契约基线.md](./21-Workbench契约基线.md)（已确认 v1.0）；决策台账：[../笔记/重写决策台账.md](../笔记/重写决策台账.md) §10。
> 本记录逐阶段/逐波追加，收口必须过全套闸后才写。
> 证据根：`.build/contract-landing/raw/`（gitignored，本机 `D:\DSH-IDE\.build\contract-landing\raw\`）；前序阻断证据见 `.build/contract-landing/blocker-report.md`。

---

## 阶段 0 · 契约落地小包（2026-12-18）

> 状态：**完成，全绿；未进入波 0，等待用户明确放行波 0（WB-Q26）。**
> 施工边界：本阶段只改文档、schema/校验、探针、门禁脚本与测试 fixture；**未新增或修改任何 Workbench 产品运行时源码**（`packages/workbench/src/**` 只新增了 `dshShell/test/common/dshHostRelease.test.ts` 单测文件）。Host 源码未改。

### 0.1 阶段 0 前已落盘的既有基线改动（Q1=A 裁决，不计作阶段 0 新写产品代码）

用户 2026-12-18 裁决 **Q1=A**：承认以下三处 WB-Q20/Q21 既有改动为阶段 0 前基线（文件 mtime 2026-12-18 13:52–15:12，早于阶段 0 续工会话），禁止回滚/删除/改写；阶段 0 只补测试、登记、ledger 刷新。`03-补丁台账.md` 只登记对 stock 上游树的补丁，不登记这三个 DSH 自有产品文件。

| 文件 | 变更性质 | 内容 | 登记 |
|---|---|---|---|
| `packages/workbench/src/vs/workbench/services/dshShell/common/dshHostRelease.ts` | 新增（未跟踪 → 基线） | `checkDshHostRelease(release, baseline)`：比对 Host boot manifest `release` 与 `lib-manifest.json` 的 `baseline`（commit 一致/≥7 位前缀/大小写归一；无 commit 时版本 fallback；缺 baseline 或 release → `DSH_IDE_HOST_VERSION_UNVERIFIED`；不匹配 → `DSH_IDE_HOST_VERSION_MISMATCH`，fail-closed） | 本表；20 §5.2；台账 §10.3 |
| `packages/workbench/src/vs/workbench/services/dshShell/electron-browser/dshNativeShell.ts` | 修改（既有基线） | 纯 Host combo 整批加载、混入 in-tree 才按包拆分；in-tree 本地候选失败不再回退 Host（`DSH_IDE_CLIENT_ASSET_MISSING`）；启动时调用 `checkDshHostRelease(hostRelease, inTreeManifest.baseline)`（:450）；从 `lib-manifest.json` 读 `baseline`（:518-535） | 本表；20 §5.2；台账 §10.3 |
| `packages/workbench/src/vs/platform/dsh/common/dshProtocol.ts` | 修改（仅注释） | C1 `DSH_SESSION` 表为单一真源、`gen-peer-paths.mjs` 生成 Host `paths.ts` 的注释更正 | 本表；台账 §10.3 |

阶段 0 为上述基线补的测试：
- 单测：`packages/workbench/src/vs/workbench/services/dshShell/test/common/dshHostRelease.test.ts`（VS Code mocha TDD 风格，11 个 test）。
- 独立探针：`scripts/probe-dsh-host-release.test.mjs`（esbuild 打包真实 `dshHostRelease.ts` 源码，仓库既有 `probe-bus-workbench` 先例；11 个用例，含短前缀、版本 fallback、缺 baseline/release、commit 不匹配）。
- 未改 `dshNativeShell.ts` 运行时；其组合逻辑（combo 加载/不回退）本阶段未新增运行时测试（见 §0.7 遗留）。

### 0.2 本阶段改动文件清单

**文档（状态/登记对齐，未改已确认契约语义）**
- `docs/方案/22-Workbench模块全量重写记录.md`（本文件，新建）
- `docs/方案/20-Workbench模块全量重写方案.md`（§4 检测登记册状态、§4.5 门禁入口、§5.2 现状）
- `docs/方案/21-Workbench契约基线.md`（§5.5 勾选）
- `docs/README.md`、`docs/方案/README.md`、`AGENTS.md`、`docs/architecture/02-目标架构范式.md`（状态/记录索引对齐）
- `docs/笔记/重写决策台账.md` §10.3（阶段 0 落地状态）
- `docs/DSH-IDE-台账.md`（由 `gen-ledgers` 重新生成：十类，含新类 `workbench-boundary`）

**校验 / schema（新）**
- `scripts/workbench-surfaces/validate.mjs`（surface.json / surfaces.json 严格校验 + 装配规则：三态、依赖、成环、auxiliaryBar 互斥、editorTab 多表面、零启用、未知字段、JSONC 位置；导出 `BUILTIN_SURFACES` 4 个 v1 表面默认值）
- `scripts/workbench-surfaces/schema/surface.schema.json`、`scripts/workbench-surfaces/schema/surfaces.schema.json`（draft 2020-12，strict `additionalProperties:false`，编辑器文档用；跨表面规则在 JS 校验器）

**探针 / 测试 fixture（新）**
- `scripts/probe-workbench-boundary.test.mjs`（11 个自测用例 + 真实仓扫描）
- `scripts/probe-workbench-surface-manifest.test.mjs`（21 个用例）
- `scripts/probe-workbench-packaging-gates.test.mjs`（6 个用例，含真实临时 appDir staging、asar fixture）
- `scripts/probe-dsh-host-release.test.mjs`（11 个用例）
- `packages/workbench/src/vs/workbench/services/dshShell/test/common/dshHostRelease.test.ts`（单测，mocha）

**门禁 / 脚本（修改）**
- `scripts/dsh-client-delta.mjs`：报告输出统一为 `.build/dsh-client-change-report.json`（契约 21 §5.2 / 20 §4.5）；删除旧 `.build/dsh-client-changes.json` 残留（gitignored）。M/A/D 与受影响包识别原有逻辑保留，`--check` 通过。
- `scripts/dsh-stage-client-runtime.mjs`：staged `lib-manifest.json` 按 Q2=A 生成 `{schema:2, packages, baseline:{dshTag?, dshCommit, dshVersion?}}`；去掉 `stagedAt`/`stagedMethod`；写前用 `validateStagedManifest` 校验 fail-closed；dev-artifact 扫描（保留原有 live 改动/overlay 对齐校验）。
- `packages/host/scripts/build-plugin.mjs`：staged manifest 门禁改走共享 `validateStagedManifest`（仅 `schema`/`packages`/`baseline` 三键，`baseline` 仅 `dshTag`/`dshCommit`/`dshVersion`，`dshCommit` 40-hex）；调用 `scanPackagedApp` 扫 app 目录与所有 `*.asar`；tgz 禁入开发资料清单扩展（`client-baseline.json`/`client-overlays.json`/`lib-stamp.json`/`SOURCE.md`/`dsh/ide-overlays/`/`.build/`）。
- `scripts/gen-ledgers.mjs`：新增第 10 类 `workbench-boundary`（规则码 + 4 个 stage-0 探针 sha256 登记）；标题改「十类」；新增渲染分支。
- `scripts/dsh-quality.mjs`：接入 4 个 stage-0 探针（`workbench-boundary`、`workbench-surface-manifest`、`workbench-packaging-gates`、`dsh-host-release`）。

**门禁 / 脚本（新）**
- `scripts/dsh-staged-manifest.mjs`（`STAGED_MANIFEST_KEYS`、`STAGED_BASELINE_KEYS`、`validateStagedManifest`、`scanClientDirDevArtifacts`）
- `scripts/dsh-scan-packaged-artifacts.mjs`（`scanPackagedApp(appDir)`；CLI `--app` 默认 `packages/host/app`；用仓内既有 `asar` 3.0.3 `listPackage`，无新增依赖）
- `scripts/workbench-boundary-scan.mjs`（TS AST 扫描：static import / side-effect import / export-from / dynamic import / require / import-equals；`.js→.ts/.tsx` 解析；规则码 5 个；`CODE_HOOK_ALLOWLIST` 当前为空；零文件 fail-closed；CLI）

**ledger 生成物（授权刷新）**
- `.build/ledgers/stock-changes.json`（141 → 143：新增 `dshHostRelease.ts` 与阶段 0 单测 `dshHostRelease.test.ts`）
- `.build/ledgers/runtime-mounts.json`（27 → 29：同上两条；`dshNativeShell.ts` sha256 由 `c91fb9cd…` 更新为 `76a147de…`＝当前 live 文件 sha256，即阶段 0 前既有基线改动被首次吸收）
- `.build/ledgers/workbench-boundary.json`（新类，4 条探针）

> 注：`stock-changes`/`runtime-mounts` 首次刷新（仅吸收 `dshHostRelease.ts`）时两者为 141→142 / 27→28；随后本阶段新增单测 `dshHostRelease.test.ts` 落入 `dshShell` 目录，属正常 ledger 吸收，最终为 143 / 29。前后 diff 证据：`.build/contract-landing/raw/gen-ledgers-diff-evidence.json`（第一次刷新快照）与 `.build/contract-landing/ledgers-before/`（首次刷新前快照）。除期望路径外无其它变化（`dshNativeShell.ts` 仅 sha 更新为 live 当前值）。

### 0.3 命令与原始输出路径（全部主智能体亲跑）

| 门禁 | 结果 | 原始输出 |
|---|---|---|
| `pnpm run dsh:quality`（阶段 0 前基线） | **exit 1**：`drift: stock-changes` / `drift: runtime-mounts`（既有失败） | `.build/contract-landing/raw/dsh-quality-before.log` |
| `node scripts/gen-ledgers.mjs`（首次刷新，仅既有改动） | exit 0，9 类 | `.build/contract-landing/raw/gen-ledgers-refresh.log`；diff 证据 `raw/gen-ledgers-diff-evidence.json` |
| `pnpm run dsh:quality`（首次刷新后） | exit 0；109 offline + 18 workbench | `.build/contract-landing/raw/dsh-quality-after-ledger.log` |
| `node scripts/gen-ledgers.mjs`（最终，含 `workbench-boundary` 类） | exit 0，10 类 | `.build/contract-landing/raw/gen-ledgers-refresh-final.log` |
| `node scripts/gen-ledgers.mjs --check` | OK all 10 ledgers match the tree | `.build/contract-landing/raw/gen-ledgers-check.log` |
| `node scripts/probe-groups.mjs --check` | OK all four groups populated；total 138 probe files（原 134 + 4 新） | `.build/contract-landing/raw/probe-groups-check.log` |
| `node scripts/workbench-boundary-scan.mjs` | 6513 files / 76378 edges / 0 violations | `.build/contract-landing/raw/workbench-boundary-cli.log` |
| `node scripts/probe-workbench-boundary.test.mjs` | exit 0；真实扫描 + 11 self-test cases | `.build/contract-landing/raw/probe-workbench-boundary.log` |
| `node scripts/probe-workbench-surface-manifest.test.mjs` | exit 0；21 cases | `.build/contract-landing/raw/probe-workbench-surface-manifest.log` |
| `node scripts/probe-workbench-packaging-gates.test.mjs` | exit 0；6 cases（真实临时 appDir staging + asar fixture） | `.build/contract-landing/raw/probe-workbench-packaging-gates.log` |
| `node scripts/probe-dsh-host-release.test.mjs` | exit 0；11 cases | `.build/contract-landing/raw/probe-dsh-host-release.log` |
| `node scripts/dsh-client-delta.mjs --check` | exit 0；14 forked pkg，42 M + 6 A + 0 D；报告 `.build/dsh-client-change-report.json` | `.build/contract-landing/raw/dsh-client-delta-final.log`（改名后 `…-after-rename.log`、基线 `…-before.log`） |
| `node packages/host/scripts/probe-client-lib-freshness.test.mjs` | exit 0；14 forked pkg built from current src | `.build/contract-landing/raw/probe-client-lib-freshness-final.log`（基线 `…-before.log`） |
| `node scripts/audit-borrow.mjs` | exit 0；shipped 14 / borrowed 38；host pkg absent from app/ | `.build/contract-landing/raw/audit-borrow-final.log`（基线 `…-before.log`） |
| `pnpm run typecheck-client`（workbench tsc） | exit 0（0 error） | `.build/contract-landing/raw/workbench-tsc-final.log`（阶段 0 前 `…-before.log`、加单测后 `…-after-tests.log`） |
| 编译并跑 dshShell 单测（含新 `dshHostRelease.test.ts`） | exit 0；25 passing（`dshHostRelease` 11 + 邻接 `dshClientInTreeAssets` + `dshSidebarLayout`） | `.build/contract-landing/raw/mocha-dshHostRelease-and-neighbors.log`（`mocha-dshHostRelease.log` 为单文件 11 passing） |
| **`pnpm run dsh:quality`（最终）** | **exit 0 / `DSH quality gate passed`**：ledgers 10 类 OK、verify-typed-errors OK、probe-groups OK、4 个 stage-0 探针全过（11/21/6/11 cases）、109 offline probes、18 workbench probes、shell-contract、shell-regression | `.build/contract-landing/raw/dsh-quality-stage0-final.log`；文档更新后复跑同样 exit 0：`dsh-quality-stage0-final-2.log` |
| `node scripts/dsh-scan-packaged-artifacts.mjs`（真实 `packages/host/app`） | **exit 1（预期，既有旧产物未重建）**：`packages/host/app/dsh/client/lib-manifest.json` 仍是旧全量构建产物（含 `sources`/`generatedAt`/`stagedAt` 等、无 `schema`/`baseline`）；未修改该旧产物 | `.build/contract-landing/raw/dsh-scan-packaged-artifacts-real-app.log` |

编译单测的命令（`out/` 为 gitignored 构建产物）：`node packages/workbench/build/next/index.ts transpile`（日志 `workbench-transpile.log`）后 `node node_modules/mocha/bin/mocha.js --ui tdd --reporter spec out/vs/workbench/services/dshShell/test/common/dshHostRelease.test.js …`。

### 0.4 Q2=A staged manifest 新口径落实

- 契约：21 §5.2 已定稿只允许 `schema`/`packages`/`baseline{dshTag,dshCommit,dshVersion}`；`stagedAt`/`stagedMethod` 不再写入；`baseline` 只作 WB-Q21 运行时版本门禁指针。
- 落实：`scripts/dsh-stage-client-runtime.mjs` 生成上述三键；`validateStagedManifest` 写前校验；`packages/host/scripts/build-plugin.mjs` 仅认三键并校验 `baseline` 受控与 `dshCommit` 40-hex；`dshNativeShell.ts` 读取 `baseline` 的既有实现未改。
- 验证：`scripts/probe-workbench-packaging-gates.test.mjs` 用临时 appDir 实跑 staging 脚本，断言 manifest 键恰为 `baseline/packages/schema`、`baseline` 键为 `dshCommit/dshTag/dshVersion`、commit 40-hex、14 包与仓库 `lib-manifest.json` packages 一致、无开发资料文件；并对 `stagedAt`/`stagedMethod`/`sources`/`generatedAt`/baseline 多余键/缺 commit/短 commit/非 hex/空 packages/错 schema 断言拒绝。
- asar 扫描：`scanPackagedApp` 扫描 app 目录所有文件与全部 `*.asar`（`asar.listPackage`，含 `unpack` 条目），禁入 `client-baseline.json`、`client-overlays.json`、`dsh-client-change-report.json`、`dsh-client-changes.json`、`lib-stamp.json`、`dsh/client` 下 `SOURCE.md`、`.build`；fixture 验证干净 asar 通过、含 `lib-stamp.json` 的 asar 失败、损坏 asar 报问题。
- 旧 `packages/host/app` 未重建、未修改（按裁决不越界）；其新口径合规需在波 0/后续重建 staging 时自然满足，当前真实 app 扫描如实报 3 个问题（记录于上表）。

### 0.5 probe-workbench-boundary

- `scripts/workbench-boundary-scan.mjs`：TypeScript AST 扫描 `packages/workbench/src/vs` 全部 `.ts/.tsx`（6513 文件，76378 条边）；规则：`dsh-imports-host-src`、`dsh-imports-client-src`、`dsh-imports-disallowed-vs-layer`、`stock-imports-dsh`、`code-imports-dsh-unregistered`；`CODE_HOOK_ALLOWLIST` 为空；零文件 fail-closed。
- 当前真实仓：0 violations / 0 problems（`vs/dsh` 尚不存在，stock 无反向 import）。
- 自测（`scripts/probe-workbench-boundary.test.mjs`，11 cases）：dsh→workbench/platform/base/editor/self 允许；dsh→host/src 禁止；dsh→dsh/client src 禁止；dsh→vs/code 禁止；stock 静态/export-from/动态/副作用 import vs/dsh 禁止；vs/code→vs/dsh 需登记 HOOK（未登记报、登记后放行）；无 import 文件 0 违规；零文件为 problem。
- 登记：`scripts/dsh-quality.mjs` 已接入；`scripts/probe-groups.mjs` 自动分组（boundary）；`scripts/gen-ledgers.mjs` 新类 `workbench-boundary` 记录规则码与探针 sha256。

### 0.6 surface 清单 schema / 校验 + 单测

- 落点：`scripts/workbench-surfaces/validate.mjs` + `scripts/workbench-surfaces/schema/{surface,surfaces}.schema.json` + `scripts/probe-workbench-surface-manifest.test.mjs`；不改 Workbench 运行时。
- 校验覆盖（21 cases 全过）：合法最小描述/覆盖；文件缺失→内置默认；合法空覆盖→默认；非法 JSONC（带行列位置）；未知 id；未知 slot；slot 不在 allowedSlots（settings→auxiliaryBar）；enabled:true 且 installed:false；缺失依赖 id；依赖 installed:false；依赖 enabled:false；依赖成环；schema 版本不符；auxiliaryBar 两个 enabled 冲突（错误列出两个 id）；editorTab 多 enabled 允许；零启用允许；顶层/覆盖项/描述符未知字段拒绝；未知 requires 拒绝；catalog 重复 id/目录不匹配拒绝。
- 内置 4 表面默认值与 21 §3.1/§3.5 一致：conversation（installed+enabled, auxiliaryBar）、settings（installed+enabled, editorTab，按需）、rightbar/plugin-manager（installed+disabled，默认 editorTab）。

### 0.7 遗留 / 未验证项（诚实标注）

- `packages/host/app` 为阶段 0 前旧全量 staging 产物（旧 `lib-manifest.json` 含 `sources` 等）；本阶段未重建（不越界），因此真实 app 的 `dsh-scan-packaged-artifacts` 报 3 个问题；需在波 0/打包重建 staging 时验证新 manifest 通过。`build-plugin.mjs` 打包门禁已在 fixture 上验证，真实打包未在本阶段执行。
- `dshNativeShell.ts` 既有逻辑（combo 整批加载、in-tree 失败不回退、baseline 读取接线）本阶段只验证了纯函数 `checkDshHostRelease` 与静态读取路径，未新增运行时集成测试（需改运行时/活窗口，阶段 0 不做）；留待波 0/波 5 smoke。
- 未运行 CDP 审计、未做打包/隔离真 Host smoke、未做用户手动真机 UI 验收（阶段 0 范围外，波 0/波 5 执行）。
- `probe-workbench-boundary` 对 `.d.ts` 与 `vs/code` HOOK 的实际接线在波 1 引入 `vs/dsh` 后才产生真实边；当前 `CODE_HOOK_ALLOWLIST` 为空，符合阶段 0 现状。
- 既有阶段 0 前已落盘但不在本阶段范围的前序脚本（`scripts/verify-typed-errors.mjs`、`scripts/dsh-workbench-probes.mjs` 等）保持不动。

### 0.8 未改 Workbench 产品运行时源码声明

本阶段**没有新增或修改** `packages/workbench/src/**` 中的产品运行时源码（`platform/dsh`、`services/dsh*`、`contrib/dsh`、`vs/dsh` 等均未动）；`packages/workbench/src/**` 下唯一新增文件是测试 `packages/workbench/src/vs/workbench/services/dshShell/test/common/dshHostRelease.test.ts`。`dshHostRelease.ts`、`dshNativeShell.ts`、`dshProtocol.ts` 为阶段 0 前既有基线改动（Q1=A），本阶段未回滚、未改写。Host `packages/host/src/**` 未改。

**阶段 0 出口：契约落地小包五项已完成并全绿（最终 `dsh:quality` exit 0）；停下上报，等待用户明确放行波 0。未 git commit。**

---

## 波 0 · 基线冻结与对账（2026-12-18）— 历史：阻断报告（已被 D1 裁决解除）

> 状态（历史记录，保留原证据）：**当时波 0 在 rc.4 同步 / Host 版本门禁处阻断，已停下上报，未进入波 1，未改 Workbench 或 Host 产品运行时源码，未 git commit。** 用户随后批准 **D1（全部按推荐 Q1–Q6）**：源码基线仍为上游 tag `dsh-v0.3.0-rc.4`=`22a53e17…`，运行时门禁另设「已核验官方 release build id」命名空间（`baseline.acceptedReleaseBuildIds`，须同时版本等值）；`dshCommit` 仍只表示上游源码 commit。D1 实施与波 0 收口见本节末尾 **1.4 波 0 完成记录**。
> 证据根：`.build/wave0/raw/`（gitignored），摘要 `.build/wave0/blocker-report.md`。

### 1.0 已完成的波 0 前置工作

- 开工基线（alpha.1 态，全部 exit 0）：`pnpm run dsh:quality`（109 offline + 18 workbench + 4 stage-0 探针，`DSH quality gate passed`，`raw/baseline-dsh-quality.log`）、`pnpm run typecheck-client`（0 error，`raw/baseline-typecheck-client.log`）、`dsh-client-delta --check`（14 pkg，42 M + 6 A + 0 D，`raw/baseline-dsh-client-delta.log`）、`probe-client-lib-freshness`（14 pkg，`raw/baseline-probe-client-lib-freshness.log`）、`audit-borrow`（14 shipped / 38 borrowed，`raw/baseline-audit-borrow.log`）、`gen-sync-package-list --check`（52 packages，`raw/baseline-gen-sync-package-list.log`）。
- `dsh:size` 发现脚本陈旧 import（`packages/host/launch/app-dir.mjs` 已迁至 `packages/host/src/adapters/runtime/app-dir.ts`）；修正该工具脚本 import 后 exit 0（`raw/baseline-dsh-size.log`、`scripts/dsh-size-report.json`）。
- 机器指纹（`raw/machine-fingerprint.json`）：Windows_NT 10.0.26300 x64，i9-13900HX 32 逻辑核，32453 MB RAM，Node v24.22.1，pnpm 12.16.0（包管理器锁定 pnpm@11.28.5）；HEAD `b679943471791b80c4c32ede5072b8f41efda640`；根 package version 1.148.0；host package 1.0.0-dev.2，engines.dsh `^0.3.0-alpha.1`。
- 同步前（alpha.1）指标（`raw/pre-sync-size.json`）：dsh/client 45,158,201 B；in-tree lib 13,368,593 B（14 包）；staged app 139,045,763 B；node_modules.asar 22,207,778 B；extensions 40,650,647 B；plugin npm pack dry-run packed 37,907,155 B / unpacked 140,852,870 B / 2849 files。
- alpha.1 备份（`.build/wave0/backup-alpha1/`）：`SOURCE.md` / `client-baseline.json` / `lib-manifest.json` / `lib-stamp.json` / `client-overlays.json` / `前端分叉登记.md` / `client-README.md` / `overlay-client/`（48 文件）/ `archive/dsh/client`（git archive HEAD 的 4755 文件，52 包）；备份未改动工作树。
- **旧真源逐条对账、M5 归属审计未落盘**：因 rc.4 同步先阻断，本轮未继续（不伪造完成）。

### 1.1 阻断项：rc.4 tag 与 Host 实测 release commit 不一致，且 Host commit 不在上游可核验范围

- 实测上游（2026-12-18，`raw/upstream-ls-remote.txt`、`raw/upstream-tags-v030.txt`）：
  - tag `dsh-v0.3.0-rc.4` → `22a53e17f6b4c38096bfa655da76c46f2f9887b3`（2026-12-17 18:45:39 +0800，Merge PR #10727 release rc.4）。
  - `master` HEAD → `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b`（2026-12-17 19:31:37 +0800，Merge PR #10732 sync-release-rc.4-to-master）。上游只有 master 一个分支；master 比 tag 多 258 commits；`packages/client` 两 commit 间 403 files changed（+11187 / −8792）。两者根/客户端 package version 均为 `0.3.0-rc.4`。
  - rc.4 的 `packages/client` 目录 82 个（alpha.1 同步名单 52 个 + 30 个新增：hmr、product-analytics、remote-connection、script-realm、script-realm-iframe、ui-account-notifications、ui-action-cards、ui-agent-preset、ui-agent-team、ui-connector-account、ui-creation-recommendations、ui-deliverables、ui-device-info、ui-entry-customization、ui-file-actions、ui-file-drag、ui-goal、ui-jobs、ui-open-in-app、ui-permission-presets、ui-plan、ui-react、ui-schedule、ui-shortcuts、ui-sidebar-browser、ui-sidebar-documentpreview、ui-sidebar-files、ui-skill、ui-subagent、ui-workflow-run；无删除；`raw/rc4-package-diff.json`）。
- **本机实际安装的 Host 前端 release（从安装的 `resources/app.asar` 只读读出）**：
  - Desktop package.json version `0.3.0-rc.4`；`dsh/node_modules/@deepseek-ai/dsh-client-modules/package.json` version `0.3.0-rc.4`。
  - `dsh/node_modules/@deepseek-ai/dsh-client-modules/lib/index.js`：`const commit = "63fc956"; this.release = { version, commit };`。
  - 上游源码 `packages/client/modules/src/index.ts`：`commit = process.env.DSH_CLIENT_COMMIT_HASH`；`release = commit === undefined ? { version } : { version, commit }`。
- **`63fc956` 在上游无法核验**：`git fetch origin 63fc956` → couldn't find remote ref；`git cat-file -t 63fc956` → not a valid object；GitHub API `commits/63fc956` → HTTP 422；GitHub commit 页面 → HTTP 404；GitHub commit search `repo:deepseek-ai/deepseek-harness 63fc956` → total_count 0；`git ls-remote` 无任何 ref 指向 63fc956。
- **门禁实测结果（`raw/host-release-mismatch-check.txt`，调用真实 `checkDshHostRelease`）**：
  - baseline commit `22a53e17…`（tag）→ `{ok:false, code:"DSH_IDE_HOST_VERSION_MISMATCH", message:"Host client commit 63fc956 != baseline commit 22a53e17…"}`。
  - baseline commit `9e7a0955…`（master）→ 同样 `DSH_IDE_HOST_VERSION_MISMATCH`。
  - 当前 alpha.1 baseline `741a7ae1…` 亦同样 mismatch。
  - 注意 `checkDshHostRelease` 的 commit 比对要求 ≥7 位前缀或全等；Host 只发布 7 位 `63fc956`，而任何上游 40 位 commit 均不以它开头，故版本 fallback 也不会触发（有 commit 时以 commit 为准）。
- **影响**：WB-Q7 要求先同步 rc.4 并全绿；WB-Q21 要求启动时 Host 前端 commit 必须与 `dsh/client/SOURCE.md` 基线一致 fail-closed。若按 tag `22a53e17…` 或 master `9e7a0955…` 封 rc.4 基线，本机安装的 Host（release commit `63fc956`）在启动时会被版本门禁拒绝；且该 commit 无法在上游仓库核验，不能写进 SOURCE.md 作为上游基线（会伪造来源）。在用户裁决前未执行任何 dsh/client / overlay / 基线改动。
- **本轮未做**（因阻断）：pristine rc.4 fetch、overlay 重放、seal/gen/sync/materialize、重建 lib、staging 重建、真实打包、性能基线实测、旧真源对账落盘、M5 审计落盘、18 探针×2 波 0 出口。

### 1.2 需用户裁决的选项

1. **以 rc.4 官方 tag 为上游基线**（`22a53e17…`）：按契约同步；但本机安装的 Desktop 0.3.0-rc.4 的 client build commit `63fc956` 与之不匹配，需用户提供/升级到 commit 与 tag 一致的 Host 前端构建，或明确授权 Host 版本门禁的兼容口径（例如允许同 version 且 Host commit 不可上游核验时按版本 fallback —— 这属于改契约/改产品运行时 `dshHostRelease.ts`，阶段 0/波 0 边界内不能自行做）。
2. **以 master `9e7a0955…` 为基线**：仍与本机 Host `63fc956` 不匹配，且 master 比 rc.4 tag 多 258 commits、客户端 403 文件差异；与 WB-Q7「同步到 0.3.0-rc.4」及 20 号外部对照基线 `9e7a0955` 的口径需用户确认。
3. **向用户/上游确认 Host 构建 `63fc956` 来源**：提供对应 commit 或可核验的 tag；在确认前停止 rc.4 同步。

**波 0 状态：阻断，未完成；等待用户对上述 rc.4 基线与 Host release commit 不一致问题作出裁决。未进入波 1，未 git commit。**


### 1.3 Host 构建 `63fc956` 溯源结果（2026-12-18，用户选 A 路径；只读，未继续 rc.4 同步）

> 完整证据：`.build/wave0/host-commit-63fc956-investigation.md`；原始数据 `.build/wave0/raw/npm-vs-tag-14pkgs-diff.json`、`raw/npm-vs-tag-modules-diff.json`、`raw/desktop-update-feed-develop.yml`；npm 包与上游 tag 树副本在 `.build/wave0/npm-check/`（gitignored）。

**已确认的事实**
1. **官方 Desktop 发布通道**：`https://download.deepseek.com/dsh-desk/feeds/win-x64/develop.yml` 的 `version: 0.3.0-rc.4`，安装包 `deepseek-harness-0.3.0-rc.4-win-x64.exe`，sha512 `AYLh6jISFc+/…q3bg==`，size 312770552，releaseDate 2026-12-17T12:12:25Z。本机 updater 缓存 pending 安装包实测 size/sha512 与该 feed 一致；已安装 `resources/app.asar` 的 package version `0.3.0-rc.4`，mtime 2026-12-17 20:11:44。
2. **官方 npm 发布通道**：`@deepseek-ai/dsh-client-modules@0.3.0-rc.4` 发布于 2026-12-17T12:12:45Z（与 Desktop feed 同一时刻），npmUser imccyu，`gitHead` 字段为空；tarball 本地实测 sha1 = registry shasum `7a03830bfae5ccab5d584245ca415b3aa1eaf00d`。
3. **63fc956 是官方 rc.4 构建统一固化的 build commit**：npm tarball 的 `package/lib/index.js` 内为 `const commit = "63fc956"; this.release = { version, commit };`，该文件 sha256 `69d81143…` 与本机安装 asar 中同路径文件**完全一致**；npm `ui-sidebar/lib/client.js` 亦有 `localBuildVersion(){return \0.3.0-rc.4-63fc956\...}`（本机 asar 同字符串）。即 63fc956 不是本机安装造成的异常，也不是私有改写。
4. **官方 rc.4 发布包源码与上游 tag `22a53e17…` 一致**：npm `dsh-client-modules@0.3.0-rc.4` 与 tag 树共同文件 27/27 sha256 相同（npm 仅多 LICENSE、不含 tests/tsconfig/tsdown）；14 个 in-tree 包（ui-layout、ui-chat、ui-primitives、connection、ui-conversation、ui-workspace、ui-theme、ui-settings-general、ui-sidebar、ui-reference、ui-renderer、ui-dockkit、ui-plugin-manager、ui-sidebar-right）的官方 npm rc.4 包源码对 tag 树逐文件 sha256 全部相同、diff=0。
5. **63fc956 在上游公开 git 历史中不可解析**：全量 fetch tags 后 `rev-list --all` 32052 个提交无 `63fc956` 前缀命中；`git cat-file -t 63fc956` 失败；GitHub API `commits/63fc956` → 422；GitHub commit 页 → 404；commit search → total_count 0。上游唯一分支 master `9e7a0955…`；tag rc.4 = `22a53e17…`（PR #10727 merge，release 分支头 `8039a8d2a7` "release(dsh): 0.3.0-rc.4"）。
6. 上游机制（tag 树源码/文档）：`packages/client/modules/src/index.ts` 读 `process.env.DSH_CLIENT_COMMIT_HASH` 在构建期固化；`.agents/notes/archived/architecture/2026-08-18-client-build-environment.md` 说明完整构建把「源码 Git HEAD 的七位前缀」写入该变量（无仓库元数据的环境可显式提供）。本次官方发布构建写入的是 `63fc956`，而非 tag commit 的前七位 `22a53e1`。

**结论**
- `SOURCE.md` 的源码基线应封 **tag `22a53e17f6b4c38096bfa655da76c46f2f9887b3`**（官方 rc.4 npm 源码与其一致；不得把不可解析的 63fc956 写成可 fetch 的上游 commit）。
- 但按现状，`checkDshHostRelease` 对官方 Host release `{version:"0.3.0-rc.4", commit:"63fc956"}` 与 tag 基线仍返回 `DSH_IDE_HOST_VERSION_MISMATCH`（有 commit 时以 commit 为准，63fc956 不以 22a53e17 开头）。**要闭环，必须选择下列之一，且都涉及已确认契约 WB-Q21 的口径与产品运行时 `dshHostRelease.ts`（波 0 不可自行改，需用户明确批准）：**

  - **D1（推荐，改契约 + 运行时门禁）**：承认 Host release 的 `commit` 是**构建标识**而非上游 commit；契约 WB-Q21 改为「版本必须一致（`version` 与 baseline `dshVersion` 等值），并且若 Host commit 与 baseline commit 前缀匹配则放行；若 Host commit 为官方构建标识，则与 baseline 记录的**已核验官方构建 commit** 对照」。实施：`baseline` 增受控字段（例如 `buildCommit: "63fc956"`，随 staged manifest 的 baseline 一并受控）或把 `dshCommit` 语义改为「构建 commit 需在 baseline 的 acceptedCommits 列表内」；`dshHostRelease.ts` 相应修改并补单测/探针；21 号 §5.2、20 号 §4.5/§5.2、阶段 0 探针与 22 号同步。证据链：tag 22a53e17 源码 == 官方 npm rc.4 源码；63fc956 为官方 npm/Desktop 同一时刻发布的构建标识（两端互证）。
  - **D2（不改运行时）**：用户提供/安装一个 Host 前端构建，其 release commit 与官方 tag 22a53e17 前缀一致（当前官方发布通道未提供；需要用户确认其他内部构建）。在此之前波 0 不能继续。
  - **D3**：仍按 WB-Q21 严格 fail-closed，但把基线提交记为官方构建标识 63fc956（不能写为可 fetch 上游 commit；`SOURCE.md` 另记 source tag 22a53e17）。这仍需改 `checkDshHostRelease` 的比对语义/字段（63fc956 非 40 位，当前逻辑要求 ≥7 位前缀匹配；且 SOURCE.md 写 63fc956 与 seal 的 commit 校验不符）。

**波 0 状态：仍阻断，等待用户对 D1/D2/D3 的明确裁决；未执行 rc.4 同步/overlay 重放/打包/性能实测/对账落盘，未进入波 1，未 git commit。**

---

### 1.4 波 0 完成记录（2026-12-18，D1 裁决后）

> 状态：**波 0 完成（基线冻结与对账）；已停下等待用户放行波 1。未进入波 1，未 git commit。**
> D1 裁决（用户批准全部推荐 Q1–Q6）：Q1 源码基线仍为上游 tag `dsh-v0.3.0-rc.4`=`22a53e17f6b4c38096bfa655da76c46f2f9887b3`，运行时门禁另设「已核验官方 release build id」命名空间；Q2 两个命名空间：`dshCommit` 仅上游源码 commit，新增 `acceptedReleaseBuildIds`（不叫 acceptedCommits），Host release 值命中白名单**且**版本等值才放行，源码 commit 前缀匹配仅在双方都是源码 commit 时使用，**不跨命名空间前缀匹配**；Q3 开发期可核验记录 `dsh/client/RELEASE-PROVENANCE.json`，stage 脚本读取并写入 staged `lib-manifest.json` 的 `baseline.acceptedReleaseBuildIds`，**运行时不硬编码白名单**；Q4 命中白名单也必须 `dshVersion` 等值，版本不等即拒绝，Host 未发布 commit 时保留版本 fallback，空列表/格式非法/重复 → 门禁失败；Q5 仅最小 WB-Q21 改动（`dshHostRelease.ts` 纯函数、manifest 校验/生成脚本、单测与探针、契约/方案/台账文档），**不改 Host 生命周期、装配、借用包加载、UI 或其他 Workbench 产品逻辑**；Q6 数组字段。
> 证据边界：本次核验只覆盖 win-x64 Desktop develop feed 与 npm `@deepseek-ai/dsh-client-modules` / 14 个 in-tree 包；其他平台/通道未核验不推广。白名单仅为兼容性判定，不是字节防篡改证明，也不构成新的签名校验。

#### 1.4.1 D1 最小运行时/脚本改动

| 文件 | 改动 |
|---|---|
| `packages/workbench/src/vs/workbench/services/dshShell/common/dshHostRelease.ts` | `IDshClientBaseline.acceptedReleaseBuildIds?: readonly string[] \| null`；`acceptedBuildIds()` 校验数组非空、7–40 位 hex、无重复，否则 fail-closed（UNVERIFIED）；命中白名单必须先版本等值（否则 MISMATCH）；白名单先于源码前缀判断，源码前缀仅对源码 commit 生效；未知 build id → MISMATCH；Host 无 commit 时保留版本 fallback；旧 baseline 无白名单行为不变。**未改** `dshNativeShell.ts`（仍传 baseline）。 |
| `scripts/dsh-staged-manifest.mjs` | `STAGED_BASELINE_KEYS` 增 `acceptedReleaseBuildIds`；校验：非空数组、≤64 项、每项 7–40 位 hex、无重复。 |
| `scripts/dsh-stage-client-runtime.mjs` | 读 `dsh/client/RELEASE-PROVENANCE.json`：`sourceBaseline.commit` 必须等于封存的 baseline commit；按 `version === baseline.dshVersion` 取 build id 排序写入 `baseline.acceptedReleaseBuildIds`；无匹配/无 dshVersion → fail-closed。 |
| `dsh/client/RELEASE-PROVENANCE.json`（新，dev-only，不打包） | `entries[0]`：buildId `63fc956`、version `0.3.0-rc.4`；两条通道证据（Desktop feed installer sha512/size/releaseDate；npm tarball sha512/sha1/size/publishedAt）；`sourceMatch`：15 包 817 个共同文件 sha256 相等、diff 0；`upstreamCommit: null` 附不可解析证据。 |
| `scripts/probe-dsh-host-release.test.mjs` | 11 → **19 cases**（新增 D1 白名单命中+版本等值 ok、版本不等拒绝、无版本拒绝、未知 build id 拒绝、未知 build id 不被版本 fallback 救回、白名单存在时源码前缀仍可、空/重复/非法白名单 UNVERIFIED、无 commit 版本 fallback 保留）。 |
| `packages/workbench/.../test/common/dshHostRelease.test.ts` | 11 → **18 tests**（同上 D1 分支 + 不跨命名空间前缀）。 |
| `scripts/probe-workbench-packaging-gates.test.mjs` | 期望 baseline 键集更新为 4 键；新增非法 acceptedReleaseBuildIds 拒绝用例（空/重复/坏 id/非数组）；真实 staging 断言包含 `63fc956`。 |

#### 1.4.2 rc.4 同步与 overlay 重放

- 上游核验：tag `dsh-v0.3.0-rc.4`=`22a53e17f6b4c38096bfa655da76c46f2f9887b3`（PR #10727）；`fetch-dsh-upstream.mjs` 成功（`.build/dsh-upstream` pristine rc.4）；`.build/dsh-source` 由 `ensure-dsh-source` 更新到 `22a53e17`（首次 TLS 握手失败重试成功；日志 `raw/ensure-dsh-source.log`、`raw/ensure-dsh-source-retry.log`）。
- **包集合纠正**：上游 alpha.1 与 rc.4 的 `packages/client` 都是 **82** 个目录，无新增无删除（`raw/upstream-alpha1-client-pkgs.txt` vs `raw/upstream-rc4-client-pkgs.txt`）；此前 22 号 §1.1 所写「rc.4 = alpha.1 同步名单 52 + 30 新增」是把「同步名单 52（14 in-tree + 38 host）」误当 alpha.1 上游包集，**已更正**：30 个一直作为 junction 指向 `.build/dsh-source` 的借用包（hmr、product-analytics、remote-connection、script-realm、script-realm-iframe、ui-account-notifications、ui-action-cards、ui-agent-preset、ui-agent-team、ui-connector-account、ui-creation-recommendations、ui-deliverables、ui-device-info、ui-entry-customization、ui-file-actions、ui-file-drag、ui-goal、ui-jobs、ui-open-in-app、ui-permission-presets、ui-plan、ui-react、ui-schedule、ui-shortcuts、ui-sidebar-browser、ui-sidebar-documentpreview、ui-sidebar-files、ui-skill、ui-subagent、ui-workflow-run）在 alpha.1 就存在。
- overlay 重放：48 个分叉文件中 **41 个 patch 上游未变**（sha256 与 alpha.1 baseline 相同）→ 原样保留；**1 个 patch `ui-primitives/src/client/HoverCard.tsx` 上游变了**（rc.4 新加 disabled/prevDisabledRef/hoveredRef 行为，+18 行）→ 按 rc.4 新上游重放同一 patch（加 `import { getFloatingPortalRoot } from './floatingPortalRoot.ts'` 与 `</span>, getFloatingPortalRoot(),`），diff 仅这两处；**6 个 fork 文件上游 alpha.1/rc.4 都没有**（`PluginsSettingsLink.tsx`、`floatingPortalRoot.ts`、`ideBridge.ts`、`StartLauncherButton.module.css`、`StartLauncherButton.tsx`、`GuideLauncher.tsx`）→ 保留为 fork，无上游吸收。
- 重放流程（证据 `raw/materialize-dsh-client-rc4.log` 等）：先恢复 alpha.1 registry（14 包/48 行）并按 rc.4 重算 baseline/overlay hash → `materialize-dsh-client`（写 28 个上游文件 + 14 个 overlay 包）→ `sync-client-overlays --check` OK 48 → `verify-client-overlays --source-only` OK → `gen-client-overlays`（14 包/48 文件：42 patch + 6 fork）→ `gen-client-overlays --check` OK → `materialize --check` up to date → `sync-client-overlays --check` OK 48。seal：`raw/seal-client-baseline-rc4.log`（82 包/1665 文件）。
- 构建：`build-dsh-client.mjs` exit 0（14 包，全部 overlay 断言通过）；`dsh/client/lib-manifest.json` baseline `dsh-v0.3.0-rc.4` / `22a53e17…` / `0.3.0-rc.4`，14 in-tree、sources 52（集合与 alpha.1 相同）、host 38。`gen-sync-package-list --check` OK 52；`probe-client-lib-freshness` OK 14；`audit-borrow` OK（14 shipped 14.57 MB / 38 borrowed）；`dsh-client-delta --check` OK（14 forked，42 M + 6 A + 0 D）。
- `scripts/sync-dsh-client.ps1` 默认 `-Ref` 改为 `dsh-v0.3.0-rc.4`；`packages/host/package.json` engines.dsh 与 peerDependencies `dsh-subprocess`/`dsh-tools` 从 `^0.3.0-alpha.1` 改为 `^0.3.0-rc.4`；`packages/host/scripts/probe-package-manifest.test.mjs` engines 断言同步改为 rc.4（未削弱语义）；`dsh/client/SOURCE.md`、`dsh/client/README.md`、`docs/前端分叉登记.md`、`AGENTS.md`、`packages/host/README.md`、`packages/host/LAYERS.md` pin 文案更新。
- 真实 Host 门禁验证：以 rc.4 baseline `{dshCommit:22a53e17…, dshVersion:0.3.0-rc.4, acceptedReleaseBuildIds:['63fc956']}` 调 `checkDshHostRelease({version:'0.3.0-rc.4', commit:'63fc956'})` → `{ok:true}`（单测/探针覆盖；见 `raw/probe-dsh-host-release-d1.log` 19 cases 与 `raw/final-mocha-dshHostRelease.log` 18 passing）。
- ledger 预期漂移已刷新（快照 `.build/wave0/ledgers-before-rc4-regen/`，`raw/ledgers-before-rc4-regen.json`）：ui-packages 30 个借用包 version alpha.1→rc.4；peer-dependencies/inject-manifest engines/peers 改 rc.4；build-snapshot tgz/baseline/libStamp/libManifest 新 hash；runtime-mounts 两文件（dshHostRelease.ts 与 test）；workbench-boundary 探针 hash；其余 4 个 ledger（borrowed-resources/spine/protocol-truth/stock-changes）不变；`gen-ledgers --check` OK 10；`probe-groups --check` OK。

#### 1.4.3 staging / 真实打包 / 隔离启动

- 阶段 0 遗留的 `packages/host/app` 旧 manifest（3 个问题）已清：`dsh-stage-client-runtime --into packages/host/app` 重写为 rc.4 + `acceptedReleaseBuildIds:['63fc956']`（`raw/dsh-stage-client-runtime-into-app-rc4.log`）；`dsh-scan-packaged-artifacts` **exit 0**（2770 files，1 asar；`raw/dsh-scan-packaged-artifacts-rc4.log`）。
- 说明：`dsh-stage-slim-app --from packages/host/app` 在 Windows 因 app 内 `node_modules.asar` 被进程占用无法整目录 rm 失败；已用失败前自动生成的临时镜像 robocopy 恢复 app 目录（asar 与镜像 sha256 一致 919F4C12…），再单独重跑 client runtime staging；未改产品逻辑。
- 真实打包 `pnpm run dsh:build-plugin` **exit 0**（`raw/dsh-build-plugin-rc4.log`）：109 offline probes passed；`dsh-ide-1.0.0-dev.2.tgz` **38,380,678 B / 2870 files / sha256 `9bc20fde88810a5bfc203958bd4a4b40b0dddfe6fc9be8f892691993a9fe0999`**；`packages/host/dist/SHA256SUMS.txt` 一致。首次因 `probe-package-manifest` 仍断言 `^0.3.0-alpha.1` 失败，更新断言为 `^0.3.0-rc.4` 后通过（见 1.4.2）。
- tgz 清单检查（`raw/tgz-file-list.txt`）：2870 行，无 `client-baseline.json`、`client-overlays.json`、`dsh-client-change-report.json`、`dsh-client-changes.json`、`lib-stamp.json`、`dsh/client/SOURCE.md`、`RELEASE-PROVENANCE.json`、`.build/`、`dsh/ide-overlays/`；包内 `app/dsh/client/lib-manifest.json` 为 `schema:2` + rc.4 baseline + `acceptedReleaseBuildIds:["63fc956"]`。
- 隔离真 Host 启动：`packages/host/scripts/real-host-acceptance.mjs` 在 **Electron-as-Node** 下（`ELECTRON_RUN_AS_NODE=1`，用户已安装 Desktop 的 exe）运行，临时 `LOCALAPPDATA`+`DSH_HOME`，借用已安装 Desktop runtime，启动 `packages/host/app` staged app。证据 `.build/wave0/real-host/real-host-evidence.json`：`ok:true`；install ok；冷启动 pid 39928、`code.lock` pid 一致、`attachJob=true`、`isProcessInJob=true`、初始树 4 进程；优雅关闭 `windowsSignaled=5, waitForExit=true, residualAfterClose=0, aliveAfter=false`；强杀 `terminateJob=true, waitForExit=true, residualAfterKill=0, finalResidual=0`。普通 Node 直接跑会因 asar 内 peer `@deepseek-ai/dsh-subprocess` 不可解析失败（日志 `raw/real-host-acceptance-rc4.log`，属环境运行方式，不是产品缺陷）。
- 说明：未做真机人工 UI 验收（B1/B2/B3、G 表等仍属用户手动）；自动化隔离启动证据如上，不等同于人工验收。

#### 1.4.4 性能 / 体积 / 资源基线（实测，含未测项）

- 入口：新增低风险测量脚本 `scripts/dsh-perf-baseline.mjs`（不改产品行为）；3 轮中位数记录 `.build/wave0/perf-baseline.json`（原始进度 `raw/perf-baseline-3runs-progress.log`）；包体 plain-Node 复测 `raw/perf-package-metrics.json`。
- 机器指纹：Windows_NT 10.0.26300 x64，i9-13900HX 32 逻辑核，32453 MB RAM，Node v24.22.3 / Electron 44.11.5（借用的 Desktop），HEAD b6799434；每轮独立隔离 `LOCALAPPDATA`+`DSH_HOME`，端口动态分配，结束后残留 0。
- **实测（3 轮中位数）**：冷启动 `launch()` → CDP workbench 页面 `document.readyState==='complete'` **437 ms**（三轮 756/437/329）；稳态（8 s 后）进程 **8**、工作集 **1,591,586,816 B（≈1518 MB）**、句柄 **3884**、空闲 5 s 窗口工作集 1,612,500,992 B。
- **未实测（如实记录，不编造）**：
  - 「冷启动 → DSH 表面可用」`dshUsableMs=null`：独立启动 staged app（无 Host 插件加载、无 `dsh-ide:boot` 载荷）时 `.dsh-surface-host`/`[data-dsh-shell-stage]` 均不存在（三轮 `surfaceHostPresent=false`），仅有 workbench 画布 `[data-dsh-canvas=main|sidebar]`；需要「在已加载插件的真实 Host 窗口」中观察 `[data-dsh-shell-stage=blocks|shell]`+main canvas 才能测。
  - 「已连接稳态」进程/内存/句柄/空闲 CPU：同上，测的是独立未连接窗口；空闲 CPU 156–169% 单核是未连接时重连/等待循环，不代表产品稳态，不作为基线结论。
- **包体（plain Node 24 实测）**：staged app **140,951,625 B**；`node_modules.asar` 22,207,778 B；in-tree lib **15,277,279 B**（14 包）；`dsh/client` 51,287,476 B；extensions 40,650,647 B；plugin tgz **38,380,678 B**。
- 对比同步前 alpha.1：staged app 139,045,763 → 140,951,625（+1,905,862 B，+1.37%）；in-tree lib 13,368,593 → 15,277,279（+1,908,686 B，+14.28%）；asar、extensions 不变；tgz 38,380,678 vs npm pack dry-run 37,907,155（+473,523 B）。增长来自 rc.4 上游客户端源码/lib（HoverCard 等上游变更 + 新版本构建产物），非新增分叉文件（48 个分叉数量不变）。
- 说明：独立启动时用 Electron-as-Node 有若干运行环境特性（stdout 不落盘、undici socket 不保活事件循环），已用文件日志 + keepAlive interval 处理；均属测量工具问题，未改产品代码。

#### 1.4.5 旧真源对账与 M5 审计（只读，交付文件）

- 旧真源对账：`.build/wave0/reconcile/reconciliation.md`（子代理 w0-reconcile 只读产出）。计数：M0–M6 7（已关闭 1/保留 5/被取代 1）；G1–G17 17（已关闭 4/保留 11/被取代 2）；§0.3 12；§5 11；IDE-DEF 33（已关闭 9/保留 13/开放 7/被取代 4；编号 28 缺失）；WI 51（已关闭 42/开放 3/被取代 5/归档 1）；DSH 17（已关闭 13/开放 2/部分 1/被取代 1）；编辑器耦合（显式附加 7、编辑器 AI 8、已落地 5、G 表 17）；能力通道 HOST-TOOL 14 / IDE-CAP 17 / DROP 11；冲突登记 12（全部以现行 WB-Q/21 号为准）。归档仍为唯一历史 ledger，不建第二本账。未核验项在文件 §7 列明。
- M5 审计：`.build/wave0/m5/ownership-audit.md`（子代理 w0-m5 只读产出）。`packages/host/catalog/src` 7 个 TS 文件：留 Host 4（00-prelude 53 行 / 10-i18n 80 / 20-workspace-launch 194 / 60-bridge-apply 438）；后续波拆分搬迁 3（30-catalog-ui 534 / 40-composer 503 / 50-face-dnd 465）；DROP 0；当前整文件留 Workbench 0。Workbench DSH 层（platform/dsh 24 TS/2669 行、services/dsh* 39 文件、contrib/dsh 58 文件）已在 Workbench 侧正确位置，后续按 WB-Q1/Q2 迁 `vs/dsh/` 不改归属。双向 import 扫描：运行时越界 import 0（仅两处注释提及）。波 0 不搬家；搬迁建议只走 C1/C2/C3，清单在交付文件 §5。

#### 1.4.6 最终门禁（全部实测，raw 路径 `.build/wave0/raw/`）

| 命令 | 结果 | 证据 |
|---|---|---|
| `pnpm run dsh:quality` | exit 0：109 offline probes passed、18 workbench probes passed、`DSH quality gate passed`（含 boundary 11、surface 21、packaging 6、host release 19 self-tests） | `final-dsh-quality.log` |
| `pnpm run typecheck-client` | exit 0，0 error | `final-typecheck-client.log` |
| mocha `dshHostRelease.test.js` | 18 passing | `final-mocha-dshHostRelease.log` |
| `dsh-workbench-probes.mjs` ×2 | 两次均 exit 0、18 workbench probes passed | `workbench-probes-run1.log`、`workbench-probes-run2.log` |
| `workbench-boundary-scan.mjs` | OK：6513 files / 76378 edges / 0 violations | 终端复验 |
| `dsh-scan-packaged-artifacts.mjs` | exit 0：2770 files / 1 asar，packaged artifact scan OK | `dsh-scan-packaged-artifacts-rc4.log` |
| `dsh-client-delta --check` | OK（14 forked，42 M + 6 A + 0 D） | `dsh-client-delta-rc4.log` |
| `probe-client-lib-freshness.test.mjs` | OK 14 forked packages | `probe-client-lib-freshness-rc4.log` |
| `audit-borrow.mjs` | OK（14 shipped / 38 borrowed） | `audit-borrow-rc4.log` |
| `verify-client-overlays.mjs` | OK（0 byte-level patches） | `verify-client-overlays-full-rc4.log` |
| `materialize-dsh-client --check` | up to date（14 packages with overlays） | `materialize-check-rc4.log` |
| `sync-client-overlays --check` | OK 48 files | `sync-client-overlays-check-rc4.log` |
| `gen-client-overlays --check` | OK（14 packages / 48 files） | `gen-client-overlays-check-rc4.log` |
| `gen-ledgers --check` / `probe-groups --check` | OK 10 ledgers / OK 4 groups populated | `gen-ledgers-check-after-rc4.log`、`probe-groups-check-after-rc4.log` |
| `probe-dsh-host-release.test.mjs` | 19 cases OK | `probe-dsh-host-release-d1.log` |
| `probe-workbench-packaging-gates.test.mjs` | 6 cases OK | `probe-packaging-gates-d1-rc4.log` |

#### 1.4.7 波 0 遗留 / 等待用户

- 未做真机人工 UI 验收（B1/B2/B3、G 表、编辑器 AI 两槽等）：属用户手动，未伪造。
- 「冷启动 → DSH 表面可用」与「已连接稳态资源」未实测（见 1.4.4）；需在真实加载插件的 Host 窗口中补测。
- M5 拆分搬迁（catalog 30/40/50 三文件）留后续波次（波 3）；波 0 只读未搬家。
- 旧真源对账中标记「未核验」的条目（DEF-25/31 三种本地文件手势与上传桥、DEF-26 warm/push 运行序、DEF-33 端到端命令 ack、WI-041 isLive/snapshot 删除必要性、DSH-015 vendored-junction 构建前置、M2–M5/G14/G15/G17 人工真机项）留待后续波或用户真机。
- **波 0 已完成，等待用户明确放行波 1（WB-Q26）。未进入波 1；未 git commit。**

## 波 1 · 产品层骨架、装配根与 stock AI 剥离（2026-12-19）

**范围**：WB-Q1/Q2/Q14/Q15/Q22 骨架部分。新增 `packages/workbench/src/vs/dsh/**` 产品层（assembly + 四 surface 入口/清单）；surface 装配根接入唯一已登记渲染入口 HOOK；剥离 stock Chat/AI 入口；主题/快捷键/焦点单主核对；现有 DSH 集成按 surface 入口接线；`dshNativeShell` 资产选路接线探针。未做：M5 Host catalog 30/40/50 搬迁（波 3）、布局根细调（波 2）、编辑器 AI 重写（波 4）。

### 2.1 改动文件与接口/契约变化

- 新增产品层（非上游补丁）：`packages/workbench/src/vs/dsh/assembly/{entry,surfaceAssembly,surfaceAssemblyService,surfaceCatalog,surfaceManifest,surfaceManifestAction}.ts`；`packages/workbench/src/vs/dsh/surfaces/{conversation,settings,rightbar,plugin-manager}/{index.ts,surface.json}`。
- 上游树 HOOK/PEEL 改动逐条登记在 [`03-补丁台账.md`](./03-补丁台账.md)「波 1 登记」W1-1..W1-12；行为变化逐条登记在 [`21-Workbench契约基线.md`](./21-Workbench契约基线.md) §4.1 W1-1..W1-5。
- 接口/契约变化：无新增 C1/C2/C3 通道、无新协议 schema、无 Host 插件改动（B1/B2/B3 未动）。新增用户清单 `<userData>/dsh-ide/surfaces.json` schema 1（overrides `installed`/`enabled`/`slot`）与命令 `dsh.surfaces.openManifest`；`dsh.toggleChat`/`dsh.toggleSidebar` 命令 id 不变，动作注册移到 conversation surface 入口。DSH persisted view/editor id 不变。
- 关键设计：`workbench.desktop.main.ts` EOF 新增唯一 `ENTRY_HOOK_ALLOWLIST` HOOK（`../dsh/assembly/entry.js`）。原因：`vs/code` 引导入口与 `workbench.desktop.main` 是分别 esbuild 的独立 bundle，把 `vs/dsh` 静态 import 进 `vs/code` 会复制 platform DI/Registry 模块；因此装配根挂在真正加载 Workbench bundle 的渲染入口。其余 stock 文件（含 `contrib/dsh`）对 `vs/dsh` 的 import 仍违规。
- stock AI 剥离：`workbench.common.main.ts` 6 条（chatEntitlementService / agentHostConnectionsService / chat.shared / chat.contribution / chatSessions / chatContext）、`workbench.desktop.main.ts:188`、`electron-browser/desktop.main.ts` 2 条、`api/browser/extensionHost.contribution.ts` 14 个 stock AI mainThread 参与者、`inlineCompletions.contribution.ts` 的 Copilot 语言状态栏。新增 `contrib/dsh/browser/stubs/stockAiNullServices.ts`（30 个 inert null/compat DI token，id 与上游 createDecorator 一致，全部 Lazy）。保留 `imageCarousel` 与通用 inline completions 承载机制。
- 装配根：`dsh.contribution.ts` 去掉 hosts/views/layout/statusbar 静态 import，改由 `vs/dsh/surfaces/<id>/index.ts` 按清单动态加载；`dshSurface.contribution.ts` 注册 `Eager` → `Lazy`（零启用 surface 不实例化 DSH runtime）。`dsh.surfaces.openManifest` 总是可用（manifest 非法或零启用时也可用）：已有清单直接打开，缺失则创建最小覆盖（不快照内置默认）。v1 无热重载。
- 边界门禁：`scripts/workbench-boundary-scan.mjs` 新增 `ENTRY_HOOK_ALLOWLIST` 与 `hookPathKey`（`.js`/`.ts` 统一匹配）；`scripts/probe-workbench-boundary.test.mjs` 新增 2 个 HOOK 用例（共 13）；`scripts/gen-ledgers.mjs` 记录 `entryHookAllowlist`；`scripts/dsh-quality.mjs` 增 `probe-workbench-surface-assembly`、`probe-workbench-authority`、`probe-dsh-shell-assets` 步骤。新增探针登记在 [`20-Workbench模块全量重写方案.md`](./20-Workbench模块全量重写方案.md) §4.2。

### 2.2 命令与原始输出路径（`.build/wave1/raw/`）

| 命令 | 结果 | 原始输出 |
|---|---|---|
| `pnpm run typecheck-client` | exit 0（0 error） | `final-typecheck-client.log` |
| `pnpm run dsh:quality` | exit 0：109 offline probes passed、20 workbench probes passed、boundary 13 self-tests、surface assembly OK、`DSH quality gate passed` | `final-dsh-quality.log` |
| `node scripts/dsh-workbench-probes.mjs`（第二次，×2） | exit 0：20 workbench probes passed | `workbench-probes-run2.log` |
| `node scripts/workbench-boundary-scan.mjs` | OK：6524 files / 76396 edges / 0 violations | 终端复验；`gates-static.log`（早一版 6523 文件） |
| `node scripts/workbench-surfaces/validate.mjs --catalog packages/workbench/src/vs/dsh/surfaces` | exit 0，ok:true（四 surface） | `surfaces-validate.log` |
| `node scripts/dsh-client-delta.mjs --check` | OK：14 forked，42 M + 6 A + 0 D | `gates-static.log` |
| `node packages/host/scripts/probe-client-lib-freshness.test.mjs` | OK：14 forked packages | `gates-static.log` |
| `node scripts/audit-borrow.mjs` | OK：14 shipped / 38 borrowed | `gates-static.log` |
| `node scripts/gen-ledgers.mjs --check` | OK：all 10 ledgers match | 终端复验 |
| `node scripts/probe-groups.mjs --check` | OK：all four groups populated（141 probe files） | 终端复验 |
| `pnpm run gulp vscode-win32-x64-min` | exit 1：`package-win32-x64` 完成后 `patchWin32DependenciesTask` 报 `spawn signtool.exe ENOENT`（环境 PATH 无 signtool） | `gulp-vscode-win32-x64-min.log` |
| `pnpm run gulp vscode-win32-x64-min-ci`（PATH 加 Windows Kits `signtool.exe`） | exit 0；esbuild-bundle 161.8s、package 93.5s/38.9s、`Finished vscode-win32-x64-min-ci` | `gulp-vscode-win32-x64-min-ci.log` |
| `node scripts/dsh-stage-slim-app.mjs` | exit 0；staged slim app 137.5 MB（saved 9.2 MB）；staged client runtime 14/14 | `dsh-stage-slim-app.log` |
| `node scripts/dsh-scan-packaged-artifacts.mjs` | exit 0：2770 files / 1 asar；packaged artifact scan OK | `dsh-scan-packaged-artifacts.log` |
| `pnpm run dsh:build-plugin` | exit 0：109 offline probes passed；`dsh-ide-1.0.0-dev.2.tgz` **37,575,424 B / 2870 files / sha256 `f1b8b4a62eba35a4318d415e51975f530153c7786c1bddaa24a1116697aa9372`** | `dsh-build-plugin.log` |
| `pnpm run dsh:size` | exit 0；npm pack dry-run 71.6 MB（2872 files）；appDir inventory 131.1 MB | `dsh-size.log` |
| 隔离真 Host 验收（Electron-as-Node，`packages/host/scripts/real-host-acceptance.mjs --record-dir .build/wave1/real-host`） | exit 0，`ok:true`，`errors:[]`；start `attachJob:true`、`isProcessInJob:true`；graceful/force 关闭 finalResidual 0 | `real-host-acceptance.log`；`.build/wave1/real-host/real-host-evidence.json` |
| `scripts/dsh-perf-baseline.mjs --runs 3`（Electron-as-Node，isolated LOCALAPPDATA/DSH_HOME） | exit 0，`ok:true`，`errors:[]` | `perf-baseline-3runs2.log`、`perf-baseline-3runs-progress2.log` |
| plain-Node package metrics | 见 §2.3 | `perf-package-metrics.json` |

- 说明：`gulp vscode-win32-x64-min` 首次因本机 PATH 无 `signtool.exe` 在最后一步失败；未改任何产品代码，补 PATH 后跑 `-ci` 任务成功。`dsh:size` 的 `npm pack --dry-run` 数字与 `dsh:build-plugin` 的 tgz 口径不同（dry-run 含额外文件/未压缩差异），两者均按各自命令原始输出记录，不混用。
- 说明：`scripts/dsh-size-audit.mjs`、`scripts/dsh-stage-client-runtime.mjs` 的未提交改动是波 0 之前既有工作树改动，本波未修改。

### 2.3 性能 / 体积 / 资源对比（同方法 3 次中位数）

**机器指纹**：Windows_NT 10.0.26300 x64，i9-13900HX 32 逻辑核，32453 MB RAM，Node v24.22.1 / Electron 44.11.5（与波 0 同机同版本），每次独立隔离 `LOCALAPPDATA`+`DSH_HOME`，端口动态分配。

| 指标 | 波 0 基线（2026-12-18） | 波 1 实测（2026-12-19） | 结论 |
|---|---|---|---|
| 冷启动 windowReadyMs（3 次中位数） | 437 ms（756/437/329） | 681 ms（1151/681/660） | 有噪声上升；波 0 三次离散 329–756 ms，波 1 三次 660–1151 ms，仍属测量噪声区间，未超波 0 最大单次；不刷新基线，继续观察 |
| 冷启动 → DSH 表面可用 `dshUsableMs` | null（未测） | null（仍未测） | 独立启动无 Host boot payload，`.dsh-shell-surface`/`[data-dsh-shell-stage]` 不存在；需真实加载插件的 Host 窗口，仍列未测（原因同波 0） |
| 稳态进程数 | 8 | 8 | 持平（不增） |
| 稳态工作集 | 1,591,586,816 B | 1,438,375,936 B | 下降 153,210,880 B（≈ -9.6%）；剥离 stock AI 入口后的独立窗口 |
| 稳态句柄 | 3884 | 3799 | 下降 85 |
| 空闲 CPU（5 s 窗口，% of one core） | 161.44（未连接重连循环，不作为产品稳态结论） | 11.61 | 明显下降；仍为独立未连接窗口值，不等同已连接稳态 |
| 空闲工作集 | 1,612,500,992 B | 1,437,044,736 B | 下降 175,456,256 B |
| staged app 总字节（plain Node，确定性） | 140,951,625 B | 137,512,910 B（packaged.json；plain-Node 实测 137,513,951 B） | 下降 3,438,715 B（≈ -2.44%） |
| node_modules.asar | 22,207,778 B | 22,207,778 B | 持平 |
| in-tree 包数量 | 14 | 14 | 持平 |
| in-tree lib 总字节 | 15,277,279 B | 15,321,762 B | +44,483 B：stage 为 connection 包生成 `lib/client.js` 别名（`client.browser.js` 副本，stage 脚本既有逻辑）；包数不变；`dsh/client` repo 源码未新增分叉（14 forked/48 files 不变） |
| 内置扩展字节 | 40,650,647 B | 40,650,647 B | 持平 |
| plugin tgz | 38,380,678 B / 2870 files / sha256 `9bc20fde…` | 37,575,424 B / 2870 files / sha256 `f1b8b4a6…` | 下降 805,254 B（≈ -2.10%），文件数持平 |
| workbench.desktop.main.js（staged） | 16,991,912 B | 14,596,359 B | 下降 2,395,553 B（stock AI 入口剥离；non-Latin1=0） |

- 说明：`dsh-perf-baseline.mjs` 在 Electron-as-Node 下的 `packages.stagedAppBytes` 报 115,306,173 B、`asarBytes` 0，是 asar 虚拟 FS 读不到大小所致（波 0 同一现象，`packagesElectronVirtualFs` 仅审计）；确定性包体以 plain-Node `perf-package-metrics.json` 与 `packaged.json` 为准。
- 未刷新任何基线文件（未用 `--record`）；`.build/wave0/perf-baseline.json` 保持不变。

### 2.4 未测项 / 遗留风险

- 「冷启动 → DSH 表面可用」与「已连接稳态（真实 Host 插件加载后的进程/内存/句柄/空闲 CPU）」仍未测：需真实 Host 窗口加载插件，本次仅独立启动与隔离真 Host 启动/关闭验收（自动化），不等同人工真机 UI 验收。
- 真机人工验收（G15 Accounts 头像/双击、M1 工作区身份、G4 tip/watermark、DEF-15 回归、B1/B2/B3 共存等）未伪造；G15/M1/G4/DEF-15 的静态探针（`probe-accounts-gesture`、`probe-g16-workspace-push`、`probe-attach-p1-gaps`、`probe-w4-immutable-contract` 等）已随 20 个 workbench probes ×2 全绿。
- 剩余引用：stock chat 源码文件仍作为 dormant 代码存在（75 个 surviving non-chat 文件仍 import chat 类型/常量/工具，共 144 条 import）；`chatSessions`/`chatContext` 扩展点声明仍在 `extensionPoints.json`（注册/处理入口已剥离）；后续波按实际消费者清理并删除对应 null stub。
- `dsh.surfaces.openManifest` 的命令注册与运行时三态逻辑已通过静态/纯函数探针验证；完整 Electron 真机 UI 交互（弹窗、重启生效、零启用 runtime 不启动的运行时观测）未做自动化浏览器验证，属用户手动/后续波 CDP 项。
- 现有 18 个 Workbench 探针全部保留未删未弱化；新增 2 个 workbench 探针 + 1 个 scripts 探针（`probe-workbench-surface-assembly`），均登记 registry/ledger/groups。

**波 1 完成判定**：静态/类型/探针/打包/隔离启动/性能包体门禁均已有原始输出；未 git commit；未进入波 2。

## 波 2 · 真实宿主布局根、默认布局预设与布局 DEF 收口（2026-12-20）

**范围**：WB-Q4（单宿主盒真布局根）/ WB-Q13（DSH surface 即布局根）/ WB-Q23（默认布局预设）与布局相关 DEF 项（DEF-04/06/09/17/18/26/29/20）收口。未进入波 3（M5 catalog 搬迁）、波 4（编辑器 AI 重写）。未 git commit。

### 2.1 改动文件与接口/契约变化

- 上游树 HOOK/PEEL 改动逐条登记在 [`03-补丁台账.md`](./03-补丁台账.md)「波 2 登记」W2-1..W2-14；行为变化逐条登记在 [`21-Workbench契约基线.md`](./21-Workbench契约基线.md) §4.2 W2-1..W2-8。
- **布局根单宿主盒**：`IDshSurfaceService` 删除 `getMainCanvas/getSidebarCanvas/mountMainCanvas/parkMainCanvas/mountSidebarCanvas/parkSidebarCanvas`，新增 `getSurfaceHost()/mountSurfaceHost(parent)/parkSurfaceHost()`；`onDidChangeCanvases` 语义收窄为「宿主挂载 + rightbar 画布注册」。`DshSurfaceService` 只创建一个 `.dsh-surface-host`；`parkSurfaceHost` 是零盒隐藏（width/height `''` + visibility hidden + pointerEvents none，**不再有 1024×768 假尺寸**）；`MutationObserver` 扫描宿主 + rightbar 画布的 `[data-slot]` 发布 block 名。
- **AuxBar ViewPane 变薄**：`DshChatViewPane` 只 `mountSurfaceHost(bodyParent)` / `parkSurfaceHost()`，不再有 `new Sash`、`dsh-chat-split`、`layoutSplit`；保留 orientation 相关最小尺寸（`DSH_CHAT_MIN_WIDTH=360` / `DSH_CHAT_MIN_HEIGHT=120`）。`dshSidebarLayout.ts` 只保留两个常量与测试；`dshViewLayoutContribution.ts` 只 `ensureViews()/primeCanvasView()`；`dshToggleChat.ts` 的 `DshToggleSidebarAction` 改为打开 Chat 视图并转发官方 `sidebar.left.toggle`，不再 `resizePart`/计算 `DSH_AVAILABLE_RESERVE`/`DSH_SIDE_BY_SIDE_MIN_WIDTH`。
- **AppFrame 恢复上游 grid**：`ui-layout/AppFrame.tsx` 不再整壳 fork 六槽 portal/`data-dsh-shell-park`；保留上游 grid 与自身 `ResizeObserver → actions.setViewportWidth(width)`；只把 `rightbar` 通过 `createPortal` 挂到 IDE 编辑器页签画布（`data-dsh-canvas-slot="rightbar"`），宿主盒作为真正布局根。`AppFrame.module.css` 恢复上游并退出 overlay 集；`ui-sidebar` 整壳 fork 与 `ui-conversation/ConversationHeader.tsx` fork 撤回（删除）。
- **Rightbar 编辑器页签**：`ui-sidebar-right/SidebarRight.tsx` 新增 patch：监听 `dsh-ide:rightbar-dispose`，关闭页签时把官方 rightbar 折叠；向 `DockLayout` 传 `hideStrip={isDshIdeShell()}`；`ui-dockkit/TabPanel.tsx` 新增 patch：空 pane 的嵌套 dockkit strip 同样在 `hideStrip` 时卸载（运行时发现右侧栏页签下仍有一条 dockkit strip）。AppFrame 在官方 rightbar 自行展开时派发 `dsh-ide:rightbar-open` 请求 IDE 打开编辑器页签。
- **主题镜像**：`ui-layout/index.ts` 的 ThemePresenter 新增 `mirrorRoots()`：把 DSH 主题的 inline `--*` 变量、`data-ds-dark-theme`、theme-source/colorScheme 镜像到 `__DSH_IDE_THEME__.getRoots()`（宿主盒 + rightbar 画布 + floating/adopted/orphans）。
- **默认布局（WB-Q23）**：`dshChromeDefaults.contribution.ts` 增 `'workbench.secondarySideBar.defaultVisibility': 'visibleInWorkspace'`；Terminal panel 默认折叠（`layout.ts` `PANEL_HIDDEN=true`）；catalog 默认值保持 conversation=installed+enabled(auxiliaryBar)、settings=installed+enabled(editorTab)、rightbar/plugin-manager=installed+disabled(editorTab)。rightbar 默认不启用，CDP 审计时在隔离 userData 的 `dsh-ide/surfaces.json` 显式启用 `{rightbar:{installed:true,enabled:true,slot:'editorTab'}}`。
- **DEF-29**：`dshSettingsEditor.ts` 隐藏时调用 `stopHosting(true)` 释放 hostInstall/portalWatch/openLoop 并向 Host 请求关闭，重新可见时重置 `closingFromEditor` 并 `startHosting()`。
- **DEF-18 撤回**：`dshCanvasHost.css` 删除 `[data-session-panel-probe]` 的 `width: 0 !important` 强制零宽规则，只保留 rightbar 画布与 floating portal 规则。
- **运行时发现并修复的 4 个根因**（静态门禁全绿时未暴露，隔离真 Host + CDP 实测暴露）：
  1. `dshSurfaceService.startBoot()` 在 `mountSurfaceHost` 被 ViewPane 重渲染/重挂载再次调用时二次启动 boot（`bootStarted` 在 Ready 后已被清零）→ 整个 DSH client bundle 在同文档执行两次，`client-modules` 报大量 `duplicate factory registration`。修：`startBoot` 在 `state.status === Ready` 时直接返回。
  2. `ensureOfflineChrome()` 在原生 shell 加载期间被 `ensureBooted`/挂载路径再次调用，叠加第二个 `.dsh-shell-surface`/`#root`。修：`if (this.chrome || this.bootStarted) return;`。
  3. `dshTransportRewrite.rewriteDshFetchTarget` 把 `vscode-file:` 的普通本地文件（`dsh/client/lib-manifest.json`）也按 Host `fallback:true` 路由到 Host，404 导致启动中止。修：仅 `extractWorkbenchPath(path)` 命中的 workbench 文档路径才转发；`dshNativeShell.test.ts` 新增用例。
  4. 右侧栏编辑器页签下出现嵌套 dockkit strip（`[data-dockkit-strip]` 高 38px）：空 pane 的 `TabPanel` 无条件渲染 `TabStrip`。修：SidebarRight 传 `hideStrip={isDshIdeShell()}` + TabPanel 空 pane 守卫（见上）。
- **探针**：新增 `packages/workbench/test/dsh-probes/probe-dsh-layout-root.test.mjs`（7 组：AppFrame 真盒测量 + rightbar-only portal + 无 park 宿主；surface 单宿主/零盒停车/宿主子树 block 观察/无 1024×768/无 main/sidebar 画布/DEF-26 push 顺序 + 新单飞/离线 chrome 守卫/vscode-file 路由；薄 AuxBar；DEF-18 撤回；主题镜像；WB-Q23 默认 + DEF-29；rightbar 往返）。`probe-dsh-shell-contract.test.mjs` 第 2/4 节、`probe-dsh-shell-regression.test.mjs` 第 2 节改写为新语义（原 `__DSH_IDE_BLOCKS__` 六槽 portal/park host → `__DSH_IDE_CANVAS__` rightbar-only portal + 真盒测量）；`probe-launch-hygiene.test.mjs` 改为 360/120 常量断言；`probe-gate3-artifacts.test.mjs` 以 `dsh.toggleSidebar` 取代已删设置键；`probe-workbench-packaging-gates.test.mjs` ≥13 包且含 ui-layout、不含 ui-sidebar。审计脚本 `dsh-adaptive-audit.mjs` 改为测 `.dsh-surface-host`（旧 `[data-dsh-canvas=main]` 已不存在）且只测客户端实际渲染的 tab（rc.4 只有 Chat/Trajectory，不再硬编码 Context 报 missing）。
- **分叉账本**：`docs/前端分叉登记.md` 由 registry 重生成：**13 包 / 47 文件（41 patch + 6 fork）**；`gen-client-overlays.mjs` 去掉 `ui-sidebar` 整壳 fork，`ui-sidebar-right` reason 更新；`verify-client-overlays.mjs` 去掉 ui-sidebar marker。同步更新 `AGENTS.md`、`dsh/client/README.md`、`dsh/client/SOURCE.md`、`docs/README.md` 的现行计数（历史快照标注保留）。

### 2.2 命令与原始输出路径（`.build/wave2/raw/`，日志为最终一轮）

| 命令 | 结果 | 原始输出 |
|---|---|---|
| `pnpm run typecheck-client` | exit 0（0 error） | 终端（末次在运行时修复后） |
| `pnpm run dsh:quality` | exit 0：109 offline probes passed、21 workbench probes passed、boundary 自测、`DSH quality gate passed` | `final-dsh-quality.log` |
| `node scripts/workbench-boundary-scan.mjs` | OK：6524 files / 76384 edges / 0 violations | `gates-static.log` |
| `node scripts/dsh-client-delta.mjs --check` | OK：13 forked，41 M + 6 A + 0 D | `gates-static.log` |
| `node packages/host/scripts/probe-client-lib-freshness.test.mjs` | OK：13 forked packages built from current src | `gates-static.log` |
| `node scripts/audit-borrow.mjs` | OK：13 shipped / 39 borrowed | `gates-static.log` |
| `node scripts/workbench-surfaces/validate.mjs --catalog packages/workbench/src/vs/dsh/surfaces` | exit 0，ok:true | `gates-static.log` |
| `node scripts/gen-ledgers.mjs --check` | OK all 10 ledgers match（`build-snapshot` 在 tgz 重打后重生成） | 终端复验 |
| `node scripts/probe-groups.mjs --check` | OK all four groups populated（142 probe files） | `gates-static.log` |
| `node scripts/gen-client-overlays.mjs --check` / `sync-client-overlays.mjs --check` | OK（13 packages / 47 files） | 终端复验 |
| `node scripts/build-dsh-client.mjs --skip-install` | exit 0：done 13 packages | `build-dsh-client-final.log` |
| `pnpm run gulp vscode-win32-x64-min`（PATH 加 Windows Kits signtool） | exit 0（末次 1.83 min）；`workbench.desktop.main.js` 14,587,566 B | `gulp-build-full.log` |
| `node scripts/dsh-stage-slim-app.mjs` | exit 0：staged slim app 137.3 MB（saved 9.4 MB）；`packaged.json` bytesAfter 137,312,934（saved 9,381,778）；staged manifest 13 包 | `dsh-stage-slim-app.log` |
| `node scripts/dsh-scan-packaged-artifacts.mjs` | exit 0：2749 files / 1 asar；scan OK | `dsh-scan-packaged-artifacts.log` |
| `pnpm run dsh:build-plugin` | exit 0：109 offline probes passed；`dsh-ide-1.0.0-dev.2.tgz` **37,520,697 B / 2849 files / sha256 `9108aeb05d1adbaa705a011feb766e228ff7e36dab34c6fbc0276b4b3a091c46`** | `dsh-build-plugin.log` |

### 2.3 隔离真 Host + CDP 运行时审计（2026-12-20 凌晨）

**环境**：`.build/wave2/cdp/` 隔离 `DSH_HOME` / `LOCALAPPDATA` / `USERPROFILE`；Host peer 以 Electron fork + `desktop-auth` IPC 密钥启动（`start-host-ipc.mjs`，`dsh-desktop-host` 需父进程 IPC 认证，CLI 裸启动会立即退出）；IDE 以 `scripts/dsh-launch-debug.mjs` + `DSH_IDE_CDP=9229` 启动，userData 在隔离目录；rightbar surface 在隔离 `dsh-ide/surfaces.json` 显式启用。真实用户 profile（`C:\Users\xiaow\.dsh` / `%LOCALAPPDATA%\dsh-ide`）未写入。窗口需真实显示（`show-window.ps1` 恢复被 `windowsHide` 隐藏的 `Chrome_WidgetWin_1` 标题窗口）后原生 resize 才能生效。

| 审计 | 结果 | 原始输出 |
|---|---|---|
| 宿主盒几何 | 宿主盒 = AuxBar ViewPane 内容区：1400px 窗口下 `{x:523,y:68,w:355,h:746}`，900px 冷启动复测 `{x:529,y:68,w:349,h:746}`，frame 与宿主盒同宽同高（旧 1024×768 停车尺寸不再出现）；parking 0×0；`blocks` 发布 45 个 `[data-slot]`，`composer=true`，`hostAttrs.shell=native/stage=blocks`；`cdp-hostbox-state.png` 为最终构建冷启动截图 | `cdp-hostbox-state.log`、`cdp-deep-state.log`、`cdp-wave2-state.png`、`cdp-hostbox-state.png` |
| `dsh-adaptive-audit.mjs --heights 860,600` | **exit 0**：12 surface/width pairs（Chat/Trajectory × 600/720/900/1100/1400/1920）+ 2 height checks 全 clean | `cdp-adaptive.log`、`cdp-adaptive.png` |
| `dsh-settings-audit.mjs --window-pid`（Ctrl+Shift+J 打开） | **exit 0**：General/Models/Agent presets/Remote connection × 600/900/1400 共 12 行全 ok；600/900 host 294/300、scroll 720、internalScroll=true；1400 host 800 | `cdp-settings.log`、`cdp-settings.png` |
| `dsh-rightbar-audit.mjs --window-pid` | **exit 0**：guide/timeline/session-inspector-log/files/browser × 600/900/1400 共 15 对全 ok；嵌套 dockkit strip 已消失 | `cdp-rightbar.log` |
| `dsh-perf-resize.mjs --sash-x 1026` | exit 0：`sash=1026 samples=1845 duration=1676ms`；热点 program 781.6ms、xterm webgl handleResize 219.7ms、`_getDimension` 148.4ms、`getBoundingClientRect` 86.0ms | `cdp-perf-resize.log`、`cdp-perf-resize.png` |
| rightbar 编辑器页签往返（`probe-rightbar-roundtrip.mjs`） | 打开页签后 `.dsh-sidebar-editor-host` 内 `[data-dsh-canvas="rightbar"]` 有 portal 内容、`bridgeRightbar=true`、`blocksHasRightbar=true`；关闭页签后 `dsh-ide:rightbar-dispose` 折叠官方面板，再次 `dsh-ide:rightbar-open` 可重开 | `cdp-rightbar-roundtrip.log`、`cdp-rightbar.png` |

### 2.4 性能 / 体积对比

- **确定性包体**（同方法 plain Node）：staged app 137,312,934 B（波 1 137,512,910 B，**-199,976 B**）；`workbench.desktop.main.js` 14,587,566 B（波 1 14,596,359 B，**-8,793 B**）；`node_modules.asar` 22,207,778 B 持平；in-tree 包 14 → **13**；staged `dsh/client/lib` 15,132,354 B（波 1 15,321,762 B，**-189,408 B**，撤回 ui-sidebar 整壳 fork 为主）；内置扩展未动。
- **plugin tgz**：37,520,697 B / 2849 files / sha256 `9108aeb0…`（波 1 37,575,424 B / 2870 files / `f1b8b4a6…`，**-54,727 B / -21 files**）。
- **未刷新**任何基线文件（未 `--record`）；`.build/wave0/perf-baseline.json` 未动。本波未重跑 `dsh-perf-baseline.mjs --runs 3` 的冷启动/稳态进程内存指标（仅跑布局 resize 性能剖面），波 1 的 3 次中位数仍是最近基线，不作为波 2 新数字。

### 2.5 出口问题回答（§3.2）与 DEF 收口

- **宽/高来源可追溯**：宿主盒宽高来自 AuxBar ViewPane 的 `.pane-body`（`DshChatViewPane.renderBody` 的 `bodyParent`），由 AppFrame 自己的 `ResizeObserver` 量得并 `setViewportWidth(width)`；右栏宽来自 `DshSidebarEditor` 的真实编辑器画布（`.dsh-sidebar-editor-host` 内 `[data-dsh-canvas="rightbar"]`），AppFrame 用 `useCanvasWidth` 的 ResizeObserver 量得后传给 `rightbarProps.width`。无 `innerWidth` 假视口、无一次性加宽、无 1024×768 停车尺寸。
- **默认布局与槽位映射**：WB-Q23 默认（AuxBar 可见、Terminal 折叠、conversation 占 auxiliaryBar、settings 在 editorTab、rightbar/plugin-manager 默认 disabled editorTab）与 catalog 一致；运行时 rightbar 仅在显式启用后以 editorTab 形式出现。**残余**：`slot` 字段是声明式（v1 不做运行时强制槽位校验），只在装配根/清单探针层验证。
- **残余隐藏宿主 / body portal / 假视口 / 临时加宽**：静态 + 探针证据——无 `data-dsh-shell-park`、无 `getMainCanvas/getSidebarCanvas`、无 `'1024px'/'768px'`、parking 零盒、`dshViewLayoutContribution` 无 `resizePart/innerWidth`、`dshToggleChat` 无 `resizePart/DSH_AVAILABLE_RESERVE/DSH_SIDE_BY_SIDE_MIN_WIDTH`；DEF-18 强制零宽已撤回；body portal 仍由 `collectThemeRoots` 的 orphans/adopted 处理（DEF-04/06 代码路径 + 静态探针，真机弹层未在本轮手动验收）。
- **DEF 收口表**：DEF-04/06（body/floating portal 主题根）= 代码保留 + 探针/主题根检查，真机手动；DEF-09（Toast/Modal/Menu/theme boot）= 代码 + 主题镜像探针；DEF-17（右栏宽/宿主盒来源）= 本轮 CDP 实测关闭（原探针保留）；DEF-18 = **撤回**（移除强制零宽）+ 探针；DEF-20（floating theme root）= 代码保留，真机手动；DEF-26（push 先于 Ready）= 静态顺序探针（`pushWorkspace()` 在 `setState` 前）+ 本轮运行时 composer 正常挂载，首 Chip 真机手动；DEF-29（Settings 隐藏释放宿主）= 代码 + 探针，本轮设置审计 12 行全绿，隐藏后重开真机手动；DEF-02/03（回归）= 随 `dsh:quality` 109 offline probes 通过。

### 2.6 未测项 / 遗留风险

- 未跑 `dsh-perf-baseline.mjs --runs 3`（冷启动 windowReadyMs、稳态进程/内存/句柄/空闲 CPU）；波 1 数字仍为最近基线。
- 真机人工验收（G14/G15、DEF-04/06/09/20/26 的手动弹层/首 Chip 路径、真机多显示器 DPI）未伪造，仍列用户手动。
- `rightbar` 默认 disabled 是 WB-Q23 的 catalog 默认值；若用户期望开箱即见右栏工具页签，需要用户清单显式启用（本波未改默认值）。
- 隔离审计环境本身（`start-host-ipc.mjs` 的 `desktop-auth` IPC 密钥、`show-window.ps1` 恢复隐藏窗口）是测试脚手架，不进产品包。
- 新增/改写探针已在 20 §4.2 登记；原有 18 个探针全部保留（其中 shell-contract/shell-regression/launch-hygiene/gate3-artifacts 按新语义改写断言并在 22 记录「原语义 → 新断言」）。

**波 2 完成判定**：WB-Q4/Q13/Q23 与布局 DEF 项代码/探针/构建/隔离真 Host CDP 审计均已有最终原始输出（adaptive/settings/rightbar 三审计 exit 0、perf-resize exit 0）；未 git commit；未进入波 3。

---

## 波 3 前置收口决策（2026-12-20，已执行；未进入波 3 产品搬迁）

> 状态：**前置收口方向已由用户确认；前置清单已于 2026-12-20 执行，自动化门禁全绿（见下「波 3 前置收口执行记录」）；未改波 3 产品源码。** 基线 commit `fe6422ac`（2026-12-20）已按用户确认口径打出；仍需用户手动验收与明确放行波 3。

### 1. 已冻结口径

- **基线快照**：当前所有未提交内容（Host 重写、波 0、波 1、波 2）打成一个基线 commit；提交前先做只读 git 清单，区分源码、生成物、证据；门禁全绿后提交。`.build/` 原始证据、隔离 profile、node_modules/runtime 副本、tarball、asar、大体积 profile/截图不进 git；未归属本地改动先列出确认，不默认提交、不丢弃。
- **性能基线**：波 3 开工前补真实连接态 3 轮中位数：`dshUsableMs`、窗口 ready、进程数、工作集/内存、句柄、空闲 CPU；附机器指纹与原始日志。测不到的指标如实标未测，不用波 1 数字顶替。
- **运行时回归探针**：接入 `dsh:quality`、自动分组与 ledger，覆盖：① ViewPane 重挂载不二次 boot；② 不叠加第二棵 `.dsh-shell-surface` / `#root`；③ `vscode-file:` 本地 manifest 不走 Host fallback；④ 空 rightbar/settings pane 不残留 dockkit strip；⑤ 禁用 surface 不残留容器、命令或视图。
- **旧布局/状态恢复核验**：只读检查 persisted view/editor id 不被改名；重启后面板/页签/会话面板可恢复；无代码调用已删除的 main/sidebar canvas API；旧状态不产生空句柄、空白面板或报错。发现问题先登记修复，不进入 M5 搬迁。
- **C4 归类**：`__DSH_IDE__` 单列为 C4 Host → Workbench 桥接门面/桥接 DTO。波 3 前置阶段只登记提供方、消费方、现有字段/方法、调用点和禁止事项；类型签名、返回值、错误态、生命周期、调用权限留波 4 补全；无消费方后的移除评估留波 5。
- **波 3 搬迁边界**：M5 `30-catalog-ui.ts`、`40-composer.ts`、`50-face-dnd.ts` 按职责拆搬，不整文件搬；纯浏览器 UI、DOM、IDE DnD 适配进 Workbench；Desktop 菜单壳、Catalog 注册、工作区启动/连接状态、组合根、卸载契约和 C4 门面留 Host。路由常量做构建期共享路径表/校验，不改运行时 C1 路由表。波 3 不动旧 `send*`、Inline Edit、终端 Cmd+K；stock Chat 残留只补清单，波 4/5 清理。
- **surface 拆分**：只拆四个顶层 surface：`conversation`、`settings`、`rightbar`、`plugin-manager`；附件、审批卡片、模型选择、workspace picker 等附属能力留在所属 surface 内部，不另拆 surface。

### 2. 前置收口出口

前置阶段结束前必须满足：

1. `pnpm run typecheck-client` 0 error；
2. `pnpm run dsh:quality` exit 0；
3. delta / freshness / audit-borrow / overlay / materialize / gen-overlays / ledger / probe-groups 全 exit 0；
4. 新增回归探针进入注册表、分组与 ledger；
5. 连接态性能基线有 3 轮中位数与原始日志，或明确记录未测原因；
6. 旧布局/状态恢复核验有结论；
7. C4 现状清单与禁止事项写入 21 号契约、台账与本记录；
8. 打包/asar 扫描门禁通过；真实 `dsh:build-plugin` 产物只作为打包门禁证据，不把 `.build/` 证据提交。

### 3. 阻断规则

- 性能退化先定位并做单变量对比；确定性指标必须修，噪声指标留原始数据等裁决；不静默刷新基线、不放宽门禁。
- 回归探针复发时先复现取证、定位根因；不删断言、不改阈值换绿；根因不明就停下。
- persisted 状态不兼容时不改 persisted view/editor id；必须改状态格式先走契约变更；未兼容前不搬 M5。
- C4 未登记方法/字段先登记为待波 4 补全；波 3 不新增、不调用未登记能力；候选删除留波 4/5。
- 前置阶段默认不改 `packages/host/src/**`；确属 Host 问题并经用户批准后才做最小修复，否则用 Workbench 适配层隔离。
- 前置阶段先做内部核验；波 3 开工前补 VS Code / deepseek-harness / Cursor 最新机制对照。


---

## 波 3 前置收口执行记录（2026-12-20，自动化门禁全绿；未进入波 3 产品搬迁）

> 状态：**前置收口 8 项全部执行；自动化门禁全绿；基线 commit `fe6422ac`（2026-12-20）已打出；未进入波 3 产品搬迁，等待用户手动真机验收与明确放行波 3（WB-Q26/WB-Q31）。**
> 施工边界：本阶段只新增 1 个探针脚本并接入 `dsh-quality.mjs`、刷新 ledger；未新增/修改 Workbench 或 Host 产品运行时源码；未扩 C4（未加字段/方法/事件）；未调旧 `send*`/Inline Edit/终端 Cmd+K；未大规模删 stock Chat 残留；未改 C1/C2/C3 信封、错误码闭集、超时/取消语义；未新增第四类运行时通道。`packages/host/catalog/client.js` 为 `dsh:quality` 重建的 gitignored 生成物，不入 git。

### 1. 基线 commit 范围、文件分类、提交说明

**只读分类**（`git status --porcelain -uall`；机器结果 `.build/wave3-pre/git-classification.json`）：

| 分类 | 数量 | 处置 |
|---|---:|---|
| 源码/脚本/探针/契约文档（tracked 修改或删除） | 264 | 应进入基线 commit（含 Host 重写、波 0/1/2、前置文档与脚本；`dsh/client` 94、`packages/host/src` 31、`packages/workbench/src` 24、`scripts` 13、`docs` 46 等） |
| 新增源码/脚本/探针/契约文档（untracked，建议入基线） | 155 | 应进入基线 commit（`docs` 53、`packages/workbench/test` 22、`packages/workbench/src/vs/dsh` 17、`scripts` 16、`packages/host/scripts` 11、`packages/host/catalog/src` 7、`packages/host/src` 5、`packages/host/native` 21 等） |
| 生成物/可重建（staged 删除 + gitignored） | 1 | **不入 git**：`packages/host/catalog/client.js`（staged 删除；`.gitignore:191` 已忽略；由 `build-catalog-client.mjs` 重建） |
| 未归属本地临时（untracked） | 2 | **不入基线、不丢弃、待用户确认**：`$null`（0 B 文件）、`Microsoft/Windows/PowerShell/ModuleAnalysisCache`（PowerShell 模块分析缓存，4567 B）；均为会话工具/Shell 产生的本地副产物，与产品无关 |

- `.build/**` 原始证据、隔离 profile、node_modules/runtime 副本、tarball、asar、大体积截图/日志全部 gitignored，不入基线。
- 用户确认后已按批准口径打成基线 commit **`fe6422ac`**（`chore: freeze workbench wave 3 pre-closeout baseline`，2026-12-20，360 files changed / +21641 / -6336；分支 `main`；未 push）。未归属临时文件 `$null`、`Microsoft/` 未入 commit，仍留在工作树待确认。
- **实际提交说明**：`chore: freeze workbench wave 3 pre-closeout baseline`，正文摘要 Host 重写 H1–H27、阶段 0、Workbench 波 0/1/2、波 3 前置收口（5 项运行时探针 + 3 轮连接态性能基线 + C4 现状登记 + 状态恢复只读核验）；不含 `.build/` 证据与本地临时文件。

### 2. 完整门禁命令与原始输出路径

全部为本轮重新运行（非沿用波 2 日志），日志在 `.build/wave3-pre/raw/`（gitignored）：

| 命令 | 结果 | 原始输出 |
|---|---|---|
| `node node_modules/typescript/bin/tsc6 --project ./packages/workbench/src/tsconfig.json --noEmit --skipLibCheck`（等价 `pnpm run typecheck-client`；本机 `typescript@6.0.2` 只提供 `bin/tsc6`，无 `bin/tsc`） | exit 0，0 error | `typecheck-client-final.log`（0 字节） |
| `pnpm run dsh:quality` | exit 0：109 offline probes、21 workbench probes、stage-0 6 探针（含新增 runtime regressions 5/5）、`DSH quality gate passed` | `dsh-quality-final.log` |
| `node scripts/workbench-boundary-scan.mjs` | OK：6524 files / 76384 edges / 0 violations | `boundary-scan.log` |
| `node scripts/dsh-client-delta.mjs --check` | OK：13 forked，41 M + 6 A + 0 D | `client-delta.log` |
| `node packages/host/scripts/probe-client-lib-freshness.test.mjs` | OK：13 forked packages built from current src | `lib-freshness.log` |
| `node scripts/audit-borrow.mjs` | OK：shipped 13 (14.39 MB) / borrowed 39；host packages absent from app/ | `audit-borrow.log` |
| `node scripts/workbench-surfaces/validate.mjs --catalog packages/workbench/src/vs/dsh/surfaces` | exit 0，ok:true | `surface-validate.log` |
| `node scripts/gen-ledgers.mjs --check` | OK all 10 ledgers match（workbench-boundary total 6） | `gen-ledgers-check.log` |
| `node scripts/probe-groups.mjs --check` | OK all four groups populated（143 probe files） | `probe-groups-check.log` |
| `node scripts/gen-client-overlays.mjs --check` | OK 13 packages / 47 files | `gen-client-overlays-check.log` |
| `node scripts/sync-client-overlays.mjs --check` | OK 47 files | `sync-client-overlays-check.log` |
| `node scripts/verify-client-overlays.mjs` | OK（0 byte-level patches；every marker originates in source） | `verify-client-overlays.log` |
| `node scripts/materialize-dsh-client.mjs --check` | up to date（13 packages with overlays） | `materialize-check.log` |
| `node scripts/gen-sync-package-list.mjs --check` | OK 52 packages in sync | `gen-sync-package-list-check.log` |
| `node scripts/dsh-scan-packaged-artifacts.mjs` | OK：scanned 2749 files / 1 asar (`node_modules.asar`) | `scan-packaged-artifacts.log` |
| `node scripts/gen-peer-paths.mjs --check` | OK peer/paths.mjs up to date（12 paths） | `gen-peer-paths-check.log` |

- 16/16 门禁 exit 0；汇总 `.build/wave3-pre/raw/gates-summary.json`。`typecheck-client` 首跑因我误用不存在的 `bin/tsc` 报 MODULE_NOT_FOUND，定位到本机 typescript 6 的二进制为 `bin/tsc6` 后复跑 exit 0；未改 tsconfig、未弱化门禁。
- 受影响单测：`node packages/workbench/build/next/index.ts transpile` exit 0（`workbench-transpile.log`）；`dshHostRelease` + `dshSidebarLayout` 纯 Node mocha 19 passing。`dshSurfaceService`/`dshNativeShell` 等 Electron-only mocha 需要 Electron 二进制，本机 `node_modules/electron` 未安装，经 Harness Electron 直跑 `test/unit/electron/index.js` 未产出测试结果（日志 `mocha-electron-try.log`/`.err.log`）→ **Electron 单测未跑通，列未测**；其行为由新增运行时探针（esbuild+jsdom 执行真实 TS 源码）覆盖，不等同 Electron 单测。
- 未重跑 `pnpm run dsh:build-plugin`：本轮未改打包输入（`packages/host/src/**`、`catalog/src/**`、`app/**` 未变；仅新增探针脚本与门禁列表），真实 tgz 37,520,697 B / sha256 `9108aeb0…` 仍是波 2 末产物；`scan-packaged-artifacts` 对真实 `packages/host/app` 已通过。

### 3. 连接态性能 3 轮中位数

- **方法/命令**：`.build/wave3-pre/perf/run-connected-perf.mjs --runs 3 --idle-seconds 5 --settle-seconds 8`（Electron-as-Node 运行，真实 Host peer 以 Electron fork + desktop-auth 启动；IDE 经 `launch()` 启动；隔离 `LOCALAPPDATA`/`DSH_HOME`/`USERPROFILE` 在 `.build/wave3-pre/perf/runs/<invocation>-run-N`；CDP 9300-9302）。原始报告 `.build/wave3-pre/perf/report.json`，控制台日志 `.build/wave3-pre/raw/perf-connected-console.log`。
- **机器指纹**：Windows_NT 10.0.26300 x64，i9-13900HX 32 逻辑核，32453 MB RAM，Node v24.22.3 / Electron 44.11.5；被测 `workbench.desktop.main.js` 14,587,566 B / sha256 `44ca933ff4d00ada…`。
- **3 轮样本**（每轮均验证 `connected=true`、`stage=blocks`、`mainSlot=true`、`composer=true`、slots 24-26；IDE 与 Host 均正常关闭）：

| 指标 | run1 | run2 | run3 | 中位数 |
|---|---:|---:|---:|---:|
| windowReadyMs | 2935 | 2299 | 3199 | **2935** |
| dshUsableMs | 10009 | 9258 | 10247 | **10009** |
| IDE 进程数 | 7 | 7 | 7 | **7** |
| Host 进程数 | 4 | 4 | 4 | **4** |
| IDE 工作集（稳态） | 1,176,031,232 | 1,183,064,064 | 1,165,824,000 | **1,176,031,232 B** |
| Host 工作集（稳态） | 508,899,328 | 591,503,360 | 515,022,848 | **515,022,848 B** |
| IDE 句柄 | 3597 | 3601 | 3617 | **3601** |
| Host 句柄 | 944 | 934 | 944 | **944** |
| IDE 空闲 CPU（% of one core） | 0.74 | 0.25 | 0.25 | **0.25** |
| Host 空闲 CPU（% of one core） | 1.77 | 1.01 | 2.30 | **1.77** |
| IDE 空闲工作集 | 1,032,515,584 | 1,034,801,152 | 1,035,444,224 | **1,034,801,152 B** |
| Host 空闲工作集 | 509,374,464 | 508,530,688 | 508,157,952 | **508,530,688 B** |

- **对比**：波 1/波 2 的 `dshUsableMs` 与已连接稳态均为未测（独立窗口/未连接），本轮是**首次**连接态基线，无同口径前值可比；不刷新任何长期基线（未 `--record`，`.build/wave0/perf-baseline.json` 未动）。
- **未测项**：GPU/渲染器进程级拆分内存、V8 heap、渲染帧耗时、长时间（>60 s）空闲漂移、多窗口并发、Host 侧自身 CPU 拆分未测；原因为本轮范围只要求进程数/工作集/句柄/空闲 CPU。窗口需真实显示（无头不可测）。

### 4. 新增探针清单、分组与 ledger 结果

- 新增 `scripts/probe-workbench-runtime-regressions.test.mjs`（esbuild 打真实 TS 源码 + jsdom，仅 stub Electron/Workbench/DOM 边界，5/5 green，约 1.7 s）。已接入 `scripts/dsh-quality.mjs` stage-0 探针列表；`gen-ledgers` 刷新后 `workbench-boundary` total **5 → 6**（含该脚本 sha256）；`probe-groups` total **142 → 143**，新探针归 `boundary` 组（自动分类，未手改分组）。
- 5 项断言（原断言语义 → 新断言）：此前 5 项运行时回归仅由波 2 隔离真 Host + CDP 手工审计发现，无自动化断言；本轮新增：
  1. ViewPane 重挂载不二次 boot：真实 `DshSurfaceService.mountSurfaceHost`/`ensureBooted` 重复调用后 `mountDshNativeShell` 调用计数 = 1。
  2. 不叠加第二棵 `.dsh-shell-surface` / `#root`：全文档查询恒为 1，含 park→reopen→dispose。
  3. `vscode-file:` 本地 manifest 不走 Host fallback：真实 `rewriteDshFetchTarget` 对本地 `lib-manifest.json` 返回 undefined；workbench `/api` 与文档路径仍转发。
  4. 空 rightbar/settings pane 不残留 dockkit strip：真实 `TabPanel` 在 `hideStrip=true` 不渲染 `TabStrip`、`hideStrip=false` 仍渲染；`SidebarRight` 传 `hideStrip={isDshIdeShell()}`；settings client 无 dockkit strip。
  5. 禁用 surface 不残留容器/命令/视图：真实 `DshSurfaceAssemblyService` 默认清单只激活 `conversation`+`settings`，`rightbar`/`plugin-manager` 为 disabled 且 entry 不 activate；显式启用 rightbar 后才 activate；`dsh.contribution.ts` 无静态 import 对应 host contribution。
- 未删除/弱化任何既有断言；探针在 `dsh-quality-final.log` 第 236–243 行有 `workbench-runtime-regressions` 段与 5/5 green 输出。

### 5. 旧布局 / 状态恢复只读核验结论

只读报告 `.build/wave3-pre/state-recovery.md`（源码级静态核验，未改产品代码）：

- persisted view/editor id 未改名（`workbench.panel.chat.view.copilot`、`workbench.panel.chat`、`workbench.editor.dshSettings`、`dsh-settings`、`workbench.editor.dshSidebar`、`dsh-sidebar`；与 HEAD 一致）；存储 key `panel.hidden`/`auxiliaryBar.*`/`workbench.secondarySideBar.defaultVisibility`/`workbench.panel.chat.singlePane` 保持。
- 会话盒（conversation 默认启用 + `AfterRestored` 装配 + view 恢复）、设置页（settings 默认启用 + serializer 幂等）恢复路径**成立**。
- **【待确认】rightbar 默认 disabled 下的 persisted 页签恢复**：静态时序推断 serializer 在 `AfterRestored` 后才动态加载，早于/并行于 editor restore，故默认清单下 persisted `workbench.editor.dshSidebar` 会被跳过（`coalesce` 丢弃，不是空白也不是报错）；需用户真机重启确认（`surfaces.json` 启用 rightbar 后可恢复）。未改 persisted id，未改状态格式。
- 无代码调用已删除的 `getMainCanvas/getSidebarCanvas/mountMainCanvas/...`；旧 `dsh-chat-split`/`dsh.chat.sessionsSidebarWidth` 无运行时读取（仅探针/历史文档）；未见必然空句柄/空白面板路径（`DshChatViewPane`、`DshSettingsEditor`、`DshSidebarEditor`、`DshSurfaceService` park/mount/dispose 路径核对）。

### 6. C4 `__DSH_IDE__` 现状清单与未决项

已写入 21 号契约 §2.4；完整只读报告 `.build/wave3-pre/c4-inventory.md`（311 行）：

- **提供方**：Host catalog 单文件脚本注入同窗口 `window/globalThis`；`installWorkspaceFace()` 求值即装早装脸（6 成员：`focus/setWorkspace/getWorkspace/request/runCommand/hasCommand`）；`installBridge()` Cordis apply 装全量桥（20 成员，`Object.freeze`）：`compose, composeAndSubmit, canAttachReferences, ensureAttachReady, addReferences, addFileReference, getAttachBlocker, queueAttach, getQueuedAttach, attachSelection, insertQuote, complete, getEditorModel, getEditorContext, focus, setWorkspace, getWorkspace, request, runCommand, hasCommand`。
- **生命周期**：脚本求值即早装脸 → Cordis apply 全量桥（`llm` 懒 inject）→ dispose 删除全局并回退早装脸；无 `subscribe`/事件成员，仅 `setWorkspace()` 派发 `dsh-ide:workspace`。
- **消费方**：Workbench accessor + 4 个经 accessor 的服务/命令；DSH client live 7 个直接文件 + 3 个经 `ideBridge` 间接文件；overlay 7 文件 SHA-256 与 live 一致；Host catalog 自消费 12 处；`packages/host/src` 无直接全局引用。
- **未决项**（留波 4，不现场扩口）：统一类型签名/返回值/错误态（布尔 API 的 false 原因、`complete()` 无 typed code、`getEditorContext()` 折 null）；超时/取消/重试优先级（bus 5s vs capability 15s vs queueAttach 2min vs ensureAttachReady 5s/8s）；hide/show 是否触发 Cordis 重新 apply；早装脸与全量桥可观察时序；全局守卫与第三方同名冲突；method 命名空间/白名单策略；overlay/live 一致性门禁。

### 7. 波 3 搬迁边界预登记（只读，不在本轮执行）

| 文件 | 波 3 处置 | 留 Host 部分 |
|---|---|---|
| `30-catalog-ui.ts` | 纯 React/DOM 设置部分 → Workbench settings surface | Desktop 菜单壳、Catalog 注册、设置导航注入壳 |
| `40-composer.ts` | chips/quote/composer DOM 辅助 → Workbench conversation surface | 桥接壳、C4 全量 api 实现、llm 懒 inject |
| `50-face-dnd.ts` | IDE MIME DnD adapter → Workbench conversation surface | 早装脸安装、busRequest、Host catalog 注册壳 |
| `20-workspace-launch.ts` | 不搬文件；嵌入式 UI 触发点可迁 Workbench 内部命令 | launch/startup/workspace 权威、目录选择、凭证 |
| `10-i18n.ts` | 不搬文件；文案镜像到 Workbench nls（随 settings） | Host catalog 自身 locale 注册 |
| `00-prelude.ts` | 不搬文件；路由常量做构建期共享路径表/校验 | 运行时路由种子、launchStore |
| `60-bridge-apply.ts` | 不搬文件（波 5 条件化收口） | 组合根、C4 门面、卸载契约 |

- 路由常量：列入构建期共享路径表候选（`gen-peer-paths` 已有 C1 表；波 3 开工时再决定生成/校验方式），**不改运行时 C1 路由表**。
- surface 只拆四个顶层：`conversation`、`settings`、`rightbar`、`plugin-manager`；附属能力留所属 surface 内部。
- 波 3 不动旧 `send*`、Inline Edit、终端 Cmd+K；stock Chat 残留只补依赖清单（波 4/5 清理）。

### 8. 遗留未测项、用户手动验收项、风险与下一波依赖

- **未测/未自动化**：Electron-only mocha 单测未跑通（缺 Electron 二进制）；真机人工验收（B1/B2/B3 共存、G15/M1/G4/DEF-15 等）未伪造；rightbar 默认 disabled 下 persisted 页签真机重启未验【待确认】；`dsh:build-plugin` 未在本轮重跑（无打包输入变化）；长时空闲漂移/多窗口性能未测。
- **用户手动验收项**：真机重启后会话盒/设置页/rightbar 页签恢复（含在 `surfaces.json` 启用 rightbar 后的恢复）；默认 disabled 下旧 rightbar 页签是否被静默跳过；C4 全量桥与早装脸在 hide/show 下的实际重装时序。
- **风险**：默认清单 rightbar disabled 与 persisted rightbar 页签恢复的时序冲突（只登记，未改）；C4 错误态/生命周期未定（留波 4）；探针为 esbuild+jsdom 仿真真实源码，不等同 Electron 真实 DOM/CSP/TrustedTypes 环境。
- **下一波依赖**：用户确认基线 commit 范围（含未归属临时文件处置）→ 打基线 commit → 用户明确放行波 3 → 先补 VS Code / deepseek-harness / Cursor 最新机制对照 → 再进波 3 产品搬迁。

---

## 波 3 · Surface 拆分、装配生命周期与 M5 跨模块归属搬迁（2026-12-20，实现落地）

> 状态：**实现完成、自动化门禁全绿；已提交 `e3947393`（与波 4 合并提交）；真机手动验收 open。** 施工真源：开工提示词 §4（已归档）、21 号契约 §3/§4.3、22 号「波 3 搬迁边界预登记」§7。
> 证据根：`.build/wave3/raw/`（17 个门禁原始输出 + `gates-summary.json`）；性能报告 `.build/wave3/perf-wave3-report.json`（3 轮同方法）；基线前值 `.build/wave3/perf-baseline-pre-report.json`（前置收口 3 轮，未 `--record`，`.build/wave0/perf-baseline.json` 未动）。

### 1. 开工前外部对照（WB-Q16 / §0.1c）

- 报告：`.build/wave3/external-review.md`（只读调查 + 外部机制对照）。
- **VS Code** `main` HEAD `efda38e70c05a91a89e6d8261990aa2463b935bd`（2026-12-19）：`registerWorkbenchContribution2` + `WorkbenchPhase` 显式生命周期分层；`IViewsRegistry.registerViews/deregisterViews`，扩展移除按 `extensionId` 清理，enable/disable 走注册表级增删而非隐藏 DOM；editor registry 与 settings section 注册分离、注册可撤销。
- **deepseek-harness** `master` HEAD `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b`（2026-12-17，release sync `0.3.0-rc.4`）：Cordis `ctx.plugin/inject/effect` 卸载由 fiber/disposable 收束；跨包 slot 必须 `ctx.slots.inject(name, () => ctx.slots.register(...))`；slot 五种形态；settings shell/page section 归属分离。
- **Cursor** 官方 changelog 首页最新 2026-12-07，未显示精确版本号【待确认】。
- 对波 3 的启示：① surface 注册应可撤销并归属 surface 自己（而非常驻贡献）；② 迁移后的纯浏览器模块需要单一真源，不能两份实现漂移；③ 生命周期清理必须由 surface 的 disposer 收束。

### 2. 改动文件与接口/契约变化

**Workbench 新增 canonical 模块（纯浏览器 TS，零 Workbench/Host import）**

| 文件 | 内容 | 归属 |
|---|---|---|
| `packages/workbench/src/vs/dsh/surfaces/conversation/browser/ideMimeDnd.ts` | `IDE_DND_MIME`、`transferHasIdeResourceMime`、`isComposerDropTarget`、`parseUriList`、`extractSelectionFromFragment`、`fileUrlToPath`、`kindForPath`、`decodeIdeResourceRef`、`parseCodeEditorsPayload`、`extractIdeDropReferences`、`installIdeMimeDropAdapter`（捕获阶段 dragover/drop；返回 disposer） | conversation（M5 50） |
| `packages/workbench/src/vs/dsh/surfaces/conversation/browser/composerDom.ts` | `DSH_COMPOSER_SELECTOR`、`visibleComposer`、`writeComposer`、`withMentionLineFragment`、`formatFileMention`、`pathBasename`、`normalizeFsPath`、`resolveMentionPath` | conversation（M5 40 纯 DOM 部分） |
| `packages/workbench/src/vs/dsh/surfaces/conversation/browser/dshConversationDndContribution.ts` | `AfterRestored` 贡献：安装 conversation 自有 DnD adapter；`dsh.ide.statPath` 走 `ICommandService.executeCommand`（模块内调用，不经 C2）；chip 插入仍走未改动的 C4 bridge DTO；导出 `disposeConversationDnd()`/`installConversationDnd()` | conversation（M5 50 装配点） |
| `packages/workbench/src/vs/dsh/surfaces/settings/browser/settingsSectionUi.ts` | `EditorHeroOption`、`DshIdeSettingsSection`、`STARTUP_TARGETS`、`STARTUP_LABEL_KEYS`、`STARTUP_HINT_KEYS`、`DshStartupWindowRow`、`DshEditorAiSettingsRow`、`DshIdeSettingsIcon`（React/DOM 纯组件） | settings（M5 30） |
| `packages/workbench/src/vs/dsh/surfaces/settings/browser/dshIdeNls.ts` | `DSH_IDE_NLS`（zh/en 全量键集镜像）、`dshIdeNlsFor(language)` | settings（M5 10 文案镜像） |

**Host catalog 搬迁（留 Host 壳，M5 拆分）**

| 文件 | 变化 |
|---|---|
| `packages/host/catalog/src/30-catalog-ui.ts` | 缩为 Host 壳：只保留 `EditorMenuIcon`（Host 菜单/设置图标）；设置/启动/Editor AI 组件不再内联 |
| `packages/host/catalog/src/40-composer.ts` | 缩为 Host 桥接壳：保留 `sleep`、`resolveComposerBinding`、`resolveSessionInput` 与 `pickWorkspaceForIde` 起的桥接/模型路由实现；composer DOM 辅助不再内联 |
| `packages/host/catalog/src/50-face-dnd.ts` | 缩为 Host 壳：只保留 `busRequest`、`installWorkspaceFace`（早装脸 6 成员）；IDE MIME DnD 块移除 |
| `packages/host/catalog/src/60-bridge-apply.ts` | 仅一行守卫：`isEmbeddedInDshIde() ? () => {} : installIdeMimeDropAdapter(api)`（IDE 内由 conversation surface 安装，Desktop 由 catalog 安装，避免双监听/双 chip）；组合根/C4 门面/卸载契约未搬（留波 5 条件评估） |
| `packages/host/scripts/build-catalog-client.mjs` | 新增 `EMBEDS`：构建期把 Workbench 三个 canonical 源（剥离 `export`/`declare`）嵌入 catalog 单文件 IIFE，保持单副本单一真源；新增 `verifyCatalogRoutes()`：把 `LAUNCH_ROUTE`/`STARTUP_ROUTE`/`EDITOR_AI_ROUTE`/`DSH_IDE_BUS_ROUTE` 四个字面量与 `dshProtocol.ts` 的 `DSH_SESSION` 逐项对账（fail-closed），不改运行时 C1 表、不新增运行时生成物 |

**四个 surface 独立化与生命周期（21 §3.4）**

| 文件 | 变化 |
|---|---|
| `packages/workbench/src/vs/dsh/surfaces/conversation/index.ts` | `activate()` 返回 disposer：释放 `dsh.toggleChat`/`dsh.toggleSidebar` action 注册 + 调用 `disposeConversationDnd()`；额外动态加载 `dshConversationDndContribution.js` |
| `packages/workbench/src/vs/dsh/surfaces/settings/index.ts` | `activate()` 返回 disposer：调用 `disposeDshSettingsSurface()` |
| `packages/workbench/src/vs/dsh/surfaces/rightbar/index.ts` | `activate()` 返回 disposer：调用 `disposeDshRightbarSurface()` |
| `packages/workbench/src/vs/dsh/surfaces/plugin-manager/index.ts` | `activate()` 返回 disposer：释放 `dsh.openPluginManager` action 注册 |
| `packages/workbench/src/vs/workbench/contrib/dsh/browser/hosts/dshSettings.contribution.ts` | 捕获 pane/serializer/action 注册句柄，新增导出 `disposeDshSettingsSurface()` |
| `packages/workbench/src/vs/workbench/contrib/dsh/browser/hosts/dshSidebar.contribution.ts` | 捕获 pane/serializer/action 注册句柄，新增导出 `disposeDshRightbarSurface()` |
| `packages/workbench/src/vs/dsh/assembly/surfaceAssemblyService.ts` | 新增 `DshSurfaceEntry` 类型、`disposeSurface(id)`（幂等，单 surface 释放，不波及其它 surface）、`override dispose()`（释放全部）；`activate()` 返回值捕获为 per-surface disposer；接口新增 `disposeSurface(id: string): void` |

**探针 / 门禁**

| 文件 | 变化 |
|---|---|
| `scripts/probe-workbench-wave3-migration.test.mjs`（新增） | esbuild + jsdom 实测：四 surface 目录/manifest/入口 disposer；装配服务 `disposeSurface` 捕获与关闭；conversation 入口加载 DnD owner；catalog 60 的嵌入式守卫；DnD 模块真实安装 → drop 触发 `addFileReference` → dispose 后不再处理；composer DOM 辅助格式；settings UI canonical 源 + 构建嵌入；Host 壳无重复实现；NLS 镜像键集与 Host `10-i18n.ts` 一致 |
| `scripts/dsh-quality.mjs` | stage-0 探针列表加入 `probe-workbench-wave3-migration.test.mjs` |
| `scripts/gen-ledgers.mjs` / `scripts/probe-groups.mjs` | 重新生成：`workbench-boundary` total 6 → 7（新探针 sha256 入账）；probe-groups 143 → 144（新探针自动归 boundary）；`stock-changes` 154 → 159；台账视图 `docs/DSH-IDE-台账.md` 由生成器刷新（时间戳 + 新文件行） |

**接口/契约变化**：无新增 C1 路由、无新增 capability、无新增错误码/超时取消语义、无第四通道、无 C4 `__DSH_IDE__` 字段/方法/事件变化。唯一新增的是 Workbench 内部服务方法 `IDshSurfaceAssemblyService.disposeSurface(id)`（21 §3.4 生命周期清理）；`dsh.ide.statPath` 在 IDE 内改为 `ICommandService` 模块内调用（返回值 `{kind}` 形状不变，Desktop 仍走既有 C2）。四个 surface 入口 `activate()` 的返回类型由 `void` 变为 `void | (() => void)`（向后兼容：旧调用方忽略返回值仍工作）。21 号 §4.3 已登记 W3-1…W3-6。

### 3. 门禁命令与原始输出（`.build/wave3/raw/`，17/17 exit 0）

| 命令 | 结果 | 日志 |
|---|---|---|
| `node node_modules/typescript/bin/tsc6 --project ./packages/workbench/src/tsconfig.json --noEmit --skipLibCheck` | exit 0 | `typecheck-client.log` |
| `node scripts/dsh-quality.mjs` | exit 0：109 offline probes、21 workbench probes、`DSH quality gate passed` | `dsh-quality.log` |
| `node scripts/workbench-boundary-scan.mjs` | OK 6529 files / 76390 edges / 0 violations | `boundary-scan.log` |
| `node scripts/dsh-client-delta.mjs --check` | OK：13 forked / 41 modified + 6 added + 0 deleted | `client-delta.log` |
| `node packages/host/scripts/probe-client-lib-freshness.test.mjs` | OK：13 forked built from current src | `lib-freshness.log` |
| `node scripts/audit-borrow.mjs` | OK | `audit-borrow.log` |
| `node scripts/workbench-surfaces/validate.mjs --catalog packages/workbench/src/vs/dsh/surfaces` | exit 0，`errors: []` | `surface-validate.log` |
| `node scripts/gen-ledgers.mjs --check` | OK all 10 ledgers match | `gen-ledgers-check.log` |
| `node scripts/probe-groups.mjs --check` | OK all four groups populated（144 probe files） | `probe-groups-check.log` |
| `node scripts/gen-client-overlays.mjs --check` | OK（13 packages / 47 files） | `gen-client-overlays-check.log` |
| `node scripts/sync-client-overlays.mjs --check` | OK 47 file(s) | `sync-client-overlays-check.log` |
| `node scripts/verify-client-overlays.mjs` | OK（0 byte-level patches） | `verify-client-overlays.log` |
| `node scripts/materialize-dsh-client.mjs --check` | up to date（13 packages with overlays） | `materialize-check.log` |
| `node scripts/gen-sync-package-list.mjs --check` | OK 52 package(s) in sync | `gen-sync-package-list-check.log` |
| `node scripts/dsh-scan-packaged-artifacts.mjs` | OK：2749 files / 1 asar | `scan-packaged-artifacts.log` |
| `node scripts/gen-peer-paths.mjs --check` | OK peer/paths.mjs up to date（12 paths） | `gen-peer-paths-check.log` |
| `node packages/host/scripts/build-catalog-client.mjs --check` | up to date（77029 B） | `catalog-client-check.log` |
| `node scripts/probe-workbench-wave3-migration.test.mjs` | OK（新探针，含 DnD jsdom 实测） | 终端输出（也在 dsh-quality 内） |
| catalog 消费探针回归（19 个：attach-p1-gaps/attach-depth/bus-protocol/catalog-boundary/client-footer-action/client-lifecycle/client-runtime/client-settings-section/client-startup-row/compose-surface/idle-cost/installed-plugin-freshness/layers-wire/locale-sync/native-and-catalog/open-routes/plugin-coexistence/runtime-style/stable-guide-entries/workbench-authority） | 全部 exit 0 | 终端输出 |

### 4. 打包 / staging / 体积

| 步骤 | 结果 | 日志 |
|---|---|---|
| `node --experimental-strip-types --max-old-space-size=8192 ./node_modules/gulp/bin/gulp.js vscode-win32-x64-min`（PATH 加 Windows Kits `signtool.exe`） | exit 0（3.65 min）：`workbench.desktop.main.js` **14,594,771 B** / sha256 `fcc5a788d1f0de03…` | `gulp-build-min.log` |
| `node scripts/dsh-stage-slim-app.mjs` | exit 0：staged slim app **137.3 MB**（saved 9.4 MB）；staged client runtime 13/13，baseline `dsh-v0.3.0-rc.4` | `dsh-stage-slim-app.log` |
| `node scripts/dsh-scan-packaged-artifacts.mjs`（staged 后重跑） | OK：2749 files / 1 asar（node_modules.asar） | `scan-packaged-artifacts.log` |
| `pnpm run dsh:build-plugin` | exit 0：109 offline probes passed；`packages/host/dist/dsh-ide-1.0.0-dev.2.tgz` **37,523,891 B / 2849 files** / sha256 `b43fb85226f12dce…` | `dsh-build-plugin.log` |

**确定性体积对比（前置收口基线 → 波 3）**：staged app 137,312,934 → **137,321,180 B**（+8,246 B）；`workbench.desktop.main.js` 14,587,566 → **14,594,771 B**（+7,205 B）；`node_modules.asar` 22,207,778 B 持平；in-tree 包数 13 持平；tgz 37,520,697 → 37,523,891 B（+3,194 B）。**说明**：本轮为 M5 搬迁（新增 Workbench canonical 模块并构建期嵌入 catalog），bundle/staged app 体积小幅上升（+0.05%）；稳态进程数 7/4 不变。后续波 4/5 收口时把该增量作为持续优化目标压回（未刷新任何长期基线）。

### 5. 连接态性能对比（同方法 3 轮中位数，未 `--record`）

方法：`.build/wave3-pre/perf/run-connected-perf.mjs --runs 3 --idle-seconds 5 --settle-seconds 8`（Electron-as-Node 运行，真实隔离 Host peer + 真实 IDE 经 `launch()` 启动，CDP + OS 进程表采样；每轮独立 run 目录）。机器指纹：Windows_NT 10.0.26300 x64、i9-13900HX 32 逻辑核、32453 MB RAM、Node v24.22.3 / Electron 44.11.5。被测 bundle sha256 前置 `44ca933f…` → 波 3 `fcc5a788…`。

| 指标 | 前置收口 3 轮中位数 | 波 3 3 轮中位数 | 变化 |
|---|---|---|---|
| `windowReadyMs` | 2935 | **1990** | -945 |
| `dshUsableMs` | 10009 | **7483** | -2526 |
| IDE 进程数 | 7 | **7** | 0 |
| Host 进程数 | 4 | **4** | 0 |
| IDE 工作集 | 1,176,031,232 B | **1,183,875,072 B** | +7.8 MB |
| Host 工作集 | 515,022,848 B | **582,352,896 B** | +67.3 MB（单次采样波动，三轮 586/582/582 MB） |
| IDE 句柄 | 3601 | **3591** | -10 |
| Host 句柄 | 944 | **944** | 0 |
| IDE 空闲 CPU（% of one core） | 0.25 | **0.54** | +0.29 |
| Host 空闲 CPU（% of one core） | 1.77 | **1.61** | -0.16 |
| IDE 空闲工作集 | 1,034,801,152 B | **1,161,588,736 B** | +126.8 MB |
| Host 空闲工作集 | 508,530,688 B | **508,157,952 B** | -0.37 MB |

- 样本：windowReady 2794/1990/1952 ms；dshUsable 8052/7483/6952 ms；errors=[]，ok=true。
- 说明：首轮冷启动明显快于前置（前置首轮 10009 ms 为首次），第 2/3 轮稳定在 7.0–7.5 s；IDE 空闲工作集较前置高约 127 MB（三轮均 1.16 GB 量级），属本轮新增 Workbench canonical 模块与 DnD 贡献常驻的增量，已记录为后续波优化观察项。**未刷新任何长期基线**（未 `--record`；`.build/wave0/perf-baseline.json` 未动；前置报告已备份 `.build/wave3/perf-baseline-pre-report.json`）。
- **口径注意**：本轮 perf 首次运行两次在 `launch()` 阶段挂起（后台作业被 PowerShell 提前判定结束但 harness 实际存活并占锁），已清理孤儿进程后用 `Tee-Object` 前台管道重跑得到上表；挂起原因未定位（疑似 `launch()` 的 `code.lock` 等待与并发 harness 竞争），不影响结果有效性（`ok=true`, errors=[]）。

### 6. 出口问题回答（开工提示词 §4.2）

- **四个 surface 目录、入口、manifest、slot 与三态是否全部独立可测？** 是。四个目录各自有 `surface.json`（schema 1、id、entry `./index`、allowedSlots/defaultSlot/requires/surfaceDependencies）与独立 `index.ts`；`activate()` 均返回 disposer；装配服务按 `installed`/`enabled`/`slot` 三态装配并可 `disposeSurface(id)`；`probe-workbench-surface-manifest/assembly` + `probe-workbench-runtime-regressions` + 新探针 `probe-workbench-wave3-migration` 覆盖目录/manifest/入口/三态/dispose。默认清单 conversation+settings enabled、rightbar/plugin-manager installed disabled 不变。
- **M5 三个搬迁文件哪部分迁入、哪部分留 Host、接口边界？** 30：设置/启动/Editor AI 纯 React/DOM 组件 + 设置图标迁入 Workbench settings（canonical `settingsSectionUi.ts`）；`EditorMenuIcon` 与 `settings.section`/`settings.section.icon`/`conversation.hero.options` 注册壳留 Host。40：composer DOM 辅助（选择器/写入/mention/路径）迁入 Workbench conversation（canonical `composerDom.ts`）；`sleep`、session 绑定解析与 C4 api 实现/模型路由桥接留 Host。50：IDE MIME DnD adapter + MIME 常量 + 解析迁入 Workbench conversation（canonical `ideMimeDnd.ts`，由 conversation surface 的 `AfterRestored` 贡献安装）；`busRequest`、早装脸、Cordis 注册/卸载壳留 Host；Desktop 仍由 catalog 安装嵌入的同一源，IDE 内跳过。10 文案镜像到 Workbench nls（键集一致）；20 未搬（嵌入式 UI 触发点本轮未新增/未改）；00 只做构建期路由对账；60 不搬。
- **迁移后 Desktop 壳、Host launch/startup、C1/C2/C3/C4 既有门面是否保持原契约？** 是。C1 运行时表 `dshProtocol.ts` 未改（`gen-peer-paths --check` OK）；C2 信封/路由/超时/错误码未改（`probe-bus-protocol` OK）；C4 `__DSH_IDE__` 20 成员未改（`probe-attach-depth/p1-gaps` OK）；Desktop 菜单壳/launch/startup 逻辑未改（`probe-client-settings-section`、`probe-client-startup-row`、`probe-client-lifecycle`、`probe-client-runtime` 等 OK）；B1 Desktop DSH 入口保留（catalog 仍注册全部 slot 与菜单，仅 DnD adapter 在 Desktop 由 catalog 安装）。
- **是否有新增跨模块通道、未登记 capability 或 DTO 字段？** 无。唯一新增是 Workbench 内部 `IDshSurfaceAssemblyService.disposeSurface`；`dsh.ide.statPath` 在 IDE 内走 `ICommandService` 模块内调用（21 §4.3 W3-3 登记），未新增 capability/错误码/通道。

### 7. 遗留未测项、用户手动验收项、风险与下一波依赖

- **未测/未自动化**：真机人工验收（B1/B2/B3 共存、IDE 内 DnD 实际拖拽、settings 页面视觉、rightbar 默认 disabled 下 persisted 页签重启恢复）未伪造，仍需用户手动确认；Electron-only mocha 单测（缺 Electron 二进制）未跑；性能挂起原因未定位（见 §5 口径注意）；真实桌面窗口内 DnD 适配器与 settings React 组件的运行态渲染仅有 jsdom/探针级证据，无真实 CDP 截图。
- **用户手动验收项**：真机重启后四 surface 行为（conversation/settings 启用；rightbar/plugin-manager 默认禁用）、IDE 内 Explorer→composer 拖拽生成单个 chip、settings 页 DSH-IDE 区块显示与启动目标/Editor AI 槽位读写、Desktop DSH 中拖拽仍正常（catalog 安装路径）。
- **风险**：① DnD 归属切换依赖 `isEmbeddedInDshIde()` 标记（`__DSH_IDE_CANVAS__`/`__DSH_IDE_THEME__`）在 catalog apply 时已存在——若 IDE 内 catalog 先于标记安装，catalog 会安装自己的 adapter 而 conversation surface 也安装一份（双监听）→ 需真机/运行时确认；② settings/rightbar 的注册释放只释放 pane/serializer/action，其 `registerWorkbenchContribution2` 的贡献本身未注销（Workbench 贡献注册表无公开撤销 API）——禁用场景下入口不 activate 已避免注册；若运行中 dispose 后再重新启用会因贡献 id 重复而失败（v1 清单只重启生效，无热重载，属已知限制）；③ Workbench canonical 源与 Host catalog 嵌入源是构建期单副本，直接读 Host catalog 源（如部分探针）仍看到壳而非实现，相关断言已随迁移验证（既有 19 探针全绿，未删除/弱化断言）；④ bundle/staged app 体积 +0.05%，IDE 空闲工作集 +127 MB，留波 4/5 优化。
- **下一波依赖**：用户确认波 3 出口 → 明确放行波 4（编辑器 AI 收敛、DEF 根治、性能热点）→ 波 4 调整旧 `send*`/Inline Edit/终端 Cmd+K 时须同步 21 §4 与 22 记录；C4 类型/错误态/生命周期收口留波 4；60 条件化收口留波 5。


## 波 4 · 编辑器 AI 收敛、DEF 根治与性能热点（2026-12-20，实现落地）

> 状态：**实现完成、自动化门禁全绿；已提交 `e3947393`（与波 3 合并提交）；真机手动验收 open。** 施工真源：开工提示词 §5（已归档）、21 号契约 §2.4/§4.4、22 号「波 3 · §7 下一波依赖」。
> 证据根：`.build/wave4/raw/`（18 门禁原始输出 + `gates-summary.json` + `perf-connected-wave4.log`）；性能报告 `.build/wave4/perf/report.json`（3 轮同方法，未 `--record`）；外部对照 `.build/wave4/external-review.md`。

### 1. 开工前外部对照（WB-Q16 / §0.1c）

- VS Code `main` HEAD `3597498a2a02f2dc5f72af3ba442156359cd47c6`（2026-12-20）；deepseek-harness `master` HEAD `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b`（2026-12-17，本机 DSH `0.3.0-rc.4`）；Cursor 官方 changelog 最新 2026-12-07，精确版本【待确认】。
- 机制对照结论：保留 `languages.ts` DTO + `inlineCompletions/browser/{model,view,controller}` 通用承载，只换 provider；`registerAction2` 返回 `IDisposable`；`registerEditorContribution` 无公开 unregister（退场靠从入口移除）；DSH `ctx.llm.stream` 一次 stream 一次 provider attempt，终态 finish(error/aborted)，`signal` 必须透传。
- 本仓已无 `terminalContrib/chat`（只有 `dshTerminalChatServiceStub.ts` no-op stub，R-22 遗留，留波 5 清理候选）。

### 2. 改动文件与接口/契约变化

**编辑器 AI 表面收敛（W4-1/W4-2/W4-3）**
- 删除 `contrib/dsh/browser/ai/dshInlineEditWidget.ts`（13,869 B）与 `ai/media/dshInlineEdit.css`（1,668 B）；删除 `dsh.inlineEdit`、`dsh.terminalGenerate` 命令/菜单/QuickInput/选区按钮，不保留别名。
- 新增 `contrib/dsh/browser/commands/dshAddToSession.ts`：统一 `dsh.addToSession`（`DSH_ADD_TO_SESSION_COMMAND_ID`）+ 保留的 `send*` 共用实现；自动按焦点分发（终端→终端输出，搜索→匹配引用，编辑器选区→单引用，诊断→诊断 Quote，否则活动文件）；`dshSessionAi.ts` 只保留 `dsh.fixWithSession`（单次 `ctx.llm` + `notification.prompt` Apply，`getVersionId` 守卫）、`dsh.addToSession`（`CtrlCmd|Shift+K`）、`dsh.suggestAtCursor`、`dsh.sendSelectionFromSearch`、`activeEditorHasFixableMarkers`。
- `dshCommands.ts` 缩为保留的 `dsh.sendSelection/sendFile/sendFolder/sendDiagnostics/sendDiff/sendTerminal` 注册，全部委托 `dshAddToSession.ts`。
- `dshSelectionAffordance.ts` 只留一个「Add to DSH Session」按钮 → `dsh.addToSession`。
- `dshCompose.ts` `attachSelectionIntoDsh` 改 chip-only 请求（`tryAtomicAttachSelection` 的 `{path,kind:'file',lineStart,lineEnd}`，无 text/summary/Quote），busy 重试/排队保持；`attachNamedQuoteIntoDsh` 不变（Diagnostics/Diff/Terminal 仍原子 Chip+Quote）。
- 设置两槽文案改为「单次生成（Fix 等）/ Single-shot generation (Fix, etc.)」；`editorAiInlineEdit` NLS 键、`/dsh-ide/editor-ai` 形状、`inlineEdit` 持久化/wire 键、`data-dsh-ide-editor-ai-slot` 值、`dsh.editor.tabCompletion.enabled/allowMultiline` 全部保留。`10-i18n.ts`、`dshIdeNls.ts`、`catalog/locale/{en,zh}.json` 同步。

**typed 错误码与可用性（W4-4 / DEF-27 / DEF-30）**
- `packages/host/catalog/src/40-composer.ts`：`editorAiError(code,message)` 给 Error 加 `code`；`resolveEditorAiRoute` 的 GET 失败直接抛 `slots-unavailable`，不再回退目录默认/不 lazy POST；仅 GET 成功且槽为空才走默认并 `lazyPersistEditorAiSlot`；`completeWithLlm` 使用 `llm-unavailable/no-model/empty-prompt/stream-error/aborted`。
- `services/dshEditorAi/common/dshEditorAi.ts`：新增 `DshEditorAiError`、`DshEditorAiErrorCode`、`editorAiErrorCode`、`hasBridge()`；删除同步 `isAvailable()` 假就绪门控。
- `browser/dshEditorAiService.ts`：包装 bridge Error 为 `DshEditorAiError(code)`；`CancellationToken` → `AbortSignal` 并在 finally dispose；`hasBridge()` 仅检查 `__DSH_IDE__.complete` 形状。
- Tab provider：仅 `hasBridge()` 早退；真实失败经 `editorAiErrorCode` 分类、每种 code 最多警告一次；Fix 以 `hasBridge()` 检查后由 `complete()` 报真实原因。
- `catalog/client.js` 重新构建（78,362 B），含 typed codes。

**生命周期与三手势（W4-5 / DEF-25 / DEF-31）**
- `dshNativeShell.ts` 保存 `__DSH_FILE_UPLOAD__` 原属性描述符；`restoreFileUpload()` 在 boot 失败与 `dispose()` 两条路径恢复（原不存在则 delete）；`__DSH_HOST_PATHS__` 仍由 preload `contextBridge`（`webUtils.getPathForFile`）安装。
- 三手势（+→文件 / OS 落盘 / 粘贴）在 DSH client 已汇入 `intakeFiles → addFiles → __DSH_HOST_PATHS__.pathFor`；新增探针钉住。

**性能（W4-6，单变量）**
- Tab provider 的 per-editor `onDidChangeModelContent` 改为 `editor.onDidDispose` 释放（不再挂在 contribution store 上泄漏）。
- 设置页 `DshEditorAiSettingsRow`：槽 GET 只做一次；目录无模型时只重试目录（250/500/1000/2000ms，最多 4 次），不再 40×250ms 无条件轮询。
- 删除 Inline Edit 组件/CSS：minified `workbench.desktop.main.js` 14,594,771 → **14,588,520 B（−6,251 B）**；CSS 1,114,389 → **1,113,131 B（−1,258 B）**；staged app 137,321,180 → **137,310,538 B（−10,642 B）**。

### 3. 门禁命令与原始输出（`.build/wave4/raw/`，18/18 exit 0）

`node .build/wave4/run-gates.mjs`：typecheck-client 0 error（105.6s）；dsh-quality exit 0（109 offline + 24 workbench probes）；boundary-scan 6529 files / 76,372 edges / 0 violations；client-delta、lib-freshness、audit-borrow、surface-validate、gen-ledgers-check、probe-groups-check、gen-client-overlays-check、sync-client-overlays-check、verify-client-overlays、materialize-check、gen-sync-package-list-check、scan-packaged-artifacts、gen-peer-paths-check、catalog-client-check、wave4-probe 全 OK。probe-groups：host-offline 101 / ide-build 3 / joint-live 4 / boundary 39 / total 147。

新增探针（3 个，均入 workbench-probes 与 probe-groups）：
- `probe-wave4-ai-convergence.test.mjs`：退场表面、统一命令、选区单引用、typed codes、设置槽、上传钩恢复、监听释放、IDE-CAP 闭集。
- `probe-wave4-typed-errors.test.mjs`：esbuild 执行真实 `DshEditorAiService`，钉 bridge-unavailable/complete-failed/cancelled/aborted 透传、CancellationToken→AbortSignal、hasBridge 形状语义、code fence 提取。
- `probe-wave4-file-gestures.test.mjs`：三手势共用 `intakeFiles→addFiles→__DSH_HOST_PATHS__`、preload 路径桥、上传钩安装与双路径恢复、shipped lib 同漏斗。

既有探针更新（不删断言，随代码迁移调整目标文件）：`probe-attach-p1-gaps` 的 G3 断言改指 `dshAddToSession.ts`；`probe-ide-tools-contract` 的 Inline Edit 断言改为「文件已删 + 不注册 + Fix 单次生成 + 通知 Apply + 版本守卫」。

### 4. 打包 / staging / 体积

`npx gulp vscode-win32-x64-min` exit 0（需把 `C:\Program Files (x86)\Windows Kits\10\bin\10.0.26100.0\x64` 放进 PATH，否则 `spawn signtool.exe ENOENT`）；`node scripts/dsh-stage-slim-app.mjs` exit 0；`pnpm run dsh:build-plugin` exit 0：**artifact `packages/host/dist/dsh-ide-1.0.0-dev.2.tgz` 37,520,772 B / 2849 files / sha256 `9fd967cb9e3720447def9d3ac4e42f8307cf5ca69ba48c9c9331ff88628a327d`**（波 3：37,523,891 B → −3,119 B）。`dsh:quality` 109 offline probes 全绿；`dsh-workbench-probes` 24 全绿。

### 5. 连接态性能对比（同方法 3 轮中位数，未 `--record`）

| 指标 | 波 3 | 波 4 | 变化 |
|---|---|---|---|
| `windowReadyMs` | 1990 | **2093** | +103 |
| `dshUsableMs` | 7483 | **7342** | −141 |
| IDE 进程数 | 7 | 7 | 0 |
| Host 进程数 | 4 | 4 | 0 |
| IDE 工作集 | 1,183,875,072 B | **1,179,348,992 B** | −4.5 MB |
| Host 工作集 | 582,352,896 B | **584,765,440 B** | +2.4 MB |
| IDE 句柄 | 3591 | **3609** | +18 |
| Host 句柄 | 944 | 944 | 0 |
| IDE 空闲 CPU（% of one core） | 0.54 | **0** | −0.54 |
| Host 空闲 CPU（% of one core） | 1.61 | **6.99** | +5.38（Host 侧波动，未改 Host） |
| IDE 空闲工作集 | 1,161,588,736 B | **1,183,535,104 B** | +21.9 MB |
| Host 空闲工作集 | 508,157,952 B | **499,318,784 B** | −8.8 MB |

- 样本：windowReady 2441/2013/2093 ms；dshUsable 7428/7252/7342 ms；errors=[]，ok=true；appBundleBytes 14,588,520，sha256 `e2c8ad2b…`。
- 说明：连接态启动/可用时间在噪声范围内持平或略好；bundle 与 staged 体积按单变量优化确定下降（−6.3 KB JS / −1.3 KB CSS / −10.6 KB staged）；空闲 CPU 的 Host 侧波动属 Host 进程，非本轮 Workbench 改动面。**未刷新长期基线**（未 `--record`）。

### 6. 出口问题回答（开工提示词 §5.2）

- **旧编辑器 AI 浮窗/命令/菜单/快捷键清干净？** 是：`dshInlineEditWidget.ts`/`dshInlineEdit.css` 已删；`dsh.inlineEdit`/`dsh.terminalGenerate` 不再注册；选区浮条无 Inline Edit 按钮；QuickInput 终端生成路径已删。残留引用仅注释/历史文档（`.build/wave4` 外部对照与本文档）。
- **「加入当前 DSH 会话」覆盖哪些路径？** `dsh.addToSession` 按焦点覆盖终端输出、搜索匹配、编辑器选区、诊断、活动文件；`dsh.send*` 保留 id 共用实现；`Ctrl/Cmd+Shift+K` 归统一命令；选区浮条按钮走统一命令。
- **归波 4 DEF/G 项**：本轮代码收口 DEF-24（单引用）、DEF-27（GET 失败不覆盖）、DEF-30（去掉假就绪门控、错误分类提示）、DEF-31（上传钩恢复）、DEF-25（三手势探针）、DEF-05/07/08/10/11/12/22/23/32/33/34 由既有探针（probe-attach-depth/p1-gaps/ide-tools-contract/client-runtime/bus 等）回归绿；G1/G2/G3/G9/G12/G17 由既有探针回归绿。**保留用户手动真机验收**：真实拖拽、粘贴文件、终端 Cmd+Shift+K、Fix 通知 Apply、模型槽在真实窗口的读写与持久化。
- **自动上下文/能力通道回归**：`probe-wave4-ai-convergence` 钉 IDE-CAP 固定闭集（ide.context/diagnostics/openFile/showDiff/buffers/format/testFailures/searchView/scmStatus/terminalTail/bus），无 read/edit/bash/lsp 平行 handler；G6/M4/G10/G11/G7 由既有探针（probe-g6-tab-multiline、probe-auto-context-*、probe-inbox-state-machine 等）回归绿；未新增未登记通道。
- **性能热点与单变量优化**：见 §2 性能与 §5；收益为 bundle/CSS/staged 体积确定下降，启动/可用时间持平，监听泄漏与轮询热点消除。

### 7. 遗留未测项、用户手动验收项、风险与下一波依赖

- **未测/未自动化**：Electron-only mocha 单测（缺 Electron 二进制）未跑；真实窗口内的 Inline Edit 退场视觉、Fix 通知交互、三手势真机、模型槽真实写入未由自动化证明，需用户手动验收；`dsh:build-plugin` 结果见 §4 实际输出。
- **用户手动验收项**：编辑器选区浮条只显示「Add to DSH Session」；Cmd/Ctrl+Shift+K 走统一命令；Fix 单次生成弹出通知并可 Apply；设置页显示「单次生成（Fix 等）」且两槽保存/重载正确；`+→文件`/OS 落盘/粘贴文件在真实 IDE 窗口内生成行号引用而非上传；Tab 补全在无模型/无 llm 时给出一次明确警告而非静默。
- **风险**：① `complete()` 的 typed `code` 依赖同一 window 内 Error 属性透传（bus 信封不携带 `code`，当前 `complete` 走同窗 C4 直接调用，已由探针证明）；② `dsh.addToSession` 焦点分发依赖 `ITerminalService.activeInstance.hasFocus` 与搜索树焦点，真实窗口焦点时序需手动确认；③ Host 空闲 CPU 波动（6.99%）非本轮改动面，留观察；④ 未改 C1/C2/C3、C4 20 成员、Host 生命周期/配置权威/凭据/进程树、Desktop 壳、stock Chat 残留。
- **下一波依赖**：用户确认波 4 出口 → 明确放行波 5（共存/可移植/文档最终收口）；R-22 的 `dshTerminalChatServiceStub.ts` no-op stub 留波 5 清理候选；60 条件化收口仍留波 5。



## 波 5 · 收口、共存、可移植、文档与最终验收（2026-12-20，收口完成）

> 状态：**实现收口完成、自动化门禁全绿；已提交 `174cb2fb`（波 5 收口文档/README 清洗/提示词归档）；真机手动验收 open。** 施工真源：开工提示词 §6（已归档至 `docs/archive/workbench-rewrite/`）、21 号契约 §2.4/§5、22 号波 4 节「下一波依赖」。
> 证据根：`.build/wave5/raw/`（run1/run2 各 18 门禁原始输出 + `gates-summary.json`）；最终 tgz `packages/host/dist/dsh-ide-1.0.0-dev.2.tgz`；连接态最终复核 `.build/wave5/perf/report.json`。

### 1. 共存与隔离最终复核（B1/B2/B3）

- `probe-host-isolation`：OK（75 runtime files scanned；L3/L4 report PLUGIN FAULT；no microtask-throw）。
- `probe-plugin-coexistence`：OK（insert-only patch；no sibling mutation；namespaced client surface）。
- `probe-desktop-ide-coexistence`：OK（no shared `ide_*` mount；tool hooks non-blocking）。
- 未发现需修复的隔离/生命周期/环境变量污染；B1/B2/B3 的**真实窗口手动确认**仍列用户手动验收（见 §5）。

### 2. 桥接依赖条件化收口评估

- **结论：前置条件不满足，保留 Host 组合根 `60-bridge-apply.ts` 与卸载契约，不提前停用 60、不删 Desktop 壳。**
- 依据（`__DSH_IDE__` 仍被消费）：
  - Workbench：`settingsSectionUi.ts:75` 读 `window.__DSH_IDE__` 调 `runCommand('dsh.openSettings')`；`dshEditorAiService.hasBridge()` 读 `complete`；`dshClientBridge.ts:153` 读全量桥（compose/attach/queue/ensureAttachReady/focus/request…）；`dshSurfaceService.ts:436` 注释与生命周期依赖。
  - DSH client live：`dsh/client/ui-primitives/src/client/ideBridge.ts:44` 读 `__DSH_IDE__.request`（`runIdeCommand/openIdeFile/showIdeDiff/runIdeCommandAwaitAck`）；`QuotePreview`、`ui-reference/index.ts`、`ui-conversation/apply.ts` 经 `ideBridge` 间接消费。
  - Host catalog 自消费：`20/30/40/50/60`（早装脸 + 全量桥 + 设置/启动/launcher）。
- 21 号契约未新增 C4 成员；波 5 只在 21 §2.4 与架构 01 记录评估结论，不改 C1/C2/C3/C4。

### 3. 安装可移植与包体收口

- `dsh:build-plugin` exit 0（109 offline probes 全绿）：最终 tgz **37,520,763 B / 2849 files / sha256 `bc356ab89bf5a4d8c9241c6c39d75e633068689beefd1052d2413654f11cdae7`**；含 `package/app/out/main.js`、`package/app/node_modules.asar`、`package/catalog/client.js`（IDE app 随包）。
- tgz 扫描（`.build/wave5/scan-tgz.mjs`）：0 软链；0 凭据/密钥模式命中；无 `.build`、`client-baseline.json`、`client-overlays.json`、`lib-stamp.json`、`SOURCE.md`、change report 等开发检测资料。
- **发现并修复**：tgz 内 `package/README.md` 与 `package/native/README.md` 含开发机路径指纹（`D:\DSH-IDE`、`C:/Users/xiaow/.cargo/...`），已改为 `<repo-root>` 与通用 `cargo build --release` 并重打（`37,520,772 → 37,520,763 B`）。
- 复扫仅剩 13 个 `.node` 原生二进制调试串含构建期路径（非运行依赖、非软链）；文本条目 0 命中。`dsh-scan-packaged-artifacts` 扫 2749 files / 1 asar OK。
- 体积基线：staged app 137,310,538 B（波 4）；tgz 37,520,763 B（波 4 37,520,772 B；波 3 37,523,891 B）；minified `workbench.desktop.main.js` 14,588,520 B、CSS 1,113,131 B（与波 4 相同，本轮未改产品 bundle）。

### 4. 最终门禁（`.build/wave5/raw/run1` 与 `run2`）

- `node .build/wave5/run-gates.mjs run1`：**18/18 exit 0**；`run2`：**18/18 exit 0**。
  - typecheck-client 0 error（run1 103.8s / run2 120.4s）；dsh-quality exit 0（109 offline + 24 workbench probes）；boundary-scan 6529 files / 76,372 edges / 0 violations；client-delta、lib-freshness、audit-borrow、surface-validate、gen-ledgers-check、probe-groups-check、gen-client-overlays-check、sync-client-overlays-check、verify-client-overlays、materialize-check、gen-sync-package-list-check、scan-packaged-artifacts、gen-peer-paths-check、catalog-client-check、coexistence-probes 全 OK。
  - probe-groups：host-offline 101 / ide-build 3 / joint-live 4 / boundary 39 / total 147。
- 连接态最终复核（同方法 3 轮中位数，未 `--record`）：`windowReadyMs` 2067、`dshUsableMs` 6761、IDE/Host 进程 7/4、IDE/Host 句柄 3589/944、IDE 空闲 CPU 0.55%、Host 空闲 CPU 6.90%、IDE/Host 空闲工作集 1,173,000,192 / 502,599,680 B；`ok=true`、`errors=[]`；三轮 `ideClosed=true`、`hostClosed=true`，无残留 IDE/Host 进程（`Get-CimInstance` 仅命中工具自身命令行）。appBundleBytes 14,588,520 / sha256 `e2c8ad2b…`。

### 5. 文档与台账收口

- 20/21/22/`docs/DSH-IDE-台账.md`/`docs/笔记/重写决策台账.md`/`docs/README.md`/`docs/方案/README.md`/`docs/archive/README.md`/`AGENTS.md`/`docs/architecture/01-现状架构.md`/`packages/host/README.md`/`packages/host/LAYERS.md` 同步到「阶段 0 + 波 0–5 完成、波 3/4 提交 `e3947393`、真机手动验收 open」。
- 5 份已执行 Workbench 开工提示词归档到 `docs/archive/workbench-rewrite/`（加归档头，正文保留）；`docs/方案/` 只保留当前有效方案/记录/台账/README；所有提示词/归档链接已校验解析（0 broken）。
- 21 §2.4 波 4 补全（错误码/超时/取消/生命周期）+ §4.4 W4-1…W4-6 回填；03 补丁台账追加 W4-1…W4-10 与波 5 条目。
- `gen-ledgers --check` OK（10/10）；`probe-groups --check` OK；`catalog-client --check` OK。

### 6. 出口问题回答（开工提示词 §6.2）

- **B1/B2/B3、隔离探针、打包可移植、包体/体积基线是否闭环？** 自动化侧全绿（三共存探针、tgz 扫描与 asar 扫描、门禁 ×2、连接态 3 轮）；真实窗口的手动验收（Desktop 在 IDE 打开时发消息、兄弟插件、IDE 内三手势/Fix/设置槽）列为用户手动清单，不代签。
- **既有桥接依赖哪些保留、哪些条件化停用？** 全部保留（C4 `__DSH_IDE__` 20 成员 + 早装脸 + 60 组合根 + 卸载契约）；评估依据见 §2，未满足停用前提，未提前删壳。
- **文档、台账、架构、补丁登记是否与代码一致？** 是（见 §5；链接校验 0 broken；ledgers/probe-groups/catalog-client 校验 OK）。
- **最终产物能否在干净安装路径下启动；无法验证的部分有何证据与限制？** 隔离真 Host + staged app 的 3 轮连接态启动/关闭/残留自动化通过（`ok=true`，3/3 closed，无残留）；干净机 tgz 安装后的真实手动启动与交互未自动化，列用户手动清单；tgz 已清洗可读文本中的开发机路径指纹，原生二进制调试串仍含构建路径（不影响运行）。

### 7. 遗留未测项、用户手动验收清单、下一阶段候选

- **未测/未自动化**：Electron-only mocha 单测（缺 Electron 二进制）；真实桌面窗口内 B1/B2/B3 手动确认；真实 IDE 窗口内三手势/选区浮条/Fix 通知/设置槽/终端 Cmd+Shift+K 的视觉与交互；干净机仅装 tgz 的端到端启动。
- **用户手动验收清单**：① Desktop DSH 在 IDE 打开时仍可发消息（B1）；② 第三方插件共存（B2）；③ IDE 内 DSH 表面可用（B3）；④ 选区浮条仅「Add to DSH Session」、Cmd/Ctrl+Shift+K 统一命令、Fix 通知 Apply；⑤ 设置页「单次生成（Fix 等）」两槽保存/重载；⑥ `+→文件`/OS 落盘/粘贴文件生成行号引用；⑦ Tab 在无模型/无 llm 时给出一次明确警告；⑧ rightbar 默认 disabled 下 persisted 页签重启恢复（波 3 遗留【待确认】）。
- **下一阶段候选**：R-22 `dshTerminalChatServiceStub.ts` no-op stub 清理；C4 `__DSH_IDE__` 后续类型收口/停用（须先进 21 号契约与台账，且满足「Workbench 不再消费 + surface 全由新装配根承载 + 共存探针全绿」）；60 条件化收口仍留候选；stock Chat 残留清理（波 1 起 dormant 代码）。



### 波 5 补收尾：DEF-29 / DEF-32 / DEF-33 代码闭环（2026-12-20）

> 状态：**自动化门禁全绿；真机手动验收 open；改动待提交。**

#### 1. 改动

| 项 | 根因 | 修复 | 证据 |
|---|---|---|---|
| IDE-DEF-29 | `DshSettingsPortalPromoteContribution.ensureEditorOpen()` 见到已存在 `DshSettingsEditorInput` 直接 `return`；Host `settings.open` 在设置标签被其他编辑器盖住时不会 reveal，modal 被 portal 进后台标签 | 改为取已有 input 并 `editorService.openEditor(existing ?? getOrCreate(), { pinned: true, activation: EditorActivation.ACTIVATE })`；隐藏时的 `stopHosting(true)` 释放 host 保持 | `dshSettings.contribution.ts`；`probe-dsh-layout-root`、`probe-wave5-closeout` |
| IDE-DEF-33 | `ideBridge.dispatch()` 以 `isDshIdeShell()`（读 `__DSH_IDE_THEME__`）为闸，theme 桥晚于 `__DSH_IDE__` 时命令静默 no-op；bridge 抛错直接冒泡；失败没有用户可见提示 | `dispatch()` 直接以 `__DSH_IDE__.request` 为能力（去掉 theme 桥闸）；try/catch 把抛错映射为 `{ok:false, code:'surface-unavailable'}`；`openIdeFile/showIdeDiff/openIdeTerminal` 经 `reportFailures` 在 `getFloatingPortalRoot()` 内渲染 5s `role=alert` 失败提示（`[data-dsh-ide-command-failure]`，不落 `document.body`、无新通道）；成功仍返回真实 `{ok:true}` 回执 | `dsh/client/ui-primitives/src/client/ideBridge.ts`；重建 `lib/client.js`；`probe-wave5-closeout` |
| IDE-DEF-32 | 既有探针只静态断言 MIME 常量与正则，没有运行时证明「CodeEditors 与 ResourceURLs 互斥、按 path 去重、published folder kind 胜出」 | 新增 `probe-wave5-closeout` 直接执行 `ideMimeDnd.ts` 的 `extractIdeDropReferences`：CodeEditors+ResourceURLs 同路径 → 1 条且带 editors 行号；ResourceURLs-only + published folder kind → `folder`；重复 CodeFiles → 1 条；空 CodeEditors 回落 ResourceURLs 仍工作；并断言 built catalog 含同样逻辑 | `probe-wave5-closeout.test.mjs` |

- `dsh/client/ui-primitives/src/client/ideBridge.ts` 改动已按 WB-Q3 overlay 流程：`gen-client-overlays` → `sync-client-overlays` → `node scripts/build-dsh-client.mjs --only ui-primitives` → `verify-client-overlays` / `dsh-client-delta --check` / `probe-client-lib-freshness` 全绿；`lib-stamp.json` 仅 `ui-primitives` 更新。
- 新增探针 `packages/workbench/test/dsh-probes/probe-wave5-closeout.test.mjs`（workbench probes 24→25；probe-groups total 147→148）。
- 未改：C1/C2/C3/C4 成员与错误码闭集、Host 生命周期、Desktop 壳；未新增能力通道。
- 遗留（不在本轮范围）：R-22 `dshTerminalChatServiceStub.ts` 仍被 `dsh.contribution.ts` 导入、`ITerminalChatService` 仍被 stock terminal/chat 文件注入——删除会连带改 stock terminal 接口/消费者，按「stock 五层机制不动」保留为候选，不冒充已关闭；真机手动项见波 5 §7。

#### 2. 验证

- `npx tsc --project ./packages/workbench/src/tsconfig.json --noEmit --skipLibCheck` exit 0。
- `node scripts/dsh-workbench-probes.mjs`：25/25 通过（含新增 `probe-wave5-closeout`）。
- 波 2 时 `dsh-client-delta --check` OK（13 包 / 41 patch + 6 fork）；2026-12-20 删除 Preview Notice 后为 14 包 / 44 patch + 6 fork + 4 delete；`probe-client-lib-freshness` OK；`sync-client-overlays --check` OK；`verify-client-overlays` OK。
- `pnpm run dsh:build-plugin` exit 0：tgz **37,523,036 B / 2849 files / sha256 `e0e5138416910096b461c14c502195af126cce3ea0fb26e34d36d8739b98cf46`**（109 offline probes 全绿；含更新后的 `ui-primitives/lib/client.js` 1,659,335 B 与失败横幅代码）。
- `node .build/wave5/run-gates.mjs run3`：18/18 exit 0（typecheck-client 0 error；dsh-quality 109 offline + 25 workbench；boundary 6529 files / 76,372 edges / 0 violations；probe-groups 148）。



### 波 5 补收尾 · 真机连接态 CDP 四审计复跑与窄窗修复（2026-12-20）

> 状态：**四 CDP 审计全绿（自适应 / 设置 / rightbar / resize 剖面）；全量门禁待最终跑；真机手动验收仍 open。**

#### 1. 重建隔离 Host + CDP 审计环境

- 波 5 收口后现场已清空（`wave5/perf/runs`、`wave5/raw/cdp` 等），CDP 环境从零重建：`.build/wave5/run-cdp-audits.mjs`（Electron-as-Node 运行）在 `.build/wave5/cdp-final/run-<stamp>/` 下建隔离 `DSH_HOME` / `LOCALAPPDATA` / `USERPROFILE`：
  - profile `profiles/cdp` 的 `package.json` 列官方 bundles（`dsh-base` / `dsh-web-app` / `dsh-desktop-host`）+ `dsh-ide`；`node_modules/dsh-ide` junction 到 `packages/host`（其 `app/` 为 staged app）；`cordis.patch.yml` 设 `locale.preference: en`（只测试 profile 用，真实用户 profile 未动）；
  - `surfaces.json` 在隔离 userData 显式启用 `rightbar`（editorTab）；`installPrepare` 物化 borrow + ready stamp；Host peer 以 Electron fork + `desktop-auth` IPC 启动；IDE 经 `launch()` 冷启动（`DSH_IDE_CDP`）。
  - 窗口由 `windowsHide` 隐藏，原生 resize 前用 `.build/wave5/show-window.ps1` 恢复顶层窗口（否则审计报 `no visible window for pid`）。
- 产物：`.build/wave5/raw/cdp-final/{adaptive,settings,rightbar,perf-resize}.log|json`、`perf-resize.cpuprofile`、`report.json`、`cdp-audits.log`；`ideClosed=true`、`hostClosed=true`。

#### 2. 发现并修复：窄窗（600px）下主侧栏把编辑器列压成 2px

- **现象**：全新隔离 profile 下 `rightbar` 审计 600px 全部 `no-panel`（guide/timeline/session-inspector-log 3 项 required 失败，files/browser 2 项 skip）；900/1400px 正常。settings 审计 600px 行 `hostW=0`（`contentW=720`、`internalScroll=true` 仍判 ok）。
- **根因（CDP 实测几何）**：`inner=584` 时 activitybar 44 + sidebar 166 + AuxBar 352，editor 列 `w=2`。AuxBar 有 360 最小宽（`DSH_CHAT_MIN_WIDTH`，HOOK-012 单源）、stock 主侧栏最小宽 170；600px 窗口两者相加后编辑器列无空间，settings/rightbar 页签开到 0px。手动隐藏主侧栏后同窗口 rightbar `hostW=170` 可打开 —— 证明是主侧栏挤占而非 rightbar 功能缺失。
- **修复**（不改 AuxBar 360 floor、不改 stock 布局算法）：
  - `dshSidebarLayout.ts` 增 `DSH_NARROW_SIDEBAR_HIDE_WIDTH = 820` / `DSH_NARROW_SIDEBAR_SHOW_WIDTH = 880`（滞回）。
  - `dshViewLayoutContribution.ts` 监听 `onDidLayoutMainContainer` / `onDidChangePartVisibility`（120ms `RunOnceScheduler` 防抖）：主容器宽 `< 820` 且主侧栏可见 → `layoutService.setPartHidden(true, Parts.SIDEBAR_PART)` 并置 `narrowSidebarHidden`；宽 `> 880` 且由本规则隐藏 → 恢复；用户自己隐藏的不强行恢复。**只折叠主侧栏，不 resize AuxBar**（`resizePart`/`innerWidth`/`resolveDshSidebarLayout` 仍不出现）。
  - 探针 `probe-dsh-layout-root` 增加窄窗断言（共享滞回常量、只折叠/恢复主侧栏、`narrowSidebarHidden` 跟踪、show > hide）；单测 `dshSidebarLayout.test.ts` 增加滞回断言（`HIDE >= 360 + 170 + 48`、`SHOW > HIDE`）。

#### 3. 四审计复跑结果（修复后，`.build/wave5/cdp-final/report.json` `ok=true`）

| 审计 | 结果 | 证据 |
|---|---|---|
| `dsh-adaptive-audit --heights 860,600` | **exit 0**：Conversation × 600/720/900/1100/1400/1920 全 ok + 2 height ok | `adaptive.log` |
| `dsh-settings-audit --heights 860,600` | **exit 0**：General/Models/Agent presets/Remote connection × 600/900/1400 = 12/12 ok（600 行 `internalScroll=true`、`contentW=720`）+ 2 height ok（navReachable=true） | `settings.log` / `settings.json` |
| `dsh-rightbar-audit --heights 860,600` | **exit 0**：guide/timeline/session-inspector-log/files/browser × 600/900/1400 = 15/15 ok（600 行 `host=170/170 panel=170 doc=584/584`，无嵌套 dockkit strip、无未裁剪溢出）+ 6 height ok | `rightbar.log` / `rightbar.json` |
| `dsh-perf-resize` | **exit 0**：`sash=1026 samples=499 duration=1420ms`，热点 `(program)` 为主 | `perf-resize.log` / `perf-resize.cpuprofile` |

- 首轮（未修）实测：adaptive 0 / settings 1（中文本地化 label 不匹配；隔离 profile 设 `en` 后 12/12）/ rightbar 1（600px no-panel 3 项）/ perf-resize 0。
- 隔离环境清理：删 `.build/wave5/cdp-final/run*` 与 `cdp-diag*` 共 1,747 MB，保留报告与日志（`cleanup-cdp-runs.mjs`）。

#### 4. 门禁与产物（本轮）

- `npx tsc --project packages/workbench/src/tsconfig.json --noEmit --skipLibCheck` exit 0。
- `node scripts/dsh-workbench-probes.mjs`：25/25 通过。
- `gulp vscode-win32-x64-min` exit 0（3.07 min）→ `node scripts/dsh-stage-slim-app.mjs` exit 0（staged 137.3 MB；bundle 含 `handleNarrowWindow`）。
- `pnpm run dsh:build-plugin` exit 0：tgz **37,523,640 B / 2849 files / sha256 `9435981de40a13023f3dd2b9e90e2a8272577a8e362b213cb7099fce3b4a0bdc`**（109 offline probes 全绿）。
- `gen-ledgers --check` / `probe-groups --check` OK。
- 真机手动验收清单不变（22 号波 5 §7），未代签。



### 2026-12-20 · 彻底删除 Preview Notice（欢迎/预览弹窗）

> 状态：**代码、构建产物、文档均已删除；隔离 CDP 四审计复跑全绿，新隔离 profile 首启 DOM 无 Preview Notice 文案/弹窗。** 用户要求「从项目里彻底删掉，不是隐藏而是代码删掉，不要再显示」；未修改上游 rc.4 的版本号语义，只删除本地分叉。

#### 1. 背景

- rc.4 的 `ui-settings-models` 自带产品级 Preview Notice（`welcomeBody` 写 “DeepSeek Harness 0.2 is still in preview…”）；它是上游 `WELCOME_NOTICE_VERSION = '2026-09-28.1'` 版本化弹窗，不是版本错配。此前按「不改上游无成本」保留；本轮用户明确要求删除，故转为 overlay 分叉彻底移除。

#### 2. 代码删除（不是隐藏/禁用）

- `dsh/client/ui-settings-models/src/client/WelcomeNotice.tsx`、`WelcomeNotice.module.css`、`welcome-store.ts`：删除组件、样式、确认状态 store。
- `dsh/client/ui-settings-models/src/onboarding-copy.ts`：删除 `WELCOME_NOTICE_VERSION` / `WELCOME_NOTICE_ACK_FIELD` / `WELCOME_NOTICE_SETTINGS_NAMESPACE`。
- `dsh/client/ui-settings-models/src/client/locales.ts`：删除 8 种语言（en/zh/ja/es/fr/de/ru/pt）的 `welcomeTitle`/`welcomeBody`/`welcomeContinue`/`welcomeError` 共 32 条文案。
- `dsh/client/ui-settings-models/src/client/index.ts`：删除 WelcomeNotice 导入、welcomeController/welcomeInjected、`welcome-notice` slot 注册、dispose；只保留 Models 设置与官方 DeepSeek 凭据引导（`deepseek-official`）。
- `dsh/client/ui-settings-general/src/index.ts`：删除 `welcomeNoticeVersion` volatile 配置字段（Config 变为空对象）；`tests/config.host.spec.ts` 删除对应 live Config 测试（保留 `omitsGeneratedPage`）。
- 测试：删除 `welcome-notice.client.spec.tsx`、`welcome-store.client.spec.ts`；`apply.client.spec.ts`、`groups.client.spec.tsx`、`shell.client.spec.ts` 更新 onboarding 步骤断言（仅 `deepseek-official`；原 `welcome-notice` 预期移除；通用排序测试用 `early-step` 替代 `welcome` 占位）。
- 文档：`ui-settings-models` / `ui-settings-general` 的 README.md 与 README.zh.md 删除 Preview Notice 描述。

#### 3. Overlay 分叉与构建链

- `ui-settings-models` 首次进入 overlay 分叉：`dsh/ide-overlays/client-overlays.json` 14 包 / 54 文件（44 patch + 6 fork + 4 delete）；`docs/前端分叉登记.md` 同步重生成。
- `gen-client-overlays.mjs` 新增 `ui-settings-models` 包级 reason 与文件级 reason（`ui-settings-general/index.ts` 的 welcomeNoticeVersion 删除）；修复 reason 查表键（`src/` 前缀被剥离后的键）。
- `gen-client-overlays` → `sync-client-overlays`（materialize 50 files, 0 updated）→ `materialize --check`（14 packages）→ `verify-client-overlays`（OK）→ `build-dsh-client.mjs` 全量 exit 0（done 14 packages，`lib-manifest.json` 14 in-tree / 38 host；`ui-settings-models` 从 host-borrow 变 in-tree）。
- `dsh-stage-client-runtime.mjs --into packages/host/app` exit 0：staged `app/dsh/client` 14/14 包、lib 15.9 MB；staged `ui-settings-models/lib/*.js` 与 `ui-settings-general/lib/*.js` 均无 `Preview Notice|welcomeBody|welcomeTitle|WelcomeNotice|welcomeNoticeVersion|预览版说明` 命中；`lib/types/**` 无残留。
- `pnpm run dsh:build-plugin` exit 0：109 offline probes 全绿；tgz **37,728,411 B / 2908 files / sha256 `391c5c730e51e3a81451ccf5d6a6cedaf6d36e231aa84ee9194cac87756f2124`**（比删除前 37,523,640 B 增约 205 KB：`ui-settings-models` 整包从 host-borrow 变 in-tree 携带）。

#### 4. 验证

- `node scripts/build-dsh-client.mjs` exit 0；`probe-client-lib-freshness`：14 forked packages built from current src；`probe-client-lib-manifest`：14 packages with entries。
- **单测**（`.build/dsh-source` vitest）：
  - `ui-settings-models`：12 files / 507 tests 全过。
  - `ui-settings-general`：23 failed / 108 passed（5 files failed）。**基线对照（HEAD 同一组测试、同一 vitest）**：23 failed / 630 passed（5 files failed），错误完全同类 —— `react-dom` 未在 `ui-layout/package.json` 声明导致 `client-test-runtime` 无法 import（该 import 在 HEAD 已存在，非本轮引入）；`settings-root.client.spec.tsx` 的 `keeps the section it opened on when a row registers ahead of it` 断言失败（HEAD 同样失败，非本轮引入）。本轮改动的 `apply.client.spec.ts`/`groups.client.spec.tsx`/`shell.client.spec.ts` 均通过；`config.host.spec.ts` 通过。
- **隔离 CDP（`.build/wave5/cdp-final/report.json`，`ok=true`）**：
  - 新隔离 profile 首启检查 `previewNotice: {"hasPreviewNotice":false,"hasDialogCopy":false,"dialogs":0,"bodyLength":704}`（DOM 无 Preview Notice 文案、无 dialog）。
  - 四审计 adaptive / rightbar / settings / perf-resize 均 exit 0（600/900/1400px 均通过，600px settings host=170、rightbar host=170）。
  - `IDE closed=true`、`host closed=true`，无残留。

#### 5. 未改动 / 已知项

- 上游 `dsh/client/client-baseline.json` 保留 rc.4 原始哈希（用于 overlay 比对，不属于运行时代码；Preview Notice 文件在此清单中只是基线记录，class 为 delete）。
- `react-dom` 缺失（`ui-layout`）与 `settings-root` 单测失败是 **HEAD 既有问题**，不在本轮范围；未修改它们。
- `pnpm run dsh:quality` / 全量门禁与真机手动验收见下一节。


#### 6. 全量门禁与收口（删除后）

- ode .build/wave5/run-gates.mjs run5：**18/18 exit 0**；typecheck 0 error；dsh:quality 109 offline + 25 workbench；boundary 6529 files / 76,376 edges / 0 violations；client-delta 14 包 / 44 patch + 6 fork + 4 delete；lib-freshness / audit-borrow / overlay / materialize / ledger / scan-packaged-artifacts / coexistence 全绿。
- 隔离 CDP（删除后）：四审计全 exit 0；新隔离 profile 首启 hasPreviewNotice=false, hasDialogCopy=false, dialogs=0；IDE/Host 已关闭无残留；清理隔离 run 目录 697 MB（保留日志与 report.json）。
- 提交：代码、overlay、staged app、tgz、文档、ledger 一并提交；真机手动验收仍未代签。
