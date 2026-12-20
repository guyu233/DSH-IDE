> **历史归档（只读）**
>
> 本文是 Workbench 模块全量重写前的旧真源快照，导出自提交 `629d32b6^`（原文件于 `629d32b6` 从工作树删除）。
> 本文仅用于追溯与逐条对账，**不是现行约束**。现行真源：
> - [`docs/方案/20-Workbench模块全量重写方案.md`](../../方案/20-Workbench模块全量重写方案.md)
> - [`docs/笔记/重写决策台账.md`](../../笔记/重写决策台账.md)
>
> 对账状态与检测登记见 20 号方案「检测与核对登记册」。文中相对链接按导出时点保留，可能指向已迁移文档。
# DSH-IDE 问题登记册

> 本文件是**唯一**的问题/缺陷状态权威（替代 HEAD 中已不在磁盘上的 `docs/known-issues.md`）。
> 建立于 2026-12-13 · 基线 `HEAD=3a5daa59` · 由重构主智能体合并与裁决；子智能体只提交拟登记条目。
>
> 关联文档：[验收报告](./DSH-IDE-验收报告.md) · [架构文档](./architecture/DSH-IDE-架构文档.md) · [重构方案](./DSH-IDE-重构方案.md)

---

## 0. 登记规则

> **体量条款三要素（2026-12-13 立）**：凡「体量 / 行数 / 文件数」类条款，**必须同时给出**——
> ① **基线**（commit，或"工作树 + 时点"）；② **取数命令**；③ **口径**（含不含末尾空行 / 是否递归 / `wc -l` 还是"非空行"）。
> **缺一即按 D 类缺陷登记**，不得写入裸数字。
>
> 反例（本仓已发生）：`catalog/client.js` 同一文件在不同时点/口径下被记为 2 038 / 2 113 / 2 111 / 2 207，
> 每次差异都源于**口径不同而非文件漂移**：`git show HEAD | wc -l` = 2 038；非空行 = 2 113；
> `Get-Content | Measure-Object -Line`（吞末行）= 2 111；`wc -l` / LF 计数 = **2 207**（当前真值）；
> `git diff --numstat` = `+213 / −44`，2 038 + 213 − 44 = 2 207 可算术复核。
> **参照物纯净性（2026-12-13 立，R-14）**：任何用作 diff 基准的「上游」目录，必须由 **pinned commit 拉取**且**无任何本地标记**——
> `DSH_IDE_` / `__DSH_IDE_` / `isDshIdeShell` / `getFloatingPortalRoot` 命中数 = 0，且不带 `.dsh-ide-overlay.json`。
> **被构建脚本写过的目录禁止作基准**（`.build/dsh-source` 每次构建前都被 `overlay-dsh-client-into-source.mjs` 换成 `dsh/client` 副本）；
> diff 前先跑一次纯净性断言：`node .build/r14-check-pristine.mjs` 或 `node scripts/seal-client-baseline.mjs --seal`（内含拒绝逻辑）。
> 反例：R-14 用污染副本当上游，把 13 包 45 文件测成 5 包 11 文件，并误判「6 个包根本没改」（台账 D-08）。

> **写入守卫（2026-12-13 立，R-14）**：本册只经 `node scripts/add-known-issue.mjs` 追加，**禁止替换式写入**。
> 工具先对全文件做编号整词匹配，**编号已存在即 exit 1**（不依赖人工自查），只插入不改旧行，写后回读校验唯一。
> 起因：`AL-041` 曾被另一条同编号内容覆盖，门禁全绿而无人发现——替换式写台账本身就是隐患。

一条问题必须能给出**最小复现命令或步骤**，否则不予登记（无法构造复现的只能是猜测）。
每条包含：ID · 描述 · 类型 · 复现 · 期望 vs 实际 · 根因与证据位置 · 根因簇 · 关系 · 状态 · 影响面 · 优先级。

**状态取值**：`待解决` / `根治中` / `已根治` / `未决（附阻塞原因）` / `不修（附理由与影响评估）`。

**类型取值**：文档偏差 / 代码缺陷 / 配置缺陷 / 依赖问题 / 生命周期 / 性能退化 / 隐藏-错误路径 / 隐藏-边界 / 隐藏-时序并发 / 隐藏-状态残留 / 隐藏-契约漂移 / 隐藏-死代码粘连 / 隐藏-全局副作用。

---

## 1. 根因簇索引

| 簇 ID | 根因（一句话） | 成员问题 | 状态 |
|---|---|---|---|
| RC-01 | **安装物布局假设没有单一来源**：代码、探针 fixture、文档各自对"Host 包在哪里 / 插件装在哪 / 哪些源是 vendored"持有一份私有假设，且真实安装已与假设不符 | DSH-004, DSH-005, DSH-006, DSH-010, DSH-011, DSH-013, DSH-015 | **濒临关闭**：004/005/010/011/013 已关；剩 006（本机未安装插件）、015（3 个 vendored 源） |
| RC-02 | **文档树失去单一权威**：204 份文档在 HEAD、磁盘全缺，现行报告却宣称"其余已归档"到一个不存在的目录 | DSH-001, DSH-002, DSH-003 | 待解决 |
| RC-03 | **未入库产物参与运行时**：HEAD 不存在的文件被其它入库文件 import | DSH-007, DSH-008, DSH-014 | **已根治**：本仓 0 个未入库源、0 个未入库导入目标；守卫转绿 |
| RC-04 | **插件配置 schema 未接上运行时**：`config.mjs` 对外声明 `appDir`，`apply` 从不把 `config` 传给 launch 控制器，schema 校验与真实行为脱钩 | DSH-009, DSH-012 | 待解决 |

---

## 2. 问题条目

### DSH-001 · 文档树整体缺失，"归档"是假的

| 字段 | 内容 |
|---|---|
| 类型 | 文档偏差 |
| 状态 | **已根治**（第 13 轮：docs 索引补齐 5 份台账，全部 16 条链接可解析） |
| 优先级 | P0 |
| 根因簇 | RC-02 |
| 影响面 | 全部契约文档、AGENTS.md 的 12 份权威文档表、`docs/workbench/**` Wave 台账全部失效 |

**描述**：`git ls-files docs` 有 204 份文档，磁盘上只剩 3 份未入库文件。`docs/DSH-IDE-验收报告.md:5` 声称"其余文档已归档至 `docs/_archive/`"，但该目录在 HEAD 与磁盘**都不存在**。

**最小复现**：
```powershell
cd D:\DSH-IDE
Test-Path docs/_archive            # → False
(git ls-files docs | Measure-Object -Line).Lines          # → 204
(Get-ChildItem -Recurse -File docs | Measure-Object).Count # → 3
```

**期望 vs 实际**：期望"归档目录存在且可检索"；实际目录不存在，且 HEAD 里的文档只可经 `git show` 读取。

**根因与证据位置**：`.build/inventory/docs-inventory.md`（213 行角色表）；`git status --porcelain` 中 194 条 `D docs/**`。

**第 13 轮根治**：

1. 误删的 1 058 个 tracked 文件已恢复（第 5 轮），12 份权威文档回到磁盘。
2. `docs/README.md` 的文件夹地图补齐本轮新增的 **5 份台账**（判决书 / 补丁处置表 / 可逆性账本 / 体积与启动账本 / `adr/` / `architecture/`）。
3. **全链接校验**：`docs/README.md` 16 条 .md 链接 → **0 断链**；`AGENTS.md` 17 条 → **0 断链**。

**验收命令**：

```powershell
$s=[IO.File]::ReadAllText('docs/README.md',[Text.Encoding]::UTF8)
[regex]::Matches($s,'\]\(([^)#]+\.md)\)') | % { $_.Groups[1].Value } | Select-Object -Unique |
  ? { -not (Test-Path -LiteralPath (Join-Path 'docs' $_)) }
# → 空输出（无断链）
```

---

### DSH-002 · 现行手册自称唯一权威，与 AGENTS.md 冲突

| 字段 | 内容 |
|---|---|
| 类型 | 隐藏-契约漂移 |
| 状态 | **已根治**（第 13 轮：改为"记录 2026-12-12 一轮验收过程"，权威顺序回指 docs/README） |
| 优先级 | P1 |
| 根因簇 | RC-02 |
| 影响面 | 任何人按 AGENTS.md 点开 12 份权威文档都会 404 |

**描述**：`docs/DSH-IDE-验收报告.md:3-5` 称"本文件是全项目唯一的现行文档"；`AGENTS.md` 的 Authority 表仍列 12 份权威文档（控制面契约、形态重构、给DSH补充能力、编辑器耦合、架构分层、质量纲领、缺陷根因清单、known-issues、快捷键、stock补丁清单、重构台账、workbench/）。

**第 13 轮根治**：`docs/DSH-IDE-验收报告.md` 首段重写为「**本文件记录 2026-12-12 一轮的验收过程，不是文档树的权威源**」，并加「**更正说明**」段保留原误述以示可追溯，指明权威顺序见 `docs/README.md` §1、问题状态见 `known-issues.md`、验收结论见 `判决书.md`；同时把"91/91 全绿"改为"当时 91/91，现 93/93"。

**最小复现（根治后应为空）**：

```powershell
Select-String -Path docs/*.md -Pattern '唯一的现行文档' -List
# → 只剩更正说明与登记册中的引用，无任何文档以此自称
```

**最小复现（根治前）**：
```powershell
Test-Path docs/known-issues.md                 # → False
Test-Path "docs/DSH-IDE-控制面契约.md"          # → False
Select-String -Path docs/DSH-IDE-验收报告.md -Pattern '唯一的现行文档'
```

---

### DSH-003 · 验收报告自述体积与实测一致（反例：**已核实为真**）

| 字段 | 内容 |
|---|---|
| 类型 | 文档偏差（核查结论：**声明成立**） |
| 状态 | **不修**（非缺陷，记录核查结论以防重复核查） |
| 优先级 | P3 |
| 根因簇 | RC-02 |

**描述**：报告 §1.2 声称 `tgz 51 477 325 B / 3782 files`、`app 169.7 MB`。实测一致。

**复现**：`node dsh-ide-plugin/scripts/build-plugin.mjs --no-probes` → `51477325 bytes / 3782 files`；`app/` = 177 945 588 B = 169.7 MiB。

---

### DSH-004 · `host-package.mjs` 安装根缺少 asar 内嵌路径，冷 profile 下插件不可启用

| 字段 | 内容 |
|---|---|
| 类型 | 代码缺陷 / 隐藏-错误路径 |
| 状态 | **已根治**（第 1 轮原子改动） |
| 优先级 | P0 |
| 根因簇 | RC-01 |
| 影响面 | 冷 profile（插件 node_modules 无 peer）下 `config.mjs` 顶层 await 抛错 → Cordis 无法启用插件 |

**现象**：`dsh-ide: cannot resolve Host package @deepseek-ai/schemastery from the plugin graph or the Desktop install`。

**最小复现**：
```powershell
cd D:\DSH-IDE
$env:DSH_HOME = Join-Path (Get-Location) '.build\tmp-home-cold'
New-Item -ItemType Directory -Force -Path $env:DSH_HOME | Out-Null
node .build/bench/cold-import.mjs 1
# → Error: dsh-ide: cannot resolve Host package @deepseek-ai/schemastery …
```

**期望 vs 实际**：期望冷 profile 能经"Desktop 安装回退"解析宿主包（`config.mjs` 注释与实际承诺）；实际 Session 内（`DSH_HOME` 为临时目录）回退全部落空。

**根因与证据位置**：`dsh-ide-plugin/shared/host-package.mjs`（修复前 `:17-20`）只登记 `app.asar/dsh/node_modules` 与 `app.asar.unpacked/dsh/node_modules` 两种物理目录布局；而真实安装把 `@deepseek-ai/schemastery` 放在 **`app.asar` 归档内部**（纯 Node 读不到），unpacked 目录下只有 6 个原生/大体积包。`hostPackageDirs()` 因此永远找不到 schemastery。

**根治动作（第 1 轮）**：`shared/host-package.mjs` 内建 asar 读取器，分两条路径：

1. **Electron 内（Host 真实进程）**：`process.versions.electron` 存在时直接 `import(pathToFileURL(<asar>/<member>))` —— **零解压**。实测（`ELECTRON_RUN_AS_NODE=1 <Desktop exe>`）：`fs.readFileSync` 读到 933 字节，`import()` 成功返回 `default=function`。
2. **普通 Node（离线探针/CLI）**：按 `dependencies ∪ optionalDependencies ∪ peerDependencies` 抽**依赖闭包**到 `%TEMP%/dsh-ide-host-packages/<size>-<mtime>/node_modules`，只抽闭包。

asar 口径已与仓库内另一处读取器交叉核对：`launch/host-peers.mjs:144` 与 `shared/host-package.mjs` 对同一成员算出的 `dataStart` 均为 `6057764`，读出的都是 `{`。

**验收证据（第 1 轮，原始输出见 `.build/r1-*.log`）**：

```powershell
node dsh-ide-plugin/scripts/probe-packed-install.test.mjs   # OK（新增探针，7 组断言）
node scripts/dsh-quality.mjs                                # 92/92 passed, exit 0
node build/next/index.ts transpile                          # exit 0, 6771 files
node dsh-ide-plugin/scripts/build-plugin.mjs --no-probes    # exit 0, 3782 files
node dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs # OK 双循环无残留
```

| 指标 | 修复前 | 修复后 |
|---|---|---|
| 冷 profile 能否解析 Host peer | **否**（`cannot resolve … schemastery`） | **是** |
| 首次解析耗时（3 个 peer，普通 Node） | 不适用（失败） | **1 535–1 625 ms** |
| 二次解析耗时（同机缓存） | 不适用 | **201–226 ms** |
| 落盘占用（整包解压草稿） | 211.4 MiB / 20 235 files | **10.9 MiB / 1 348 files**（闭包） |
| 落盘占用（Electron 内） | — | **0**（零解压） |
| 探针总数 | 91 | **92** |

**新增探针**：`scripts/probe-packed-install.test.mjs` —— 用真实容器布局（两层 pickle 头）造 asar，断言：① 冷 profile 裸 specifier 必失败；② 安装里**没有** peer 目录（不再伪造）；③ 打包 peer 可加载；④ 传递依赖同根解析；⑤ 二次解析不重写；⑥ 缺包与伪 asar 均 fail-closed。

**回归证据**：`probe-plugin-lifecycle`（`apply wired 10 routes, unload left no residue, re-apply idempotent`）、`probe-host-peers`、`probe-config-cold-start` 均仍绿。

---

### DSH-005 · 探针 fixture 伪造真实安装不存在的布局（测量仪器作伪证）

| 字段 | 内容 |
|---|---|
| 类型 | 隐藏-契约漂移 |
| 状态 | **已根治**（第 2 轮：fixture 改为真实 asar 容器布局） |
| 优先级 | P1 |
| 根因簇 | RC-01 |
| 影响面 | `probe-config-cold-start` / `probe-host-peers` / `probe-plugin-lifecycle` 全绿，掩盖 DSH-004 |

**第 1 轮进展**：新增 `probe-packed-install.test.mjs`，其 fixture 按**真实容器布局**造 asar，并显式断言"安装里没有 peer 目录"。

**第 2 轮根治**：`probe-config-cold-start.test.mjs` 的 fixture 由"造 `app.asar/dsh/node_modules` 目录"改为**真的写一个 asar 归档**（两层 pickle 头 + payload），探针内断言 `existsSync(<install>/resources/app.asar/dsh/node_modules) === false`：谁再把 fixture 改回伪造目录，这条断言立刻失败。

**验收证据**：
```powershell
node dsh-ide-plugin/scripts/probe-config-cold-start.test.mjs   # OK（第 2 轮实测）
Select-String -Path dsh-ide-plugin/scripts/probe-config-cold-start.test.mjs -Pattern "app.asar', 'dsh', 'node_modules'"  # 零命中
```

**描述**：`probe-config-cold-start.test.mjs:42` 在 fixture 里手工创建 `resources/app.asar/dsh/node_modules/@deepseek-ai/schemastery` —— 一个**真实安装中不存在的物理目录**。于是探针验证的是代码对 fixture 假设的满足，而不是真实安装的可解析性。

**最小复现**：
```powershell
Select-String -Path dsh-ide-plugin/scripts/probe-config-cold-start.test.mjs -Pattern "app.asar', 'dsh', 'node_modules'"
$r='C:\Users\xiaow\AppData\Local\Programs\DeepSeek Harness\resources'
Test-Path "$r\app.asar\dsh\node_modules"            # → False
Test-Path "$r\app.asar.unpacked\dsh\node_modules"   # → True
```

---

### DSH-006 · `dsh-ide` 未安装进 desktop profile

| 字段 | 内容 |
|---|---|
| 类型 | 配置缺陷 |
| 状态 | **待解决** |
| 优先级 | P1 |
| 根因簇 | RC-01 |
| 影响面 | 插件在此机器的 Desktop 里根本未加载；任何"装插件后…"的行为声明都无法在此 profile 验证 |

**最小复现**：
```powershell
node dsh-ide-plugin/scripts/probe-installed-plugin-freshness.test.mjs
# → SKIP installed-plugin freshness: no profile has dsh-ide installed
(Get-Content "$env:USERPROFILE\.dsh\profiles\desktop\package.json" -Raw) -match 'dsh-ide'
# → False
```

---

### DSH-007 · `dshIdeHumanCommands.ts` 未入库却被入库文件 import

| 字段 | 内容 |
|---|---|
| 类型 | 隐藏-死代码粘连 |
| 状态 | **已根治**（第 6 轮：`git add -N` 纳入索引，守卫转绿） |
| 优先级 | P1 |
| 根因簇 | RC-03 |
| 影响面 | 用 `git clean` 或另一台机器 clone 后，`dshCapabilities.contribution.ts` 的 import 直接断链 |

**描述**：`src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilities.contribution.ts:31` 引用 `../commands/dshIdeHumanCommands.js`；该 .ts 在工作树为 `??`（未入库）且 HEAD 不存在。

**最小复现**：
```powershell
git ls-tree -r HEAD --name-only | Select-String 'dshIdeHumanCommands'   # → 空
git status --porcelain -- "*dshIdeHumanCommands*"                        # → ??
Select-String -Path src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilities.contribution.ts -Pattern 'dshIdeHumanCommands'
```

**第 5 轮进展**：删除演练确认它不是孤立问题 —— 同一形态共 **214 个未入库源文件 + 512 个未入库导入目标**。已按 ADR-001 先恢复 **1 058 个被误删的 tracked 文件**（`git diff --diff-filter=D` 归零），使索引重新自洽；本条与 DSH-014 同批收口。

---

### DSH-008 · `ideBridge.ts` 未入库

| 字段 | 内容 |
|---|---|
| 类型 | 隐藏-死代码粘连 |
| 状态 | **已根治**（第 6 轮，与 DSH-014 同批收口） |
| 优先级 | P2 |
| 根因簇 | RC-03 |
| 影响面 | `dsh/client/ui-primitives` 的构建依赖一个不在版本控制里的源文件 |

**最小复现**：
```powershell
git ls-tree -r HEAD --name-only | Select-String 'ui-primitives/src/client/ideBridge'  # → 空
git status --porcelain -- "*ideBridge*"                                                # → ??
```

---

### DSH-009 · 配置项 `appDir` 的"省略即用包内 app"承诺未经验证（接线正常，契约待实测）

| 字段 | 内容 |
|---|---|
| 类型 | 隐藏-契约漂移（待定性 → 实测后可能降级为"不修/声明成立"） |
| 状态 | **已根治**（第 14 轮：`probe-app-dir.test.mjs` 6 组用例全绿） |
| 优先级 | P2 |
| 根因簇 | RC-04 |
| 影响面 | 若承诺不成立，用户在 Plugins 页留空 `appDir` 会得到"找不到 app"而非"用包内 app" |

**已核实部分**：接线是通的 —— `index.js:34-38` 的 `apply(ctx, config = {})` 取 `config.appDir` 传给 `createLaunchController({ pluginRoot, appDir: settings.appDir })`，`launch/controller.mjs:34` 再交给 `resolveAppDir({ configured })`。

**未核实部分**：`dsh-ide-plugin/README.md:93` 声明 `appDir` 为 "Product default: omit（WI-042 包内携带：解析到已安装插件包内的 IDE app）"。这条**必须用构造用例实测**：把 `DSH_DESKTOP_DSH_DIR`/ready-stamp 都指向空目录、插件根放一个 `app/out/main.js`，看 `resolveAppDir({ configured: undefined })` 是否真的回落到插件包内的 `app`。

**第 14 轮实测（构造用例，非读代码）**：新增 `probe-app-dir.test.mjs`，用临时 `pluginRoot` 造出每一种布局，断言文档承诺的优先级：

| # | 用例 | 断言 |
|---|---|---|
| 1 | **省略 `appDir`** | 解析到插件包内 `app/`（README 的 "Product default: omit" **成立**） |
| 2 | 显式 `appDir` + 包内 app | 显式赢 |
| 3 | **伪 `appDir`**（无 `out/main.js`） | 绝不作为 app 根返回（不能用一个坏路径废掉可用安装） |
| 4 | `DSH_IDE_APP_DIR` | 位于 `configured` 与包内之间 |
| 5 | 插件无 `app/` | 回落到 `%LOCALAPPDATA%/dsh-ide/app` |
| 6 | 全无有效目录 | 返回 **`null`**，绝不臆造 |

**验收命令与输出**：
```powershell
node dsh-ide-plugin/scripts/probe-app-dir.test.mjs
# → OK appDir contract: omit→bundled, configured>env>bundled, state fallback, null when nothing valid
node scripts/dsh-quality.mjs
# → 94 offline probes passed, exit 0
```

**结论**：README §`appDir` 的声明**成立**。此条从"契约漂移（待定性）"转为"声明已验证"。

---

### DSH-010 · `probe-config-cold-start` 的 fixture 与真实安装布局不一致

| 字段 | 内容 |
|---|---|
| 类型 | 隐藏-契约漂移 |
| 状态 | **已根治**（第 2 轮，与 DSH-005 同簇一并关闭） |
| 优先级 | P1 |
| 根因簇 | RC-01 |
| 影响面 | 见 DSH-005 |

**最小复现（根治前）**：`Select-String -Path dsh-ide-plugin/scripts/probe-config-cold-start.test.mjs -Pattern "app.asar', 'dsh', 'node_modules'"` → 命中第 42 行。

**验收证据（根治后）**：同一检索**零命中**；新增断言 `the fixture must not fake an app.asar directory that a real install does not have`。

---

### DSH-011 · 闭包解压目录无回收，陈旧版本会累积在 `%TEMP%`

| 字段 | 内容 |
|---|---|
| 类型 | 隐藏-状态残留 |
| 状态 | **已根治**（第 2 轮） |
| 优先级 | P2 |
| 根因簇 | RC-01 |
| 影响面 | 每次 Desktop 升级（asar 大小/mtime 变）都会新建一个 `%TEMP%/dsh-ide-host-packages/<id>`，旧目录永不清理；按 10.9 MiB/次估算，几十次升级后可达数百 MiB |

**最小复现（根治前）**：
```powershell
Get-ChildItem "$env:TEMP\dsh-ide-host-packages" | Select-Object Name
# 升级 Desktop 后再跑一次 importHostPackage → 出现第二个 <id> 目录，旧的不消失
```

**根治动作**：新增 `pruneExtractionRoots()` —— 成功解析后按 mtime 保留最近 `KEEP_EXTRACTIONS = 2` 个身份目录，其余递归 `rmSync`；被占用/竞态的目录**不删也不抛**（best-effort，下次解析重试），且只动插件自己的 `dsh-ide-host-packages` 根，不碰其它临时目录。

**验收证据**：`probe-packed-install` 第 ⑧ 组断言 —— 植入 3 个更旧身份目录后再次解析，断言 `survivors.length <= 2` 且**当前身份仍在**。连续三次运行输出 `pruning: 2/3 planted stale roots kept (limit 2)`、exit 0。

---

### DSH-012 · `.dshignore.example` 已从工作树删除

| 字段 | 内容 |
|---|---|
| 类型 | 配置缺陷 |
| 状态 | **已根治**（第 14 轮：从 HEAD 恢复，`probe-dshignore` 仍绿） |
| 优先级 | P3 |
| 根因簇 | RC-04 |
| 影响面 | 新用户拿不到 ignore 模板；`probe-dshignore` 仍绿说明运行时只读 `.dshignore` 不读 example |

**最小复现**：
```powershell
git status --porcelain -- .dshignore.example   # →  D .dshignore.example
Test-Path .dshignore.example                   # → False
```

**第 14 轮根治**：`git checkout -- .dshignore.example` 从 HEAD 恢复（10 行模板，未被修改），
`node dsh-ide-plugin/scripts/probe-dshignore.test.mjs` → `OK dshignore glob subset`；`git status` 对该文件为空。

**第 2 轮进展**：`probe-dshignore` 仍绿，说明运行时只读 `.dshignore`，example 只是文档性模板 —— 因此本条**降级为 P3 文档补齐**，不阻塞质量门；待文档树权威性（DSH-001）一并处理时补回。

---

### DSH-013 · 探针运行器的临时隔离只覆盖 `DSH_HOME`，闭包解压目录仍共享

| 字段 | 内容 |
|---|---|
| 类型 | 隐藏-状态残留（测试基础设施） |
| 状态 | **已根治**（第 3 轮） |
| 优先级 | P2 |
| 根因簇 | RC-01 |
| 影响面 | `scripts/dsh-probe-plugin.mjs:44` 为每个探针建独立 `DSH_HOME`，但 `%TEMP%/dsh-ide-host-packages` 是**全局共享**的；两个探针同时枚举它就会互相看见（本轮即以 `closure extraction includes the transitive peer dep` 失败暴露）。 |

**最小复现**：
```powershell
# 先让另一个探针留下一个不含 cosmokit 的身份目录，再跑：
node dsh-ide-plugin/scripts/probe-packed-install.test.mjs
# 修复前：断言读到别人的目录 → AssertionError 'closure extraction includes the transitive peer dep'
```

**第 2 轮已做**：`probe-packed-install` 的断言从"枚举整个根"改为"只用本 fixture 的 archive 身份目录"。

**第 3 轮根治**：

1. `shared/host-package.mjs` 新增 `extractionRoot()`，支持 `DSH_IDE_HOST_PACKAGES_DIR` 覆写；非空且 `isAbsolute` 才生效，否则回落 `%TEMP%/dsh-ide-host-packages`。
2. `scripts/dsh-probe-plugin.mjs` 为每个探针设 `DSH_IDE_HOST_PACKAGES_DIR` 到 `<probeHome>/host-packages`，与 `DSH_HOME` 同生命周期。
3. `probe-packed-install` 用同一个 `extractionRootDir()` 读回自己的根，因此共享模式与隔离模式都通过。

**验收证据（第 3 轮实测）**：

```powershell
node dsh-ide-plugin/scripts/probe-packed-install.test.mjs        # 共享模式 OK
$env:DSH_IDE_HOST_PACKAGES_DIR="$env:TEMP\dsh-isolated-probe-test"
node dsh-ide-plugin/scripts/probe-packed-install.test.mjs        # 隔离模式 OK，写入覆写根
node scripts/dsh-quality.mjs                                     # 92/92 passed, exit 0
node scripts/dsh-probe-plugin.mjs                                # 结束后 probe-home 残留 = 0
```

**边界实测**（记入 §3a）：空串、全空格、相对路径均忽略覆写并回落；不存在盘符则跳过候选并报文档化错误。

---

### DSH-014 · 未入库运行时源文件与导入目标规模失控（RC-03 的真实体量）

| 字段 | 内容 |
|---|---|
| 类型 | 隐藏-死代码粘连 |
| 状态 | **已根治**（第 6 轮；残留 3 项 vendored 源另立 DSH-015） |
| 优先级 | P0 |
| 根因簇 | RC-03 |
| 影响面 | **任一干净 clone 都无法编译**：214 个未入库源文件、512 个未入库导入目标 |

**最小复现**：

```powershell
node dsh-ide-plugin/scripts/probe-untracked-source.test.mjs
# → 列出 untracked source: … / untracked import target: …
```

**规模（第 5 轮实测）**：

| 阶段 | 状态 |
|---|---|
| 第 4 轮首次发现 | 727 个未入库源 + 512 个导入目标 |
| 第 5 轮恢复被误删的 tracked 文件后 | **214 个未入库源**（`dsh/` 66 · `src/` 19 · 插件探针 3）+ **512 个导入目标** |

**第 5 轮已做**：

1. 按 [ADR-001](./adr/ADR-001-仓库边界.md) 恢复 **1 058 个被误删的 tracked 文件**（只动删除，不动修改），`git diff --diff-filter=D` 归零。
2. `probe-untracked-source.test.mjs` 从运行时探针线中移出，改为**独立仓库卫生门禁**（`scripts/dsh-probe-plugin.mjs` 的 `skip` 集合），理由：它需要 git 索引，插件运行时的门禁不应因仓库状态而失败。
3. 修掉 `src/vs/platform/dsh/electron-main/dshLink.ts` 的 BOM（首字节 `ef bb bf` → `2f 2a`）。

**第 6 轮根治**：

1. 88 个新增源文件逐个 `git add -N`（先 dry-run 审计：0 个 `lib/`、`dist/`、`out/`、`*.map` 生成物）。
2. 守卫扩展两处覆盖：`.css` 加入可解析扩展名（`ui-*` 组件直接 import `*.module.css`），并识别副作用导入 `import '…'`。因此又补入 17 个真实目标（含 2 个 `src/vs/.../media/*.css`）。
3. 找到剩余 3 项的**真实根因**：`dsh/settings`、`dsh/interaction` 是**指向 `.build/dsh-source` 的 junction**，被 `.gitignore:101 /dsh/*` 有意排除（而 `dsh/client/**` 在 102-103 被反向纳入）。守卫据此区分「本仓源」与「vendored 源」，后者只报告不判失败，并另立 DSH-015。

**收敛过程（每步实测）**：727 → 214 → 88 → 0 个本仓未入库源；512 → 101 → 30 → 0 个本仓未入库导入目标。

**验收证据（第 5 轮）**：

```powershell
git diff --diff-filter=D --name-only   # → 空（0 个删除）
node scripts/dsh-quality.mjs           # 92/92 passed, exit 0
node dsh-ide-plugin/scripts/build-plugin.mjs --no-probes   # exit 0, 3782 files
node build/next/index.ts transpile     # exit 0
```

---

### DSH-015 · 3 个 vendored 源只经 junction 存在，干净 clone 无法解析

| 字段 | 内容 |
|---|---|
| 类型 | 依赖问题 |
| 状态 | **未决—构建前置**（第 7 轮改判；代码侧不改，见下方裁定表） |
| 优先级 | P1 |
| 根因簇 | RC-01 |
| 影响面 | 干净 clone 没有 `.build/dsh-source`，`dsh/settings/**` 与 `dsh/interaction/**` 整棵树都不存在 |

**最小复现**：

```powershell
node dsh-ide-plugin/scripts/probe-untracked-source.test.mjs
# → WARN vendored-junction imports: 3
#   dsh/settings/settings/tests/live-config.ts
#   dsh/settings/settings/src/schema.ts
#   dsh/interaction/user-questions/src/timed-wait.ts
git check-ignore -v dsh/settings/settings/src/schema.ts   # → .gitignore:101:/dsh/*
```

**期望 vs 实际**：期望 `dsh/client/**` 的测试导入本仓内的设置/schema 实现；实际它们穿过 junction 指向上游 checkout。

**第 7 轮裁定（实测，改判为「未决—构建前置」）**：

| 对象 | 导入者数 | 其中 product | 裁定 |
|---|---:|---:|---|
| `dsh/settings/settings/src/schema.ts` | 451 | 356 | 全上游配置底座（account/api/boot/client…），不可复制进本仓（双实例，违反不变量 I2） |
| `dsh/settings/settings/tests/live-config.ts` | 36 | 0 | 纯测试辅助 |
| `dsh/interaction/user-questions/src/timed-wait.ts` | 4 | 1（上游 index.ts） | 上游产品文件 |

`scripts/ensure-dsh-source.mjs:25-26,93,177` 要求 `DSH_SOURCE=<checkout>`：不是干净机可自产，构建 `dsh/client` 的前置条件就是这份 checkout。

第 7 轮曾把 `dsh/client/ui-user-questions/tests/browser-plugin.client.spec.ts:11` 的跨仓相对导入改成包名导入，结果被实测打回并已还原：上游同一 spec 在 checkout 里原样跑出 32/32 passed，样板本来就是跨仓相对路径。

第 7 轮建立的可执行验证路径：上游 `timed-wait.spec.ts` 6/6 passed 作基座；而 `dsh/client` 的 in-tree spec 在本仓跑不起来（解析不到 `@deepseek-ai/cordis`），只在上游 checkout 里可跑 —— 这正是本条的失败面。

未决原因：要么把「必须先有 DSH checkout」写成构建前置并进文档，要么为 `dsh/client` 建立可解析工作区（成本待评估）。两条都需用户定夺范围。

---

### DSH-016 · ROOM-001 台账目标目录无标记命中（实现被裁 vs 台账过期未定）

| 字段 | 内容 |
|---|---|
| 类型 | 隐藏-契约漂移 |
| 状态 | **不修—误报**（第 16 轮实测推翻：ROOM-001 台账描述准确） |
| 优先级 | P3 |
| 根因簇 | RC-02 |
| 影响面 | 若 `contrib/modernUI/**` 已被裁掉，台账 HOOK-014 / PEEL-002 的"上游实验"前提就不成立；若只是改了实现方式，台账描述过期 |

**第 16 轮复核结论：本条是我的误报，不是台账漂移。**

第 9 轮我写下的"零命中"来自 PowerShell 的大小写陷阱：`Select-String -Pattern 'modernUI'` **默认大小写不敏感**，但它同时受 `-List` 与路径通配影响，我当时用 `-Path <目录>` 形式导致未递归，返回空即被我误读成"实现被裁"。

本次用逐文件遍历复核：

| 检查 | 结果 |
|---|---|
| `contrib/modernUI/**` 文件数 | **29** |
| 含 `modernUI`/`ModernUI` 标识的文件 | **18**（`modernUI.contribution.ts`、`commandCenter.css`、`editorBorder.css`、README/CSS_PERFORMANCE 等） |
| 是否注册进工作台 | `workbench.common.main.ts:338` → `import './contrib/modernUI/browser/modernUI.contribution.js'` |
| 台账所称"DSH 强制开"是否成立 | 成立：`layout.ts:732` → `if (DSH_FORCE_MODERN_UI) {` |

**台账 `contrib/modernUI/**` ｜ 上游实验；DSH 强制开 ｜ ROOM 外依赖，不迁** —— 描述与代码一致。本条撤销，不产生任何修改。

**当初的最小复现（会误判，勿用）**：

```powershell
Test-Path src/vs/workbench/contrib/modernUI                     # → True（目录在）
Select-String -Path src/vs/workbench/contrib/modernUI -Pattern 'modernUI' -List   # → 无命中
git grep -l -- DSH_FORCE_MODERN_UI -- src                        # → 2 个文件（钩子仍在）
```

**期望 vs 实际**：台账把 `contrib/modernUI/**` 记为 "ROOM（上游实验，DSH 强制开）"；实际该目录里找不到 `modernUI` 字面量，需确认是目录内容已被替换还是台账描述过期。

---

### DSH-017 · 可撕判定尚未做删除演练验证

| 字段 | 内容 |
|---|---|
| 类型 | 隐藏-契约漂移（验收口径） |
| 状态 | **部分完成**（第 15 轮：3/3 类代表均已演练+有守卫；其余 20 行仍未逐行演练） |
| 优先级 | P2 |
| 根因簇 | RC-02 |
| 影响面 | `docs/补丁处置表.md` 的 A/B/C「不可撕」判定来自依赖分析，不是分支删除 + 回归实验的结论 |

**最小复现**：

```powershell
# 当前只有存在性/标记核对，没有删除演练：
Select-String -Path docs/补丁处置表.md -Pattern '删除演练'
# → 只有文末的"尚未经过删除演练验证"声明
```

**第 10 轮演练结果（实测，可复跑）**：

| 代表 | 演练方式 | 结果 | 判定 |
|---|---|---|---|
| **C 类** HOOK-020（`build/next/transpile.ts` 的 side-effect CSS 保留） | 让 `preserveSideEffectCssImports` 直接返回 esbuild 输出（钩子失效） | `node --test build/next/test/transpile.test.ts` → **4 通过变 3 通过 1 失败**，红在 `preserveSideEffectCssImports reinjects blanked CSS import lines` | **不可撕（有回归证据）** |
| **A 类** HOOK-012（`auxiliaryBarPart.ts` 最小宽度 360） | 改回上游默认 170 | `node build/next/index.ts transpile` → **exit 0**；`git grep` 全仓**无任何检查引用 `minimumWidth.*360`** | **不可撕，但当前无自动回归守卫**；撕掉只会在真机上表现为对话被裁切 |
| B 类 HOOK-018（`workbench.startupEditor` 默认 `none`） | 未演练 | — | 待做 |

**第 11 轮补做**：

| 项 | 动作 | 证据 |
|---|---|---|
| HOOK-012 补守卫 | 新增 `src/vs/workbench/browser/parts/auxiliarybar/test/browser/dshAuxiliaryBarMinimumWidth.test.ts` | 回退到 `= 170` 时，其中 `binds` 与 `noLiteral` 两条断言**同时变红**（已实测），还原后全绿 |
| HOOK-012 单一真相源 | 发现 `360` **原本有两处**（`dshSidebarLayout.ts` 的 `DSH_CHAT_MIN_WIDTH` 与 `auxiliaryBarPart.ts` 的字面量），已改为引用常量 | `out/…/auxiliaryBarPart.js` → `this.minimumWidth = DSH_CHAT_MIN_WIDTH`；`out/…/dshSidebarLayout.js` → `const DSH_CHAT_MIN_WIDTH = 360` |
| HOOK-018 覆盖调查 | — | `git grep` 在 `src/vs/workbench/**/test/**` 中**无任何 `startupEditor` 引用**，同样处于"无守卫"状态 |

**第 15 轮补做（B 类）**：新增 `src/vs/workbench/contrib/welcomeGettingStarted/test/browser/dshStartupEditorDefault.test.ts`，
通过 **configuration registry**（运行时同一可观测面）断言四条：

1. `workbench.startupEditor` 已注册；
2. **默认值是 `'none'`**（回退到上游启动页即红）；
3. `none` 仍是可选枚举成员；
4. `scope` 未被悄悄改成 global-only。

**验收命令与输出**：
```powershell
node build/next/index.ts transpile
# → exit 0；out/…/gettingStarted.contribution.js:285 → "default": "none"
node scripts/dsh-quality.mjs
# → 94 offline probes passed, exit 0
```

**至此三类代表各有一个可执行守卫**：A 类 HOOK-012（最小宽度常量）、B 类 HOOK-018（启动编辑器默认值）、C 类 HOOK-020（side-effect CSS 保留）。

**还原验证**：两个演练均用 `.drill-backup` 还原，`git status` 对两文件为空；`out/` 中 `this.minimumWidth = 360` 已确认为 360；仓库内 `*.drill-backup` 残留 **0**。

**下一步验证手段**：① 给 HOOK-012 补一条可执行守卫（例如断言 `AuxiliaryBarPart.minimumWidth === 360`），否则它只是"口头不可撕"；② 补 B 类 HOOK-018 演练；③ 其余 20 行按同样方式排期。

---

## 3. 关系边列表

| 源 | 目标 | 关系类型 | 说明 |
|---|---|---|---|
| DSH-004 | DSH-005 | 共享根因 | 同一份"安装物布局"假设被代码与 fixture 各写一遍，两者不会一起失败 |
| DSH-004 | DSH-006 | 因果触发 | 未安装 → 冷 profile 路径从未被真实走过 → 缺陷长期不被发现 |
| DSH-005 | DSH-006 | 因果触发 | profile 里没有插件 → 只能靠 fixture 造布局 → fixture 成为唯一"证据" |
| DSH-001 | DSH-002 | 同源 | 同一批文档/同一次未提交的删除操作导致 |
| DSH-007 | DSH-008 | 同源 | 同一类"未入库文件参与运行时" |
| DSH-005 | DSH-010 | 同源 | 同一个 fixture 伪造手法，两处探针各写一遍 |
| DSH-004 | DSH-011 | 因果触发 | 根治动作引入闭包解压，才产生临时目录回收问题 |
| DSH-009 | DSH-012 | 共享根因 | 都属"配置层声明了但没真正接上"的表面 |
| DSH-011 | DSH-013 | 同源 | 同一个临时目录根：一个管回收，一个管隔离 |
| DSH-007 | DSH-014 | 共享根因 | DSH-014 是 DSH-007 的整体测量：同一个"新增文件没入库"行为，规模 214+512 |
| DSH-014 | DSH-001 | 同源 | 同一批未提交的工作树操作同时删了 1 058 个 tracked 文件、留下 214 个新增源 |

---

## 3a. 已排查但不予登记（防重复劳动）

| 疑点 | 排查命令 | 结论 |
|---|---|---|
| 探针运行器结束后 `%TEMP%/dsh-ide-probe-home-*` 残留 | `node scripts/dsh-probe-plugin.mjs; Get-ChildItem $env:TEMP -Directory -Filter 'dsh-ide-probe-home-*'` | **不是缺陷**：第 3 轮观察到的 2 个残留来自在质量门运行**期间**并发启动的另行验证（`Get-ChildItem $env:TEMP -Directory -Filter '*' -ErrorAction SilentlyContinue \| Select-Object -ExpandProperty Name` 显示 `builtin-runtime`），运行器自身 `rmSync(isolatedRoot)` 执行后残留数为 **0**；且残留目录可正常删除（权限不是原因）。 |
| `DSH_IDE_HOST_PACKAGES_DIR` 指向不存在盘符 | `DSH_IDE_HOST_PACKAGES_DIR=Z:/nonexistent-abs` 后解析宿主包 | **符合预期**：`mkdirSync(recursive)` 失败 → 该候选跳过 → 报文档化错误 `cannot resolve Host package`。 |
| `DSH_IDE_HOST_PACKAGES_DIR` 为空串 / 全空格 / 相对路径 | 三者分别解析 | **符合预期**：`isAbsolute` 校验后忽略覆写，回落到 `%TEMP%/dsh-ide-host-packages`。 |

---

## 4. 条款对齐（AL）

> **来源**：权威链 §1 → 架构文档（目标态）→ 重构方案（执行序）→ 本台账。
> **分类**：C 契约一致（与代码不符即缺陷）· T 目标态（未施工，进波次前严禁标冲突）· D 现状描述（与实测不符即改文档）。
> **状态**：已落实（静态一致）· 部分落实 · 冲突 · 需验证 · 不落实（附理由）。
> **本波次**：**S0 文档基线收口 —— 已收口（2026-12-13）**。本波 7 条 AL 全部「已落实」、冲突 0；S0 门禁 8 条全绿（见判决书 §二）。**S1 准入条件已满足**。

| ID | 来源 | 要求摘要 | 类别 | 落实情况 | 证据位置 | 冲突对象 | 状态 | 影响面 | 优先级 |
|---|---|---|---|---|---|---|---|---|---|
| AL-001 | S0 / B-1 | docs/architecture/ 与 DSH-IDE-重构方案.md 纳入版本控制（clean clone 即丢） | T | **已落实**（本轮，用户批准）：两份均已 git add -N，tracked=yes | docs/architecture/DSH-IDE-架构文档.md tracked=yes 52 603 B；DSH-IDE-重构方案.md tracked=yes 15 468 B；git status 显示两者为 A | — | 已落实 | 权威链第 2、3 环在干净 clone 中可重建 | P0 |
| AL-002 | S0 / B-2 | 两份文档写进 README §1 权威表，标注「架构目标态唯一源」「执行序」 | C | **已落实**（2026-12-13 本轮）：表内新增 #12、#13 两行，并补「权威链」一段 | `docs/README.md:58`（#12 架构文档，含"架构目标态唯一源"）、`docs/README.md:59`（#13 重构方案，含"执行序：S0–S4"）、`docs/README.md:63`（权威链段） | — | 已落实 | 权威链可自上而下追 | P0 |
| AL-003 | S0 / B-3 | 方案波次 W0–W4 改称 S0–S4，与 `workbench/w1–w4` 脱钩 | C | **已落实**（本轮）：`\bW[0-4]\b` → `\bS([0-4])\b`，33 处全部改名（21 行受影响），行数 182→182 不变 | 方案 `:46/:48/:51`（流程图）、`:56`–`:60`（波次表）、`:68/:80/:94/:108/:119`（五节标题）、`:62/:78/:92/:106/:117/:129`（验收句）、`:156/:182`（风险与收尾）；`Select-String -Pattern '\bW[0-4]\b'` → **0 命中** | AL-002（已解决：两侧命名一致） | 已落实 | 波次准入可与 workbench/w1–w4 历史脱钩 | P0 |
| AL-004 | S0 / B-4 | 修判决书三处内部矛盾：①头部轮次 ②B 类 HOOK-018 与 §三结论不一致 ③附录命令输出 | C | **已落实**（本轮）：①头部改为「首版第 12 轮；已增量更新至第 25 轮」 ②§八 HOOK-018 由「无守卫」改为「有守卫」，与 §三 一致 ③新增「附录命令时点声明」，明确其为第 16 轮末次实测、S0 收口须重跑 | 改前 `判决书:3` 含「第 12 轮」孤立表述、`判决书:78` 含「仍无守卫」；改后 `判决书:3` 为「首版第 12 轮；…更新至第 25 轮」、`判决书:78` 为「有守卫 ✅」、`判决书:89` 为时点声明；`Select-String -Pattern '仍无守卫'` → **0 命中**；守卫文件 `Test-Path src/vs/workbench/contrib/welcomeGettingStarted/test/browser/dshStartupEditorDefault.test.ts` → True | AL-005（已解决：守卫确已落地） | 已落实 | 判决书可作为验收依据 | P0 |
| AL-005 | S0 / B-5 | 建 WI→DSH 映射表护住 51 条 WI 历史（现仅存 workbench/w4 的 9 处引用） | T | **已落实**（本轮）：新增 §5「WI → DSH 映射表」，共 51 行，摘要逐条取自 HEAD:docs/known-issues.md | 新增段在 known-issues.md:639 起，表头 :646；行数统计为 51；列数校验 4 列一致；来源核验：git grep 得 52 个 distinct id（WI-001–052），HEAD 登记册共 126 处引用 | AL-001（同文件已跟踪，无冲突） | 已落实 | 历史 WI 编号可在现行登记册中追溯 | P1 |
| AL-006 | S0 / B-6 | 校正方案内 tgz 体积、探针数、client.js 行数等现状数字 | D | **已落实**（本轮）：R-03 由「91 项探针」改为「97 个探针 + 计数口径」；另两项经检索方案内不存在，无需校正 | 方案 `:74` 改前为「91 项探针归组」、改后为「97 个探针归组 … 共 97 个 … 离线门禁实跑 94 个」；实测 `probe-*.test.mjs` = 97、`dsh:quality` = 94 passed、tgz = 51 482 233 B、`catalog/client.js` = 2 111 行 | AL-003（同文件，先完成改名） | 已落实 | R-03 施工规模与实测一致 | P1 |
| AL-007 | 方案 R-11 | client.js 行数表述（2113 → 2207） | D | **已落实**（本轮）：按用户裁决改为**锚定式可复核表述**，不再写裸数字；并在台账 §0 立「体量条款三要素」规矩 | 方案 :89 改为「约 2.2k 行 / 82 KB … 体量锚定：工作树 2026-12-12 21:23；wc -l = 2 207、非空行 = 2 113、HEAD wc -l = 2 038、numstat = +213/−44」；四种口径已实测复现，算术 2 038+213−44 = 2 207 | AL-006 | 已落实 | 消除口径漂移引发的重复争议；不影响 S1 拆分方案 | P3 |
| AL-008 | S1 / R-09 | 以 dshProtocol.ts 为唯一真源生成插件侧 peer/paths.mjs，删除手工镜像，生成步骤进构建链 | C | **已落实**（本轮）：生成器 scripts/gen-peer-paths.mjs 上线；peer/paths.mjs 改为生成物（头部标注 GENERATED）；drift 检查已接入 dsh:quality 链 | 生成器：`node scripts/gen-peer-paths.mjs` → `wrote peer/paths.mjs (10 paths, root /dsh-ide)`；幂等验证两次生成字节相同（SHA256 一致）；`--check` → `OK peer/paths.mjs up to date`；构建链 package.json dsh:quality 改为「gen-peer-paths --check && dsh-quality」；两侧守卫 probe-protocol-single-source → 10 paths identical；**端到端反证**：手改 notify 为 /ide/notifyZ 后 --check exit 1、协议探针 exit 1 并报 mismatched=notify:/ide/notifyZ!=/ide/notify | AL-008 前身（本轮已关闭） | 已落实 | 「唯一真源」由生成器 + 双重守卫落实，不再靠注释约定 | P1 |
| AL-009 | S1 / R-12 | 把 dsh-ide 写进 profile dependencies，插件落点纳入包管理器管辖（架构 §6.9#3） | T | **脚本已落实 / 仓外动作待用户执行**（业主裁决选 ②） | **业主裁决原文**：「R-12：选 ② —— 只批脚本，默认 dry-run，`--apply` 才写，带备份与回读校验，幂等；真实 profile 由我手动执行一次。」**已交付** packages/host/scripts/write-profile-dependency.mjs。**三道闸逐条实测（在 %TEMP% fixture 上，真实 profile 全程未触碰）**：①dry-run 默认——输出 target 路径与 fragment，`Get-FileHash` 前后一致证明未写，exit 0；②--apply——生成 `package.json.bak-2026-12-13T12-03-06-172Z`，写入后回读校验 dependencies[dsh-ide]=1.0.0-dev.2 且 dsh-context@0.94.0、dsh-rewind-plugin@0.28.0 逐键未变，exit 0；③幂等——同版本再跑输出「already registered … nothing to do」exit 0；不同版本（0.0.1-old）再跑 exit 1 报「refusing to overwrite」，文件内版本保持 0.0.1-old 未被覆盖。**过程中发现并修复一个真实缺陷**：脚本原不处理 UTF-8 BOM，带 BOM 的 package.json 会误判为「invalid JSON」；已改为解析前剥离 BOM、写回时保留原 BOM 约定。**真实 profile 现状**：dependencies 仅 dsh-context 与 dsh-rewind-plugin，dsh-ide 不存在；用户执行 `node packages/host/scripts/write-profile-dependency.mjs --apply` 一次即可 | DSH-006（同一事实）；**业主 2026-12-14 答复：接受当前定性** | 部分落实 | 盲区可在用户执行一条命令后关闭；不阻塞 S2 | P1 |
| AL-010 | S1 / R-06 | 插件整体迁入 packages/host | T | **已落实**（用户裁决 A，第 57 轮结案）：搬迁零语义影响，判据口径已永久改写 | 搬迁：git mv 165 tracked + app/3722 + dist/2 + node_modules/6；新增 scripts/_paths.mjs 收敛 A 类 10 + C 类 3 处；修复 30 个探针路径深度（含 TDZ、repo/repoRoot 别名、../.. 合并式）。**新判据（唯一有效口径）**：①同源双包逐文件哈希差集 = 已知路径修复集——对照快照包 51,482,443 B / f06913a7 与实验包 51,482,443 B / b43b09a4，大小与文件数均相同，差集恰 3 个：catalog/client.js、LAYERS.md、README.md，全为 dsh-ide-plugin→packages/host 的 token 替换；②同一源码连续两次打包 SHA 相同（B43B09A4 两次一致）。**旧口径已废弃**：51 482 233 基线经 §7 证伪——快照源码 paths.mjs 1311 B/mtime 16:30:01 而 tgz 内 1109 B/mtime 16:20:44，晚 9 分钟，不同源。dsh-quality 98/98 exit 0；probe-untracked-source 16998 | AL-011、AL-012、AL-013 | 已落实 | 结构边界第一步完成；判据口径改写为可复用规则 | P0 |
| AL-011 | S1 / R-07 | 建 packages/ide/package.json + 构建入口；引擎暂留根 src/，以相对路径引用（P1） | T | **已落实**（本轮）：薄壳建成，三条验收全过 | 新增 packages/ide/package.json：private true、version 1.0.0-dev.2（与 host 锁步，实测 lockstep=True）、声明 dsh.module=ide 与 boundary 说明。**验收1** git ls-files packages/ 恰 2 个 package.json（host + ide）；**验收2** dsh-quality 98/98 exit 0、0 fails；**验收3** tgz SHA 建前建后均 B43B09A4，大小 51 482 443 完全不变（ide 未进包）。**不做项已遵守**：未加入 pnpm-workspace.yaml（检索无命中）、未迁 src/ 引擎、未改构建链。文档同步：docs/README.md 新增仓库顶部地图并修复 3 处失效链接（残留 0）；架构 §3.1 :91 由「现 dsh-ide-plugin/ 全量迁入」改为「原 dsh-ide-plugin/（R-06 已迁入）」 | AL-010（R-06 已完成）、AL-012（R-08 以本项为前置） | 已落实 | 两模块在包层面成立；R-08 boundary-lint 可开工 | P0 |
| AL-012 | S1 / R-08 | 边界原生 lint：packages/ide 不得引用 packages/host，反之亦然；排除协议生成产物。验收：boundary-lint 无告警；跨模块 import 报错可见 | T | **已落实**（本轮）：三条规则建成静态守卫并接入门禁 | 新增 packages/host/scripts/probe-process-boundary.test.mjs，三条规则：src ↛ packages/host、packages/host ↛ src、packages/host ↛ packages/ide（ide 与 src 同侧，架构 §3.2 P1，允许互引）。**实现取舍**：R-08 原文要求 no-restricted-imports，但两模块间实际用相对路径互达（bare specifier 无法表达同级目录且 ide 不在 workspace），故以静态相对导入图断言实现，并在文件头写明理由。**扫描面**：src 7023 文件 / packages/host 155 / packages/ide 0。**反证三条全部成立**：src/x/a.ts -> ../../packages/host/y/b.mjs → exit 1 报 src -> packages/host；packages/host/y/b.mjs -> ../../../src/x/c.ts → exit 1；-> ../../ide/d.mjs → exit 1。**门禁**：dsh-quality 98→99 passed，probe-process-boundary 被 runner 自动发现并执行 | AL-011（R-07 已完成）、AL-024（S2 依赖边界成立） | 已落实 | 跨模块 import 越界在门禁即红；架构 §12 的 boundary-lint 组由空缺变为有实现 | P1 |
| AL-013 | S1 / R-11 | catalog/client.js 拆分：按实测七簇切分，client.js 变生成物，零字节差验收 | T | **已落实**（本轮完成 R-11 第一轮：拆分脚本 + 字节比对，未改一行逻辑） | **七簇（逐行核验，全部落在声明起始行）**：00-prelude 1–53 / 10-i18n 54–134 / 20-workspace-launch 135–328 / 30-catalog-ui 329–858 / 40-composer 859–1365 / 50-face-dnd 1366–1763 / 60-bridge-apply 1764–2207。**行尾**：CRLF 0、独立 CR 0、LF 2207，纯 LF。**交付**：packages/host/catalog/src/ 七个分片；packages/host/scripts/build-catalog-client.mjs（三种模式：--extract 引导切分、--write 重建、默认 assert 比对）。**验收1 零字节差**：assert 输出「OK catalog/client.js matches 7 fragments byte-for-byte (82152 B)」；git diff --no-index 对拆前快照零差异；SHA 两侧均 8932E33C541759DCC7577F8CC244A1B4F6C4EA4A179211CC1953EA0B9A0AD39B。**验收2 反证**：在 10-i18n.js 注入 `// DRILL` 后 assert exit 1 并报「first mismatch at line 54」，还原后 exit 0。**验收3 二次构建确定性**：连续两次打包 SHA 均 665F3608…5607。**门禁**：99/99 exit 0；assert 已接入 dsh:quality 链首。**过程中修复的真实缺陷**：①files[] 含 catalog/** 导致七个分片被打进产品包（体积 +22500 B），已加 "!catalog/src/**" 排除，包内 catalog/src 文件数由 7 降至 0、包内文件数回到 3782；②三个探针（idle-cost / reversibility-audit / runtime-style）会连带扫描 catalog/src 造成重复计数，已分别排除该目录或改扫组装后的 client.js。**当前 tgz**：51 482 458 B / 3782 files；与 R-06 基线的内容差异 4 个且全部可解释：package.json（本轮新增排除项）、catalog/client.js（与快照零字节差）、README.md 与 LAYERS.md（R-06 的路径 token 替换） | BLOCK-01、BLOCK-02、CORR-01 | 已落实 | 拆分手法可回滚（删脚本 + 写回源码）；产物零字节变化；构建源不再进包 | P1 |
| AL-014 | 交付物 / 可逆性审计表 | 需列出裸注册清单与包裹情况（六份交付物之一），此前仅有 4 轮 load→dispose 探针，无逐站点清单 | C | **已落实**（本轮）：新增 probe-reversibility-audit.test.mjs，逐站点枚举 22 处注册并标注 wrapped / allowed / BARE | 运行输出：`summary: 22 registrations — wrapped 17, allowed 5, BARE 0`；BARE 原为 4（launch/launch.mjs:106/109/116、launch/lifecycle.mjs:97），经核实均为「短于进程生命周期」或「不可取消的一次性升级延时」，已入 ALLOW 并附理由；反证：临时副本移除 clearTimeout 后 exit 1 并报 inbox.mjs:97/:203/:364 为 BARE | 无 | 已落实 | 六份交付物之一补齐；新裸注册无法溜进（ALLOW 需带理由） | P1 |
| AL-015 | 交付物 / 死代码与冗余依赖表 | 六份交付物之一：需给出死代码与冗余依赖清单 | C | **已落实**（本轮静态取证）：48 个运行时模块**全部有真实 import 或文档化的加载路径**，无死模块；3 个 peerDependencies **全部在用**，无冗余依赖 | 模块引用：对 48 个运行时模块逐个做 import/require 语句匹配，唯一两个“零 importer”均非死代码——index.js 为包入口（package.json main/exports["."] = ./index.js），catalog/client.js 由 DSH 客户端按 exports["./client"] = ./catalog/client.js 加载（build-plugin.mjs:233 亦强制其存在）；peer 使用点：schemastery → config.mjs:11 importHostPackage；dsh-tools → agent/tools.js:57 api.defineTool；dsh-subprocess → launch/scrub-env.mjs:46 await import | 无 | 已落实 | 六份交付物之一补齐；可作为后续删除演练的基线（当前无可删项） | P2 |
| AL-016 | 交付物 / 落实决策记录 | 六份交付物之一：采纳与否决都要留痕，不得覆盖文档明确契约 | C | **已落实**（本轮）：新增 docs/落实决策记录.md（索引）+ ADR-002（协议真源生成）+ ADR-003（体量数字口径）；既有 ADR-001 纳入索引 | 文件：docs/落实决策记录.md（索引三节：已记录决策 3 条 / 已裁决无需 ADR 3 项 / 尚未决策 5 项）；docs/adr/ADR-002-协议真源生成.md；docs/adr/ADR-003-体量数字口径.md；链接校验：三个 ./adr/*.md 目标均 Test-Path=True；未新建平行台账（正文只在 adr/，索引与 AL 只引用） | 无 | 已落实 | 六份交付物之六补齐；S1 五项阻塞原因有单一记载处 | P1 |
| AL-017 | 交付物 / 文档更新记录 | 六份交付物之一：需单列本轮文档改动 | C | **已落实**（本轮）：见 docs/落实决策记录.md 与本表；逐文件改动清单以 git status 为准 | 本轮新增 docs/落实决策记录.md、docs/adr/ADR-002/003；修改 docs/known-issues.md、docs/DSH-IDE-重构方案.md、docs/README.md、docs/判决书.md、**packages/host/peer/paths.mjs**（原记 `dsh-ide-plugin/peer/paths.mjs`，R-06 搬迁后路径已变）、package.json、scripts/gen-peer-paths.mjs、3 个探针；git status 可核对 | 无 | 已落实 | 六份交付物全部到位 | P2 |
| AL-018 | S0 / R-01 | 上游聊天 / 浏览器 / 终端 import 图：遍历八区反向 import；列出仍可达入口、空转桩、被 DSH 侧引用的服务 | T | **已落实**（本轮补齐第三项）：import 图 + 可达入口表 + DSH 侧反向引用清单三项齐全 | 规模：contrib/chat 756 / platform/chat 6 / inlineChat 12 / inlineCompletions 3 / contrib/browserView 62 / platform/browserView 58 / services/browserView 1 / chatAgentTools 101 文件。**入口**：common.main.ts 直接 import chat.contribution、chat.shared.contribution、chatSessions、chatContext、interactive 各 1 处、inlineCompletions 3 处；desktop.main.ts import browserView 2 处；chatAgentTools 经 terminal.all.ts:18；inlineChat 无入口 import。**DSH 侧反向引用（7 处、5 个文件）**：dshChatHost.ts:6、dshViews.contribution.ts:13-14、dshToggleChat.ts:12、dshViewLayoutContribution.ts:12、nullChatProductServices.ts:11-13 —— 依赖符号为 ChatViewId、ChatViewContainerId、ChatUpdateRequiredView、IQuickChatService、IVoiceChatService、IChatPetService。**空转桩**：inlineChatSessionServiceStub.ts:14-16 + :25 throw | 无 | 已落实 | 裁剪前必须先解掉这 7 处 DSH 依赖，否则 R-20/R-22 会断链 | P1 |
| AL-019 | S0 / R-02 | chat 本地改动文件迁移清单：逐个标注随上游删除 / 迁移到 contrib/dsh / 重写 | T | **已落实**（本轮）：13 个文件逐行核对并按三分类处置 | 新增 docs/chat迁移清单.md；扫描 git grep -l -E DSH_IDE_ NNN DSH-IDE NNN isDshIdeShell NNN openIdeFile 于 contrib/chat 得 13 文件（架构 §10.5 记约 15）。逐行核对：12 处为注释或版权头，1 处为真实配置项 dsh.hostBaseUrl（chat.shared.contribution.ts）。处置统计：随上游删除 10、迁移到 contrib/dsh 2、混合 1、重写 1。风险两处：chat.shared.contribution.ts 的 dsh.hostBaseUrl 与 sessionTypeAvailability.ts 的 Host connect 指向，R-22 裁剪前必须先迁移 | AL-018（R-01 已完成）、AL-033（R-22 依赖本清单） | 已落实 | R-22 有了逐文件处置表，并标出两处必须先迁移项 | P1 |
| AL-020 | S0 / R-03 | 97 个探针归组：逐项归入 host-offline / ide-build / joint-live（架构 §12）；标出缺失的边界、台账、壳探针 | T | **已落实**（本轮）：100 个 probe-*.test.mjs 逐项归组，并标出架构 §12 中缺探针的三组 | 新增 docs/探针归组表.md（114 行）；实测 probe-*.test.mjs = 100，dsh-probe-plugin.mjs skip 表 5 项（probe-bridge.mjs、probe-launch-focus、probe-apps、probe-ide-cdp-blank、probe-untracked-source），离线门禁实跑 97。归组实测：host-offline 89、ide-build 9、joint-live 2，合计 100。缺失组：boundary-lint、stock-registry、overlay-verify 三组无独立探针，分别属 R-08、R-25、R-18 施工产物 | AL-038（R-27 依赖本表） | 已落实 | 探针数从方案原写 97 更新为实测 100 文件 / 97 实跑；三处缺失组已定位到负责条款 | P1 |
| AL-021 | S0 / R-04 | 现有前端分叉登记：对照 SOURCE.md，登记 11 个改动包的文件、标记、基线 commit、改动性质 | T | **已落实**（2026-12-14 收口）：文件、标记、改动性质三列齐备。§1 为分叉清单（14 包 48 文件），§4「改动性质」由 registry 的逐文件 `reason` 字段渲染，48/48 覆盖 100% | `docs/前端分叉登记.md` §1（清单）+ §4（改动性质，48 行）；`dsh/ide-overlays/client-overlays.json` 逐文件 reason 48/48；取数命令见文档首段（fetch-dsh-upstream + seal-client-baseline --diff） | AL-025（R-14 依赖本表） | 已落实 | R-14 迁入 overlay 有了逐文件清单；改动性质未定性，不能据此直接搬迁 | P1 |
| AL-022 | S0 / R-05 | 核实 ui-sidebar-browser 是否接受打开指定 URL 并导航的外部指令；不通则给出替代方案 | T | **已落实**（本轮）：通路成立，并发现一处施工前置 | 新增 docs/浏览器导航通路结论.md；能力证据：src/client/BrowserPage.ts 有 openRequested: (url: string) => void；url.ts 有 parseBrowserAddress / BrowserTarget / MAX_BROWSER_URL_LENGTH=16*1024；BrowserNavigation.ts、BrowserController.ts、IframeImpl.ts、ElectronWebViewImpl.ts、BrowserPersistence.ts 齐备。**障碍**：git ls-files 该包为 0 文件，git status 显示 ?? 未跟踪；但被 ui-chat package.json:80（workspace:*）、src/client/apply.ts:14、tsconfig.client.json 三处引用 | AL-031（R-20）、AL-032（R-21） | 已落实 | 承接方能力成立；但须先把该包纳入版本控制，否则 S3 拔浏览器后无人承接 | P1 |
| AL-023 | S1 / R-10 | borrow 服务单入口；验收：audit-borrow 区分 borrowed / shipped；无直读 DSH_IDE_BORROWED_* | T | **已落实**（2026-12-14 收口）：`scripts/audit-borrow.mjs` 已建，区分 shipped（14 in-tree 包 / 14.57 MB）与 borrowed（38 host 包），并断言 app 内无 host 包；env 名一致性守卫 probe-borrow-envelope 已在门禁内；extensions 侧直读保留（跨层墙不可消除，有守卫兜底） | `node scripts/audit-borrow.mjs` → OK (shipped / borrowed split consistent) / host packages absent from app: yes；提交 d19f7f15（R-19） | AL-010、AL-030 | 已落实 | env 名漂移从此会在门禁报红；「单入口」在 extensions 侧以同源约定 + 守卫实现，而非代码复用 | P1 |
| AL-024 | S2 / R-13 | 改动层目录骨架：`vendor/client`（只读上游）+ `ide-overlays` + 生成物 `client`；`client-overlays.json` 记录包、文件、基线 commit、指纹、分级 | T | **已落实**（BLOCK-03 裁决 B+哈希封存，本轮完成 C 范围：骨架 + 清单 + seal 脚本，不搬文件） | **三件套落地**：①`dsh/client/client-baseline.json` —— 基线哈希封存，实测 **80 包 / 3044 文件 / 326.1 KB**；②`dsh/ide-overlays/client-overlays.json` —— 覆盖层清单，按**文件**粒度记 3 包 / 9 文件，各带 class(patch) 与 reason；③生成物目录 `dsh/client` 保持原状（迁移留 R-14）。**`dsh/vendor/client` 未落盘**（A 方案被否：上游 `packages/client` 的 lib 实测 **82 包 / 90 MB**，入库与体积纪律冲突）。**seal 脚本**：`scripts/seal-client-baseline.mjs`，三模式 `--seal` / 默认 verify / `--diff`；从 `dsh/client/SOURCE.md` 读 dshTag 与 dshCommit（实测 dsh-v0.3.0-alpha.1 / 741a7ae1…），无 commit 则拒绝封存。**基线两次收敛（均为真实缺陷）**：①首版把 `.map` 也封存 → 报 2020 个「缺失」，因构建会剥离 source map，已排除 `.map`（2020→33）；②`ui-device-info` 上游有而本地无且零引用，已只封存本地存在的包（33→21）；③`ui-layout` 按 lib-manifest 的 note「ships src only」本无 lib，已排除（21→0）。**最终 verify**：diverged 9、absent 0。**门禁**：99/99 exit 0、0 fails；probe-untracked-source 17012 | BLOCK-03、D-01、D-02、D-03 | 已落实 | 90 MB 上游不落盘；分叉判定由哈希差集给出；干净机不再依赖 junction | P0 |
| AL-042 | 架构 §9.5 vendor 段 | 架构文档须与实际布局一致（D 类） | D | **已落实**（本轮改） | `docs/architecture/DSH-IDE-架构文档.md:387` 由「`vendor/client/` 干净上游，只读，同步而来（或直接用 .build/dsh-source）」改为「`client-baseline.json` 上游基线哈希封存（dshTag + dshCommit + 每包每文件 sha256），不落盘上游字节」，并在 `:388-390` 补三点理由：90 MB 实测、改没改用哈希比、能否重建靠 seal 先验哈希 | BLOCK-03 | 已落实 | 文档与实现同轨 | P2 |
| AL-025 | S2 / R-14 | 改动包迁入 overlay（原列名 11 包：connection、ui-workspace、ui-sidebar、ui-settings-general、ui-primitives、ui-reference、ui-chat、ui-dockkit、ui-conversation、ui-sidebar-right、ui-theme）——**2026-12-13 复核：实为 13 包 45 文件**，见 D-04 | T | **已落实**（2026-12-14 收口）：分叉集 13 包 45 文件（后因 R-16 加入 ui-layout 增至 **14 包 48 文件**），`client-overlays.json` 已按此重出；48 个文件已搬入 `dsh/ide-overlays/client/`；R-14 两笔提交落地（A `d6691fcd` 纯追平 / B `0e28f006` 覆盖层迁移） | `node scripts/materialize-dsh-client.mjs --check` → up to date (14 packages with overlays)；`node scripts/gen-client-overlays.mjs --check` → OK 14 packages / 48 files；`node scripts/check-client-pristine.mjs --ref d6691fcd` → OK pristine 1172 src files；A→B 往返 lib 2133/2133 哈希相同 | AL-024, AL-021, D-04 | 已落实 | 改动集中化，后续升级可定位；清单不再漏包 | P0 |
| AL-026 | S2 / R-15 | 编译后字节补丁上移 | T | **已落实**（2026-12-14）：四个被点名脚本经核验本就只读（0 处 writeFileSync），合并为 scripts/verify-client-overlays.mjs；唯一仍在写产物的 _tmp-patch-nav-lib.mjs 删除；共删 7 个脚本 | 方案 R-15，前置 R-14 | AL-025 | 已落实 | 运行期不 patch 产物 | P1 |
| AL-027 | S2 / R-16 | AppFrame fork 接管（改 ui-layout 的 AppFrame，替代 compose-shell） | T | **已落实**（2026-12-14）：ui-layout/src/client/AppFrame.tsx 改为整文件 portal 渲染器，index.ts 只改渲染出口，css 只留 fill/scroll；ctx.layout 服务面保持上游实现未自实现；ui-layout 恢复产 lib/ 并进 manifest | 方案 R-16，前置 R-14；架构 §9.4 已定「接管渲染，不接管服务」 | AL-025 | 已落实 | 布局套娃的根治点 | P0 |
| AL-028 | S2 / R-17 | 拆除 compose-shell（删 dsh/client/compose-shell/；删 build-compose-shell.mjs；清 dsh:quality 引用） | T | **已落实**（2026-12-14）：dsh/client/compose-shell/ 与 scripts/build-compose-shell.mjs 已删；5 处特例与清单条目已清；CLOSURE.md/README.md 已重写 | 方案 R-17；实测 dsh:quality 当前仍含 compose-shell 两步（输出 `compose-shell-slot-contract` 与 `compose-shell-resize`） | AL-027 | 已落实 | 删除面包括构建脚本与门禁链 | P0 |
| AL-029 | S2 / R-18 | 壳回归探针 | T | **已落实**（2026-12-14）：新增 probe-dsh-shell-contract.test.mjs 与 probe-dsh-shell-regression.test.mjs，接入 dsh:quality 取代被删的两个 compose-shell 测试 | 方案 R-18，前置 R-16 | AL-027 | 已落实 | 壳行为变更的防护 | P1 |
| AL-030 | S2 / R-19 | 干净包来源标记：lib-manifest 加 source host / in-tree；约 40 个未改动包标 host，运行时从宿主读取通路打通；改动包标 in-tree。验收：host 包不进包；宿主读取失败有明确降级码；体积估算复核 | T | **已落实**（2026-12-14）：lib-manifest 增 sources（52 项）与 hostPackages（38 项），packages 收窄为 in-tree 14 项；stager 只复制 in-tree；两个降级码；audit-borrow 区分 shipped/borrowed | 新增 docs/干净包来源标记取证.md。实测 lib-manifest.json：packages 为**纯字符串数组 52 项**，无 source/origin 字段，missing 为空；与 R-04 的 11 个改动包交叉核对，11/11 均在 manifest 内，故 host 类候选 = 52−11 = **41**，与方案记「约 40」吻合。连带发现：架构 §12 的 audit-borrow（区分 borrowed / shipped）**仓内不存在**，故 R-19 的两条验收判据当前无探针可验。前置：R-16（AL-027）未开工；且 packages 需从字符串数组改为对象数组，会影响 build-dsh-client.mjs 消费方 | AL-027（R-16）、AL-025（R-14） | 已落实 | R-19 实为「改 manifest 结构 + 改构建脚本 + 新增 audit-borrow」三件套，非加一个字段 | P1 |
| AL-031 | S3 / R-20 | 浏览器三目录移除 | T | **已落实**（2026-12-14）：三目录 + canvases + 浏览器扩展 API 全删；装配/服务/通道/auth 跳过块逐一切断；playwright-core 移出依赖 | 提交 01b5282d（169 文件 +18/-44 629）；**BLOCK-10R 重建后**在真 chunk `packages/host/app/out/vs/workbench/workbench.desktop.main.js` 实测：BrowserViewMainService / ICanvasService / browserTabs / TerminalChatWidget 全 = 0；主 chunk 17 977 472 → 17 226 586 B（−750 886 B）；tgz 46 202 137 → 41 242 960 B（−4 959 177 B / −10.73%）；闸 1 NEW 0；闸 2 transpile exit 0；audit-imports-diff 0 新增悬空 | AL-018 | 已落实 | 上游裁剪主项；删除前必须先有 import 图 | P1 |
| AL-032 | S3 / R-21 | simple-browser 改造（改走 DSH 浏览器） | T | **部分落实 + DEFER**（2026-12-14，BLOCK-07R → BLOCK-07S）：`externalUriOpener` 注册与 `simpleBrowser.show` / `simpleBrowser.api.open` 保留；自带 webview **未退役**；**转 DEFER（S5 候选）**——等 DSH 侧把 `openTabFromTarget` 暴露成 controller/route 再借用，不在本轮新增协议条目 | extensions/simple-browser/src/extension.ts:17,38-40,46-48,64-66,80-84,103-109；全仓 grep workbench.action.browser.open = 0；src/vs/workbench/contrib/dsh/** 无 openBrowserTab/openRequested = 0；BLOCK-07 / BLOCK-07R；docs/浏览器导航通路结论.md §1 已修订 | BLOCK-07R / BLOCK-07S（跨进程需新增协议条目，撞已定 8 齿契约）；**业主 2026-12-14 答复：接受当前定性** | 部分落实 | 浏览器通路唯一化 | P1 |
| AL-033 | S3 / R-22 | chat 骨架移除 | T | **部分落实（降级）**（2026-12-14，BLOCK-08R → BLOCK-08S）：性质由「连根拔」**降级为「接口级剥离待办」**。已完成 UI/工具侧：`contrib/inlineChat`（12 文件）、`terminalContrib/chatAgentTools`（114 文件）、`contrib/browserView`×3 + `contrib/canvases`（152 文件）；**`contrib/chat` 骨架仍在**（995 文件 / 13.86 MB / 312 960 行 ts），`workbench.desktop.main.ts:188` 仍引用；登记 **S5 候选**；功能冻结生效 | 提交 70b37ef4；新增 contrib/dsh/browser/stubs/dshInlineChatContract.ts 承接 21 处 import；闸 1 NEW 0；闸 2 exit 0；闸 3 out/ 无 inlineChat 目录；audit-imports-diff 0 新增悬空；BLOCK-08R | BLOCK-05A / BLOCK-08 / BLOCK-08R / BLOCK-08S（反向依赖实测 43 模块 / 205 符号，编译期依赖无法 stub）；**业主 2026-12-14 答复：接受当前定性** | 部分落实 | 去掉第二套 chat 骨架 | P1 |
| AL-034 | S3 / R-23 | chatAgentTools 连带清理 | T | **已落实**（2026-12-14）：删 `terminalContrib/chatAgentTools`（114 文件 / 33 476 行）；清 `terminalContribExports.ts` 的 9 个枚举值与配置 spread；清终端 chat 命令 id / context key 再导出；`browserTools.contribution.ts` 引用随 R-20 消失 | 提交 b55daddd（122 文件）；**BLOCK-10R 重建后**真 chunk 实测 `ChatAgentTools` = 0；`src/**/*.ts` grep chatAgentTools = 0；`terminal.integrated.chatAgentTools.*` = 0；闸 1 NEW 0；闸 2 transpile exit 0 | — | 已落实 | 连带面较广，需在 R-22 后重算 | P1 |
| AL-035 | S4 / R-24 | 台账生成器（扫 dsh/client、package.json inject、peer 依赖、借用清单、.build/dsh-source、协议文件、src/vs stock 改动、运行时挂载，生成台账） | T | **已落实**（2026-12-14）：九类台账生成器 `scripts/gen-ledgers.mjs`（JSON 真相 + MD 渲染），接入 dsh:quality；stock 类与 R-25 门禁 137=137 双向差集为 0 | 提交 59603f19；`node scripts/gen-ledgers.mjs --check` → OK 9 ledgers；docs/DSH-IDE-台账.md 377 行（机器生成）；ui-packages 81（52 real + 29 junction）、spine 10、peer 53、borrowed 52、protocol 31、stock 137、runtime 27 | — | 已落实 | 九类台账双向可核的手段 | P0 |
| AL-036 | S4 / R-25 | stock 登记门禁 | T | **已落实**（2026-12-14）：`scripts/check-stock-registration.mjs` 扫描 `src/vs` 前 400 字节带 `DSH-IDE contributors` 头的文件，要求每个都在 `docs/DSH-IDE-stock补丁清单.md` 被点名，否则 exit 1；5 个 ROOM 前缀按目录规则排除并各带理由 | 137 个 DSH 头部文件全部登记；反证测试：临时写入未登记的 DSH 头文件 → 门禁 exit 1（已实测）；补登记 46 项（清单 §6 新增 13 行 + 目录级覆盖） | AL-035 | 已落实 | 防 stock 补丁漏登记（与 docs/补丁处置表.md 互补） | P1 |
| AL-037 | S4 / R-26 | 同步脚本修复 | T | **已落实**（2026-12-14）：`sync-dsh-client.ps1` 的 `$PkgNames` 改由 `dsh/client/lib-manifest.json` 的 `sources` 生成（52 包）；默认 Ref 由 `dsh-v0.2.3-alpha.4` 对齐到 `dsh-v0.3.0-alpha.1`；新增 `scripts/gen-sync-package-list.mjs --check` 幂等校验 | `node scripts/gen-sync-package-list.mjs --check` → OK 52 packages in sync；此前硬编码 54 项与树内 81（52 real + 29 junction）脱节 | AL-035 | 已落实 | 同步链缺陷 | P1 |
| AL-038 | S4 / R-27 | 探针归组落地 | T | **已落实**（2026-12-14）：`scripts/probe-groups.mjs` 按各 probe 自身 import/特征分四组（host-offline 84 / ide-build 1 / joint-live 3 / boundary 20，共 108），接入 `dsh:quality` 作为第一步 | `node scripts/probe-groups.mjs --check` → OK all four groups populated；`pnpm run dsh:quality` exit 0（含该步） | AL-020, AL-034 | 已落实 | 组级门禁的前提 | P1 |
| AL-039 | S4 / R-28 | 文档收口 | T | **已落实**（2026-12-14）：架构 §9.4 标注「已执行」、§14.1 三个已删路径标注删除提交；架构分层与控制面契约的 compose-shell 现状描述改为 `ui-layout/AppFrame`；`docs/浏览器导航通路结论.md` §1 撤回「通路成立」；补齐第六份交付物 `docs/死代码与冗余依赖清理表.md` | 提交 7584980a；`docs/DSH-IDE-架构分层.md:114`、`docs/DSH-IDE-控制面契约.md` 全文无 compose-shell 现状描述；死代码表经只读核验 10 PASS / 3 FAIL → 已修正（canvases 3597 行/159568 B、mainThreadBrowsers 186 行、extHostBrowsers 268 行） | AL-035 | 已落实 | 台账与文档同轨 | P2 |
| AL-040 | 架构 §2.3 / R-22 前置 | DSH 侧不得寄生上游 chat 包的符号：视图 ID 常量与产品服务接口应属 DSH 自有 | C | **部分落实**（末项判不本地化，附理由）：常量与 DI 令牌已全部下沉；仅剩 ChatUpdateRequiredView 一处，裁决为**不搬迁**，改为 R-22 的产品前置 | 已下沉：hosts/dshViewIds.ts（3 常量，AL-041 守卫）、stubs/dshRemovedChatServices.ts（3 接口 + 3 DI 令牌，serviceId 逐字一致 local-match=True）。清零证据：git grep 三条 chat 模块路径在 contrib/dsh 下除 ChatUpdateRequiredView 外零命中。末项取证：chatUpdateRequiredView.ts:27 注释自述「A read-only replacement for Chat. Never creates a chat widget or session」；DSH 在 dshViews.contribution.ts:74-83 以 MANAGED_SETTINGS_UPDATE_VIEW_ID 注册。搬迁成本：ChatViewWelcomePart 247 行 + ChatAgentLocation（constants.ts 669 行）+ welcome CSS，等于把 chat 欢迎页整块搬入，违反不重复造；故判不搬 | AL-018、AL-041、AL-033（R-22 显式前置）；**业主 2026-12-14 答复：接受当前定性** | 部分落实 | R-22 前必须先为 managed-settings 场景设计 DSH 自有只读视图，否则裁掉 chat 会丢该场景 | P1 |
| AL-041 | 架构 §9.7 台账/契约 | 持久化布局键（chat 视图/容器 ID）必须有守卫：改值会静默孤立所有用户布局，而现有门禁全绿 | C | **已落实**：新增 probe-persisted-view-ids.test.mjs，钉住三个值 + CSS 选择器 + 上游一致性 | 新增 dsh-ide-plugin/scripts/probe-persisted-view-ids.test.mjs（现位于 packages/host/scripts/）；断言四条：DSH_CHAT_PROVIDER_ID=copilot、DSH_CHAT_VIEW_CONTAINER_ID=workbench.panel.chat、DSH_CHAT_VIEW_ID 展开后=workbench.panel.chat.view.copilot、dshIcons.css 含 activity-workbench-panel-chat 选择器；另比对上游客量 chat.ts 的 ChatViewContainerId 一致性。**反证**：把容器值改为 workbench.panel.chat2 后 exit 1；还原后 exit 0 | — | 已落实 | 布局持久化键任何漂移在门禁即红 | P1 |
| BLOCK-01 | S1 / R-11 | **R-11 catalog/client.js 拆四份需要改变已定的模块形态契约** | T | **已裁决—选 C**（业主裁决原文见下）。执行：源码级拆分 + 构建期拼接，client.js 变生成物，输出必须与拆前快照零字节差 | **业主裁决原文**：「BLOCK-01：选 C —— 源码级拆四份 + 构建期拼接，catalog/client.js 变生成物，输出必须与前快照零字节差。A 因 DSH 只认自执行单文件脚本而否决，B 视为降级不采纳。」**A 被否决的实测依据**（业主给出）：①文件有 22 条顶层语句在 load() 之前执行，其中 installWorkspaceFace()（:2063）注释明确须在 Cordis apply 前运行；②末尾 :2065 为 window.__ModuleLoader__.load({ id: 'dsh-ide', factory(require) { React = require('react'); return { inject, apply } } })；③DSH 侧 packages/client/modules/src/index.ts:221 的 clientExportOf 只接受 exports["./client"] 单个路径，:818 readFileSync(record.meta.clientPath) 读整包字节按 combo script 注入；④全文件行首 import 0 处、export 0 处。据此 DSH 插件 client 入口必须是自执行单文件脚本，改 ESM 即须动上游 loader（S3 范围，不允许）。**C 的方案**：packages/host/catalog/src/ 下 10-menus.js、20-component-rows.js、30-health.js、40-bridge.js、shell-head.js（原 :1 的 `(() => {`）、shell-tail.js（`})()` + load 装配块）；catalog/client.js 改为生成物；scripts/build-catalog-client.mjs 按歧序拼接、末行保留换行。**三条理由**：契约不动（exports 仍指 ./catalog/client.js）；18 个探针读生成物不改；一轮可回滚（删脚本 + 写回源码）。**验收**：同源双包逐文件哈希差集为空 + 同源码二次打包 sha 相同 + 拆前快照与拆后 git diff --no-index 零字节差。 | AL-013 | 已落实（裁决已入册，执行开始） | 拆四份从"改契约"变为"改构建"，风险降到可回滚级别 | P1 |
| BLOCK-02 | S1 / R-11（BLOCK-01 选 C 的执行） | **C 方案要求「按四份职责拆分」，但原四份职责本身是假前提（`health` 在现码中不存在），且四类代码在行号上交织** | T | **已裁决—选 D**（业主裁决原文见下）。执行：按实测七簇拆分，分片内零字节改动，节名只写在构建脚本映射表里 | **业主裁决原文**：「BLOCK-02 选 **D**：按实测七簇拆分（00-prelude / 10-i18n / 20-workspace-launch / 30-catalog-ui / 40-composer / 50-face-dnd / 60-bridge-apply），分片内零字节改动，节名与顺序只写在构建脚本映射表里，拼接符单个 `\n`；验收为 `git diff --no-index` 0 差异 + 同源码二次构建 sha 相同。A 的手法 + 实测接缝 = D，故不取 A；B 无必要（连续切分本就无损，不需要先重构）；C 属降级不采纳。」业主并纠假前提：「`health/Health` 0 行属实——架构 §9.8 与方案 R-11 里的『健康码展示』在本仓根本不存在。那是我早先凭印象写的四份职责，属于 D 类文档缺陷」；「menu/Menu 全域散布不假，但菜单是文案散布（DICT 里的 label、组件行里的 title、installBridge 里的注册点），不是可切分的职责块」。**七簇实测（本轮逐行核对，全部落在声明起始行）**：00-prelude 1–53（L53 为注释行，L54 起 `const DICT = {`）；10-i18n 54–134；20-workspace-launch 135–328（L135 `function localizedFailure(t, status, code, reason) {`）；30-catalog-ui 329–858（L329 `function EditorMenuIcon() {`）；40-composer 859–1365（L859 `function visibleComposer() {`）；50-face-dnd 1366–1763（L1366 `let workspacePath = null`）；60-bridge-apply 1764–2207（L1764 `function installBridge(pluginCtx) {`；L2207 `})()`）。**行尾实测**：CRLF 0、独立 CR 0、LF 2207，纯 LF。**三约束**：①分片内零字节改动，不加节标题注释；②拼接符单个 `\n`，分片按整行切、行尾不带换行；③验收 `git diff --no-index` 0 差异 + 同源码二次构建 sha 相同。 | AL-013、BLOCK-01 | 已落实（裁决已入册，执行开始） | 拆分从「改契约」变为「改构建」，且接缝经实测落到声明边界，具备真实结构收益 | P1 |
| CORR-01 | BLOCK-02 附带 | 修正两处计数口径（业主指出） | D | **已更正** | ①「186 个顶层声明」错——它是含缩进块内声明的口径；列 0 的「以 const/let/var/function/class/async function 开头」实测为 **83**。本轮已用两种算法复现：列 0 = 83、含缩进 = 186。②「分节注释 0 处」应表述为「无分隔性节注释」，列 0 的注释行实际有 51 行，均为说明性文字，不影响结论 | BLOCK-02 | 已落实 | 台账计数口径统一 | P3 |
| BLOCK-03 | S2 / R-13 | **R-13 三件套的第一件（干净上游）若落盘需 90 MB 入库，与「体积小」纪律冲突；且现状已不可移植** | T | **已裁决—选 B + 哈希封存**（业主裁决原文见下） | **业主裁决原文**：「BLOCK-03 选 **B + 哈希封存**：干净上游不落盘，第三件改为 `dsh/client/client-baseline.json`（dshTag + dshCommit + 每包每文件 sha256），由 `scripts/seal-client-baseline.mjs` 生成与校验；A 否决（90 MB 入库与体积纪律冲突）。覆盖层粒度按**文件**，整文件替换，`client-overlays.json` 每包记 baselineCommit、每文件记 baseline/overlay 双哈希与 patch·fork 分级。本轮走 C 范围：只建骨架与清单，文件搬迁留给 R-14。同轮登记两个 D 类缺陷：`lib-manifest.json` 的 `dshSource` 绝对路径、`dsh/client` 29 个绝对 symlink 不可移植。」**业主给出的实测前提（本轮逐项复核，全部成立）**：①干净上游 `packages/client/*/lib/` = **82 个包、90 MB**；②`dsh/client` 88 个子项中 **29 个是绝对路径 junction**，`node lstatSync` 实测 symlinks=29、absolute=29，`cmd dir /AL` 显示全部指向 `D:\DSH-IDE\.build\dsh-source\packages\client\<pkg>`；③被跟踪的 `lib-manifest.json` 的 `dshSource` = `D:\DSH-IDE\.build\dsh-source`，本机绝对路径。**裁决要点**：纯 B 不够——它把不确定性延后，两台机器同一 commit 仍可产出不同 `dsh/client`；故第三件由「上游字节」换成「基线哈希清单」（约 200 KB），改没改用哈希比、能否重建靠 seal 脚本先验哈希；清洗机现状已比纯 B 更糟（29 个 junction 已断）。**粒度**：覆盖层按文件、整文件替换、不允许行级补丁；每包记 baselineCommit，每文件记 baselineSha256/overlaySha256/reason/class(patch·fork)。**本轮范围 C**：空 `dsh/ide-overlays/` + `client-overlays.json`（11 包元数据，不搬文件）+ `seal-client-baseline.mjs`；实际搬迁留 R-14 | AL-024 | 已落实（裁决已入册，执行开始） | 三件套从「落盘 90 MB」改为「哈希封存」，可移植性问题显式化 | P0 |
| D-01 | BLOCK-03 / AL-049 | `lib-manifest.json` 的 `dshSource` 写的是本机绝对路径，且根 `package.json` 退役 `playwright-core` 后 lockfile 未同步，克隆机冻结安装失败 | D | **已修复（本轮）** | 旧观测：`dshSource` 曾为 `D:\DSH-IDE\.build\dsh-source`；`pnpm install --frozen-lockfile` 报 `ERR_PNPM_OUTDATED_LOCKFILE`（importers["."] 多登记 `playwright-core@1.61.0-alpha-2026-06-04`）。本轮 `dshSource` 改 manifest 相对路径 `../../.build/dsh-source`，`scripts/build-dsh-client.mjs` 同步写相对路径（POSIX `/` 分隔）；`pnpm-lock.yaml` 仅删除根 importer 的陈旧 `playwright-core` 3 行，保留包条目供 `test/automation` 消费。验证：主仓 `pnpm install --frozen-lockfile --ignore-scripts --lockfile-only` exit 0；`%TEMP%` 全量 tracked 副本 `pnpm install --frozen-lockfile --ignore-scripts` exit 0 | BLOCK-03 | 已验证（干净构建；解析验证通过，完整构建仍受本机 MSB8040 阻塞） | 环境耦合与 lockfile 漂移；均已根治 | P2 |
| D-02 | BLOCK-03 附带 | `dsh/client` 的 29 个绝对路径 junction 不可移植（Windows + git 下 `core.symlinks` 一变就全断） | D | **已修复（本轮）** | 旧观测：29 个 junction 指向 `D:\DSH-IDE\.build\dsh-source\packages\client\<pkg>`。本轮把 `scripts/link-dsh-client-tsconfig.mjs` 挂到 `scripts/build-dsh-client.mjs`（ensure 之后），幂等/自愈（realpath 比对、大小写/分隔符归一），排除故意不 vendored 的 `ui-device-info`；`.gitignore` 生成块覆盖 29 个链接。临时干净目录 `pnpm install --frozen-lockfile` + `node scripts/build-dsh-client.mjs` 实测自动生成 29 个 junction，`realpath` 全部可解析 | BLOCK-03、D-01 | 已验证（干净构建；frozen lockfile 解析本轮修复） | 可移植性缺陷；采用构建期生成 junction 修法 | P2 |
| D-03 | S2 / R-13 发现 | **src 分叉集与 lib 分叉集不一致**：`docs/前端分叉登记.md` 登记 11 包 / 35 个 src 文件，而 `lib/` 实测只有 3 包 / 9 文件分叉，且 `ui-renderer` 只出现在 lib 侧 | D | **已登记—需 R-14 定性** | 基线封存后 `node scripts/seal-client-baseline.mjs` 实测 diverged=9：ui-conversation 4（lib/client.js、types/client/skeleton/{ConversationContent,ConversationHeader,ConversationMainPanel}.js）、ui-renderer 2（lib/client.js、types/client/document-portal.js）、ui-workspace 3（lib/client.js、types/client/navigation.js、types/client/rows/WorkspaceBrowser.js）。而 src 侧 11 包 35 文件（见 docs/前端分叉登记.md）。差异原因：lib 是编译产物，src 中的改动未必已重建进 lib；ui-renderer 的改动无 src 登记对应物。影响：R-14 迁移覆盖层时若只按 src 清单搬，会漏掉 ui-renderer；若只按 lib 清单搬，会漏掉 src 已改但未重建的 8 个包 | BLOCK-03、D-01、D-02 | 需验证 | R-14 前必须先把两套分叉集对齐，否则覆盖层必然残缺 | P1 |
| D-04 | R-14 复核 | `docs/前端分叉登记.md` 的「11 包 35 文件」是假数：逐文件 sha256 对 pristine 上游实为 13 包 45 文件（39 改 + 6 增）；另 6 包被误判为「与上游逐字节一致」、2 包从未进表 | D | **已更正**（R-14）：登记表按 sha256 重出，机器可读版落 `dsh/ide-overlays/client-overlays.json`；取数与口径写进文档首段 | 取数：`node scripts/fetch-dsh-upstream.mjs` → `node scripts/seal-client-baseline.mjs --diff` 输出「39 modified + 6 added in 13 packages」。旧口径两处失真：① grep 标记串（6 个无标记文件漏计，标记在注释里也会误计）② 参照物是 `.build/dsh-source`，每次构建前被 `overlay-dsh-client-into-source.mjs` 整体换成 `dsh/client` 副本，只能测出 2026-12-12 12:49 之后的改动 | D-03、AL-021、AL-025 | 已落实 | 分叉集 11/35 → 13/45；R-14 迁 overlay 不再漏包 | P1 |
| D-05 | R-14 复核 | **P1：三个包的分叉改动从未进过交付物**——ui-primitives 的 IDE-DEF-33 回执 API（runIdeCommandAwaitAck）只存在于 src，lib 落后 29.8h；ui-chat / ui-dockkit 落后 4.3h。且重建链本身不可用：ui-workspace/navigation.ts 的 TS18048 使 client tsc 直接失败，runIdeCommandAwaitAck 也未从 index.ts 导出（即使重建也会被 tree-shake）。于是只能手工补 lib，越补越漂 | C | **已根治**（R-14）：修类型错 + 补导出；三包与全量 lib 重建；lib/client.js 已 grep 到 dsh-ide:command-ack / getFloatingPortalRoot / hideStrip；新增 lib-stamp.json + probe-client-lib-freshness（13 分叉包 src 摘要对账，反证：改 overlay 副本后探针 exit 1） | 修前：`Select-String dsh/client/ui-primitives/lib/types/client/ideBridge.js -Pattern runIdeCommandAwaitAck` → 0 命中；修后 `Select-String dsh/client/ui-primitives/lib/client.js -Pattern "dsh-ide:command-ack"` → 1 命中。mtime：src 12-13 18:37 vs lib 12-12 12:52。`node packages/host/scripts/probe-client-lib-freshness.test.mjs` → OK 13 forked packages | D-04 | 已根治 | 运行时从此加载与 src 一致的 IDE 分叉；三包改动第一次真正进入交付物 | P1 |
| D-06 | R-14 复核 | 台账写入无守卫：AL-041 曾被同编号的另一条内容替换，门禁全绿无人发现 | C | **已根治**（R-14）：新增 `scripts/add-known-issue.mjs` 作为唯一写入入口——全文件编号整词匹配，**已存在即 exit 1**，只插入不改行，写后回读校验唯一；§0 已写入该规约 | 反证：`node scripts/add-known-issue.mjs --id D-03 --row "..."` → exit 1，报「D-03 already exists at :661, :686 — refusing to write」；本册 D-04/D-05 均由该工具写入，`git diff --numstat` 只增行 | D-05 | 已根治 | 替换式写台账的结构性隐患关闭；编号复用不可能静默通过 | P1 |
| D-07 | R-14 复核 | **整树 lib 早于 src 同步（不止点名 3 包）**：HEAD `3a5daa59` 是 2026-12-12 00:09，而 `SOURCE.md` 曾记 alpha.1；全量重建后发现非分叉包的 lib 仍是旧版编译产物（例：`ui-approval/lib/types/client/contract/slots.d.ts` 仍是 `onAlways`，alpha.1 src 已是 `remember`） | D | **已裁决—接受重建，拆两笔提交**（业主 2026-12-13）：A 纯追平（upstream alpha.1，不含 overlay）／B 覆盖层迁移；两笔可二分回归。关闭证据三项：①**契约改名无伤**——`onAlways` 作为 prop 在 `dsh/client/*/src`、`src/vs`、`packages/host`、`extensions`、`dsh/ide-overlays` 全部 0 命中（只余终端 `InlineSuggestionAlwaysOnTop` 枚举与 `ui-approval/tests` 里的局部变量名，均不跨包）；`conversation.approval.card` 的消费者只有 ui-approval 自己；②`materialize --upstream-only` + `r14-check-pristine` 提供 A 的机械证明（当前树尚含 overlay，故该断言现为 FAIL，属预期）；③三处真机烟测待用户手动（approval slots / sidebar-right StartLauncherButton / theme portal） | 复现：`git show HEAD:dsh/client/ui-approval/lib/types/client/contract/slots.d.ts` 有 `onAlways?: () => Promise<void>`；工作树同文件为 `remember?: { onAllow; onReject }`。`git show HEAD:dsh/client/ui-approval/src/client/ApprovalCard.tsx` 有 6 处 `onAlways`，`dsh-v0.3.0-alpha.1` 的 upstream src 为 0。owner 实测 `git diff HEAD -- dsh/client` = 567 文件 / 62 包（lib 249 / src 156 / other 162） | D-04、D-05、D-08 | 已裁决—待烟测 | 拆分方案见 `.build/r14-plan/提交拆分方案.md`（A 406 路径 / 53 包，B 315 路径 / 13 包，junction 3594 路径不计） | P1 |
| D-08 | R-14 复核 | 分叉口径再次被推翻：R-14 回复称「源级真实分叉只有 5 包 11 文件」「其余 6 包逐字节与上游一致」——**6 包逐字节一致是假的**，实测这 6 包共 12 个文件分叉（connection 1 / ui-sidebar 1 / ui-settings-general 2 / ui-reference 3 / ui-sidebar-right 3 / ui-theme 2），且 ui-conversation 的 `ConversationRoot.module.css`、ui-primitives 的 4 个 `*.module.css` 等**无标记文件**同样分叉。按 5 包迁 overlay 会漏掉 8 个包 | D | **已更正**（R-14）：以逐文件 sha256 对 pristine clone 定分叉，13 包 45 文件；登记表、registry、基线、overlay 目录四处同源 | 反证命令：`node .build/r14-six-packages.mjs` → 6 包 12 个文件分叉；`git diff --no-index .build/dsh-upstream/packages/client/ui-theme/src/client/index.ts dsh/client/ui-theme/src/client/index.ts` 非空。旧测法的两个根本缺陷：①拿 `.build/dsh-source` 当上游（它被 overlay 成 dsh/client 副本）②grep 标记串（漏无标记文件、误计注释） | D-04、D-07 | 已落实 | 分叉集唯一权威：`client-overlays.json`（13 包 45 文件） | P1 |
| D-09 | R-14 附带 | **PowerShell 读写中文 Markdown 造成不可逆乱码**：用 `Get-Content`（默认按 ANSI/GBK 解码 UTF-8）接 `Set-Content -Encoding utf8` 删一行时，整个 `docs/known-issues.md` 被二次编码成 GB18030 乱码（出现 1278 个私用区字符），且原始字节不可由乱码反推 | D | **已恢复**（从 DSH rewind 快照 `session-a6e97eb7…/versions/674e2a1ab13aae1f@v1`，21:24 的完好副本）并重建 D-05..D-08 与 AL-025；恢复后校验：U+FFFD 0、私用区 0、CRLF 773、行数 774 | 事故文件备份 `.build/known-issues-damaged.md`；恢复源 81942 B；反证：`node .build/r14-ledger-dup.mjs` → 无新增重复；表内 D-04..D-08 各 1 行。**根因**：Windows PowerShell 5.1 的 `Get-Content` 默认按 ANSI 代码页读文件，`Set-Content -Encoding utf8` 再按 UTF-8 写，形成二次编码。**修法**：中文文件一律用 `[System.IO.File]::ReadAllText/WriteAllText(..., UTF8Encoding($false))` 或 Node `readFileSync/writeFileSync(..., "utf8")`；禁止用 `Get-Content` 管道接 `Set-Content` 改中文文件 | D-06 | 已恢复 | 改台账/文档前先备份或用 rewind 快照；编码损伤没有告警 | P2 |
| D-10 | R-14 提交拆分 | 两笔提交的路径边界若按「包」而不是「文件」切，13 个分叉包里的上游文件会被误并入 B，A 就不再是纯追平 | D | **已落实**：逐路径分类器 `.build/r14-split-json.mjs` 产出 `.build/r14-split-result.json` + 逐路径清单；A 337 / B 219（已跟踪），A 包 53 / B 包 13，同一包内 A/B 共存（例：`ui-chat/README.md`→A、`ui-chat/src/client/apply.ts`→B） | 取数：`git diff --name-status -M HEAD -- dsh/client`（567 行）与 `git status --porcelain -uall -- dsh/client`，按 registry 45 文件 + 分叉包 lib 规则二分；自检「B 里不在 registry 的 src 文件」= 0 | D-07、D-08 | 已落实 | 拆分方案见 `.build/r14-plan/提交拆分方案.md`；A/B 清单可直接生成两笔提交的 pathspec | P1 |
| D-11 | R-14 对账 | 上一版拆分方案三个数字不平：新增 69+94=163≠79、已跟踪 337+219=556≠490、168 个 `??` 无归属；且 `A+B` 集合未列出（含 6 个 `git status` 看不见的幻影：HEAD 已是分叉，A 需回退、B 需还原） | D | **已根治**：`.build/r14-reconcile-final.mjs` 对冻结的 737 行逐条定性；`M 490=A 274+B 207+A+B 9`、`A 79=A 73+B 6`、`?? 168=A 16+B 12+ignore 140`；A+B 15 个（9 可见 + 6 幻影）逐条列在 `.build/r14-plan/逐路径对账表.md` | 取数：`git status --porcelain -unormal -- dsh/client` 冻结快照 → `.build/r14-status-rows.json`（737 行），分类 → `.build/r14-reconcile.tsv`（737 数据行）。独立复核：TSV 内 A 363 / B 225 / A+B 9 / ignore 140 = 737 | D-10、D-07 | 已根治 | 拆分前必须看到这张表；不平不许开提交 | P1 |
| AL-043 | R-14 | 两笔拆分：A 纯追平 / B 覆盖层，737 项逐条对账 | T | **已落实**（2026-12-14）：A=d6691fcd（609 文件，全部在 dsh/client 内）、B=0e28f006（618 文件）；工作树 1167 项 → 0 项 | A 笔 scripts/check-client-pristine.mjs --ref d6691fcd → OK pristine: 1172 src files equal upstream, 0 fork markers；B 笔 materialize --check → up to date (13 packages)；seal-client-baseline --diff → 39 M + 6 A / 13 包；A→B 往返后 lib 2133/2133 文件哈希相同；dsh:quality 100 probes passed | — | 已落实 | 拆分可机械复验，A 笔可被单独识别为纯追平 | P0 |
| AL-044 | R-15 | 编译后字节补丁上移源码级（三个 _patch-*-libs + patch-client-env-defines） | T | **已落实**（2026-12-14）：四个被点名脚本经核验本就只读（0 处 writeFileSync），已合并为 scripts/verify-client-overlays.mjs；真在写产物的 scripts/_tmp-patch-nav-lib.mjs 已删除（修复在 ui-workspace/src/client/navigation.ts:647/658/574）；共删 7 个脚本，引用改到新验证器 | grep: 无 _patch-* / patch-client-env-defines / _tmp-patch-nav-lib 引用；verify-client-overlays OK（0 byte-level patches）；build-dsh-client --only ui-chat OK；dsh-r5-check passed；dsh:quality 100 probes；提交 7de53b0c（15 文件 +209/-690） | — | 已落实 | 产物里不再有任何编译后字符串补丁 | P0 |
| AL-045 | S2 / R-16 | AppFrame fork 接管（整文件 portal 渲染器，取代 compose-shell） | T | **已落实**（2026-12-14）：ui-layout/src/client/AppFrame.tsx 改为整文件 portal 渲染器，index.ts 只改渲染出口，css 只留 fill/scroll；ctx.layout 服务面保持上游实现未自实现；ui-layout 恢复产 lib/ 并进 manifest（52 包） | AppFrame.tsx:1-40 模块文档与六槽位渲染；lib/client.js 含 sidebar/main/rightbar/shell.bottom/shell.overlay/shell.leading 六串、__DSH_IDE_CANVAS__、createPortal、provide(layout)、provideRoot；probe-dsh-shell-contract 全绿 | — | 已落实 | 布局套娃根治；服务面零自实现 | P0 |
| AL-047 | S2 / R-18 | 壳回归探针：三列宽度、portal 挂载点、六槽位、ctx.layout 报告、shell.overlay 的 SessionDrop 链路 | T | **已落实**（2026-12-14）：新增 packages/host/scripts/probe-dsh-shell-contract.test.mjs 与 probe-dsh-shell-regression.test.mjs，接入 dsh:quality 取代被删的两个 compose-shell 测试 | 两探针均 exit 0：contract 断言六槽位+portal+park+ctx.layout+blocks；regression 断言 5/5（setViewportWidth/setSidebar/ResizeObserver、三挂载点、六槽位、panelInfo、SessionDrop）；dsh:quality 由 100→102 probes | — | 已落实 | 删了旧测试后壳行为仍有机械守卫 | P0 |
| AL-046 | S2 / R-17 | 拆除 compose-shell（删目录与 build 脚本，清 5 处特例与清单） | T | **已落实**（2026-12-14）：dsh/client/compose-shell/ 与 scripts/build-compose-shell.mjs 已删；build-dsh-client.mjs / dsh-quality.mjs / dsh-stage-client-runtime.mjs / dsh-stage-slim-app.mjs / overlay-dsh-client-into-source.mjs 特例与清单条目已清；CLOSURE.md/README.md 已重写 | git ls-files 无 compose-shell（仅剩 2 个探针的负向断言与 2 处历史注释）；dshNativeShell.ts:107 改为服务 ui-layout/lib/client.js；build 52 包；dsh:quality 102 probes 绿 | — | 已落实 | 单壳身份，无第二包冒充 ui-layout | P0 |
| AL-048 | S2 / R-19 | 干净包 source 标记 + audit-borrow 区分 borrowed/shipped + 体积实测 | T | **已落实**（2026-12-14）：lib-manifest 增 sources（52 项）与 hostPackages（38 项），packages 收窄为 in-tree 14 项；stager 只复制 in-tree 且缺 sources 即 exit 1；dshNativeShell 增 DSH_IDE_HOST_ASSET_UNREACHABLE / DSH_IDE_CLIENT_ASSET_MISSING 两个降级码；scripts/audit-borrow.mjs 区分 shipped/borrowed 并断言 app 内无 host 包 | 体积实测（非估算）：tgz 51 482 458 -> 46 202 137 B（-5 280 321 B / -10.26%），文件数 3 782 -> 2 800；暂存客户端树 27.48 -> 14.61 MB（-12.87 MB）；audit-borrow: shipped 14 包 14.57 MB / borrowed 38 包 / host absent yes，exit 0；dsh:quality 102 probes | AL-045（R-16）、AL-023 | 已落实 | 包体积首次有实测入账，不靠估算 | P1 |
| AL-049 | S3 / R-20 | 删 contrib/browserView、platform/browserView、services/browserView，拆装配行，退役 playwright-core | T | **已落实**（2026-12-14）：三目录 + canvases + 浏览器扩展 API（mainThreadBrowsers/extHostBrowsers/vscode.proposed.browser.d.ts）已删；桌面装配 3 条 side-effect import、electron-main 4 import + guard + 2 服务 + 2 通道、sharedProcess PlaywrightChannel、auth BrowserSession 跳过块全部切断；package.json 移除 playwright-core | 提交 01b5282d（169 文件 +18/-44629）。闸 1：before 178 after 121 removed 57 NEW 0；闸 2：transpile exit 0；闸 3：out/ 8036 JS 中 BrowserViewMainService/PlaywrightChannel/browserTabs/ICanvasService/BrowserViewAttachmentWidget/resolveBrowserViewAttachContext/BrowserEditorInput 全为 0；audit-imports-diff 0 新增悬空 | BLOCK-04/05/05A、D-12 | 已落实 | 浏览器栈整体出清；tgz 体积未重打，记未证实 | P0 |
| AL-050 | S1.5 / R-29 | 边界 T2 原生 lint：eslint.config.js 加 no-restricted-imports：packages/ide ↔ packages/host 双向禁 import；规则同时覆盖相对路径与 bare specifier（包名 / 别名）；排除协议生成产物 packages/host/peer/paths.mjs；补一条反证用例：一侧写一行跨模块 import，lint 必须报 error | T | **已落实**（2026-12-14）：eslint.config.js 尾部新增 dsh-ide-module-boundary-ide / dsh-ide-module-boundary-host 两个 flat-config 块；no-restricted-imports 双向覆盖 + local/code-no-restricted-path-imports 按解析后的仓库相对路径双向；host 块 ignores 排除 packages/host/peer/paths.mjs；新增反证用例探针 | eslint.config.js:2392-2428（IDE 侧，group 见 :2411，local pattern 见 :2421）、:2429-2469（Host 侧，ignores 见 :2440）；packages/host/scripts/probe-boundary-lint.test.mjs:1-76（4/4 反证：src->host 相对、host->src 相对、src->host bare dsh-ide、host->ide bare dsh-ide-ide；运行输出 OK boundary-lint counterexample: 4/4 cross-module imports are lint errors，exit 0）；node packages/host/scripts/probe-process-boundary.test.mjs → OK process boundary: src 6752 files, packages/host 170, packages/ide 0（exit 0）；node build/oxlint.ts src/vs/platform/dsh/common/dshProtocol.ts → exit 0（配置加载无既有规则告警）；旧静态 fixture src/vs/platform/dsh/common/__boundaryLintProbe.ts 令 T1 exit 1 已删（改为探针内临时 fixture，finally 清理） | — | 已落实 | 跨模块 import 由原生 lint 在编辑器即 error（双向 + 相对 + bare），T1 静态探针保持绿 | P0 |
| AL-051 | S1.5 / R-31 | 路径基准与配置同步（P2-a 普查表 + P2-b 配置先行）：逐条登记 tsconfig/eslint/oxlint/gulpfile/build 脚本/.vscode tasks/package.json 脚本/.eslint-allowed-* 清单/pnpm-workspace glob 的旧根路径并改到 packages/ide/…（先不动物理文件），packages/ide 入 pnpm-workspace | T | **已落实**（2026-12-14；P2-c 提交 e2e7e9b8 后补齐 build 侧配置）：P2-a 普查表 539 行（A–O + summary.json + 170 行第 7 列处置回写，commit 57ac4404）；P2-b 提交 16297ad6 改 11 文件：eslint.config.js 635 处 packages/ide/src/、33 处 extensions/、20 处 test/ 前缀；.eslint-allowed-javascript-files 100 行、.eslint-allowed-bracket-notation-files 383 行、.eslint-ignore 2 行加前缀；.vscode/tasks.json 5 处；package.json 9 个脚本；pnpm-workspace.yaml 38 个 glob 改前缀 + 第 2 行插入 packages/ide（43→44）；src/tsconfig.json:12 outDir→../../../out；src/tsconfig.base.json:20,23 electron paths→../../../.build/typings/electron.d.ts；probe-boundary-lint.test.mjs 4 例 fixture 路径改 packages/ide/src。fb7532c9 门禁修复（dshOrigin.ts:81,82,84 注释乱码还原 + 台账重生成）。**已补完（e2e7e9b8，P2-c）**：build/ 脚本内根路径（根计算上移 2 级 + 335 处 packages/ide 前缀 + 43 处 join 参数）、oxlint.config.ts、gulpfile.mjs、.pnpmfile.mjs、.vscode 扩展 tsconfig 3 件、.gitignore 5 行；**未做（P2-d，见 AL-052）**：eslint 边界块去重与注释（C-20/21/22） | docs/S1.5-P2a-路径基准普查表.md:14-539（170 行含处置列）；git show --stat 16297ad6（11 文件 +1246/−1240）；fb7532c9；57ac4404；node scripts/dsh-quality.mjs → EXIT 0「DSH quality gate passed」105/105（2026-12-14 21:57）；node packages/host/scripts/probe-process-boundary.test.mjs → OK（src 6752 / host 170 / ide 0）；probe-boundary-lint.test.mjs → OK 4/4 | — | 已落实 | 新路径基准成立并已由 P2-c 搬迁验证（build-fast 与 gulp compile EXIT 0，见 AL-052） | P0 |
| AL-052 | S1.5 / R-30 | P2 物理搬迁：src/ build/ extensions/ resources/ test/ product.json 迁入 packages/ide/（git mv 保历史），路径基准与构建脚本同步；dsh junction 不复制实体 | T | **部分落实**（2026-12-14）：P2-c 提交 e2e7e9b8 迁 11231 文件（11117 rename）：src→packages/ide/src、build、extensions、resources、test、product.json；build 脚本根计算上移 2 级 + 路径字面量 packages/ide 前缀 335 处 + 43 处 join 参数；gulpfile.mjs/oxlint.config.ts/.pnpmfile.mjs/.vscode 扩展 tsconfig 3 件/package.json 20 脚本改 packages/ide/build；packages/ide/package.json 加 type:module；244 个 pnpm 相对 symlink 加两级重指；notebookRenderer.test.ts 39 处 renderOutputItem 补第三参；dshNativeShell/Transport/nativeHostMainService 6 处类型级修正；.gitignore 5 行改新路径；probes/scripts src/vs 字面量 75 处改 packages/ide/src；T1 probe 根改 packages/ide/src。验证：node packages/ide/build/next/index.ts build-fast → EXIT 0（多次）；pnpm run gulp compile → EXIT 0（0 error TS，Finished compile after 60 s）；probe-process-boundary OK（src 6752 / host 170 / ide 8384）；probe-boundary-lint OK 4/4。**未完成（P2-d）**：dsh/ 未迁（55 junction 绝对目标仍有效，未重指）、.github/.vscode launch.json 等残留根路径、eslint 边界块去重/注释/**/src/** 清理、全仓 grep 清旧根路径、主 chunk sha 对比 | docs/S1.5-P2a-路径基准普查表.md:14-539；git show --stat e2e7e9b8（11231 files +624/−626）；build-fast 日志 EXIT 0；gulp compile 日志 22:13:33 EXIT 0 0 error TS；probe-process-boundary OK；probe-boundary-lint OK 4/4；node scripts/dsh-quality.mjs → EXIT 0「DSH quality gate passed」105/105（P2-c 后复跑） | — | 部分落实 | 引擎源已在 packages/ide（8384 文件），host 170 文件完整；P2-d 收尾未做 | P0 |
| D-13 | S1.5 / R-30 P2-c 收尾 | 架构 §3.1 分类表把 `client.js`、`preload-app.cjs`、`native/` 列为「应迁入 packages/ide 的源码」，实测三者均非 tracked 源码 | D | **已根治（文档修正）**：`git check-ignore -v` 实测 `client.js` 命中 `.gitignore:90`、`preload-app.cjs` 命中 `.gitignore:91`、`native/` 命中 `.gitignore:156`；三者磁盘存在但 `git ls-files` 均为 0 条（`native/` 93 文件全未跟踪）。`native/` 与 `vendor/` 由 `scripts/link-dsh-client-tsconfig.mjs:78,85` 以 junction 生成，属上游投影。处置：从 §3.1 搬迁清单移除，改列「留仓库根·构建产物/上游投影」，与 `vendor/`、`.build/` 同级 | 取数：`git check-ignore -v client.js preload-app.cjs native`；`git ls-files -- client.js preload-app.cjs native` = 0 条 | 架构 §3.1 | 已根治 | 若照原分类表搬迁，会把 95 个未跟踪产物/junction 当成源码入库 | P2 |
| D-14 | S1.5 / R-30 P2-c 收尾 | 架构 §3.1 把 `dsh/client`、`dsh/ide-overlays` 列为「真实目录」并归入 `packages/ide/`，但 `dsh/` 的相对路径体系锚定在 repoRoot，拆迁会连带炸掉 37 个包 | D | **已根治（文档修正，不搬迁）**：`dsh/client/ui-layout/tsconfig.json:2` 为 `"extends": "../../../tsconfig.base.client.json"`、`:15` 为 `"path": "../../../vendor/cordis"` —— 锚点假设 `dsh/client/<pkg>/` 上三级 = repoRoot、`../../` = `dsh/`。实测 52 个真实包中 **37 个**含 `../../` 及以上相对引用。迁到 `packages/ide/dsh/client` 后 `../../../` 变成 `packages/ide/`、`../../vendor/*` 变成 `packages/ide/vendor/*`（不存在）。要保路径成立必须连带迁 `vendor/`（junction）+ `dsh/` 下 55 个 junction + 改 37 包 tsconfig + 改 `.gitignore` 40 行否定包含规则。收益仅「符号上两包对等」，成本与风险不成比例。处置：`dsh/` 整体留仓库根，定性为「跨模块共享的构建期解析设施」，与 `.build/`、`vendor/`、`node_modules/` 同类；§3.1 分类表同步修正 | 取数：`Select-String dsh/client/*/tsconfig.json -Pattern '\.\./\.\./'`；`Get-ChildItem dsh/client -Directory` 排除 LinkTarget 后 = 52，其中含跨级引用 37 | 架构 §3.1 | 已根治 | 按原表搬迁会打断 37 包 tsconfig 解析、构建全崩 | P1 |
| D-15 | S1.5 / R-30 P2-d 收尾 | `probe-boundary-lint.test.mjs` 的反证 fixture 路径多写一级 `packages/ide`，且 `finally` 只 `unlinkSync` 文件不删目录，每跑一次就在仓库里留 6 层空目录 | D | **已根治**：`:31`/`:41` 的 `join(repoRoot,'packages','ide','packages','ide','src',...)` 改为 `join(repoRoot,'packages','ide','src',...)`，相对 import 级数 7→6 同步改；`finally` 增补空目录剪枝（`readdirSync(dir).length===0` 时 `rmdirSync` 逐级上溯到 repoRoot 为止）。已删历史遗留的 `packages/ide/packages/`（6 层空壳，0 文件）。复跑实测 `OK boundary-lint counterexample: 4/4` exit 0，跑后无残留 | 取数：改动前后各跑一次 `node packages/host/scripts/probe-boundary-lint.test.mjs`，再 `Test-Path packages/ide/packages`（前 True 后 False）；`Get-ChildItem packages/ide/src/vs/platform/dsh/common -Filter __boundary*` = 0 | — | 已根治 | 探针污染工作树；空目录会被误当源码目录扫描 | P2 |
| D-16 | S1.5 / R-30 P2-d 收尾 | `connectPeerPackage`（`packages/host/launch/host-peers.mjs`）在「跨盘 + 无符号链接权限」环境下崩溃，`dsh:quality` 有 4 个探针红：`Error: src and dest cannot be the same ...\plugin\node_modules\@deepseek-ai\dsh-tools` | D | **已根治**：根因是三级降级链（相对 symlink → junction → copy）中间级失败后会留下半成品 dst，最后 `cpSync(src,dst)` 因 dst 已指向 src 而抛错。本机实测 TEMP 在 C: 而仓库在 D:，跨盘 `mklink /J` 必失败、Windows 无开发者模式时 `symlinkSync` 也失败，故必然走到 fallback。修法两处：① 入口加 `if (src === dst) return 'present'` 短路；② symlink/junction 每级失败后 `clearPartial()`（`rmSync(dst,{recursive,force})`，force 对不存在路径是 no-op，也能解掉悬空链接）再降一级。复跑 4 个探针全 exit 0，`dsh:quality` 由 1 step failed 恢复为 `DSH quality gate passed` exit 0 | 取数：`node packages/host/scripts/probe-host-peers.test.mjs`（修前 抛错 / 修后 exit 0）、`probe-install-execute`、`probe-plugin-lifecycle`、`probe-reversibility-ledger` 同；`node scripts/dsh-quality.mjs` 末行 | — | 已根治 | 真安装路径缺陷：用户 TEMP 在 C、安装目录在 D 是常见布局，`ensureHostPeers` 会在 install 期崩，非仅探针问题 | P0 |


---

## 5. WI → DSH 映射表（历史编号保护）

> **为何存在**：`WI-*` 是重构前的问题编号域，共 **52** 个 id（`WI-001`–`WI-052`），原文在 `HEAD:docs/known-issues.md`（181 行）。
> 当前登记册改用 `DSH-*`；本表把历史编号与现行条目对应起来，**不新建编号域**，也不改 workbench 历史。
> **来源核验**：`git grep -h -o -E "WI-[0-9]{3}"` → 52 个 distinct id；`git show HEAD:docs/known-issues.md | Select-String "WI-\d+"` → 126 处引用。
> **状态列**：`现役 DSH-*` 为空表示该历史 id 在当前登记册中**无对应条目**（多为已关闭的历史项，正文见 `HEAD:docs/known-issues.md`）。

| WI | 原文摘要（取自 HEAD 登记册） | 现役 DSH-* | 备注 |
|---|---|---|---|
| WI-001 | 工作树 ≠ 诚实基线：旧 HEAD `92b3a991` 缺运行期/权威文档，` | | |
| WI-002 | 装 `dsh-ide` 后 Desktop 发消息长时卡住：Agent 回合被  | | |
| WI-003 | Host tool 过滤机制 vs「同一 Agent Host」通道二分 | | |
| WI-004 | `M2-M6-PROGRESS.md` 过期：仍称 `ide.searchVie | | |
| WI-005 | `W3-FINAL-JUDGMENT.md` §6 账「peer 依赖 3 →  | | |
| WI-006 | 构建产物 `dsh-ide-plugin/dist/*.tgz` 与源码不同步（ | | |
| WI-007 | 工作树含未提交删除（`.agents/skills/launch/**`、旧文档 | | |
| WI-010 | **同一文件内自相矛盾**：`dsh-ide-plugin/README.md` | | |
| WI-011 | `agent/tools.js:47` `SHARED_TOOLS` 在运行期* | | |
| WI-012 | 插件从**工作树符号链接**加载，而不是 dist 产物：`~/.dsh/pro | | |
| WI-013 | `pnpm.ps1` / `npx.ps1` 的 exit code 不可作门禁 | | |
| WI-014 | 无法用 `process._getActiveHandles()` 直接计数 N | | |
| WI-015 | 探针隔离目录 `%TEMP%\w4-rev-home-*` / `w4-rev- | | |
| WI-016 | 「真机 Cordis `ctx.inject` 生命周期」未实测：C6 用合成  | | |
| WI-017 | 插件 README 的 tool 挂载语义未随 DEF-34 修复同步：`REA | | |
| WI-018 | 插件 README 的 live probe 路径失效：`README.md:2 | | |
| WI-019 | **DEF-34 修复后遗留死代码 + 门禁红**：四个 spill 函数 +  | | |
| WI-020 | spill 常量 `DIAG_SPILL_CHARS` 已无有效消费者 | | |
| WI-021 | **并行写入者在会话进行中改插件源码**：12:12–12:20 间 7 个文件 | | |
| WI-022 | `inbox` 队列无上限/无背压：200 并发 ask → `pending= | | |
| WI-025 | `probe-import-timing` 依赖 `DSH_PROBE_REAL | | |
| WI-026 | `inbox.ask` 的类型闸放行非有限 `timeoutMs` → `set | | |
| WI-028 | 写后诊断进模型的通道：旧 G7「同回合 tool result 回贴」vs VS | | |
| WI-033 | `%TEMP%` 下两枚遗留 fixture 目录 `dsh-ide-impor | | |
| WI-034 | `@deepseek-ai/dsh-tools` 在 `peerDependen | | |
| WI-036 | **R8 只落半边**：`scm_status` 定义存在但生产代码**零挂载点 | | |
| WI-037 | `groupCounts` 按字符 includes 归类，porcelain  | | |
| WI-038 | **IDE 上下文注入无总长上限**：极端输入下 `systemPrompt.c | | |
| WI-039 | `scm_status` 的 `path` 指向无效目录时，`spawn git | | |
| WI-040 | 能力台账曾三处过期（中性名 / 「暂未挂」 / 旧「若实现不依赖 IDE UI」 | | |
| WI-042 | **产物不可独立安装（P1/P3 硬违规）**：干净机器只装 `dsh-ide- | | |
| WI-052 | **仓库无打包流水线，「tgz 包内携带 app/」当前无法实现**：`buil | | |
| WI-043 | `probe-plugin-lifecycle` 的 **HMR 二次 unlo | | |
| WI-044 | `probe-scm-status` 的 XY 语料只 7 例：`C `（Cop | | |
| WI-045 | `formatContextSnapshot` 的列表截断按**槽位**切：`s | | |
| WI-046 | `CONTEXT_TOTAL_LIMIT=2000` + `…(truncate | | |
| WI-047 | `scm_status.execute({path: 123})` 抛 `ERR | | |
| WI-048 | `probe-desktop-ide-coexistence.test.mjs` | | |
| WI-049 | **DSH CUA 桥在 Windows 上枚举即崩**：`listApps() | | |
| WI-050 | **开发机 `out/` 被清空 → IDE 启动路径当前不可用**：仓库根 ` | | |
| WI-051 | **`['tools']` inject 域在生产中会重复重入，但无探针覆盖该路 | | |
| WI-008 | 所有真机验收项（M2/G14、M3/G2–G4/G12/G17、M4/G6、M5 | | |
| WI-041 | `inbox` 的 `isLive` / `snapshot` 在 R8 后零运 | | |
| WI-009 | `dsh/client/connection` 等 `dsh/client/*/ | | |
| WI-023 | schemastery 同 Host 内两个物理副本；`instanceof`  | | |
| WI-024 | schemastery 加载后 `globalThis.__schemaster | | |
| WI-027 | `config.mjs` 的 `appDir` 只校验 `string`：空串  | | |
| WI-029 | 「死代码删除后 `git grep` 应 0 命中」口径不可同时满足（反向断言探 | | |
| WI-030 | `noTakerTimer` 与 ask timer 延迟相等时，快失败错误文案 | | |
| WI-031 | R2 任务书对邻区关系描述过时（`peer/{open,startup}-rou | | |
| WI-032 | `probe-import-timing` 的 fixture 用**手写 st | | |

---

## 6. 类型与状态分布

| 状态 | 数量 |
|---|---|
| 待解决 | 1（DSH-006） |
| 部分完成（根治中） | 1（DSH-017） |
| 已根治 | 12 |
| 未决—构建前置 | 1 |
| 不修（附理由） | 1（DSH-003） |
| 不修—误报 | 1（DSH-016） |
| **合计** | **17** |

### BLOCK-04 · R-20 浏览器三目录移除与 `contrib/canvases` 的隐含依赖

**阻断类型**：③ 判据失效（R-20 的判据在其声明的删除范围内不可能达成）

**原始条款（R-20，`docs/DSH-IDE-重构方案.md:112`）**：

> 浏览器三目录移除 | 删 `contrib/browserView`、`platform/browserView`、`services/browserView`；拆 `workbench.desktop.main.ts:177`；退役根依赖 `playwright-core`（12.1 MB / 109 文件） | 无 playwright import；browserView 散文件清除；joint-live 绿 | 前置 R-01

## 1. 冲突事实（全部可复验）

| # | 事实 | 证据位置 |
|---|---|---|
| F1 | `src/vs/workbench/contrib/canvases/` 共 **19 文件 / 3 310 行 / 163 165 B**，已入库 | `git ls-tree -r HEAD -- src/vs/workbench/contrib/canvases` → 19 行 |
| F2 | 它在 desktop main 装配 | `src/vs/workbench/workbench.desktop.main.ts:178` `import './contrib/canvases/electron-browser/editorCanvases.contribution.js';` |
| F3 | 6 个 canvases 文件 import 将删的 browserView | `common/canvas.ts:20`；`electron-browser/canvasService.ts:24`；`electron-browser/canvasEditor.ts:31,32`；另 3 个测试文件 |
| F4 | 它不是只引用类型，**真的用 WebContentsView 渲染** | `canvasService.ts:274` `this.browserViewService.createExternalBrowserView(source.toString(true), 'canvas')` |
| F5 | `contrib/canvases` 被 `contrib/chat` 4 个文件 import（chat 是 R-22 要删的） | `chatSessionsService.ts` / `chatModel.ts` / `chatModelStore.ts` / `chatService.test.ts` |
| F6 | **DSH 自身代码完全不 import `contrib/canvases`**（逐文件 grep，0 命中） | `src/vs/workbench/contrib/dsh/**` 全量 grep `contrib/canvases\|ICanvasService` → 0 |
| F7 | 其他 browserView 外部消费者均在 R-20 射程内 | `code/electron-main/app.ts`；`sharedProcessMain.ts`；`platform/native/electron-main/auth.ts:13,83`（5 行静态判断）；`api/{browser,common}` 三文件 |

**结论**：R-20 声明「删三目录 + 无 playwright import + browserView 散文件清除」，但 `contrib/canvases` 在**未被点名**的情况下持有 6 处硬依赖（其中 1 处是真实渲染调用）。删掉三目录 → canvases 编译失败 → 判据不可能同时成立。

## 2. 选项

### A. 连 `contrib/canvases` 一起删
- 增删：+19 文件 / 3 310 行 / 163 KB，+`workbench.desktop.main.ts:178` 一行
- 依据：F6（DSH 零引用）+ F5（R-22 删 chat 后成孤儿）+ 它是上游 VS Code Agent Sessions 画布，与 DSH 的 CanvasHost（`dsh/client` slots + `services/dshSurface`）是两套不同东西
- 代价：删掉一个 R-20/R-22 都未点名的上游特性；`workbench.action.agentSessions.revealCanvas` 命令消失（DSH 不用）；**改变 R-20 的删除清单范围**
- 收益：R-20 判据可达；playwright-core 12.1 MB 可退役

### B. 保留 canvases，从 browserView 剥出最小渲染集
- 增删：需从 26 509 行里切出 `WebContentsViewHost` + `IBrowserViewModel` + `createExternalBrowserView` 及其全部传递依赖
- 依据：严格不改 R-20 清单外的东西
- 代价：`createExternalBrowserView` 背后是 `BrowserViewMainService` 的 session/compositor/inspector/emulator 全套；切开等于「browserView 不能真删、只能改名」。**playwright-core 也退役不了**（PlaywrightService 被 browserTools 使用，属 browserView 内部），R-20 的 12.1 MB 收益整体落空
- 结论：技术上不可行（判据 ①「无 playwright import」仍失败）

### C. 其他（待裁决）

## 3. 代理建议

**建议 A**。理由：F6 证明 DSH 产品面零依赖；F5 证明 R-22 之后它就是死代码；保留它等于为了一个 DSH 从不使用的上游特性，放弃 R-20 的全部收益（12.1 MB playwright-core + 33,000 行）。

**但这是「改【已定】决策的删除清单范围」**，属于硬规矩第 6 条 ①，必须由业主裁决，代理不得自决。

## 4. 待谁决

业主（或业主授权的代理裁决者，见 `r20-arbiter` 子智能体回执）。

## 5. 未答复前的状态

- R-20 停在此处，**不施工**
- R-21（simple-browser，前置 R-05、R-20）、R-23（前置 R-22、R-20）连带阻塞
- 不「先做边角项」续命；不改判据；不自造范围


**裁决结果（代理裁决者 r20-arbiter，2026-12-14）**：采纳 **A —— 连带删除 contrib/canvases**（含 workbench.desktop.main.ts:178 注册行）。理由：DSH 零引用；canvasService.ts:274 真调 createExternalBrowserView；R-22 后成孤儿；方案 B 等于 browserView 只改名不真删、playwright 12.1 MB 收益落空。代价：workbench.action.agentSessions.revealCanvas 等上游命令消失（DSH 不用）。

### BLOCK-05 · R-20 的删除面在物理上包含 R-22 的前置迁移

**阻断类型**：④ 两条已定条款互斥（R-20「删三目录」与 R-22「删 chat 前必须先迁移 R-02 清单」在同一个文件集上相撞）

**原始条款**：

- R-20（`docs/DSH-IDE-重构方案.md:112`）：删 `contrib/browserView`、`platform/browserView`、`services/browserView`；判据「无 playwright import；browserView 散文件清除；joint-live 绿」
- R-22（`docs/DSH-IDE-重构方案.md:114`）：删 `contrib/chat`、`contrib/inlineChat`、`contrib/inlineCompletions`；**「按 R-02 清单迁移本地改动文件」**
- R-02（`docs/chat迁移清单.md`）**风险提示**：`chat.shared.contribution.ts` 的 `dsh.hostBaseUrl` 与 `sessionTypeAvailability.ts` 的 Host connect 指向，是 R-22 裁剪时**必须先迁移**的两处

## 1. 冲突事实

执行 R-20 的目录删除后，`node scripts/audit-imports.mjs` 相对基线新增 **33 处悬空相对 import**，按归属方分类：

| 归属 | 数量 | 文件 |
|---|---:|---|
| **R-22 `contrib/chat`** | **20** | 7 个文件：`chatAttachmentResolveService.ts`（29 处 browserView 引用）、`chatAttachmentWidgets.ts`（38）、`chatImplicitContext.ts`（5）、`implicitContextAttachment.ts`（12）、`clientToolSetsContribution.ts`（1）、`chatInlineAnchorWidget.ts`（4）、`chatTurnPills.ts`（4）+ 2 个测试 + 3 个 canvases 引用 |
| api layer | 6 | `mainThreadBrowsers.ts`（需整体删）、`extHostBrowsers.ts`、`extHost.protocol.ts` |
| electron-main | 5 | `app.ts`（4 处装配）、`auth.ts`（1 处静态判断） |
| shared-process | 1 | `sharedProcessMain.ts`（PlaywrightChannel） |
| assembly | 1 | `workbench.desktop.main.ts`（playwrightWorkbenchService） |

**关键**：`contrib/chat` 的 7 个文件共 4,530 行，持有 92 处 browserView 符号引用。它们不是「改一行 import」能解决的——`chatAttachmentResolveService.ts` 真的调用 `browserViewService.getKnownBrowserViews()`、`BrowserViewUri.parse()`、`resolveBrowserViewAttachContext()`。

要让 R-20 单独成立，只有两条路：
- **R-20a**：先把这 7 个文件的 browserView 依赖全部摘掉（等价于提前做 R-22 的一部分，且做在 R-02 迁移之前 → 违反 R-22 的前置顺序）
- **R-20b**：把 R-22 整体提前到 R-20 之前（违反「执行顺序不得跳波、不得并行两波」）

## 2. 为什么这不能由代理自决

- 它**改变已定的波次顺序**（S3 内部 R-20 → R-22 是方案写死的）
- 它**触碰 R-22 的前置条件**（R-02 明确说「必须先迁移」两处，否则删 chat 会丢 Host 连接配置与引导）
- 它**不是命名/位置/措辞问题**，是删除面与迁移顺序的实质冲突

BLOCK-04 的裁决（连带删 canvases）可以由代理执行，因为它只是把 R-20 的删除面扩到同批的上游孤儿。但把 R-22 提前，会把「R-02 清单里两处必须先迁移的东西」放到一个没有迁移计划的时点——这是决策级的。

## 3. 选项

### A. R-20 与 R-22 合并为一次提交（R-20+R-22 同批）
- 做法：先按 R-02 清单迁移 2 处（`dsh.hostBaseUrl` → `contrib/dsh`；`sessionTypeAvailability.ts` 的 Host connect 指向 → `contrib/dsh`），然后一次性删 `browserView` ×3 + `canvases` + `chat` + `inlineChat` + `inlineCompletions` + `browserTools.contribution.ts` 引用
- 依据：R-22 的判据里有「无 `ILanguageModelToolsService` 残留引用」，而 `browserTools.contribution.ts` 正是 R-23 要清的；三者本来就咬合
- 代价：一个巨大提交（约 900+ 文件、17 万行）；二分粒度丧失；但 R-20 与 R-22 本来就无法独立验证
- 收益：一次到位；R-23 可紧随；playwright-core 12.1 MB 与 chat 骨架 166,917 行同时入账

### B. 严格按序：R-20 只删 `platform/browserView` 的**非对话部分**，把 chat 依赖的 7 个文件留到 R-22
- 做法：先删 `contrib/browserView`（44 文件）与 `services/browserView`（1 文件），保留 `platform/browserView` 的 `common/browserView.ts` + `browserEditorInput.ts` 等 chat 所需的最小集；R-22 时再删残部
- 依据：保住波次顺序
- 代价：**`playwright-core` 退役不了**（`platform/browserView/node/playwrightService.ts` 是唯一真实 import 处），R-20 的 12.1 MB 收益整体落空；判据「无 playwright import」失败
- 结论：技术上不可行

### C. 其他

## 4. 代理建议

**建议 A**（R-20+R-22 合并），但**必须先确认 R-02 两处迁移的落点**：
1. `dsh.hostBaseUrl` 配置项：从 `chat.shared.contribution.ts` 迁到 `contrib/dsh/browser/`（哪个文件需定）
2. `sessionTypeAvailability.ts` 的 Host connect 指向：迁到 `contrib/dsh/browser/`

这两处落点若由代理自定，属于「位置」类自决（硬规矩允许），但**合并波次本身**属决策级。

## 5. 待谁决

业主（或业主授权的代理裁决者）。

## 6. 未答复前的状态

- R-20 **已删目录但未提交**（`contrib/browserView` / `platform/browserView` / `services/browserView` / `contrib/canvases` 已 `git rm`，工作树处于中间态）
- 不提交、不继续删 chat
- R-21 / R-23 阻塞


**裁决结果（代理裁决者 r20r22-arbiter，2026-12-14）**：首裁 **A（合并）**，因「约 900+ 文件」前提被实测推翻（见 BLOCK-05A），**改判 R-22-narrow**：保留 chat/common/** 契约（上游 105 条 common import 依赖），只删 UI 增值子目录（chatPet / speechToText / chatDebug / chatManagement / feedbackSurvey / promptTimeline）+ inlineChat + inlineCompletions + R-20 四目录。实际删除集实测 **150 文件 / 1.74 MB**，需改 import 的编辑集 **30 文件**（见 .build/r22-delete-vs-edit.mjs）。

### BLOCK-05A · 代际递归闭包实测推翻「900+ 文件」的估算

> 本节是对 BLOCK-05 的**补正记录**，不是新阻断。BLOCK-05 的结论（R-20 与 R-22 无法独立成立）成立；
> 但据此裁决的「方案 A：合并为一次约 900+ 文件提交」在执行前实测发现真实闭包远大于此，故撤回执行。

## 1. 实测方法与结果

脚本：`.build/r20-closure2.mjs`（建立完整 import 图 → 从 7 个种子目录出发做传递闭包 → 逐层列出被拉入的文件）。

**种子**（R-20 + R-22 点名的 7 个目录）：`contrib/browserView`、`platform/browserView`、`services/browserView`、`contrib/canvases`、`contrib/chat`、`contrib/inlineChat`、`contrib/inlineCompletions`

```
seed files: 771
closure: 1853 files
  layer 1: +137   （tasks / terminal / debug / markers / notebook / scm / search / dsh.contribution …）
  layer 2: +595   （tasks 全部 contribution、terminal 全栈、debug 全栈、notebook 全栈 …）
  layer 3: +130   （terminalService、detachedTerminal、testing 输出视图 …）
  layer 4: +142   （dsh capabilities、externalTerminal、performance、quickaccess、remote …）
  layer 5: +66
  layer 6: +11
closure bytes: 约 60 MB（src/vs 全部 TS 源码）
```

**关键反例**（可直接复验）：

| 外部文件 | 对 chat 的 import | 行号 |
|---|---|---|
| `contrib/tasks/browser/abstractTaskService.ts` | `ChatAgentLocation, ChatModeKind` / `CHAT_OPEN_ACTION_ID` / `IChatAgentService` / `IChatService` | :51, :89, :90, :91 |
| `contrib/terminal/browser/xterm/decorationAddon.ts` | `IChatContextPickService` / `IChatWidgetService` / `TerminalContext` / `ChatAgentLocation` | :29, :30, :32, :35 |

即：**VSCode 的 tasks、terminal、debug、markers、notebook、scm、search 都直接 import `contrib/chat`**。R-22 的「删 `contrib/chat`」在物理上要求先切断这 100+ 个上游贡献点的 chat 依赖——这是**重写 VSCode 主干**，不是「删一个特性」。

## 2. 对外部 import 的量化

```
外部对 7 个种子目录的 import 语句：154 条
  - chat/common/*   105
  - chat/browser/*   17
  - 其余（inlineCompletions / browserView / canvases）32
  - 其中 value import 153 条、type-only 1 条
```

**153 条是值导入**——不是「改成 `import type` 就能消失」的形态。

## 3. 对裁决的影响

裁决「方案 A」给出的执行纲要是「一次提交、约 900+ 文件」。实测闭包 **1,853 文件**，且触及 terminal/tasks/debug/notebook 等**产品主干**，与「代码量约 900」相差一倍以上，且性质不同（不是删特性，是拆主干耦合）。

因此：
- **不执行合并方案**（会产出一个无法 review、无法二分、且必须重写 VSCode 主干的提交）
- 工作树已恢复到删除前状态（`git checkout -- src/vs`，`audit-imports-diff` 复核 **0 新增悬空**）
- 该测量作为 R-22 的**新前置事实**登记，R-22 的「删 `contrib/chat`」需要重新裁决其可行范围

## 4. 需要重新裁决的问题

R-22 原文「删 `contrib/chat`、`contrib/inlineChat`、`contrib/inlineCompletions`」在实测下等价于：

> 切断 terminal / tasks / debug / markers / notebook / scm / search / testing / remote / performance 等 10+ 个上游贡献点对 chat 的 153 条值导入，并删除它们依赖的 chat 服务实现。

这已不是「裁剪一个特性」，而是「重写 VSCode 的 chat 集成面」。可能的真实范围：

- **R-22-narrow**：只删 `contrib/chat` 里 DSH 明确不用的**子目录**（如 `chatPet`/`chatTip`/`speechToText`/`agentSessions` 等 UI 增值件），保留 `chat/common` 的服务契约供上游贡献点使用 → 收益远小于 166,917 行，但可执行
- **R-22-full**：真的删整包 → 需要同步重写 10+ 个上游贡献点，工作量与风险远超 S3 单条
- **R-22-defer**：S3 只做 R-20（浏览器）+ R-21 + R-23，R-22 移出 S3

**代理建议 R-22-narrow**：保留 `chat/common` 契约（上游 tasks/terminal/debug 依赖它），只删 DSH 不用的 UI 增值子目录与 `inlineChat`/`inlineCompletions`（这两者外部依赖少）。这样 R-20 的 playground 退役收益（12.1 MB）仍可拿到，而不用重写主干。

但这是**改【已定】决策的删除范围**，属决策级，需业主或授权裁决者重新裁决。

### BLOCK-06 · S3 的删除在本地**无法验证**：`src/vs` 类型检查环境缺失，`dsh:quality` 不覆盖整树编译

**阻断类型**：③ 判据失效（S3 各条判据里的「编译通过 / joint-live 绿 / 基础功能不受影响」在本机不可判定）

> 这不是「R-20 范围」问题，而是**验收能力**问题。BLOCK-04/05/05A 解决的是「删哪些」，
> 本条是「删完靠什么证明没坏」。没有这一条，S3 的任何删除都只能靠「事后真机」兜底，
> 而真机按纪律只能由业主手动关闭 —— 代理无法交付「已落实」。

## 1. 实测：整树类型检查不可能通过

| 检查 | 结果 |
|---|---|
| `npx tsc --project ./src/tsconfig.json --noEmit --skipLibCheck` | **349 个 error**，全部为 `Cannot find module 'electron'` / `'original-fs'` / `Cannot find namespace 'Electron'` |
| `npx gulp compile-client` | **tsc exited with 2**，同样的 349 个 error，1.1 分钟 |
| `node_modules/electron` | **不存在** |
| `package.json` 中的 electron 依赖 | **没有**（只有 `@vscode/gulp-electron` / `@vscode/test-electron` 两个构建期工具） |

即：本仓从未在本机安装 Electron 的类型包，整个 `electron-main` 层（`src/mainImpl.ts`、`src/vs/code/electron-main/**`、`src/vs/platform/**/electron-main/**`）在类型检查上是**红的**。

349 个 error 的分布（baseline，删除前）：

```
Electron/original-fs 相关  ≈ 330
其余（真实代码问题）        ≈ 19
其中 browserView/canvases   163   ← 这些本来就要删
```

删掉 browserView/canvases 会让 163 个消失，剩 ~186 个**仍是红的**。因此：

> **「编译通过」这个判据在本机永远不可能满足**，无论 S3 删得对不对。

## 2. `dsh:quality` 不覆盖 `src/vs` 编译

`pnpm run dsh:quality` = `gen-peer-paths --check` + `build-catalog-cli` + `dsh-probe-plugin`（102 个离线探针）+ 两个壳探针。

这些探针：
- 16 个读 `src/vs`，但都是**结构断言**（grep 行、文件存在、正则匹配），不做类型检查、不打包 `src/vs`
- 不运行 `gulp compile-client`
- 不启动 IDE

所以 `dsh:quality` 全绿**不证明** `src/vs` 改动可编译。它在 R-20 这种「改主干 import 图」的场景下是**不适格的门禁**。

## 3. 已建的替代门禁及其边界

本轮新增两个工具：

| 工具 | 能证明 | **不能**证明 |
|---|---|---|
| `scripts/audit-imports.mjs` | 每个相对 import 都指向真实文件（无悬空） | 导出符号是否存在、类型是否匹配、运行时是否可达 |
| `scripts/audit-imports-diff.mjs` | 相对基线**没有新增**悬空 import | 同上 |

实测：当前工作树 `baseline 7, current 7, no new dangling imports`（已恢复到删除前状态）。

**边界**：它能抓住「删了文件但忘了改 import」，抓不住「import 还在但符号被删」「类型不匹配」「运行期 DI 缺失」。R-20 的删除里有大量**符号级**变更（`IBrowserViewWorkbenchService`、`IChatService`、`ILanguageModelToolsService`），这些恰恰是悬空检查看不见的。

## 4. 与 BLOCK-05 裁决的关系

裁决给的 R-22-narrow 执行纲要要求：
- 「`audit-imports-diff=0`」→ **可满足**
- 「无 playwright / IChatService / ILanguageModelToolsService 残留」→ 可用 grep 满足
- 「joint-live 绿」→ **不可满足**（需要跑 IDE）
- 「兼容探针绿」→ 部分可满足（`dsh:quality` 里那 102 个）

即：**能做的证据只有静态三类，缺「编译 + 运行」两类**。按「证据≠验收」的规矩，S3 的条目最多只能记 `需验证`，不能记 `已落实` —— 而完成判据要求「AL 台账无未开工、无停留超过一轮的部分落实」。

## 5. 选项

### A. 补齐类型检查环境（安装 electron 类型）
- 做法：`pnpm add -D electron@<与目标运行时一致>` 或只装 `@types/electron`（若无，用 `electron` 包的 `electron.d.ts`）
- 代价：一个 100+ MB 的 devDependency；会改 `package.json`/`pnpm-lock.yaml`（业主对锁文件敏感）
- 收益：整树 tsc 可用，S3 每条都能给「编译通过」的真证据
- 风险：Electron 版本必须与产品运行时匹配，否则类型与真实 API 漂移

### B. 只装类型垫片（`src/typings/electron.d.ts`）
- 做法：写最小 `declare module 'electron'` 垫片，只声明本仓用到的 API
- 代价：垫片本身是「自造判据」；漏声明会假红，多声明会假绿
- 结论：**违反「不自造判据」**

### C. 承认「编译不可验」，S3 全部记 `需验证`，交业主真机
- 做法：S3 只做静态可证部分（import 图、符号 grep、目录消失），其余全部列进 V 阶段真机清单
- 代价：S3 的 4 条永远达不到「已落实」；完成判据无法关闭
- 收益：诚实

### D. 恢复「构建 `out/` 并由业主手动跑一次」
- 说明：`out/` 已存在（`out/vs/workbench/workbench.desktop.main.js`），是历史构建产物，gitignored
- 但**当前无法重新构建**（同 §1，tsc 红）
- 若业主机器上有完整 Electron 依赖，可由业主执行 `npx gulp compile-client` 作为验收

## 6. 代理建议

**建议 A，但需业主确认两件事**：
1. 装哪个 Electron 版本（必须等于产品运行时版本，否则类型不可信）
2. 是否允许改 `package.json` / `pnpm-lock.yaml`

若不允许改依赖，则只剩 **C**，且必须在开工前就把「S3 = 需验证，不可关闭」写进台账，避免做完才发现无法结案。

## 7. 未答复前的状态

- S3 **不施工**（R-20 已恢复到删除前状态，`audit-imports-diff` 0 新增悬空）
- BLOCK-04（canvases 归属）、BLOCK-05/05A（R-20 与 R-22 范围）**已由代理裁决者裁决**：
  - BLOCK-04 → 连带删 `contrib/canvases`
  - BLOCK-05 → R-20+R-22 不可独立，合并
  - BLOCK-05A → 改判 **R-22-narrow**（保留 `chat/common/**`，只删 UI 增值子目录 + inline 两目录）
  - 但上述裁决的执行**全部卡在本条**：没法证明删完是好的
- R-21 / R-23 连带阻塞

### D-12 · S3-COMPILE-01：本机 `src/vs` 类型检查天生红，S3 验收改用三道闸（业主裁决）

**类别**：D（现状描述 / 判据口径）
**来源**：业主裁决（2026-12-14，答复 BLOCK-06）

## 1. 事实

| 检查 | 实测 |
|---|---|
| `node_modules/electron` | 不存在 |
| `node_modules/@types/electron` | 不存在 |
| `src/typings/electron.d.ts` | 不存在 |
| `src/tsconfig.json` 的 `types[]` | 无 electron |
| `npx tsc -p src/tsconfig.json --noEmit --skipLibCheck` | **349 条 error** |
| `npx gulp compile-client` | **tsc exited with 2**（同样 349 条） |
| 349 条的构成 | 绝大多数是 `TS2307 Cannot find module 'electron'/'original-fs'`、`TS2503 Cannot find namespace 'Electron'` |

**结论**：「删除后能编译」在本机**永远不可判定**，与删得对不对无关。

## 2. 业主裁决：不装 electron、不写 shim，改三道闸

原文要点（2026-12-14）：

> 不要安装 electron，也不要写 shim；改用「错误集差分 + 转译 + 产物断言」三道闸。
> 安装会动 lockfile + node_modules，而 S3 正在删目录——两件事同轮，回归无法归因。shim d.ts 更不行：它会把"模块真的不存在"伪装成"类型正确"，制造假绿。

## 3. 三道闸（已实现，全部可跑）

| 闸 | 命令 | 判据 | 实测（干净树） |
|---|---|
| **1 错误集差分** | `node scripts/tsc-error-set.mjs --snapshot .build/s3-tsc-before.txt` / `--diff .build/s3-tsc-before.txt` | **NEW = 0**；总数允许下降 | 基线 **178** 条（按 `file: code: message` 去重，不含行列——编辑会平移行列） |
| **2 转译** | `node build/next/index.ts transpile` | **exit 0**（只转译不检查类型，不受 349 条影响） | **exit 0**，6779 文件，约 5 秒 |
| **3 产物断言** | 重建 `out/` 后 grep 被删能力的独有符号 = 0；重打 tgz 记字节差 | 产物里真的没了 | 待 R-20 完成时执行 |

配套结构闸：`node scripts/audit-imports.mjs` / `audit-imports-diff.mjs`（相对基线**0 新增**悬空相对 import），实测基线 7 / 当前 7 / 0 新增。

## 4. 闸 1 的两个工程细节（都已实测踩过）

1. **错误身份不能含行列**。首版用 `file(line,col): code: message`，删掉几行后同文件后续诊断全部平移，一次正确批次被判成「349 removed / 396 new」。改为 `file: code: message`（多重出现记 `[xN]`）后基线收敛到 **178** 条。
2. **基线必须从删除前的树取**。首版在已删目录的工作树上取基线，得到 14 条——把「已删文件带走的错误」当成基线，闸就废了。正确做法：`git stash push --include-untracked` → 在 HEAD 干净树取基线 → `git stash pop`。
3. **tsc 可执行路径**：本仓用 `@typescript/typescript6` 别名，没有 `node_modules/typescript/bin/tsc`；必须走 `node_modules/.bin/tsc.cmd`。首版按前者解析，静默报「0 error」——**假绿**。现在脚本在找不到编译器时 **exit 2**，绝不报 0。

## 5. 边界（必须记住）

| 工具 | 能证明 | **不能**证明 |
|---|---|---|
| 闸 1 错误集差分 | 没有引入新的**类型/语法**错误 | 符号语义是否还对、运行期是否可达 |
| 闸 2 transpile | 能产出 JS（可构建） | 类型正确 |
| 闸 3 产物断言 | 被删能力真的不在产物里 | 未删能力是否还正常 |
| `audit-imports` | 无悬空相对 import | 导出符号是否存在、类型是否匹配 |

**真绿（tsc 0 error）留待单独一轮补 electron devDependency**，不与删除同轮——否则回归不可归因。

## 6. 对 S3 各条的影响

S3 的判据统一改写为：

- 「编译通过」→ **闸 1 NEW = 0 且闸 2 exit 0**
- 「无 X 残留」→ 结构 grep = 0
- 「基础功能不受影响」→ **业主真机手动**（代理不得代关）
- 「体积下降」→ 闸 3 重打 tgz 实测字节，不按源码行数折算

### BLOCK-07 · R-21 的落点（DSH 浏览器 tab）在 R-20 之后不存在，且承接包不在版本控制内

**阻断类型**：③ 判据失效（R-21 的判据「外链改开 DSH 浏览器 tab」在本仓无可调用的落点）

**原始条款（R-21，`docs/DSH-IDE-重构方案.md:113`）**：

> simple-browser 改造 | `externalUriOpener` 落点从自带 webview 改为打开 DSH 浏览器 tab；保留 `simpleBrowser.show` 命令 id；自带 webview 退役；按 R-05 通路结论落地 | 外链仍不回落系统浏览器；命令 id 与快捷键绑定不断 | R-05、R-20

## 1. 事实

### F1 · R-21 的代码**已经**（部分）实现，但它调用的命令被 R-20 删掉了

`extensions/simple-browser/src/extension.ts` 现状（未改动，HEAD 即如此）：

| 行 | 内容 |
|---|---|
| :17 | `const integratedBrowserCommand = 'workbench.action.browser.open';` |
| :38-40 | `shouldUseIntegratedBrowser()` → `vscode.commands.getCommands(true)` 里找该命令 |
| :46-48 | `openInIntegratedBrowser(url)` → `executeCommand(integratedBrowserCommand, url)` |
| :64-66 | `simpleBrowser.show` 命中时优先走 integrated browser |
| :80-84 | `simpleBrowser.api.open` 同样 |
| :95-99 | `canOpenExternalUri` 命中时返回 `ExternalUriOpenerPriority.None` |
| :103-109 | `openExternalUri` 走 integrated browser |

**即：R-21 想要的「改开 DSH 浏览器 tab」已经写成「改开 workbench 集成浏览器」。**

而 `workbench.action.browser.open` 是 `contrib/browserView` 的命令，**R-20（提交 01b5282d）已把它连同整个目录删除**。实测：

```
node -e '...walk src... if (t.includes("workbench.action.browser.open"))...'
→ 0 个文件
```

**结论**：R-20 之后，`shouldUseIntegratedBrowser()` 永远返回 `false`，simple-browser 静默回落到自带 webview —— 与 R-21 的目标（webview 退役）**正好相反**。

### F2 · DSH 侧没有可调用的「打开 URL 并导航」命令

`src/vs/workbench/contrib/dsh/**` 全量搜索 browser 相关命令 → **0 个**涉及 `ui-sidebar-browser` 的命令注册。

`docs/浏览器导航通路结论.md`（R-05）说通路「成立」，依据是 `BrowserPage.openRequested: (url: string) => void`。但：
- 那是 **DSH 前端插件内部**的回调，不是 VS Code 命令
- 没有任何 `dsh.ide.*` / `dsh.*` 命令把它暴露给 IDE 侧
- 所以扩展（`extensions/simple-browser`）无法通过 `vscode.commands.executeCommand` 触达它

### F3 · 承接包 `ui-sidebar-browser` 不在版本控制内

```
git ls-tree -r --name-only HEAD -- dsh/client/ui-sidebar-browser  → 0
(Get-Item dsh\client\ui-sidebar-browser -Force).LinkType         → Junction
```

且它是**真实依赖**：`ui-chat/package.json` 的 `workspace:*`、`ui-chat/src/client/apply.ts:14` 的 `import type {}`。

`docs/浏览器导航通路结论.md` §3 已把这点列为「R-20/R-21 施工时必须先解决的前置」，但**从未被解决**。

## 2. 为什么这是阻断而不是代理可自决

R-21 要求「打开 DSH 浏览器 tab」。要落地必须先做**两件超出 R-21 范围**的事：

1. **把 `ui-sidebar-browser` 从 junction 变成可入库的包**（D-02 的一类问题，业主已定「两笔都不动 junction」）
2. **在 DSH 侧新增一个 VS Code 命令**（如 `dsh.ide.openBrowserTab`），把 URL 转发进 `BrowserPage.openRequested` —— 这是**新增能力通道**，属于「不再新建架构」的禁区

代理若自行做这两件，等于：
- 改 D-02 的既定处置（junction 不动）
- 新增一条 IDE↔DSH 的协议面（未在架构 §10.2 定义）

## 3. 选项

### A. R-21 降级为「保留命令 id + 保留 externalUriOpener 注册，落点暂时维持 workbench 集成浏览器（已随 R-20 删除）→ 改为不开任何 tab，只保证不回落系统浏览器」
- 做法：把 `openInIntegratedBrowser` 的实现改成空操作/提示；`shouldUseIntegratedBrowser()` 恒 false 时 webview 仍在（等于维持现状）
- 代价：**R-21 的「自带 webview 退役」落空**；只是把「已坏」变成「明确标注已知限制」
- 收益：不新增协议面、不动 D-02

### B. 先补 DSH 侧命令 + 把 `ui-sidebar-browser` 入库，再做 R-21
- 做法：
  1. D-02 子项：`ui-sidebar-browser` 从 junction 改为入库包（或复制实体）
  2. 在 `contrib/dsh/browser/commands/` 新增 `dsh.ide.openBrowserTab`，调用 DSH 前端的 `openRequested`
  3. `simple-browser` 的 `integratedBrowserCommand` 改为该命令 id
- 代价：触及 D-02 既定处置 + 新增一条能力通道；工作量跨 S2/S3
- 收益：真正满足 R-21 + R-05 的原始意图

### C. 其他

## 4. 代理建议

**建议 A（降级）**，把「真正的 DSH 浏览器 tab 落点」作为独立条目登记，理由是：
- R-21 的原始前提写的是「按 R-05 通路结论落地」，而 R-05 结论里**已经写明承接包不在版本控制内**是必须先解决的前置 —— 该前置从未完成
- 补它需要动 D-02 与新增协议面，两者都超出「不再新建架构」
- 但若业主认为 D-02 可以就地解决，则 B 也可行

## 5. 待谁决

业主（或业主授权的代理裁决者）。

## 6. 未答复前的状态

- R-21 **不施工**（`extensions/simple-browser` 未改动）
- R-23 与 R-22 不受此条影响，可独立推进

### BLOCK-08 · R-22-narrow 的 `inlineCompletions` / `inlineChat` 仍然无法整体删除

**阻断类型**：③ 判据失效（R-22 判据「删 `contrib/inlineCompletions`」与编辑器核心的既有依赖互斥）

**背景**：BLOCK-05A 之后，代理裁决者把 R-22 改判为 **narrow**：保留 `chat/common/**` 契约，只删 UI 增值子目录 + `inlineChat` + `inlineCompletions`。用户本轮任务书仍写「删 `contrib/chat`、`contrib/inlineChat`、`contrib/inlineCompletions`」。执行前实测发现 `inlineCompletions` 不能整体删除。

## 1. `inlineCompletions` 的实际依赖（实测）

它不是 workbench 的一个普通特性，而是**编辑器补全机制的一部分**。`src/vs/editor/**` 直接 import：

| 文件 | 行 | 内容 |
|---|---|---|
| `editor/contrib/suggest/browser/suggestModel.ts` | :31 | `import { getInlineCompletionsController } from '../../inlineCompletions/browser/controller/common.js';` |
| 同上 | :32 | `import { InlineCompletionContextKeys } …` |
| 同上 | :460 | `const inlineController = getInlineCompletionsController(this._editor);` |
| `editor/contrib/hover/browser/contentHoverController.ts` | :15 | `import { InlineSuggestionHintsContentWidget } …` |
| `editor/editor.all.ts` | :28 | `import './contrib/inlineCompletions/browser/inlineCompletions.contribution.js';` |

`suggestModel.ts` 是**编辑器建议（IntelliSense）的核心**：它在 `:433` 判断 `value === 'offWhenInlineCompletions'`，在 `:450` 调 `_waitForInlineCompletionsAndTrigger`。删掉 `inlineCompletions` 会让建议补全的「等待内联补全」路径失效——这是**基础编辑体验**，不是 AI 特性。

另有 18 个外部 importer（`workbench/api/*` 的 `inlineCompletionsProvider` 协议面、notebook、scm、comments、accessibleView、`workbench.common.main.ts` 等）。

**即：`inlineCompletions` 是 VS Code 编辑器补全基础设施，不是「第二套 chat 骨架」。**

## 2. `inlineChat` 的实际依赖（实测）

21 个外部 importer，跨 `chat` / `codeEditor` / `interactive` / `notebook` / `replNotebook` / `terminalContrib` / `contrib/dsh`：

| 文件 | 用途 |
|---|---|
| `codeEditor/browser/emptyTextEditorHint/emptyTextEditorHintController.ts` | 空编辑器提示的 inline chat 入口 |
| `notebook/**` 7 个文件 | 单元格 inline chat |
| `interactive/**` 2 个文件 | Interactive Window（其本身也是 chat 面） |
| `contrib/dsh/browser/dsh.contribution.ts:29` | **DSH 自己的 DI 桩**：`import '../../inlineChat/browser/inlineChatSessionServiceStub.js';` |

最后一条尤其关键：**DSH 侧有一个 stub 依赖 `inlineChat`**。删 `inlineChat` 必须同时改 DSH 的 DI 桩——而任务书写「清 `contrib/dsh/browser/dsh.contribution.ts` 的 DI 桩」，方向一致，但**没说要给 `IInlineChatSessionService` 找替代物**。

## 3. 为什么这是阻断

R-22 的原始判据是「无 `IChatService` / `ILanguageModelToolsService` 残留引用」+「`DshChatViewPane` 接管 `ChatViewId`」。它**没有要求删 `inlineCompletions`**——任务书里的「删 inlineCompletions」是超出原条款的新增要求，且与编辑器核心互斥。

选择题：

### A. 严格按任务书：删 `inlineChat` + `inlineCompletions`
- 必须同时重写 `editor/contrib/suggest/browser/suggestModel.ts` 的内联补全等待逻辑、`contentHoverController.ts` 的 hints widget、`editor.all.ts` 的注册，以及 18 个 workbench importer
- 代价：**改动编辑器建议核心**；`offWhenInlineCompletions` 这个用户设置项失去语义
- 收益：满足字面要求

### B. 只删 `inlineChat`，保留 `inlineCompletions`
- 理由：`inlineCompletions` 是编辑器补全基础设施（`suggestModel.ts:31,433,450` 为证），不是 chat 骨架；`inlineChat` 才是「编辑器内 chat」这个 AI 面
- 代价：与任务书字面不符；需在台账写明「inlineCompletions 不删」的理由
- 收益：不动 IntelliSense；`inlineChat` 的 21 个 importer 中多数（notebook/interactive）本身也随 chat 面处理

### C. 两个都不删，只做 R-22 的原条款（chat 骨架 + DI 桩 + DshChatViewPane 接管）
- 理由：原判据只提 `IChatService`/`ILanguageModelToolsService` 与 `ChatViewId`
- 代价：`inlineChat` 的 AI 面留下

### D. 其他

## 4. 代理建议

**建议 B**。理由：
1. `inlineCompletions` 的证据（`suggestModel.ts:31,433,450`）表明它是编辑器补全路径的一部分，删它等于改 IntelliSense——与「不再新建架构」和「基础功能不受影响」直接冲突
2. `inlineChat` 是真正的「编辑器内 chat」AI 面，且其 21 个 importer 里 `contrib/dsh` 的 stub 正是任务书点名要清的 DI 桩，方向一致
3. 任务书「删 inlineCompletions」与方案 R-22 原文不符（原文只写「删 contrib/chat、contrib/inlineChat、contrib/inlineCompletions」——**实际上原文确实写了**），所以这确实是改已定决策，须业主裁决

**注意**：方案 R-22 原文（`docs/DSH-IDE-重构方案.md:114`）确实写了「删 `contrib/inlineCompletions`」。所以这不是任务书新增，而是**原条款与编辑器核心互斥**。

## 5. 待谁决

业主（或业主授权的代理裁决者）。

## 6. 未答复前的状态

- R-22 **不施工**（`contrib/chat` / `inlineChat` / `inlineCompletions` 均未删）
- R-02 前置迁移已完成：`dsh.hostBaseUrl` 已迁至 `contrib/dsh/browser/chrome/dshChromeDefaults.contribution.ts`（含 `ConfigurationScope` 导入），闸 1 NEW 0
- R-23 已完成（`b55daddd`）
- 其余（R-24..R-28）可独立推进

### BLOCK-07R · R-21 降级（webview 未退役记已知限制）

**裁决（代理裁决者 block07-arbiter，2026-12-14）**：采纳 **A —— R-21 降级**，不算硬阻断。

理由（引用 BLOCK-07 事实编号）：

1. **F1**：`extensions/simple-browser/src/extension.ts:17`、`:46-48`、`:64-66`、`:80-84`、`:103-109` 依赖 `workbench.action.browser.open`；该命令随 `contrib/browserView` 在 R-20（`01b5282d`）删除后全仓 **0 命中**，故 `shouldUseIntegratedBrowser()` 恒 false，回落自带 webview。
2. **F2**：R-05 的 `BrowserPage.openRequested` 是 DSH 前端内部回调；`src/vs/workbench/contrib/dsh/**` 无对应 VS Code 命令，补一条属**新增能力通道**，撞「不再新建架构」。
3. **F3**：`dsh/client/ui-sidebar-browser` 不在 HEAD 索引（`git ls-tree -r` 0 行），实为 Junction，却由 `ui-chat/package.json` 的 `workspace:*`、`ui-chat/src/client/apply.ts:14` 真依赖；入库违反 D-02「两笔都不动 junction」。
4. 验收项「外链不回落系统浏览器」「保留 `simpleBrowser.show` 及快捷键」**仍成立**（F1 回落的是 webview，不是系统浏览器）；仅「**自带 webview 退役**」落空，适合记已知限制。
5. 方案 B 同时触 D-02 与新通道，超出 R-21 的前置（R-05/R-20），不能由本阻断扩权。

**执行动作**：
- R-21 状态记为 **部分落实**：`externalUriOpener` 注册与 `simpleBrowser.show`/`simpleBrowser.api.open` 保留；`shouldUseIntegratedBrowser()` 因命令不存在恒 false（代码不改，行为退回 webview）。
- 另立 WI 记录「R-21 自带 webview 未退役」。
- **撤回 `docs/浏览器导航通路结论.md` 的「通路成立」过度表述**——该结论只证明了 DSH 前端内部有 `openRequested` 回调，未证明 IDE 扩展可触达。

**不做**：不新增 `dsh.ide.openBrowserTab`，不改 `ui-sidebar-browser` 的 junction 状态。

### BLOCK-08R · 裁决结果：只删 inlineChat，保留 inlineCompletions

**裁决（代理裁决者 block08-arbiter，2026-12-14）**：采纳 **B**。BLOCK-08 是**执行边界**阻断，不是 R-22 全部目标阻断。

**理由（引用 BLOCK-08 事实编号）**：

1. **F1 复核**：`suggestModel.ts:31-32,434,460` 与 `contentHoverController.ts:15`、`editor.all.ts:28` 直接依赖 `inlineCompletions`；它是 IntelliSense / 幽灵文本基础设施，不是 chat 骨架。删它必须改编辑器建议核心，风险外溢。
2. 编辑器 AI 两槽本身注册在 `inlineCompletionsProvider`：`dshInlineCompletions.contribution.ts:11,69,264`。整体删除会直接打掉 Tab 补全产品面。
3. **F2**：`inlineChat` 才是「编辑器内 chat」AI 面；21 个外部 importer 覆盖 notebook / interactive / terminal；DSH stub 位于 `dsh.contribution.ts:29`，`inlineChatSessionService.ts:14-19` 还依赖 `IChatService` 等 chat 契约；删除方向与 R-22 的 DI 清理一致。
4. `chat/common` 已按 R-22-narrow 收敛为契约保留：`chatService.ts:2135`、`languageModelToolsService.ts:644`；`ChatViewId` 定义在 `chat/browser/chat.ts:654`，DSH 侧 `dshViews.contribution.ts:69` 已用 `DshChatViewPane` 接管实际视图。把 `inlineCompletions` 算作 chat 是**错误归类**。

**删除集**：`src/vs/workbench/contrib/inlineChat/**`（全部）

**保留集**：
- `src/vs/editor/contrib/inlineCompletions/**` 全树
- `editor/contrib/suggest/browser/suggestModel.ts`、`editor/contrib/hover/browser/contentHoverController.ts`、`editor/editor.all.ts:28`
- `workbench/api/*` 的 `inlineCompletionsProvider` 声明与 `workbench.common.main.ts` 相关 import
- `contrib/dsh/browser/ai/dshInlineCompletions.contribution.ts`、`dshInlineEditWidget.ts`
- `contrib/chat/common/**` 契约

**编辑集（切 import）**：`dsh.contribution.ts:28-29,31`、`emptyTextEditorHintController.ts:30`、`notebook/browser/**` 7 处、`interactive/browser/*`、`replNotebook/browser/repl.contribution.ts:40`、`terminalContrib/chat/browser/terminalChatWidget.ts:28-29`、`chat/browser/actions/chatTitleActions.ts:18`、`chat/browser/chatEditing/chatEditingEditorContextKeys.ts:15`，以及 inlineChat 专属测试。

**闸门**：新增悬空 import = 0；`inlineChat` 目录不存在；`inlineCompletions` 目录存在；`IInlineChatSessionService` 仅指向 DSH stub。

### BLOCK-09 · 「六份交付物」在权威链中无定义，完成判据无法判定

**阻断类型**：③ 判据失效（完成判据要求「六份交付物齐全」，但没有任何权威文档定义这六份是哪六份）

## 1. 事实

在权威链的三个可能位置全量搜索 `六份` / `交付物` / `死代码`：

```
node -e "...遍历 docs/README.md、docs/DSH-IDE-重构方案.md、
         docs/architecture/DSH-IDE-架构文档.md，匹配 /六份|交付物|死代码/..."
→ 0 命中
```

即：**「六份交付物」这个说法只出现在本次任务书里，仓库内没有任何权威定义**。

目前 AL 台账里以「交付物 /」开头的行只有 4 条：

| AL | 名称 | 状态 |
|---|---|---|
| AL-014 | — | 可逆性审计表 | — | 已落实 | — | — | 已落实 | — | — |
| AL-015 | — | 死代码与冗余依赖表 | — | 已落实 | — | — | 已落实 | — | — |
| AL-016 | — | 落实决策记录 | — | 已落实 | — | — | 已落实 | — | — |
| AL-017 | — | 文档更新记录 | — | 已落实 | — | — | 已落实 | — | — |

加上任务书点名的「死亡代码与冗余依赖清理表」（= AL-015 同一物），最多只能凑出 5 项；第 6 项无据。

## 2. 为什么这是阻断而不是代理可自决

1. **编造第 6 项 = 自造判据**，直接违反硬规矩 6 与「禁止自造判据」。
2. 若把现有某两份算作一项、或把 `docs/DSH-IDE-验收报告.md` 计入，都是**代理替业主重新定义验收范围**。
3. 这条判据是「任一条不满足即未完成」的**关闭条件**之一，定义不清则整个 V 阶段无法正式关闭。

## 3. 选项

### A. 废止「六份」这个数量，改为「按 AL 台账中 `交付物 /` 前缀的条目全部已落实」
- 现状即满足（AL-014/015/016/017 全已落实 + 本轮新增死代码表已并入 AL-015）
- 代价：改完成判据的措辞（但只是把含糊的数量词换成可机械判定的规则）
- 收益：立即可判定，不需猜

### B. 由业主指定第 6 项
- 需业主列出六份的完整清单
- 代价：需要业主一次性给出

### C. 认定「六份」= AL-014..AL-017 + `docs/死代码与冗余依赖清理表.md` + `docs/DSH-IDE-验收报告.md`
- 这是代理**推测**的最可能组合
- 代价：仍是猜测，且与 AL-015 已含死代码表重复

## 4. 代理建议

**建议 A**。理由：`交付物 /` 前缀是仓库内已经存在的、可机械枚举的分类，而「六份」只在任务书出现一次、无任何支撑。用 A 既不改任何已定架构决策，也让判据可判定。

## 5. 待谁决

业主（或业主授权的代理裁决者）。

## 6. 未答复前的状态

- V 阶段的「六份交付物齐全」一项**不能宣告满足**
- 其余 V 门禁（12 项机械检查）已全部 exit 0，不受此条影响

### BLOCK-09R · 裁决结果：废止「六份交付物」数量词

**裁决（代理裁决者 block09-arbiter，2026-12-14）**：采纳 **A**，BLOCK-09 按采纳 A 解除，不构成阻断。

**理由**：

1. 仓库权威链 `docs/README.md`、`docs/DSH-IDE-重构方案.md`、`docs/architecture/DSH-IDE-架构文档.md` 全量检索 `六份|交付物|死代码` → **0 命中**；该数量词仅见于任务书，无仓库定义。
2. AL 台账中 `交付物 /` 前缀仅 4 条（AL-014/015/016/017）且全部已落实，不存在第 5/6 项的台账依据。
3. 任务书点名的「死代码与冗余依赖清理表」与 **AL-015 是同一物**，不能重复计数；「验收报告」也不在 `交付物 /` 前缀集合内。
4. 可验证产物已具备：`docs/死代码与冗余依赖清理表.md` 新建 65 行（只读核验 10 PASS / 3 FAIL → 三处数字已修正）；`docs/DSH-IDE-验收报告.md` 重写 98 行；AL-014..017 所述文件均存在。
5. 改判据不降低交付标准，只把模糊数量词替换为可枚举、可复核规则。

**写入台账的确切措辞**：

> 完成判据中的交付物项判定为：AL 台账中以「交付物 /」为前缀的条目全部存在且状态为已落实；不再使用「六份交付物」这一无权威定义、不可机械判定的数量表述。任务书另列的「死代码与冗余依赖清理表」按 AL-015 同一交付物处理，不重复计数。

### BLOCK-10R · 判定修正：Gate 3 在真 chunk 上通过（类名锚点不可靠，改用字符串/id/路由锚点）

**来源**：业主 2026-12-14 指出 Gate 3 测错文件。**业主判断成立**，据此重做。

**2026-12-14 P2 审计补记**：下文历史表格中的 `ChatAgentTools = 0`、`BrowserViewMainService = 0`、`ICanvasService = 0`、`TerminalChatWidget = 0` 只能作为当时的观测记录，不能作为长期判据——压缩器会改名，`DshChatViewPane` 源码可达但真 chunk grep 为 0。现行机器判据是 `packages/host/scripts/probe-gate3-artifacts.test.mjs`：mustContain 用 `workbench.panel.chat`、`dsh.toggleChat`、`dsh.chat.sessionsSidebarWidth` 等命令 id / 设置键 / 路由字面量；mustNotContain 用 `terminal.integrated.chatAgentTools.`、`workbench.action.chat.openTools`、`browserView.main`、`resolveBrowserViewAttachContext`、`BrowserViewAttachmentWidget`、`BrowserEditorInput`、`browserViews`、`terminalChatWidget`。`IChatService` 仅作为 `chat/common` narrow 契约保留的辅助锚点，出现它**不证明** stock Chat UI 保留。`inlineChat` 的历史计数 30 含 `dshInlineChatContract.ts` 常量名与上游命令 id 字面量，不是实现；不得把 `inlineChat` 总计数 0 当目标，须按具体命令 id / 配置键拆分。产物不存在时探针打印 SKIP 并退出 0；产物存在时全部断言生效。
## 1. 业主指出的错误（已复验）

| 文件 | 大小 | mtime | `ChatAgentTools` | `IChatService` | `inlineChat` |
|---|---:|---|---:|---:|---:|
| `out/vs/workbench/workbench.desktop.main.js`（**此前测的，是 loader**） | 9 176 B | 12-14 10:36 | — | — | — |
| `packages/host/app/out/vs/workbench/workbench.desktop.main.js`（**真 chunk**） | **17 977 472 B** | **12-12 16:54** | **3** | **1** | **21** |

即：S3 的源码删除**没有进入交付物**，此前「产物符号为 0」是在不含目标的样本上得出的。

## 2. 解锁路径（业主给的方向正确）

`build/next/index.ts bundle` 走 **esbuild**，不经过 tsc，因此不受 D-12（缺 electron 类型）阻挡。

```
node build/next/index.ts bundle --out out-vscode-min --target desktop --minify --nls
→ exit 0，35.1 s，22 bundles
```

## 3. 过程中修掉的 4 处真实缺陷（全部是 R-17/R-20 遗留）

| # | 文件:行 | 缺陷 | 后果 |
|---|---|
| 1 | `build/next/standalone.ts:18` | 仍列 `vs/platform/browserView/electron-browser/preload-browserView.ts`（R-20 已删） | esbuild `Could not resolve`，打包直接失败 |
| 2 | `scripts/dsh-stage-slim-app.mjs:463` | §0.4 手势检测钉死旧压缩名 `ne.DBLCLICK`/`It.stop` | esbuild 重命名后误判「未应用」，stage 中止 |
| 3 | `scripts/dsh-stage-slim-app.mjs:218` | 引用 R-17 已删除的 `composeShell` 变量 | `ReferenceError`，stage 中止 |
| 4 | `packages/host/scripts/probe-packaged-boot-assets.test.mjs:59,64,70,74` | §0.4 断言同样钉死 `It.stop`；反向断言缺 `.CLICK` 边界 | 探针误报；反向断言还会匹配进 `DBLCLICK` |

修复提交：`20f8df20`（#1）、`da6cbc63`（#2/#3/#4）。

**关于 R-17「全仓无 compose-shell 引用」的口径（2026-12-14 核验后补）**：

用 `grep -r compose-shell|composeShell` 扫 `scripts/` / `packages/host/` / `build/` 会得到 **6 处命中**，
但它们**全部是注释或反向断言**，不是活代码：

| 文件:行 | 内容性质 |
|---|---|
| `scripts/check-client-pristine.mjs:161` | 注释：说明 compose-shell 不是覆盖层候选 |
| `packages/host/scripts/probe-dsh-shell-contract.test.mjs:51` | **反向断言**：`assert.ok(!manifest.packages.includes('compose-shell'))` |
| `packages/host/scripts/probe-dsh-shell-contract.test.mjs:52` | 该断言的通过日志 |
| `packages/host/scripts/probe-dsh-shell-regression.test.mjs:3` | 注释：说明本探针替代了旧的 compose-shell 测试 |
| `dsh/client/ui-conversation/src/client/skeleton/ConversationHeader.tsx:14,49` | 注释：解释图标重定向的去向 |

**判定**：R-17 的实质验收「不再有 compose-shell 的实现与装配」成立——
无任何 `import` / `require` / 文件引用指向该目录，目录本身也已删除。
上述 6 处是「证明它不在」的脚手架，保留它们正是为了防止回归。

## 4. 重建结果（全部实测）

**主 chunk**（`packages/host/app/out/vs/workbench/workbench.desktop.main.js`）：

| 符号 | 重建前 | 重建后 |
|---|---:|---:|
| `ChatAgentTools` | 3 | **0** |
| `BrowserViewMainService` | 0 | **0** |
| `ICanvasService` | 0 | **0** |
| `browserTabs` | — | **0** |
| `TerminalChatWidget` | — | **0** |
| `IChatService` | 1 | 1（BLOCK-08R narrow：chat 骨架保留） |
| `inlineChat` | 21 | **30**（`dshInlineChatContract.ts` 的常量名与上游命令 id 字面量，非实现） |

**体积**（取数：`(Get-Item <path>).Length`）：

| 项 | 重建前 | 重建后 | 差 |
|---|---:|---:|---:|
| 主 chunk | 17 977 472 B | 17 226 586 B | **−750 886 B** |
| tgz | 46 202 137 B | 41 242 960 B | **−4 959 177 B（−10.73%）** |

## 5. Gate 3 重判（在真 chunk 上）

```
packages/host/app/out/vs/workbench/workbench.desktop.main.js
  ChatAgentTools = 0
  BrowserViewMainService = 0
  ICanvasService = 0
  browserTabs = 0
  TerminalChatWidget = 0
```

**Gate 3 通过。** 此前 Gate 3 的结论作废，以本条为准。

## 6. 复现命令（供复核）

```powershell
node build/next/index.ts bundle --out out-vscode-min --target desktop --minify --nls
npx gulp vscode-win32-x64-min-ci        # 只跑打包任务，不下载 Electron
node scripts/dsh-stage-slim-app.mjs
pnpm run dsh:build-plugin               # 重打 tgz（含 102 探针）
```

### BLOCK-08S · 按业主指示处置 BLOCK-08R：改为「接口级剥离待办」，并给出反向依赖实测

**来源**：业主 2026-12-14 指示——接受 narrow，但这是**降级**，须写清楚，并给出三个条件。

## 1. 业主给的事实（已复验）

| 项 | 业主值 | 我方实测 | 口径 |
|---|---:|---:|---|
| `contrib/chat` 文件数 | **995** | **995** | `readdirSync` 递归全部文件（无 node_modules） |
| 字节 | **14.5 MB** | **13.86 MB**（14 528 771 B） | 同上 |
| 行数 | **342 419** | **312 960** | 仅 `.ts/.tsx`（753 文件），`split(/\r?\n/)`；差异来自 CSS/快照是否计入 |
| 入口引用 | `workbench.desktop.main.ts:188` | **确认存在** | `import './contrib/chat/electron-browser/chat.contribution.js';` |

**结论一致**：这不是「残留」，是**另一套聊天实现仍在入口上**。

## 2. 条件 1 · 改性质（已执行）

架构 §10.3 的「连根拔」**降级为「接口级剥离待办」**。当前完成的是 **UI / 工具侧**：
- `contrib/inlineChat`（12 文件）—— 已删
- `terminalContrib/chatAgentTools`（114 文件）—— 已删
- `contrib/browserView` ×3 + `contrib/canvases`（152 文件）—— 已删

**骨架 `contrib/chat` 仍在**，登记为 **S5 候选**，不写作「已裁剪」。

## 3. 条件 2 · 功能冻结（已登记）

`contrib/chat` 不再接新功能、不再修 bug；唯一去向是删除或剥离。

## 4. 条件 3 · 可判定退出条件 —— 反向依赖实测（业主指定先做）

测量方法：遍历 `src/vs` 中所有非 `contrib/chat` 的 `.ts/.tsx`，匹配
`import { … } from '…/chat/common/…'`，统计**模块数 / 引用文件数 / 符号数**。

```
distinct chat/common modules imported externally: 43
total distinct imported symbols: 205
```

Top 模块（引用文件数）：

| 模块 | 引用文件 | 代表符号 |
|---|---:|---|
| `participants/chatAgents.js` | 21 | `IChatAgentService`, `IChatAgentImplementation`, …（10 个） |
| `constants.js` | 20 | `ChatAgentLocation`, `ChatModeKind` |
| `chatEntitlementService.js` | 19 | `IChatEntitlementService`, `ChatEntitlement` |
| `actions/chatContextKeys.js` | 16 | `ChatContextKeys` |
| `tools/languageModelToolsService.js` | 13 | `ILanguageModelToolsService`, `IToolData` |
| `chatService/chatService.js` | 12 | `IChatService`, `IChatProgress` |
| `chatSettings.js` | 11 | `ChatAIDisabledSettingId`, … |
| `attachments/chatVariableEntries.js` | 10 | `IChatRequestVariableEntry`, … |
| `chatSessionsService.js` | 7 | `IChatSessionsService`, … |
| `model/chatUri.js` | 7 | `getChatSessionType`, `LocalChatSessionUri` |

**判定**：业主给出的判据是「若只是 3–5 个服务接口 → 留接口删实现；若无解 → 谈长期共存」。

实测 **43 个模块 / 205 个符号**，远超 3–5 个接口。

**因此按业主自己的判据，结论是「无解 → 长期共存」**，不是「留接口删实现」。

理由（结构性）：`tasks` / `terminal` / `debug` / `notebook` / `markers` / `scm` / `search`
不是只注入 3–5 个服务，而是直接读 chat 的**类型与常量**（`ChatAgentLocation`、
`ChatModeKind`、`ChatContextKeys` 等 205 个符号），这些是编译期依赖，无法用运行时 stub 消掉。

## 5. 处置

| 项 | 状态 |
|---|---|
| AL-033（R-22） | — | — | — | 维持 **部分落实**（narrow 已执行部分 + 骨架保留） | — | — | 部分落实 | — | — |
| 性质 | **接口级剥离待办**（原「连根拔」降级） |
| 后续 | **S5 候选**：`contrib/chat` 骨架整体剥离，需先解决 43 模块 / 205 符号的编译期依赖 |
| 功能冻结 | 生效 |

**不写成「已裁剪」。**

### BLOCK-07S · 按业主指示处置 BLOCK-07R：R-21 转 DEFER，不新增协议条目

**来源**：业主 2026-12-14 指示——不新增协议条目，R-21 转 DEFER。

## 1. 业主给的代码位置（已核实）

`dsh/client/ui-sidebar-browser/src/client/index.ts`：

| 行 | 内容 |
|---|---|
| :40 | `export const inject = ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs']` |
| :60 | `const target = ctx.sidebarRight.commandTarget(element)` |
| :62 | `return { status: 'handled', run: () => { ctx.sidebarRight.openTabFromTarget('browser', target) } }` |
| :68 | `const openTabs = ctx.sidebarRight.openTabs` |
| :74 | `ctx.effect(() => ctx.sidebarRightTabs.register({ ...browserDefinition(t), keepMounted: desktop !== undefined }), 'ui-sidebar-browser.type')` |

**核实结论**：路径存在，且 `openTabFromTarget` 确由 `sidebarRight` 这个 **Cordis client 服务**提供。

## 2. 为什么仍是 DEFER（业主判断成立）

| 事实 | 后果 |
|---|---|
| `ctx.sidebarRight` 是 **DSH client 进程内的 Cordis 服务** | IDE 在**另一个进程**（Electron main / renderer），无法直接调用 |
| 跨进程调用必须新增 IPC/协议条目 | 改【已定】的 8 齿契约 |
| 收益仅为「外链开在哪个浏览器」 | 代价 = 契约变更 + 两端联调 + 回归 |

**判断：收益/代价不成立，不批。**

## 3. 处置

| 项 | 状态 |
|---|---|
| R-21（AL-032） | 维持 **部分落实**，并转 **DEFER** |
| 后续 | **S5 候选**：等 DSH 侧把 `openTabFromTarget` 暴露成 controller 或 route 后再借用 |
| 现状 | 外链继续开在 simple-browser 自带 webview —— **可接受的中间态** |

## 4. 红线（不可破）

**外链不得回落系统浏览器。** 这是 R-21 唯一必须守住的验收项，与 webview 是否退役无关。

**当前实现是否守住**：`extensions/simple-browser/src/extension.ts:95-109` 的 `openExternalUri` 在
`shouldUseIntegratedBrowser()` 为 false 时走 `manager.show(resolveUri, …)`（自带 webview），
**不是** `vscode.env.openExternal`。即：**红线未破**。

## 5. 不写成「已落实」

R-21 的自带 webview 未退役，因此状态是 **部分落实 + DEFER**，不是已落实。
