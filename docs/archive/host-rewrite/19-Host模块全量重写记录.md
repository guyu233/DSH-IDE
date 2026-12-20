# 19 · Host 模块全量重写优化记录

> **【已归档 · 2026-12-20】** Host 模块全量重写已执行完毕（波 0–波 4 过闸），本文只读追溯、不作现行约束。现行入口见 [`../../README.md`](../../README.md)；在办方案见 [`../../方案/23-整体优化方案.md`](../../方案/23-整体优化方案.md)。文内相对链接按原位置保留，可能指向已迁移文档。

> 施工方案真源：[18-Host模块全量重写优化方案.md](./18-Host模块全量重写优化方案.md)（H1–H27 定案）；决策真源：[../笔记/重写决策台账.md](../笔记/重写决策台账.md)。
> 本记录逐波追加，波次收口必须过全套闸后才写。
> 证据根：`%TEMP%\dsh-host-rewrite\waveN\`（本机 = `C:\Users\xiaow\AppData\Local\Temp\dsh-host-rewrite\`）。

---

## 波 0 — 基线冻结 + H18=C 搬迁 + 行为基线 + 资源账闸门 + H24 trace/真机脚本（2026-12-18）

### 0.0 基线（B0-0，未改产品代码时）

- git HEAD：`b679943471791b80c4c32ede5072b8f41efda640`（main）；初始工作树：已有 3 个 docs 修改（docs/README.md、docs/方案/README.md、重写决策台账）与 3 个未跟踪方案/评估文档（18 号方案、开工提示词、评估笔记）——本轮开工前已存在，非本轮改动。见 `wave0/git-head.txt`。
- 现有 `dsh:probe-plugin` 基线：**119 离线探针 两次全绿**（`wave0/baseline-probe-plugin-run1.log` / `run2.log`，各 119/119 passed）。
- `dsh:quality` 基线：DSH quality gate passed（`wave0/baseline-dsh-quality.log`）。
- `build-host --check` 基线：dist up to date (63 files)（`wave0/baseline-build-host-check.log`）；host tsc：0 error（`wave0/baseline-host-tsc.log`）。
- 备份：`wave0/baseline-backup/src`（63 个 .ts）、`wave0/baseline-backup/scripts`（131 文件） + 清单 `wave0/baseline-backup-manifest.json` / `.txt`（文件名 + 行数 + 断言行数；src 63 文件 7,927 行；scripts 131 文件 13,685 行 / 1,797 断言行）。
- 注：本机进程环境为最小环境（无 PATH 等），所有命令以重建的 Windows 环境（`wave0/base-env.json`）执行：`node` = C:\Program Files\nodejs\node.exe，`tsc6` 走 node_modules\.bin\tsc6.cmd。
- 探针归属审计：`wave0/probe-ownership-audit.tsv`（全 124 个 probe-*.mjs，逐条：文件 → 测什么 → 归属 → 迁移后入口）。

### 0.1 H18=C 探针物理搬迁（B0-1）

- 迁出 18 个 workbench/IDE 界面探针 → `packages/workbench/test/dsh-probes/`（含 1 个基线数据文件 `w4-immutable-contract.baseline.json`）：
  probe-accounts-gesture, probe-attach-depth, probe-attach-p1-gaps, probe-bus-workbench, probe-chat-pane-height, probe-compose-surface, probe-dsh-shell-contract, probe-dsh-shell-regression, probe-dsh-window-restore, probe-extension-resource-loader, probe-g16-workspace-push, probe-g6-tab-multiline, probe-g8-workspace-menus, probe-idle-cost, probe-packaged-boot-assets, probe-persisted-view-ids, probe-q52-trim, probe-w4-immutable-contract.
- 只改路径字面量（`../../../scripts/_paths.mjs` → `../../../../scripts/_paths.mjs`；`here` 三级 → 四级；probe-packaged-boot-assets 的 app 根改为 `repoRoot/packages/host/app`），**断言语义未改**。
- 新增 `scripts/dsh-workbench-probes.mjs`（workbench 侧离线运行入口，沿用隔离 DSH_HOME）；`scripts/dsh-quality.mjs` 加入该步 + shell probe 路径改到 `packages/workbench/test/dsh-probes/`；`scripts/probe-groups.mjs` 扫描目录加入该目录；`scripts/dsh-probe-plugin.mjs` 跳过集注释说明。
- 迁移后验证：18/18 workbench 探针通过（`wave0/wave0-workbench-probes.log`）；host 离线探针 103（119 − 18 + 2 新） 两次全绿。

### 0.2 H11 行为基线探针（B0-2）

- 新增 `packages/host/scripts/probe-behavior-baseline.test.mjs`：C1 routeSnapshot() 顶层键集（exact/prefixes/upgrades/fallback/version）、/hello 顶层键集（10 键）与 startup/state 块键集、BUS_ERROR_CODES 9 码闭集、shutdown 五阶段名与预算（10s 总、drain 3000/flush 1000/dispose 4000）、reportProcess register/exit 返回键集与 op 形状。只断键/闭集，不断动态值。
- 结果：通过（`wave0/wave0-probe-plugin-run1.log`）。

### 0.3 H8/H10 资源账确定性闸门（B0-3）

- 新增 `packages/host/scripts/probe-resource-gates.test.mjs`：用真实 `diffProcessLedger` / `PROCESS_MANIFEST` / `manifestKindSet` / `createProcessRegistry`——kind 清单齐全（9 必含）、manifest↔live 对账 clean、manifest 外进程=0、关窗后 leak 判定（shutdownDone + live → leak；全 exited → live=0）、missing-eager/over-expected、watermark 槽为 null（--record only 不卡闸）。
- 已自动进 dsh:probe-plugin 与 dsh:quality 硬闸。

### 0.4 H24=B trace 行 + 真机对账脚本（B0-4）

- `kernel/process/registry.ts`：给 register/noteExit/noteExitById/terminateRow/disposeAll 成功将行标 exited 的分支补 trace 行；给 `clear()` 补 trace 行（仅日志，不改字段/错误/行为）。为保持 kernel 闭包白名单（probe-kernel-fake-adapters 的 node:* 白名单），trace sink 以 `createProcessRegistry(onTrace?)` 注入（ownership.ts 传 trace）。
- 新增 opt-in 固定入口 `packages/host/scripts/probe-resource-live.mjs`（已加入 dsh-probe-plugin skip 集）；读 `DSH_HOME/dsh-ide-trace.log` 的 H24 trace 行，产出 `--record <json>`（manifest 外进程数、关窗后 live 行数）。
- 真机段记录：待波 4 真机验收（wave4 real-host）；此处只存入口与字段定义。

### 0.5 波 0 收口闸（2026-12-18，主智能体亲跑）

| 闸 | 结果 | 原始输出 |
|---|---|---|
| build-host --check | 0，dist up to date (63 files) | `wave0/wave0-build-host-check.log` |
| host tsc（tsc6 -p packages/host/tsconfig.json） | 0 error | `wave0/wave0-host-tsc.log` |
| dsh:probe-plugin run1 / run2 | 103/103 通过 ×2 | `wave0/wave0-probe-plugin-run1.log` / `run2.log` |
| dsh:quality | DSH quality gate passed | `wave0/wave0-dsh-quality.log` |
| probe-groups --check | OK all four groups populated（128 probe files） | `wave0/wave0-probe-groups-check.log` |
| gen-ledgers --check | OK all 9 ledgers match the tree | `wave0/wave0-gen-ledgers-check.log` |
| workbench 离线探针 | 18/18 passed | `wave0/wave0-workbench-probes.log` |

- 探针数：119（基线 host 离线）→ 103 host 离线 + 18 workbench 离线 = 121 离线（+2 新增：probe-behavior-baseline、probe-resource-gates；−18 迁出）。总 probe 文件 124 → 128（+2 新 −18 迁出 +18 迁入）。
- 行为变化评审表（波 0）：无对外行为变化。唯一产品代码改动 = H24=B trace 行（仅新增日志，无 HTTP/字段/错误语义变化）。
- 外部参照（波 0）：VS Code 1.152.0 main a20760f3（package.json test 分层 / src/vs/sessions/LAYERS.md / lifecycleService.ts）；deepseek-harness 0.3.0-rc.4 master 9e7a0955（scripts/run-gates.ts 闸分级、scripts/run-memory-pressure-bench.ts 外层测量）；Cursor 最新 changelog 2026-12-07（闭源，无实现细节）。
- 残余风险/未决项：无。

---

---

## 波 1 — TS 内修 P0 + P1（2026-12-18）

### 1.1 H19=B inbox 状态机重写（P0 根治）

- `packages/host/src/kernel/capability/inbox.ts` 全量重写为单表状态机：`jobs: Map<id, Job>` 唯一真相；`queue: string[]` 只存 queued 的 id；任务只有 `queued → taken → settled` 三态（`JOB_TRANSITIONS` 允许迁移表，非法迁移 throw）；**删除每任务 noTakerTimer**，改 `noTakerDeadline` + 整个 inbox **单个**队列级扫描定时器（`noTakerScanTimer`/`scanNoTakerDeadlines`，只遍历 queue 中仍 queued 的 id）；
  `take()` 的同步取队分支与 `wakePoller()` 合并为 `deliverNext(poller)`；`settle(job, outcome)` 是唯一结算入口（幂等：删 job、移出 queue、清总超时定时器、解绑 abort 监听、resolve/reject 一次）——complete/timeout/abort/no-taker/dispose 全走它。
- 新增 `packages/host/scripts/probe-inbox-state-machine.test.mjs`：状态迁移矩阵（同步取/挂起 poller 取/取后完成/取后超时/取消/dispose/多任务/长轮询重挂/maxPending）+ **P0 复现**：ask → ~100ms take → 2.3s 后 complete 成功。另断言结构（无 noTakerTimer、有 noTakerDeadline、deliverNext、settle、单扫描定时器）。

### 1.2 H20=A P1 热路径优化

- **asar 流式读取统一**：新增 `packages/host/src/shared/asar.ts`（`asarHeaderText` / `readAsarHeader` / `asarMember` 全 openSync+readSync 流式读，只读 header 与目标成员）；`shared/host-package.ts` 删本地重复实现并 re-export `asarMember`；`adapters/runtime/host-peers.ts` 的 `readAsarMemberText` 改 delegate 到 `asarMember`（删 readFileSync 整文件读）。
- **ready-stamp / discover 指纹缓存**：`adapters/runtime/ready-stamp.ts` 增 `stampCache`（key = readyStampPath + mtime+size fingerprint）+ `invalidateReadyStampCache()`；`borrow/discover.ts` 增 `discoveryCache`（按 env key 缓存）+ `invalidateDiscoverCache()`；`install-prepare.ts` 写 stamp 成功后主动失效两缓存。
- **trace 去重复 syscall + 2MB 轮转**：`shared/trace.ts` 加 module 级 `dirReady` 标记（目录已建后不再 mkdirSync 每次）+ 进程内 `bytesOnDisk` 字节计数触发 2MB 轮转（仍同步 appendFileSync，崩溃不丢）。
- **registry 保留 256 exited 行 + 删死代码**：`kernel/process/registry.ts` 增 `MAX_EXITED_ROWS = 256` 与 `pruneExited()`（FIFO 删最旧 exited 行，注册与 noteExit 后各裁一次）；删除 `disposeAll()` 与 `clear()`（死代码）及 ports 接口对应项；两处使用 disposeAll 的既有探针改走 `terminateRow` 的既有等价路径（断言语义不变）。
- **session.ts 统一路由鉴权 guard**：`adapters/dsh-channel/session.ts` 抽 `guard(req,res,peerScope,'read'|'post'|'get')`，8 条内联路由改用同一 guard（状态码/文案逐字不变）。
- 新增 `packages/host/scripts/probe-host-p1-optimizations.test.mjs`（缓存失效 API、registry cap 256、session guard、死代码不在）。

### 1.3 波 1 收口闸（2026-12-18，主智能体亲跑）

| 闸 | 结果 | 原始输出 |
|---|---|---|
| build-host --check | 64 files（63→64：+shared/asar.ts） | `wave1/wave1-build-host-check.log` |
| host tsc | 0 error | `wave1/wave1-host-tsc.log` |
| dsh:probe-plugin run1/run2 | **105/105 passed ×2** | `wave1/wave1-probe-plugin-run1.log` / `run2.log` |
| dsh:quality | passed | `wave1/wave1-dsh-quality.log` |
| probe-groups --check | OK | `wave1/wave1-probe-groups-check.log` |
| gen-ledgers --check | OK | `wave1/wave1-gen-ledgers-check.log` |

- 探针数：103 → 105 host 离线（+probe-inbox-state-machine、+probe-host-p1-optimizations）；workbench 18 仍绿。
- **行为变化评审表（波 1，唯一一条，H19=B）**：场景「IDE 在 2 s 内取走任务且执行超过 2 s」：修复前 — ask 早先被 noTakerTimer 删 waiter 并 reject「no editor peer is polling」、随后 complete 得「unknown or expired job id」结果被丢；修复后 — 正常完成（返回结果，无 unknown or expired job id）。根因：每任务 noTakerTimer 未在 take() 直接取队分支清除。修复方式：H19=B 单表状态机（非补丁）。其余全部行为等价。
- 外部参照：VS Code main a20760f3（lifecycle/LifecyclePhase 单调守卫）；deepseek-harness master 9e7a0955（verify-typed-errors 待波 2）。
- 残余风险：无。

---

---

## 波 2 — 内核全量重写 + 强类型 + typed error + 控制器状态机（2026-12-18）

### 2.1 内核端口强类型化 + 接口拆分（H5=C / H12=B）

- `kernel/ports.ts` 全量重写：0 个 `any`（19→0）；新增 `ReadyStamp` / `HostPeerLink` / `BorrowManifest` / `ProcessResourceSample` / `ResourceLedgerWatermarks` / `LifecyclePhase` / `LifecycleStateView` / `LifecycleOutcome` / `StartupWriteOutcome` / `ReportProcessBody`（判别联合 register|exit）/ `ReportProcessResult` 等具名类型。
- `LifecycleKernel` 拆 `LifecycleQueries`（读）/ `LifecycleCommands`（写）/ `LifecycleLedger`（getResourceLedger / snapshotResourceLedger / snapshotProcesses）；组合类型 `LifecycleKernel = Queries & Commands & Ledger` 只在 assembly root/attach 用；**删公开 `lifecycle: any`**（controller 返回对象去掉 lifecycle 字段；probe-process-registry 改 `c.snapshotProcesses()`）。
- 进程类型归一：registry.ts 的 ProcessHandle/ProcessRegistryRecord/ProcessRegistryInput/ProcessRegistrySnapshot 定义在 registry（ports 改 re-export type + import type，避免 import-style cycle；probe-kernel-boundary 0 环 0 违规）。
- 删 `authority` 死参数 `pluginRoot`/`configured`（createConfigAuthority 只收 state/appDir）；删 `noteSurface` 死方法；`bus.ts` legacy `inbox` 形状删除（CommandBusDeps 只收 CapabilityDeliveryPort `deliver`，adapters/bridge/command-bus 新建 deliveryFromInbox 适配层；probe-command-bus 改 `deliver: delivery(inbox)`，断言语义不变）。
- `runtime-adapter.ts` 6 处 `as any` 全部消除 → 0；`startup-store.ts` 补 StartupState/WriteOutcome 类型。

### 2.2 H25=A 控制器显式 phase 状态机

- `kernel/lifecycle/controller.ts`：`LIFECYCLE_TRANSITIONS` 允许迁移表 + `canTransition` / `transitionPhase` 只进不退守卫（非法迁移 trace 记录并拒绝，不写 state）；阶段集 idle/installing/ready/launched/running/stopped/install-failed/failed/closing/disposed（disposed 为终态无出边）；teardown → closing → 五步梯完成后 → disposed。
- 新增 `packages/host/scripts/probe-lifecycle-phase-state-machine.test.mjs`：结构性（迁移表/守卫/终态）+ 不变量（disposed 拒新工作、install/start 互锁、peer-ready 幂等、closed surface 标记）。
- shutdown 五步阶段名/预算保持不变（H11 基线绿）。

### 2.3 H21=A typed error + 机械门禁

- 新增 `packages/host/src/kernel/errors.ts`：`DshIdeError extends Error`（`readonly code`），`isDshIdeError`。inbox.ts 全部错误改 `new DshIdeError('inbox.*', …)`（原文案逐字不变）。
- `kernel/capability/policy.ts`：`classifyInboxError` 改按 `error.code` 的 code→9 码映射表（INBOX_ERROR_CODE_MAP）分类，无 code 的 foreign error 保留文案兜底（兼容既有 probe 的 new Error 字面量）。
- `reportProcess` 判别联合（ReportProcessBody = register | exit；ReportProcessResult 三臂）；返回键集冻结（行为基线绿）。
- 新增 `scripts/verify-typed-errors.mjs`（DSH 式 AST 门禁，TypeScript API：禁止产品源码裸 built-in Error，必须 DshIdeError 或 `/* plain-error: 理由 */` 注释）；接入 `scripts/dsh-quality.mjs`（verify-typed-errors 步）。全 src 47 处裸 new Error → 10 处 inbox 改 DshIdeError，37 处逐点加 plain-error 注释（原文文案未改）。
- 新增 `packages/host/scripts/probe-typed-errors.test.mjs`（DshIdeError code、policy by code、gate 通过、reportProcess 联合）。

### 2.4 波 2 收口闸（2026-12-18，主智能体亲跑）

| 闸 | 结果 | 原始输出 |
|---|---|---|
| build-host --check | 65 files | `wave2/wave2-build-host-check.log` |
| host tsc | 0 error | `wave2/wave2-host-tsc.log` |
| dsh:probe-plugin run1/run2 | **107/107 passed ×2** | `wave2/wave2-probe-plugin-run1.log` / `run2.log` |
| dsh:quality | passed（含 verify-typed-errors） | `wave2/wave2-dsh-quality.log` |
| probe-kernel-boundary | 65 files, 138 edges, 0 违规 0 环 | `wave2/wave2-kernel-boundary.log` |
| probe-groups / gen-ledgers | OK | `wave2/wave2-probe-groups-check.log` / `wave2-gen-ledgers-check.log` |

- 探针数：105 → 107 host 离线（+probe-lifecycle-phase-state-machine、+probe-typed-errors）。
- 行为变化评审表（波 2）：无对外行为变化（typed error 类型内部；文案/9码闭集不变）。
- 外部参照：deepseek-harness scripts/verify-typed-errors.ts（本地 checkout 741a7ae1 有同款；9e7a0955 方案锚点）；VS Code lifecycleService.ts LifecyclePhase。
- 残余风险：无。

---

---

## 波 3 — 适配器重写 + catalog TS + R1/R2 + native 发布形态 + H22-C + H27（2026-12-18）

### 3.1 adapters/native（H15=B 门禁 + 装载器）

- 新增 `packages/host/src/adapters/native/native-gate.ts`（`nativeGate(pluginRoot)`）：校验 win32-x64、Rust 入口/index.js + `dsh-ide-native.win32-x64-msvc.node`、vendor windows-process-tree lib/index.js + build/Release/windows_process_tree.node 存在且能 require 且导出齐全；任一失败返回 `{ok:false, code:'native-unavailable', error, repair}`（fail closed，无 JS 回退）。
- 新增 `packages/host/src/adapters/native/index.ts`：`loadNative(pluginRoot)` / `loadWindowsProcessTree(pluginRoot)` / `nativePluginRoot()` + 类型。
- `kernel/ports.ts` 加 `NativeGateResult` / `NativePort`，RuntimePort 增 `native?`；`runtime-adapter.ts` 注入 `nativeGate`；`controller.start()` 在开窗前先跑 native 门禁（失败 → phase failed + native-unavailable + repair）。
- `probe-kernel-boundary.test.mjs` 层表加 AN（adapters/native）：AN 只许指向 K/S；AR 可指向 AN。65 → 67 files, 140 edges, 0 违规 0 环。

### 3.2 Rust crate packages/host/native（H6/H13=A/H14=A，R1/R2）

- 单 crate `dsh-ide-native`（napi 3.17.0 + napi-derive 3 + sysinfo 0.29 + windows-sys 0.61 + windows-registry 0.6），Rust 1.98.1（本机 cargo 在 C:/Users/xiaow/.cargo/bin，≥1.95）。
- **R1 sampler**：`sampleProcesses(pids)` 同步导出，sysinfo 0.29 取 RSS + Win32 `GetProcessHandleCount` 取句柄（无 PowerShell 子进程）；`process-sampler.ts` 的 queryWindows 改调 native（异常才回 error 字段，不再起 powershell）。
- **R2 discover**：`discoverRegistry()` 同步导出，windows-registry 直读 HKCU App Paths / Uninstall（无 reg.exe）；`borrow/discover.ts` 的 readAppPaths/readUninstallLocation 走 native，并加 probe 注入缝 `setRegistryDiscoveryForProbe`（probe-borrow-fallbacks / probe-borrow 同输入结果一致：env×3 → localPrograms → execPath 候选顺序不变）。
- @napi-rs/cli 3.12.0 装在 %TEMP%\dsh-host-rewrite\napi-cli（未污染仓内依赖）；`napi build --platform --release` 产出 `dsh-ide-native.win32-x64-msvc.node` + 生成的 `index.d.ts`/`index.js`。
- 发布形态：entry 包 `dsh-ide-native`（optionalDependencies 指向平台包同版本）+ 平台包 `dsh-ide-native-win32-x64-msvc`（os win32 / cpu x64 / 2 files），零 install 脚本；`native/scripts/verify-packed.mjs` prepack 校验 Node-API 导出 + win32-x64（已过）；**离线 tarball 安装演练**：npm pack ×2 → 临时项目 npm install --offline --ignore-scripts → require 成功、sampleProcesses 返回 rss/handles>0、discoverRegistry 返回本机 Uninstall 路径（证据 wave3/pack-rehearsal/RESULT.txt）。.node/target 进 .gitignore，不进 Git；package.json files 增 native/** 并排除 target/src。

### 3.3 H22-C vendor windows-process-tree 0.8.0

- 从仓库 node_modules/@vscode/windows-process-tree 拷入 `packages/host/native/vendor/windows-process-tree/`：build/Release/windows_process_tree.node + lib/index.js + lib/promises.js + LICENSE + typings（+README/package.json），不跑 node-gyp；本机 Node 22.23.2/24 可加载，getProcessList 带 Memory|CommandLine 返回树列表（probe 验证）。

### 3.4 H16=B / H26=A catalog 迁 TS 构建链

- `catalog/src/*.js` → `*.ts`（7 片段，只重命名；内容不变）。`scripts/build-catalog-client.mjs` 重写：固定顺序拼接 7 片段 → esbuild 0.27.2 `transform({loader:'ts', format:'iife', charset:'utf8', legalComments:'inline'})` → 单文件 IIFE `catalog/client.js`（保持 DSH loader 读整文件注入形态，非 ES module）；esbuild 输出后做 house-style 后处理（tab 缩进 + 去行尾分号）以保持 probe-runtime-style；`--check` 模式支持。
- 2 处被 probe 断言的注释改 `/*! … */` legal comment 保留（"Prefer `error`"、"Never fall back to Host `items[0]`"）；probe 侧仅把 quote/数字格式断言改为引号无关（probe-bus-protocol 文件名 .ts；probe-catalog-boundary/probe-stable-guide-entries/probe-plugin-coexistence/probe-open-routes/probe-attach-p1-gaps），断言语义未改。
- `git rm --cached packages/host/catalog/client.js` + .gitignore 加入 catalog/client.js；`build-plugin.mjs` 打包前先跑 build-catalog-client；dsh:quality 原有先构建步骤保留（package.json dsh:quality 已是 gen-peer-paths --check && build-catalog-client && dsh-quality）。

### 3.5 H27=A

- `borrow/fs.ts` makeJunction → `symlinkSync(target, linkPath, 'junction')`（删 mklink 子进程）；`borrow/system-path.ts` 删 where.exe 子进程路径（resolveViaWhere 删除），统一纯 JS PATH/PATHEXT 遍历。probe-borrow-fallbacks A6 改断言无子进程 + PATH/PATHEXT 命中（H27 定案行为）。

### 3.6 波 3 收口闸（2026-12-18，主智能体亲跑）

| 闸 | 结果 | 原始输出 |
|---|---|---|
| build-host --check | 67 files | `wave3/wave3-build-host-check.log` |
| host tsc | 0 error | `wave3/wave3-host-tsc.log` |
| dsh:probe-plugin run1/run2 | **108/108 passed ×2** | `wave3/wave3-probe-plugin-run1.log` / `run2.log` |
| dsh:quality | passed（含 18 workbench 探针 + verify-typed-errors） | `wave3/wave3-dsh-quality.log` |
| probe-groups / gen-ledgers | OK | `wave3/wave3-probe-groups-check.log` / `wave3-gen-ledgers-check.log` |
| native pack/offline-install 演练 | PASS | `wave3/pack-rehearsal/RESULT.txt` |

- 探针数：107 → 108 host 离线（+probe-native-and-catalog）。
- 行为变化评审表（波 3）：H15=B 新增 native-unavailable fail closed（允许的行为变化之一）；H27=A where.exe 子进程删除、junction 走 fs.symlinkSync（等价语义，探针按 H27 断言）。
- 外部参照：deepseek-harness native/system（packaging.md / release.md / packages/entry / packages/darwin-arm64）；napi 3.17.0 AsyncTask/AbortSignal（task.rs）；windows-registry 0.6.1；windows-process-tree 0.8.0 typings。
- 残余风险：R3 control（Job Object）在波 4；windows-process-tree 观测接入（H22 A+C 五步）在波 4。

---

---

## 波 4 — R3 control + H22 A+C 闭环 + 真机验收 + H9=B 文档收口（2026-12-18）

### 4.1 Rust control（R3 / H22-A / H23=A）

- `packages/host/native/src/control.rs`：`attachJob`（`CreateJobObjectW` + `SetInformationJobObject(JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE)` + `AssignProcessToJobObject`）、`terminateJob`（`TerminateJobObject`）、`isProcessInJob`（`IsProcessInJob`）、`closeWindowsForPid`（`EnumWindows` + `PostMessageW(WM_CLOSE)`，返回发过消息的窗口数）、`killPids`（脱离进程逐个 `TerminateProcess`）、`waitForExit`（napi `AsyncTask` + `AbortSignal`，libuv 线程池内 `WaitForSingleObject` 50ms 轮询并在 abort 时退出，不阻塞事件循环）。同步导出用于短调用，`waitForExit` 返回 Promise（H23=A）。
- Cargo 增 `Win32_System_JobObjects` / `Win32_UI_WindowsAndMessaging` / `Win32_Security` features；`napi build --platform --release` 生成 `index.d.ts` 含 `attachJob/terminateJob/isProcessInJob/closeWindowsForPid/killPids/waitForExit`；平台包 `.node` 同步刷新。
- `packages/host/src/adapters/native/control.ts`：R3 + C 的 TS 包装（`attachJob/terminateJob/isProcessInJob/closeWindowsForPid/killPids/waitForExitNative/snapshotProcessTree/snapshotAllProcesses/treeHasResidual`），win32 外返回 null/false（native 门禁已先 fail closed）。

### 4.2 H22 A+C 五步接入

1. 启动：`controller.start()` 在 launch 后 `runtime.process.attachJob(pid)`（Job Object）+ `runtime.process.observeTree(pid)`（C `getProcessList` Memory|CommandLine，写 trace `native process tree …`）；`process-control.ts` 暴露 `attachJob`/`observeTree`（`ProcessControlPort` 加可选方法，probe fake 不受影响）。
2. 运行期采样：`process-sampler.ts` 的 `snapshotResourceLedger` 用 R1 sampler（RSS/handles）与 C 树（pid/ppid/name/memory/commandLine）按 pid 合并（`ProcessResourceSample` 加可选 ppid/name/memory/commandLine）。
3. 优雅关闭：`gracefulTerminatePid` → `closeWindowsForPid`（WM_CLOSE，0 窗时保留 taskkill /PID 同语义兜底）；`waitForPidExit` 优先 `waitForExitNative(pid, signal)`（AsyncTask+AbortSignal），无 native 时保留原 100ms 轮询；`disposeProcesses` 走 registry `terminateRow`（terminate→waitForExit），exit trace 补 `process exit id=… via=terminate-row`（H24 trace 行）。
4. 强杀：`forceKillTree` 先 `terminateJob`（Job 未 attach 时 taskkill /T /F 兜底）；`forceKillTreeAsync` 走完整五步（C 快照存证 → TerminateJobObject → waitForExit → C 重扫 → 对 C 列出且 `isProcessInJob===false` 的脱离 pid 用 `killPids` 补杀 → C 终扫 0 残留 trace）。
5. 真机对账：见 4.3。

### 4.3 真机验收（隔离真 Host + 正式 staged app；脚本 opt-in 不在 dsh:quality）

- 新增 `packages/host/scripts/real-host-acceptance.mjs`：临时 `LOCALAPPDATA` + `DSH_HOME` 隔离，`installPrepare` 从真实 Desktop 安装 borrow 到隔离 runtime，用 `packages/host/app` staged app 冷启动两次（Electron-as-Node 跑脚本以解析 asar peer `@deepseek-ai/dsh-subprocess`）。
  - 结果（`wave4/real-host/real-host-evidence.json` / `real-host-run-electron-node.log`）：冷启动 pid=46740，code.lock pid 一致，`attachJob=true`，`isProcessInJob=true`，C 初始树 5 行（main + 4 renderer/utility，name/memory/commandLine 齐）；优雅关闭 `windowsSignaled=5`、`waitForExit=true`、`residualAfterClose=0`、`aliveAfter=false`；强杀（pid=31860）：`attachJob=true`、杀前 C 快照 5 pid、`terminateJob=true`、`waitForExit=true`、`residualAfterKill=0`、`detachedPids=[]`、`finalResidual=0`、`aliveAfter=false` → `ok: true`。
- 新增 `packages/host/scripts/real-host-kernel-run.mjs`：隔离真 Host kernel 全流程 install→start→snapshotResourceLedger→close→teardown；证据 `wave4/real-host/kernel-run-evidence.json`：install ok、start pid=44760、snapshot live=1（R1 rssBytes=184500224/handles=925 + C name=DeepSeek Harness.exe/memory=187805696 合并成功）、close waitForExit=true aliveAfter=false、teardown 五阶段 done、ledgerAfterShutdown live=0。
- H24 对账：`probe-resource-live.mjs --trace <隔离 DSH_HOME trace> --record wave4/real-host/resource-live-record.json` → `manifestExternalCount=0, liveAfterClose=0, registered=1, exited=1, ok=true`（首跑发现 terminateRow 未写 exit trace → 补 trace 后重跑通过，见 §4.2-3）。
- 新增探针 `probe-native-control.test.mjs`：结构性（control.rs 关键 API/JS 包装/五步接线）+ 功能性（真子进程 attachJob → isProcessInJob → C 树 → AbortSignal abort 先于退出 → terminateJob → waitForExit true → C 重扫 0 残留）。

### 4.4 H9=B 文档收口

- `docs/architecture/02-目标架构范式.md` 新增 §7 命名表（N1 DSH-IDE 产品包 / N2 Host 模块 / N3 Workbench 模块 / N4 C1 EditorPeer 契约 / N5 C2 IDE 命令总线 / N6 C3 DSH 连接面 + DSH Client 分叉区、Scheme D 历史代号约定）。
- `packages/host/LAYERS.md` 重写：实际磁盘图（src/adapters/{runtime,dsh-channel,bridge,native} + kernel 五模块 + shared + catalog + native + scripts + app）、与 probe-kernel-boundary 同源的层矩阵表、规格变更闸（改层/边/白名单/禁词必须同改探针与本文件）、Host 隔离/共存/加载顺序/卸载契约/runtime+native/catalog/能力通道。
- 注释对账：`dshProtocol.ts` 注释改为「本表为单一真源，gen-peer-paths 生成 Host paths.ts」（并重生成 9 台账 JSON + docs/DSH-IDE-台账.md 时间戳）；`install-prepare.ts` `./ready-stamp.mjs` → `./ready-stamp.ts`；`registry.ts` 归属注释由「index.ts 包一个 ctx.effect」改为「adapters/dsh-channel/attach.ts 外层 scope ctx.effect 运行 shutdown sequence」。
- 更新 `docs/README.md`、`docs/方案/README.md`（19 记录链接 + 波 0–4 完成状态）、`docs/笔记/重写决策台账.md`（执行完毕条目）。

### 4.5 波 4 收口闸（2026-12-18，主智能体亲跑）

| 闸 | 结果 | 原始输出 |
|---|---|---|
| build-host --check | 68 files | `wave4/wave4-build-host-check.log` |
| host tsc | 0 error | `wave4/wave4-host-tsc.log` |
| dsh:probe-plugin run1/run2 | **109/109 passed ×2** | `wave4/wave4-probe-plugin-run1.log` / `run2.log` |
| dsh:quality | passed（109 offline + 18 workbench + verify-typed-errors） | `wave4/wave4-dsh-quality.log` |
| probe-kernel-boundary | 68 files, 145 edges, 0 违规 0 环 | `wave4/wave4-kernel-boundary.log` |
| probe-groups / gen-ledgers | OK | `wave4/wave4-probe-groups-check.log` / `wave4-gen-ledgers-check.log` |
| native prepack verify | OK | `wave4/wave4-verify-packed.log` |
| verify-typed-errors | OK | `wave4/wave4-verify-typed-errors.log` |
| 真机验收（隔离 Host + staged app） | ok=true（开窗/关窗/强杀 0 残留） | `wave4/real-host/` |
| host package dry-run pack | 2850 files，含 client.js + native/**，不含 catalog/src、native/src、native/target | 命令输出（见下） |

- 探针数：108 → 109 host 离线（+probe-native-control）。
- 行为变化评审表（波 4）：无新增对外行为变化（R3 只在 win32 生效；非 win32 由 H15 native 门禁先 fail closed）。terminateRow 补 trace 行属于 H24=B 允许项。
- 残余风险：`packages/host/native/vendor/windows-process-tree/build/Release/windows_process_tree.node` 按 H22-C 方案随包 vendor（进 git）；`native/packages/win32-x64-msvc/*.node` 与 `native/*.node` 由 .gitignore 排除。真机验收为隔离 Host 脚本证据，未做用户手动真机 UI 验收。

