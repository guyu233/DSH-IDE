# W4-INSPECT-B 回执 — 全项目巡检 B 段：全局副作用 + 依赖交互 + 性能

- 任务 ID：`W4-INSPECT-B`
- 工作树：`HEAD=92b3a991`，未提交（本轮开始时 863→870 项）；**所有数字针对工作树 W4-T1 + 本回执「区域指纹」节指纹**。
- 产出物：`docs/workbench/w4/receipts/W4-INSPECT-B.md`、`docs/workbench/w4/_probe/w4-ib-{fingerprint,global-side-effects,deps,perf}.mjs`
- 时点：2026-12-11 12:23–12:29 +08:00（Asia/Shanghai）。
- 隔离：全部 Node 探针使用独立 `DSH_HOME=$env:TEMP\w4-ib-*`（每次新建 GUID 子目录）；每次跑完对比真实 `C:\Users\xiaow\.dsh` 目录 mtime，均为 `unchanged`。未启动 Desktop / IDE / Computer Use，无 git 写操作。

## 区域指纹（本轮实测）

算法同 W4-BASE §区域指纹（相对路径 + sha256(content) 排序拼接后 sha256）。

| 区域 | 文件数 | 64 hex | vs W4-BASE |
|---|---:|---|---|
| agent | 4 | `c4f5ab2ced882094e47c30fd6c4fe45f3bcc21f12b58f856f61136a2a6d7d4c2` | 变了（并行写入 `agent/attach.mjs`、`agent/auto-context.mjs`） |
| catalog | 4 | `dccd3a5cdd8bce099070beca79dc9348ea51d952e368bee4004a3df2c1b64a53` | 同 |
| launch | 20 | `b4a2c4acc27181a9607c4d87235438d3516bd78105921f10068eefb7f2279cfe` | 同 |
| peer | 17 | `0e62ccd32e9152e5875e5d9ea27bd05f143cca854dfc43961547f1b0b8676499` | 同（注：新增 2 个未跟踪文件不在 files[] 指纹内） |
| shared | 4 | `1e44ec2f7d3a6b67c779969fc292cefd05820812aa4e95502bf76336d501c4dd` | 同 |
| scripts | 93 | `766b5ae649e7682436dc50e13fb41b1a57a6cbf94b4b45e57db8d6397c338052` | 93 vs 92（新增探针） |
| root-files | 7 | `1d6500080d0a0b40420de796f738c34a44bd273fb77dd6cca02aaf5139aedebd` | 7 vs 6（并行写入 `LAYERS.md`/`README.md`） |
| dsh-ide-plugin 七区合计 | 149 | `8458f055f7c3a729584ce1b0dda8972e26a41c8d6e840f48ff22c57e80e3b2b2` | — |
| dist/*.tgz | 1 | `a07da02514c9f53f9609fbd00712b11cfe0957080f305cfa265b0d0a97a496ed` | hash 变了（size 同 106701，尚无重建） |

**门禁探针数**：本轮自跑 `pnpm run dsh:probe-plugin`（12:28:43 +08，DSH_HOME 未污染）→ `1/86 offline probes failed`，仅 `probe-spill.test.mjs` 红（`AssertionError: large diagnostics must call spillStore.saveText exactly once; 0 !== 1`），与 lead 所述并行写入者一致。W4-BASE 时点 `85 offline probes passed` 为 **W4-BASE 实测**，此处不冒充当前数。

## 命令 + 输出摘要

| # | 命令（原文） | exit | 关键输出 |
|---|---|---|---|
| 1 | `node docs/workbench/w4/_probe/w4-ib-fingerprint.mjs D:\DSH-IDE` | 0 | 见上表 |
| 2 | `node docs/workbench/w4/_probe/w4-ib-global-side-effects.mjs`（`DSH_HOME=$env:TEMP\w4-ib-gse4-*`） | 0 | 见「全局副作用表」 |
| 3 | `node docs/workbench/w4/_probe/w4-ib-deps.mjs`（`DSH_HOME=$env:TEMP\w4-ib-deps2-*`） | 0 | 见「依赖交互表」 |
| 4 | `node --expose-gc docs/workbench/w4/_probe/w4-ib-perf.mjs`（`DSH_HOME=$env:TEMP\w4-ib-perf2-*`） | 0 | 见「性能表」 |
| 5 | `pnpm run dsh:probe-plugin`（干净 env） | 1 | `1/86 offline probes failed`（仅 probe-spill） |
| 6 | 每次探针前后 `(Get-Item "$env:USERPROFILE\.dsh").LastWriteTimeUtc` | — | 全部 `unchanged` |

## 全局副作用表

| 项 | apply() 前 | apply() 后 | dispose 后 | 结论 |
|---|---|---|---|---|
| `process.env` 键集合 | 基线 | `added=[] removed=[]` | `added=[] removed=[]` | **无泄漏** |
| `process` exit 监听器 | 0 | 1 | 0 | apply 注册、dispose 释放 ✓ |
| `process` SIGINT 监听器 | 0 | 1 | 0 | ✓ |
| `process` SIGTERM 监听器 | 0 | 1 | 0 | ✓ |
| `uncaughtException`/`unhandledRejection`/`beforeExit` | 0 | 0 | 0 | 无全局异常钩子 ✓（符合 §0.0「不得污染宿主」） |
| `globalThis` 新增键 | — | `__schemastery_index__`, `__schemastery_refs__` | 同（**未移除**） | schemastery peer 依赖带来 2 个全局键；非 dsh-ide 直接写，但装插件后宿主多 2 个全局键 |
| `trace.mjs` sink | — | `C:\Users\xiaow\AppData\Local\Temp\w4-ib-gse4-*\dsh-ide-trace.log` 887 B | — | 随 `DSH_HOME` 走，真实 `~/.dsh/dsh-ide-trace.log` mtime 不变 ✓ |
| `endpoint` 写/清 | 不存在 | 写后存在 | `clearEndpoint` → 不存在 | dispose 路径正确 ✓ |
| `credential` 写/清 | 不存在 | 写后存在 | `clearCredential` → 不存在 | ✓ |
| `scrub-env.mjs` 对 `process.env` | — | `JSON.stringify(process.env)` 前后完全相同 | — | **不碰 process.env**，只构造子进程 env 对象 ✓ |

`ideLaunchEnv` 合成子进程 env 实测键：`["DSH_PARENT_PID","KEEP_ME","PATH","VSCODE_DEV","borrowed"]`；`ELECTRON_RUN_AS_NODE`、`VSCODE_IPC_HOOK` 被丢弃，`DSH_PARENT_PID=4242`、`VSCODE_DEV=1`、borrow overlay 合入 ✓。

**最小复现**（全局副作用）：
```powershell
$g=[guid]::NewGuid().ToString('N').Substring(0,8); $h=Join-Path $env:TEMP "w4-ib-gse-$g"; New-Item -ItemType Directory -Force $h|Out-Null
$b=(Get-Item "$env:USERPROFILE\.dsh").LastWriteTimeUtc; $env:DSH_HOME=$h
node docs/workbench/w4/_probe/w4-ib-global-side-effects.mjs
$a=(Get-Item "$env:USERPROFILE\.dsh").LastWriteTimeUtc; "REAL_DSH_UNCHANGED=$($b -eq $a)"
```

## 依赖交互表（含物理路径与版本）

**版本矩阵**（`dsh-ide-plugin/package.json` 声明 vs 实测解析）：

| 包 | 声明范围 | 实测版本 | 解析物理路径 | 类型 |
|---|---|---|---|---|
| `@deepseek-ai/dsh-subprocess` | `^0.2.3-alpha.4` | `0.2.3-alpha.4` | `D:\DSH-IDE\dsh-ide-plugin\node_modules\@deepseek-ai\dsh-subprocess\index.js` | ESM re-export shim (`dshIdePeerShim=true`) → `file:///C:/Users/xiaow/AppData/Local/Programs/DeepSeek Harness/resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-subprocess/lib/index.js` |
| `@deepseek-ai/schemastery` | `^3.19.0 \|\| >=3.20.0-0 <4.0.0-0` | `3.20.0-alpha.3` | `D:\DSH-IDE\dsh-ide-plugin\node_modules\@deepseek-ai\schemastery\index.js` | shim → `...app.asar\dsh\node_modules\@deepseek-ai\schemastery\lib\index.mjs` |
| `@deepseek-ai/dsh-tools` | `^0.2.3-alpha.4` | `0.2.3-alpha.4` | `D:\DSH-IDE\dsh-ide-plugin\node_modules\@deepseek-ai\dsh-tools\index.js` | shim → `...app.asar\dsh\node_modules\@deepseek-ai\dsh-tools\lib/index.js` |
| Host runtime | `engines.dsh=^0.2.3-alpha.4` | `0.2.3-alpha.4`（lead 背景） | — | — |

**重复依赖实例（schemastery）**：

- 物理副本 A（插件 shim）：`D:\DSH-IDE\dsh-ide-plugin\node_modules\@deepseek-ai\schemastery\index.js`（322 B，mtime 2026-12-10T05:33:36Z）→ 指向 `C:\Users\xiaow\AppData\Local\Programs\DeepSeek Harness\resources\app.asar\dsh\node_modules\@deepseek-ai\schemastery\lib\index.mjs`。
- 物理副本 B（profile 实目录）：`C:\Users\xiaow\.dsh\profiles\desktop\node_modules\@deepseek-ai\schemastery\lib\index.mjs`（22,988 B，mtime 2026-10-02T06:14:17Z），version `3.20.0-alpha.3`；CJS  sibling `lib\index.cjs` 23,821 B。
- Desktop `resources\app.asar.unpacked\dsh\node_modules\@deepseek-ai\` 下只有 `dsh-cua-windows`、`libreoffice-kit*`，**无** schemastery 实体。
- 纯 Node 下 A 的 shim 目标不可读（`ERR_MODULE_NOT_FOUND`，app.asar 需 Electron fs patch）；`config.mjs` 经 `importHostPackage` 回退到 B（实测 `Config` 为 function，schema 可构造）。**Electron 下 A/B 可能落到不同物理字节**（asar 内版本未能从纯 Node 读出），故「是否两个物理副本」= **是（A 指向 asar 内、B 为 profile 实目录，两者只有版本声明一致，物理不同）**。
- `instanceof` 实测（同一物理文件 `B` 用 cache-bust query 加载两次，模拟两个独立模块实例）：
  - `A===B` → `false`；`A.object===B.object` → `false`
  - `schemaA instanceof B` → **`false`**；`schemaB instanceof A` → **`false`**
  - `schemaA instanceof A` → `true`；`schemaB instanceof B` → `true`
  - `globalThis.__schemastery_index__`, `__schemastery_refs__` 被写入（见全局副作用表）
  - 含义：若 Host 侧用 `instanceof z.Schema` 判定 `config.mjs` 的 schema，跨副本会失败 → schema 被当成未知对象。需裁决 Host 是否用 `instanceof`（本轮不启动 Desktop，无法实测 Host 判定路径，只实测语言层失败）。
- **最小复现**：
```powershell
node --input-type=module -e "const p='file:///C:/Users/xiaow/.dsh/profiles/desktop/node_modules/@deepseek-ai/schemastery/lib/index.mjs';const A=(await import(p)).default;const B=(await import(p+'?ib=2')).default;const s=A.object({x:A.string()});console.log(s instanceof B)"
# → false
```

**`dsh.client.inject` 的 10 个包**：`local=false profile=false asarPkg=false`（全部 10 个在 `node_modules`/profile 顶层均无 `package.json`）。结论：这些是 Host 内建 client 模块名，经 `dsh.client.inject` 由 Host 注入，**非 npm 包依赖**，属 informational（`probe-client-lib-manifest` 测到 `54 packages with entries`，与此处路径审查不矛盾）。

**`autoInstallPeers:false` + `nodeLinker:hoisted`**：peer 从 `D:\DSH-IDE\dsh-ide-plugin\node_modules\@deepseek-ai\*` 解析（三个均为 re-export shim，非符号链接/非拷贝本体）；profile 侧 `schemastery` 解析到 `C:\Users\xiaow\.dsh\profiles\desktop\node_modules\@deepseek-ai\schemastery\lib\index.cjs`（`createRequire.resolve`），`dsh-subprocess` 从 profile 解析为 `ERR:MODULE_NOT_FOUND`（只有 schemastery 被 hoist 到 profile 顶层）。

## 性能表（全部实测，`performance.now()` / `process.memoryUsage()`）

| 项 | 实测值 | 备注 |
|---|---|---|
| 冷启动 3 次 | `[26.404, 25.987, 25.844]` ms | 子进程 `node --input-type=module -e "await import(file://…/index.js)"`，独立 DSH_HOME |
| 冷启动中位数 | **25.987 ms** | 上轮 pre 探针 43.09 ms 未计入（非同批） |
| `apply()` 耗时 | **9.94 ms** | 合成 ctx，5 次 inject / 12 个 effect，apply 无异常 |
| `apply()` 内存增量 | `heapUsed +673,968 B`（6,564,392→7,238,360）、`heapTotal` 不变（12,369,920）、`rss +282,624 B` | `global.gc()` 前采样 |
| tgz 精确字节 | `106,701 B`（`dsh-ide-1.0.0-dev.2.tgz`） | W4-BASE 实测同为 `106701 bytes` |
| tgz 解包总计 | `327,839 B` / `60 entries` | W4-BASE 实测 `unpacked 327839 B / 60 files`（一致） |
| tgz 前 10 大文件（uncompressed） | `catalog/client.js 75,157` · `README.md 23,371` · `icon.svg 14,284` · `agent/auto-context.mjs 12,501` · `launch/controller.mjs 11,948` · `agent/inbox.mjs 11,281` · `peer/session.mjs 10,967` · `launch/host-peers.mjs 10,686` · `launch/launch.mjs 9,655` · `launch/borrow/materialize.mjs 8,596` | 手工 gzip+tar header 解析（Windows bsdtar `-tzvf` 不报 size） |
| 热路径 `inbox.take` 1 万次 | `18.22 ms` / **1.82 µs/op** | 预置 pending job 的裸 take |
| 热路径 `ask+take+complete` 1 万次 | `89.15 ms` / **8.91 µs/op** | 含 UUID + 定时器注册/清理 |
| 1000 次 ask+complete | `3.93 ms` | heap 采样（每 200 次）：7,934,112→8,634,088→9,320,960→7,965,184→8,642,744 B；rss 稳定 ~61.5 MB |
| 内存趋势 | 非单调：200→600 上升 +1,386,848 B，800 回落到 7,965,184 B（GC 回收），1000 回到 8,642,744 B | 无单调泄漏证据；末点-首点 `+708,632 B` 系 GC 相位差 |

**最小复现**（性能）：
```powershell
$g=[guid]::NewGuid().ToString('N').Substring(0,8); $h=Join-Path $env:TEMP "w4-ib-perf-$g"; New-Item -ItemType Directory -Force $h|Out-Null
$env:DSH_HOME=$h; node --expose-gc docs/workbench/w4/_probe/w4-ib-perf.mjs
```

## 拟登记（全字段）

### 拟登记 1 — IDE-DEF-35（建议编号）
- **标题**：`schemastery 双物理副本导致 config.mjs schema instanceof 跨副本失效风险`
- **类别**：依赖交互 / Host 兼容（§0.0 B1/B3）
- **严重度**：高（潜在；Host 判定路径未实测）
- **工作树指纹**：见上（agent=`c4f5ab…`、root-files=`1d6500…`）
- **现象**：插件 `node_modules` 的 re-export shim 指向 Desktop asar 副本；profile 存在独立实目录副本 `C:\Users\xiaow\.dsh\profiles\desktop\node_modules\@deepseek-ai\schemastery\lib\index.mjs`；两者物理隔离。
- **实测证据**：`DUP_MODULE_classIdentity_equal=false`；`schemaA instanceof B=false`；`schemaB instanceof A=false`；`A.object===B.object=false`；shim 纯 Node 加载 `ERR_MODULE_NOT_FOUND`。两个副本 version 字符串均 `3.20.0-alpha.3`（仅声明一致）。
- **影响**：若 Host 用 `instanceof z.Schema` 识别 `config.mjs` 的 `z.object`，会把插件 schema 当未知对象 → Configure 表单/校验失效；若只用 duck typing（`.type`/`.parse`）则不受影响。
- **最小复现**：见「依赖交互表」最小复现块。
- **建议修复方向**：统一 schema 身份（让 `config.mjs` 与 Host 走同一解析入口；或 Host 侧改 duck typing / `z.resolve`）。**不改代码，仅登记**。
- **需裁决**：Host 实际判定路径是否 `instanceof`？是否接受「仅声明版本相同、物理不同」为合规？

### 拟登记 2 — IDE-DEF-36（建议编号）
- **标题**：`schemastery 加载后宿主 globalThis 永久新增 __schemastery_index__ / __schemastery_refs__（dispose 未回收）`
- **类别**：全局副作用 / §0.0 不得污染宿主
- **严重度**：中（低风险；schemastery 上游设计，非 dsh-ide 主动写）
- **工作树指纹**：同上
- **现象**：`apply()` 后 `globalThis` 键差集 `["__schemastery_index__","__schemastery_refs__"]`；dispose 后仍存在。
- **实测证据**：`docs/workbench/w4/_probe/w4-ib-global-side-effects.mjs` `GLOBAL_DIFF_AFTER_APPLY` / `GLOBAL_DIFF_AFTER_DISPOSE` 两行。
- **影响**：装插件后 Host 进程 globals 多 2 个键；与第三方插件若各自加载 schemastery 不同副本可能共享/冲突（实测两个模块实例共用同一全局计数器）。
- **最小复现**：`node docs/workbench/w4/_probe/w4-ib-global-side-effects.mjs`（行 `GLOBAL_DIFF_AFTER_APPLY`）。
- **建议修复方向**：向 schemastery 上游反馈；或在 Host 加载前统一单例。dsh-ide 侧仅登记。
- **需裁决**：是否将第三方 peer 的 global 写入计入 dsh-ide §0.0 违规？还是视为 Host 既有 schemastery 行为？

### 拟登记 3 — 观察项（不单独开 DEF，附 DEF-35）
- **标题**：`纯 Node/隔离 DSH_HOME 下 plugin schemastery shim 不可读（asar）`
- **类别**：依赖交互 / 可测性
- **严重度**：低
- **现象**：`import('…/node_modules/@deepseek-ai/schemastery/index.js')` 在 plain Node 报 `ERR_MODULE_NOT_FOUND`（asar 路径无 Electron fs patch）；`probe-import-timing.test.mjs` 依赖 `DSH_PROBE_REAL_HOME` 提供 real profile fallback。
- **实测证据**：本轮第一次以隔离 DSH_HOME 跑整套件时得到 `2/86`（多一个 `probe-import-timing` 红）；干净 env 重跑恢复 `1/86`。
- **需裁决**：是否要求 shim 在 plain Node 下也可用（提升探针可重复性）？

## 结论

- 全局副作用：**process.env 零泄漏、process 监听器 apply/dispose 对称、trace/endpoint/credential 全部随 DSH_HOME 隔离**。schemastery 自身写 2 个 global 键且 dispose 不回收（拟登记）。
- 依赖交互：三个 peer 版本与声明兼容（dsh-subprocess/dsh-tools=`0.2.3-alpha.4`，schemastery=`3.20.0-alpha.3`）；schemastery 存在双物理副本，`instanceof` 跨副本实测失效（拟登记）；`dsh.client.inject` 10 包为 Host 内建注入（informational）。
- 性能：冷导入中位 ~26 ms，apply ~10 ms，热路径 ~1.8–8.9 µs/op，内存无单调增长；tgz 106,701 B / 解包 327,839 B / 60 files（与 W4-BASE 实测一致）。
- 门禁：本工作树当前 `1/86` 红（仅 `probe-spill`，并行写入者所致）。
- 违反 §0.0 硬性条款：**无直接违规**（无 process.env 泄漏 / 无宿主异常钩子残留 / 无真实 ~/.dsh 写入）；globalThis 两键来自 schemastery，是否计入违规需裁决。

## 需裁决

1. schemastery 双物理副本 + `instanceof` 失效是否升级为阻断项（影响 `config.mjs` 的 `z.object` 被 Host 正确识别）？判定依据：Host 是否用 `instanceof`？（拟登记 1）
2. 上游 schemastery 写的 2 个 `globalThis` 键是否计入 dsh-ide §0.0「不得污染宿主」违规？（拟登记 2）
3. `probe-import-timing` 对 `DSH_PROBE_REAL_HOME` 的依赖（隔离 DSH_HOME 下 plain Node 读不到 asar shim）是否需修？本轮不单独开 DEF。
4. tgz 内容 hash 相对 W4-BASE 已变但大小不变（插件源码被并行修改后未重建），是否要求本轮重跑 `dsh:build-plugin` 使产物与工作树同步？（本任务无写 `dist/**` 权限，未执行）
