# 18 · Host 模块全量重写优化方案（H1–H27 定案）

> **【已归档 · 2026-12-20】** Host 模块全量重写已执行完毕（波 0–波 4 过闸），本文只读追溯、不作现行约束。现行入口见 [`../../README.md`](../../README.md)；Host 现行磁盘分层见 [`../../../packages/host/LAYERS.md`](../../../packages/host/LAYERS.md)；在办方案见 [`../../方案/23-整体优化方案.md`](../../方案/23-整体优化方案.md)。文内相对链接按原位置保留，可能指向已迁移文档。

> 状态：**方案已定稿（2026-12-18）；已按 [`19-Host模块全量重写记录.md`](./19-Host模块全量重写记录.md) 记录完成波 0–波 4 施工并全过闸（基线 commit fe6422ac；用户手动 UI 验收未做）。**
> 决策真源：[`../笔记/重写决策台账.md`](../笔记/重写决策台账.md)（H1–H27，2026-12-18 全部定案）；重写前评估快照（已归档）：[`../archive/notes-history/2026-12-18-Host模块优化空间评估.md`](../archive/notes-history/2026-12-18-Host模块优化空间评估.md)（与本文冲突处以本文与台账为准）。
> 施工提示词（已执行，归档）：[`开工提示词-Host模块全量重写优化.md`](../archive/foundation-phase/开工提示词-Host模块全量重写优化.md)。
> 外部对照基线（**2026-12-18 时点**）：VS Code `1.152.0`（`microsoft/vscode` main `a20760f3eac8efa4dfaa2604dc063f2244a7f7ac`）、deepseek-harness `0.3.0-rc.4`（`deepseek-ai/deepseek-harness` master `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b`）、Cursor 最新 changelog（2026-12-07，闭源，无同类实现可对照）。

---

## 1. 目标与边界

**目标**：对 `packages/host` 做一次行为等价的全量重写优化（H1=A），补齐类型、状态机、错误模型、资源账确定性闸门与 Rust NAPI 加速件；对外契约形状不变，只修一个已确认的 P0 bug 并增加日志行。

**范围（H2=C）**：
- `packages/host/src` 全量（评估时 63 个 `.ts`）；
- 新增 `packages/host/src/adapters/native/`（TS 装载器）与 `packages/host/native/`（Rust crate + vendor 第三方预编译件，H13/H14/H22）；
- `packages/host/catalog/`（H16=B / H26=A：`src/*.js` 迁 TS，产物 `client.js` 不进 Git）；
- `packages/host/scripts/`（探针；H18=C 把测 workbench/IDE 界面的探针物理迁到 workbench 测试侧）。

**明确不在范围**：不改 `packages/workbench/src` 产品源码；不改 W3 冻结的 C1/C2/C3 契约形状；不做微服务/sidecar/独立守护进程；不做云端 agent；不新增遥测；不 git commit（除非用户明确要求）。

**允许的行为变化（单独列《行为变化评审表》）**：
1. **H19=B P0 bug 修复**：IDE 在 2 s 内取走任务且执行超过 2 s 时，从误报「no editor peer is polling」+ 结果被丢，变为正常完成（`unknown or expired job id` 不再出现于该场景）。
2. **H24=B 仅新增 trace 日志行**：进程登记/退出/清空补 trace 行（不改 HTTP/字段/错误语义）。
3. **H15=B 启动前 native 门禁**：缺 native/加载失败/非 win32-x64 时 fail closed 报 `native-unavailable` 并给修复路径（不进入开窗路径；不改 C2 九码闭集）。
4. 其它重写必须保持对外可观察形状一致：HTTP 路由表/状态码/字段/错误码、C1 信封、五步梯预算、`DshEditor` 凭证、进程上报 op 形状。

---

## 2. 目标分层与模块职责

沿用 L1 三层（H3=A）：

```text
packages/host/src
├─ index.ts / config.ts                  # 唯一装配根（组合根）；config 仅管插件 Config
├─ adapters/
│  ├─ runtime/                           # OS 叶子、launch、install、ready-stamp、process-registry/sampler/control、borrow
│  ├─ dsh-channel/                       # EditorPeer HTTP /hello、inbox、process report、editor-ai store、agent tools、auto-context、attach
│  ├─ bridge/                            # command-bus（C2 桥总线适配器）
│  └─ native/                            # 新增：Rust NAPI 加速件 TS 装载器 + native 门禁 + windows-process-tree 适配
├─ kernel/
│  ├─ ports.ts                           # 端口类型唯一真源（强类型，0 any）
│  ├─ lifecycle/                         # controller（H25 状态机）、open-ide、shutdown-sequence
│  ├─ process/                           # registry、manifest、ledger、ownership
│  ├─ config/                            # authority、startup-policy
│  ├─ capability/                        # inbox（H19 状态机）、policy
│  └─ bridge/                            # bus、command-registry
├─ shared/                               # trace、host-safe、host-package、asar 等
└─ catalog/                              # DSH 页面半（TS 源码 + 构建出的单文件 IIFE client.js）
```

**内核边界（H3/H4/H5/H12/H21）**：
- 保留内核五模块：`lifecycle / process / config / capability / bridge`，只重写内部；`probe-kernel-boundary` 继续机械守门，内核依赖白名单不变。
- `LifecycleKernel` 拆成三个接口：`LifecycleQueries`（读）、`LifecycleCommands`（写）、`LifecycleLedger`（资源账 `getResourceLedger` / `snapshotResourceLedger`）；组合接口只在装配根/attach 使用；删公开 `lifecycle: any`。
- 类型强类型化（H5=C）：消 `ports.ts` 19 处 `any` 与装配层 6 处 `as any`；进程类型归一；删 `authority` 死参数（`pluginRoot` / `configured`）与 `noteSurface` 死方法；去 `bus.ts` legacy `inbox` 形状；native 绑定用 napi-rs 生成 `.d.ts`。
- 错误模型（H21=A）：保留对外文案与 9 错误码闭集；新增带 `code` 字段的 typed error 类，`kernel/capability/policy.ts` 按 `code` 分类不再匹配文案；`reportProcess(body)` 改判别联合类型（`register` / `exit` 字段与返回形状冻结）；新增 DSH 式 AST 门禁（禁止产品源码裸 `new Error`，必须 typed error 带 `code` 或写 `/* plain-error: 理由 */`）。依据：[`scripts/verify-typed-errors.ts`](https://raw.githubusercontent.com/deepseek-ai/deepseek-harness/9e7a0955611d0ce6ad198b8b750cbb90ee1d120b/scripts/verify-typed-errors.ts)。

### 2.1 Inbox 状态机（H19=B，根治 P0）

- 唯一真相：`jobs: Map<id, Job>`；每个 job 只有 `queued → taken → settled` 三态；`queue` 只存 queued 的 id，`pollers` 只存等待的取件者。
- **删除每任务的 `noTakerTimer`**：queued job 记 `noTakerDeadline = enqueuedAt + noTakerGraceMs`；整个 inbox 只维护**一个**扫描定时器，到点只遍历 `queue` 中仍为 queued 的任务并 settle 为 no-taker 错误；被取走的任务已不在 `queue`，结构上不可能被误杀。
- 交付路径统一：`take()` 同步取与 `wakePoller()` 合并为 `deliverNext(poller)`（queued→taken 时同步清理 deadline / 重排扫描器）。
- 结束路径统一：`settle(job, outcome)` 是唯一结算入口（幂等）：删除 job、移出 queue、清总超时定时器、解绑 abort 监听、按需 resolve/reject 一次；`complete()` / timeout / abort / no-taker / dispose 全部走它。
- 总超时定时器仍按 job（请求方预算不变：`askTimeoutMs` 默认 30 s，`pollTimeoutMs` 25 s，`noTakerGraceMs` 2 s；不得把未实测值写死成冻结常量）。
- 必补探针矩阵（新增探针，不改既有探针断言语义）：同步取 / 挂起 poller 取 / 取后完成 / 取后超时 / 取消 / dispose / 多任务 / 长轮询重挂 / maxPending；并直接覆盖 P0 场景：ask → ~100ms 后 take → >2s 后 complete 必须成功。

### 2.2 控制器状态机（H25=A）

- 抽出显式 phase 枚举（如 `idle / installing / starting / ready / closing / disposed`，最终命名实现时定并写入探针）与**允许迁移表**；除进入 `disposed` 终态外禁止回退/非法迁移，非法迁移显式拒绝并记录。
- `shutdown` 五阶段仍按现有顺序执行（`refuse → drain → flush → dispose → kill`，总预算 10 s：3 s / 1 s / 4 s），阶段名与预算由 H11 行为基线探针锁定。
- 关键不变量：`disposed` 后拒绝新工作、install/start 互锁、peer-ready 幂等、关窗后拒绝能力调用。参考 VS Code `AbstractLifecycleService` 的 `LifecyclePhase` + 单调守卫 + `when(phase)` 机制（不照搬实现）：`https://github.com/microsoft/vscode/commit/a20760f3eac8efa4dfaa2604dc063f2244a7f7ac`（`src/vs/workbench/services/lifecycle/common/lifecycleService.ts`）。

---

## 3. 性能、资源账与日志（H8/H10/H20/H24）

### 3.1 P1 优化项（H20=A）

| 项目 | 现状锚点 | 目标做法 |
|---|---|---|
| asar 整文件读 | `adapters/runtime/host-peers.ts:124` `readFileSync(app.asar)`，`shared/host-package.ts:204-250` 已有流式读法 | 统一到一份流式 asar 成员读取（如提取 `shared/asar.ts` 或复用 `host-package.ts`），不整读归档 |
| `getState()` 热路径校验 | `kernel/lifecycle/controller.ts:365` 每次 `assertReadyStamp()` + 5 次 `existsSync` + 最坏同步 `discoverDsh()`（`reg query` 4 s / 6 s 超时） | 文件指纹缓存（mtime + size）+ 关键动作（install/start/setState）主动失效；`discoverDsh` 结果按同一失效策略缓存；不再每次 `getState()` 全量校验 |
| trace 同步 IO | `shared/trace.ts:16-26` 每条 `mkdirSync`+`statSync`+`appendFileSync` 3 次 syscall | 保持同步落盘（崩溃不丢日志）；模块级目录已建标记 + 进程内字节计数触发轮转（2 MB → `.1`），去重复 syscall |
| 进程表只增不减 | `kernel/process/registry.ts:75-95` exited 行永不删；`disposeAll()`/`clear()` 无调用者 | 保留最近 256 条 exited 行（FIFO 裁剪）；删 `disposeAll()`/`clear()` 死代码 |
| 路由鉴权样板 | `adapters/dsh-channel/session.ts:171-429` 12 条路由重复鉴权/方法检查 | 抽统一 guard（鉴权 + 方法检查 + 错误响应一致），不改路由表/状态码/字段 |

### 3.2 资源账闸门（H8=A / H10=A / H24=B）

- **离线段（硬闸）**：新增 `packages/host/scripts/probe-resource-gates.test.mjs` 进 `dsh:probe-plugin`（自动随 `dsh:quality` 跑），必须覆盖真实 `diffProcessLedger` / `PROCESS_MANIFEST` / kind 清单 / 关窗后 leak 判定，不只测假数据。确定性指标进硬闸：manifest↔live 对账、manifest 外进程 = 0、关窗泄漏 = 0、kind 清单齐全。RSS / 句柄 / 斜率先只 `--record` 不卡闸；长时/重场景基准放 `scripts/`，不进 `dsh:quality`。依据：VS Code `package.json` 把 `test-node`/`test-browser`/`valid-layers-check` 与 `test-extension`/`smoketest`/`perf:chat-leak` 分开；DSH `scripts/run-gates.ts` 分 `ci-unit`/`ci-static`/`ci-snapshot`/`ci-bench` 与 `ci-windows-blocking` vs `ci-windows-observational`。
- **真机段（opt-in）**：新增固定入口对账脚本（同 `probe-bridge.mjs` 模式，不混进离线 `dsh:quality`），产出并保存对账记录（manifest 外进程数、关窗后 live 行数）。依据：DSH `scripts/run-memory-pressure-bench.ts` 在系统外层（cgroup）测量并输出 JSON，不往产品加测试专用接口。
- **数据源（H24=B，波 0 允许的最小产品改动）**：给进程登记/退出/清空补 trace 行（只加日志，不改契约/字段/错误语义），真机脚本读 trace 完成 `manifest↔live` 对账；只读路由 `GET /dsh-ide/ide/process` 留后续专项，波 0 不实现。
- `GET /dsh-ide/ide/process` 方向仍按既有拍板（只挂 EditorPeer、复用凭证、只出聚合账、不吐 cmdline/env），后续专项实施。

---

## 4. Rust / NAPI 加速件与 Windows 原生模块（H6/H13/H14/H15/H22/H23/H27）

### 4.1 形态与发布

- 单 crate `dsh-ide-native`（napi-rs 3.x），三模块：`sampler` / `discover` / `control` → 1 个 `.node` + 平台包 `dsh-ide-native-win32-x64-msvc`（H13=A）。
- 源码放 `packages/host/native/`；`.node` 不进 Git、不进 asar（H14=A / Q14）。
- 发布形态照 DSH `native/system`：entry + 平台 optional 包同版本、平台包先发、零 install 脚本、prepack 校验 Node-API 导出与 CPU 架构、离线 tarball 安装演练（`release:verify-packed-install` 模式）。Rust ≥ 1.95（`sysinfo` 要求），`@napi-rs/cli` 开工前安装（当前本机无 `cargo` / `rustc`）。
- **只做 win32-x64**：非 win32-x64 平台 fail closed；缺 `.node` / 加载失败**不做 JS 回退**，直接报 `native-unavailable`（H15=B）。落地口径：开窗前先验 native 与 vendor 的 windows-process-tree 两个 `.node` 都存在且能加载；不可用就不开窗并给修复路径；不出现「开到一半无法回收」。
- 依赖基线：`napi` 3.x（3.17.0，2026-12-07）、`napi-derive` 3、`napi-build` 2；`sysinfo` 读 RSS；Win32 `GetProcessHandleCount` 读句柄数；发布与 ABI 见 `https://napi.rs/docs/introduction/getting-started` 与 `https://docs.rs/crate/napi/latest`。

### 4.2 R1–R3 映射与 H22 A+C 协同

| 编号 | 位置 | 实现 |
|---|---|---|
| R1 | `adapters/runtime/process-sampler.ts` → `adapters/native/` | Rust `sampler`：`sysinfo` 读 RSS、Win32 `GetProcessHandleCount` 读句柄；移除 `powershell -NoProfile -Command Get-Process` 子进程（现 10 s 超时）。`ProcessSamplerPort.snapshot()` 返回 Promise（H23=A 长调用用 `AsyncTask`）。 |
| R2 | `adapters/runtime/borrow/discover.ts` | Rust `discover`：Win32 Registry API 直读（`RegOpenKeyExW` / `RegQueryValueExW` 等价能力），替代 `execFileSync('reg', …)` 两处；**候选顺序与匹配规则等价保留**：env（`DSH_DESKTOP_PRIMARY_RUNTIME_DIR` / `DSH_DESKTOP_DSH_DIR` / `DSH_DESKTOP_PNPM_ENTRY`）→ `LOCALAPPDATA/Programs/DeepSeek Harness` → `process.execPath` → App Paths / Uninstall 注册表。 |
| R3 | `adapters/runtime/process-control.ts` | Rust `control`：**Job Object（A）+ `@vscode/windows-process-tree` 观测（C）同时实现、每次启停流程都参与**（见下）。 |

**H22 A+C 组合流程（非主备/兜底）**：
1. **启动**：Rust `CreateJobObject` + `SetInformationJobObject`（`JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`）→ spawn IDE 主进程 → `AssignProcessToJobObject`；C `getProcessTree(idePid, Memory|CommandLine)` 抓初始进程树写入 trace / 资源账。
2. **运行期采样**：C 提供 `pid/ppid/name/memory/commandLine` 的实时进程树（替代现状 PowerShell 采样；VS Code README 称整树 <20 ms）；Rust sampler 提供 RSS / 句柄数数值指标；按 pid 合并。
3. **优雅关闭**：Rust 枚举窗口向主窗口发 `WM_CLOSE`；`waitForExit` 等待退出（`AsyncTask` + `AbortSignal`，H23=A）；C 重扫树确认 0 残留；Job 仍有活动进程时 `TerminateJobObject`。
4. **强杀**：C 先快照进程树存证；Rust `TerminateJobObject`；等待退出；C 重扫 0 残留；若 C 列表中发现 `IsProcessInJob` 为 false 的脱离进程，Rust 按 C 给出的 pid 清单逐个 `TerminateProcess`。
5. **真机对账（H24）**：C 的实时进程树是 manifest↔live、关窗泄漏 = 0 的数据源；每次启停都要走「启动记录 → 杀前快照 → 杀后验收」。
- 监督语义：父 PID 看门狗（Q22）继续保留；Job Object 提供内核级整组回收保证（`JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` 在最后一个句柄关闭时终止组内进程，含嵌套子作业）。参考：`https://learn.microsoft.com/zh-cn/windows/win32/procthread/job-objects`。
- **C 的打包（关键约束）**：npm 0.8.0 包带 `scripts.install = "node-gyp rebuild"`，不能作为普通依赖安装；锁 0.8.0（MIT），只 vendor 所需预编译文件到 `packages/host/native/vendor/windows-process-tree/`：`build/Release/windows_process_tree.node`、`lib/index.js`、`lib/promises.js`、`LICENSE`、`typings/windows-process-tree.d.ts`（已在本机 Node 22.23.2 win32-x64 实测 `.node` 可加载、`getProcessTree(process.pid)` 正常返回）。不跑安装脚本，不改 `package.json` 依赖树；tgz `files` 需覆盖 `native/**` / 平台包资产。API 仅有查询：`getProcessTree` / `getProcessList` / `getAllProcesses` / `getProcessCpuUsage`（`ProcessDataFlag`：`Memory`、`CommandLine`），无 kill 接口：`https://raw.githubusercontent.com/microsoft/vscode-windows-process-tree/main/typings/windows-process-tree.d.ts`、`https://raw.githubusercontent.com/microsoft/vscode-windows-process-tree/main/README.md`。
- **H23=A 同步/异步口径**：短调用（采样快照、discover、发关闭信号/强杀）同步导出；等待类 `waitForExit` 用 napi-rs `AsyncTask`（libuv 线程池）+ `AbortSignal` 返回 Promise，不阻塞 Node 事件循环（`https://napi.rs/docs/concepts/async-task`）。
- **R4（H27=A，不进 Rust）**：`makeJunction` 改 Node 自带 `fs.symlinkSync(target, linkPath, 'junction')`（Windows 专用，目标自动规范化绝对路径，NTFS 仅目录）；`resolveViaWhere` 删除 `where.exe` 子进程，统一走 `system-path.ts` 已有纯 JS PATH/PATHEXT 遍历（`https://nodejs.cn/api/v25/fs.html`）。Rust 只为有实测/结构性收益的热点与慢子进程消除而写，不为重写而重写。

---

## 5. Catalog（H16=B / H26=A）

- `catalog/src/*.js` 7 个片段迁 TS 源码；用仓库已有 esbuild `0.27.2`（root devDependencies）打成**同一个单文件 IIFE `catalog/client.js`**（DSH 插件加载器只读 `exports["./client"]` 整文件注入，不能改 ES module）。
- `client.js` **不入 Git**：`git rm --cached packages/host/catalog/client.js`，加进 `.gitignore`；`dsh:quality` / 打包脚本先构建再校验（`node packages/host/scripts/build-catalog-client.mjs` 按 TS→esbuild 重写）；tgz 里带上构建产物。`catalog/src/**` 已被 `files` 排除；`catalog/**` 继续包含生成后的 `client.js`、locale、docs、README、preview。
- 参考：DSH `.gitignore` 忽略 `lib/`、`/dist/`、`.artifacts/`、`.dsh-build/`，并用 `check:ci:artifacts` 校验生成物（`https://github.com/deepseek-ai/deepseek-harness/commit/9e7a0955611d0ce6ad198b8b750cbb90ee1d120b`）。

---

## 6. 探针归属与 H18=C 物理搬迁（波 0）

- **归属判断**：catalog（DSH 页面半）、editor-ai 控制面路由与存储、agent-tools、auto-context、`app/` 构建产物留 Host；测 workbench/IDE 界面的探针物理搬到 Workbench 测试侧。
- **目标目录**：`packages/workbench/test/dsh-probes/`（新增，独立 node 探针；不混入 VS Code mocha 测试目录）。
- **波 0 执行**：先逐条审计 `packages/host/scripts/` 全部 `probe-*.test.mjs` / `probe-*.mjs`，产出「文件名 → 测什么 → 归属（host / workbench / joint-live）→ 迁移后运行入口」清单并写入记录；只搬 workbench/IDE 侧探针，host 侧探针留在 `packages/host/scripts/`；同步更新：
  - `scripts/dsh-probe-plugin.mjs`（只跑 host 离线探针；跳过集不含被迁走的文件）；
  - `scripts/dsh-quality.mjs`（shell contract/regression 等探针新路径；新增 workbench-side 离线探针运行入口，如 `scripts/dsh-workbench-probes.mjs`，沿用隔离 `DSH_HOME` 规则）；
  - `scripts/probe-groups.mjs`（扫描目录加 `packages/workbench/test/dsh-probes`；四组仍非空）；
  - `gen-ledgers --check`（跑通确认台账不漂移；如新增/迁移影响引用一并更新）；必要时更新 `probe-untracked-source` 的路径/跳过规则。
- 搬迁只改路径/引用，不改任何断言语义；每个被搬探针迁移后必须仍可运行且结果一致。

---

## 7. 五波实施（H7=A）

每波收口统一定义：`dsh:probe-plugin` 全绿（现有 119 离线探针只加不减、既有契约探针断言不变）+ 新增探针过 + `dsh:quality` 通过 + build-host / host tsc /（涉及 workbench 引用时）其它既有闸不退化；证据存 `%TEMP%\dsh-host-rewrite\waveN\`。

### 波 0 — 基线冻结与闸门（H17=A / H18=C / H11 / H8 / H10 / H24=B）

1. **B0-0 基线快照**：不改产品代码；记录 git HEAD + 工作树状态、现有 `dsh:probe-plugin` 探针数（119）与两次全绿输出、`dsh:quality` 基线、build-host / host tsc 基线；备份关键源码/脚本到 `%TEMP%`；记录 `packages/host/scripts/` 全部探针清单。
2. **B0-1 H18=C 探针归属审计 + 物理搬迁**：补全探针审计表、迁到 `packages/workbench/test/dsh-probes/`、改引用，重跑 `dsh:probe-plugin`、`probe-groups --check`、`dsh:quality`。
3. **B0-2 H11 行为基线探针**：新增 `probe-behavior-baseline.test.mjs` 固化对外形状：C1 `routeSnapshot()` 表、`/hello` 顶层键、9 个错误码闭集、shutdown 阶段名与预算、进程上报 op 形状；只断键/闭集不断动态值。
4. **B0-3 H8/H10 资源账确定性闸门**：新增 `probe-resource-gates.test.mjs`（真实 `diffProcessLedger` / `PROCESS_MANIFEST` / kind 清单 / 关窗后 leak 判定），自动进离线探针集与 `dsh:quality` 硬闸；同步 `probe-groups --check`、`gen-ledgers --check`。
5. **B0-4 H24=B 最小 trace 行 + 真机对账脚本**：给进程登记/退出/清空补 trace 行（唯一允许的波 0 产品代码改动，仅日志）；新增固定入口 opt-in 对账脚本（如 `packages/host/scripts/probe-resource-live.mjs`，加入 `dsh-probe-plugin` skip 集，人工/真机验收运行），输出并保存对账记录（manifest 外进程数、关窗后 live 行数）。
6. **波 0 收口**：既有探针 + 新增探针全绿；行为基线探针绿；写 `docs/方案/19-Host模块全量重写记录.md` 的波 0 章节与证据路径。

### 波 1 — TS 内修 P0 + P1（H19=B / H20=A）

- 按 §2.1 重写 `kernel/capability/inbox.ts`（单表状态机 + 队列级扫描，删每任务 `noTakerTimer`，统一 `deliverNext` / `settle`）；新增状态迁移矩阵探针（含 P0 复现场景）；写行为变化评审表（P0 一条）。
- 按 §3.1 落 P1：asar 流式读取统一；ready-stamp/discover 指纹缓存 + 主动失效；trace 去重复 syscall + 轮转；registry 保留最近 256 exited 行并删死代码；`session.ts` 统一 guard。
- 波 1 收口：build-host（ESM 数 == src `.ts` 数）、host tsc 0 error、`dsh:probe-plugin` 全绿、新增探针过、`dsh:quality` 过。

### 波 2 — 内核全量重写 + 强类型 + 错误模型 + 状态机（H4/H5/H12/H21/H25）

- `kernel/ports.ts` 强类型化（0 any；进程类型归一）；`LifecycleKernel` 拆 `LifecycleQueries` / `LifecycleCommands` / `LifecycleLedger`，组合仅装配根/attach 使用；删公共 `lifecycle: any`、`authority` 死参数、`noteSurface`、`bus.ts` legacy shape。
- `kernel/lifecycle/controller.ts` 改显式 phase 状态机（H25=A）+ 允许迁移表 + 单调守卫 + 不变量探针；五步梯阶段名/预算不变（H11 基线通过）。
- H21=A：typed error（带 `code`）+ `policy.ts` 改按 code 分类；`reportProcess` 判别联合；新增 DSH 式 `verify-typed-errors` 机械门禁并接入 `dsh:quality` 或探针集（不改九码闭集、不改对外文案）。
- 波 2 收口：同上 + `probe-kernel-boundary` 0 违规 0 环；新增/既有探针全绿；文档注释同步。

### 波 3 — 适配器重写 + catalog TS + R1/R2 + native 发布形态（H6/H13/H14/H15/H16/H22-C/H23/H26/H27）

- `adapters/runtime/dsh-channel/bridge` 内部重写与清理；新增 `adapters/native/` TS 装载器、native 门禁（校验 Rust `.node` + vendor C `.node`，失败 fail closed `native-unavailable`；开窗前验）。
- Rust crate `packages/host/native/`（napi-rs 3.x）落 `sampler`（R1）+ `discover`（R2）；`waitForExit` 预留 `AsyncTask` 证据；prepack/离线 tarball 安装演练/零 install 脚本/平台包形态；`.node` 不入 Git。
- H22-C：vendor `@vscode/windows-process-tree@0.8.0` 预编译件到 `packages/host/native/vendor/windows-process-tree/`，接入实时进程树/命令行数据源（启动树记录、运行期采样、对账数据源）；不跑 `node-gyp`。
- H16/H26：`catalog/src/*.js` → TS；`build-catalog-client.mjs` 改 esbuild 单文件 IIFE；`client.js` 移出 Git 跟踪 + `.gitignore`；`dsh:quality` 先构建再校验；打包脚本带产物。
- H27=A：`makeJunction` → Node `fs.symlinkSync(...,'junction')`；删 `where.exe` 走纯 JS PATH 遍历。
- 波 3 收口：R1/R2 对拍（同输入结果一致 + 耗时对照）、native 装载/缺失 fail-closed 探针、catalog 构建/打包校验、全量既有探针 + 新增探针绿、`dsh:quality` 过。

### 波 4 — R3 + H22 A 全量闭环 + 文档收口（H7/H9=B/H22-A/B）

- Rust `control`：Job Object（创建/assign/`KILL_ON_JOB_CLOSE`/`TerminateJobObject`）+ `WM_CLOSE` 优雅关闭 + `waitForExit`（AsyncTask+AbortSignal）+ `IsProcessInJob` 脱离进程补杀；与 C 观测接入完整启停流程（§4.2 五步）。
- 真机验收：隔离真 Host + 正式 staged app 验证开窗/关窗/强杀零残留、Job 回收、C 验收、对账记录（在用户可用 Windows 环境手动/脚本跑；不能伪造结果）。
- H9=B 文档收口：N1–N6 命名表进 `docs/architecture/02-目标架构范式.md`；重写 `packages/host/LAYERS.md`（对齐实际目录 + 规格变更闸，机制同源 `probe-kernel-boundary`）；注释对账 `packages/workbench/src/vs/platform/dsh/common/dshProtocol.ts:39`、`adapters/runtime/install-prepare.ts:6`、`kernel/process/registry.ts:13`；更新 `docs/README.md` / `docs/方案/README.md` / `docs/笔记/重写决策台账.md` / `docs/方案/19-Host模块全量重写记录.md`。
- 波 4 收口：全部闸 + 真机记录 + 文档对账通过。

---

## 8. 验收闸与停止条件

**每波必须亲跑的命令（以现有脚本为准，路径按波次更新）**：
- `node packages/host/scripts/build-host.mjs`（ESM 数与 `src` `.ts` 数一致，记录变化）
- host tsc（现仓库命令 `tsc6 -p packages/host/tsconfig.json`，0 error）
- `pnpm run dsh:probe-plugin`（或 `node scripts/dsh-probe-plugin.mjs`）全绿；连续两次一致
- `pnpm run dsh:quality`（含 `gen-peer-paths --check`、`build-catalog-client.mjs`、`gen-ledgers --check`、`probe-groups --check`、`dsh-probe-plugin`、shell contract/regression）
- wave 3/4 加：native prepack 校验 + 离线 tarball 安装演练；wave 4 真机证据。

**既有探针纪律（H1）**：只加不减；不改既有断言语义（只允许必要的路径字面量更新）；任何断言放宽/删除必须停下上报用户；不新增 `process.exit(0)` 绕过 runner。

**停止条件（不绕路、不兜底、停下上报）**：
1. 需改已确认决策（H1–H27 / Q1–Q58 / C1–C3）或契约形状；
2. 需改 workbench 产品源码（除探针物理迁移与 H9=B 指定注释对账）；
3. 需放宽/删除探针断言或跳过闸门；
4. native 缺失/加载失败时要求 JS 回退（H15=B 已禁止，只能 fail closed）；或需 sidecar/新守护进程；
5. 需新增未批准运行时依赖（除 napi-rs/sysinfo/windows crate 与 vendor 的 windows-process-tree 0.8.0 预编译件）或执行第三方 install 脚本；
6. 真机验收无法执行或失败无法定位；Rust 工具链/构建环境不可用且无法按计划准备；
7. 外部对照发现须改变实现路线或文档真源不自洽。

停下时报告：现象、已排查范围、报错原文、`file:line`、证据路径、可选方案与代价。

---

## 9. 外部对照基线（引用锚点）

| 项目 | 版本/提交 | 用法 |
|---|---|---|
| VS Code | `1.152.0` · main `a20760f3eac8efa4dfaa2604dc063f2244a7f7ac` | `package.json` 测试分层、`src/vs/sessions/LAYERS.md` 分层门禁、`src/vs/workbench/services/lifecycle/common/lifecycleService.ts` 显式 phase/单调守卫、原生模块 `@vscode/windows-process-tree`/`@vscode/windows-registry` |
| deepseek-harness | `0.3.0-rc.4` · master `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` | `native/system` 分发/发布形态、`scripts/run-gates.ts` 闸分级、`scripts/run-memory-pressure-bench.ts` 外层测量、`scripts/verify-typed-errors.ts` typed error 门禁、`.gitignore`/`check:ci:artifacts` 产物策略 |
| Cursor | 最新 changelog 2026-12-07（`https://cursor.com/en-US/changelog`） | 产品基线对照（闭源，无测试/实现细节可对照） |
| napi-rs | `napi` 3.17.0 / docs `https://napi.rs/docs/concepts/async-task` | AsyncTask + AbortSignal、发布流程 |
| windows-process-tree | `0.8.0` (MIT) · typings `https://raw.githubusercontent.com/microsoft/vscode-windows-process-tree/main/typings/windows-process-tree.d.ts` | 观测面 API；预编译件已本机实测可加载；只 vendor，不装 npm 脚本 |
| Win32 Job Objects | `https://learn.microsoft.com/zh-cn/windows/win32/procthread/job-objects` | `TerminateJobObject` / `KILL_ON_JOB_CLOSE` 整组回收 |
| Node fs | `https://nodejs.cn/api/v25/fs.html` | `fs.symlink(..., 'junction')` Windows 语义 |