# W3-CONTRACT · 完整机械化核对表（_raw）

- 工作目录：`D:\DSH-IDE`
- 性质：只读核对；本文件与回执是唯一允许写入的路径。
- 证据原则：每条结论带「文档路径:行号」或「命令输出」。
- 权威类型文件：`D:\DSH-IDE\.build\dsh-source\packages\util\package-manifest\lib\types\types.d.ts`
  - 输出（`Get-FileHash -Algorithm SHA256`）：`F63ED82F64A7397EF88259D8CB29D33533ED760C88E2D5528288DF4243F5741E`
  - 输出（`git -C .build/dsh-source rev-parse HEAD`）：`da0d9842537f4ce472691d53ad9467eaa5a0b0a8`
  - 说明：任务书第 11 行给的 `dsh/util/package-manifest/lib/types/types.d.ts` 在桌面安装目录不是松散路径（`Test-Path 'C:\Users\xiaow\AppData\Local\Programs\DeepSeek Harness\resources\app.asar\dsh\util\package-manifest'` = `False`）；本仓 `.build/dsh-source` 是上游 `dsh-v0.2.3-alpha.4` tag 的同 commit 源副本（见证据 V3-15），故作为权威可读副本。

## 步骤 1 · 官方类型字段语义（逐字引用）

`types.d.ts` 行号与逐字注释：

| 字段 | 文件:行 | 逐字注释 |
|---|---|---|
| `inject` | `.build/dsh-source/packages/util/package-manifest/lib/types/types.d.ts:85-86` | `/** Informational package-name dependencies, not Cordis service injection. */` + `inject?: string[];` |
| `immediately` | 同文件 `:87-88` | `/** Boot phase-one registration barrier; absent means the shared application batch. */` + `immediately?: boolean;` |
| `external` | 同文件 `:89-94` | `/**` / ` * Exact module-table requests beyond the implicit client baseline, including` / ` * subpaths such as \`<pkg>/client\`; absent means baseline externals only.` / ` * Type-only imports are erased and create no module request.` / ` */` + `external?: string[];` |
| `platform` | 同文件 `:83-84` | `/** Client platform identifier; the Web consumer selects \`web\`. */` + `platform: string;` |

结论：任务书第 11 行括号语义与上游类型注释一致。插件 `dsh-ide-plugin/package.json:47` 的 `"immediately": true` 是 boot 屏障；`:46` 的 `"platform": "web"` 合法；`:48-59` 的 `inject` 属于 informational 包名依赖，不是 Cordis service 注入；插件未声明 `external`（缺省 = baseline externals）。

## 步骤 2 · `dsh.client.inject` 10 项逐项归类（V3-01 / V3-02）

判定方法：以源码 monorepo 全部 `package.json` 的 `name` 字段去重集合（444 个名字）机械匹配；命令输出：`total=444`，随后逐项 `True`（见下）。另对照类型注释：Cordis service 名通常是无 scope / 非 `@deepseek-ai/dsh-*` 包形态；10 项均为 `@deepseek-ai/dsh-(client|api)-*` 包名。

| # | 文档/配置位置 | 值 | 归类 | 包名集合匹配输出 | 错配 |
|---|---|---|---|---|---|
| 1 | `dsh-ide-plugin/package.json:49` | `@deepseek-ai/dsh-client-ui-renderer` | client 包名 | `True` | 否 |
| 2 | `:50` | `@deepseek-ai/dsh-client-ui-context-menu` | client 包名 | `True` | 否 |
| 3 | `:51` | `@deepseek-ai/dsh-client-ui-conversation` | client 包名 | `True` | 否 |
| 4 | `:52` | `@deepseek-ai/dsh-client-ui-layout` | client 包名 | `True` | 否 |
| 5 | `:53` | `@deepseek-ai/dsh-client-locale` | client 包名（非 service） | `True` | 否 |
| 6 | `:54` | `@deepseek-ai/dsh-client-ui-slots` | client 包名 | `True` | 否 |
| 7 | `:55` | `@deepseek-ai/dsh-client-ui-session` | client 包名 | `True` | 否 |
| 8 | `:56` | `@deepseek-ai/dsh-api-workspace-controller` | client 包名（api 组 client 依赖） | `True` | 否 |
| 9 | `:57` | `@deepseek-ai/dsh-client-ui-workspace` | client 包名 | `True` | 否 |
| 10 | `:58` | `@deepseek-ai/dsh-api-session-controller` | client 包名（api 组 client 依赖） | `True` | 否 |

错配数：**0 / 10**。不需要把任何一项改到 Cordis service 字段（例如插件 `inject` 数组）——它们本就是包名依赖，按官方字段语义放在 `package.json#dsh.client.inject` 合法。若误改为 Cordis service 名，反而违反 `types.d.ts:85`。

补充命令输出（锁定解析边界，非错配判据）：`pnpm-lock.yaml` 字符串匹配 10/10 `False`；`.build/dsh-source/node_modules/<name>` 10/10 `False`。原因：本仓采用 in-tree `dsh/client/*/lib` 与上游源副本，包名来自 `packages/*/*/package.json`，不是本仓 workspace lockfile 的安装条目。此为**契约缺口**（文档未说明 inject 名与 lockfile 的关系），不是字段错配。

## 步骤 3 · `exports` 四类齐全性（V3-03）

源：`dsh-ide-plugin/package.json:10-17`；`Test-Path` 逐项输出：

| 类别 | 键:行 | 目标 | 键存在 | 目标 Test-Path |
|---|---|---|---|---|
| `./client` | `:12` | `./catalog/client.js` | true | `dsh-ide-plugin/catalog/client.js = True` |
| `./locale/*.json` | `:14` | `./catalog/locale/*.json` | true | `dsh-ide-plugin/catalog/locale/en.json = True`（另有 `zh.json`） |
| `./icon` | `:15` | `./icon.svg` | true | `dsh-ide-plugin/icon.svg = True` |
| `./cordis.patch.yml` | `:13` | `./cordis.patch.yml` | true | `dsh-ide-plugin/cordis.patch.yml = True` |

四类齐全 = **true（4/4）**。

## 步骤 4 · `files[]` 对生产文件覆盖（V3-06 按 checklist 重定位）

任务书第 14 行的 `files[]` 覆盖对应 checklist **V3-04**；checklist **V3-06**（`01-verification-checklist.md:13`）实际是 locale sync + package manifest 双探针。两者均记录于本表；V3-06 的回执行按 checklist 原文（双探针）给出判据，并附 `files[]` Test-Path 结果作为任务书要求的证据。

`dsh-ide-plugin/package.json:18-32` 的 13 个条目逐项 `Test-Path`（命令输出）：

```
index.js = True
config.mjs = True
catalog = True
launch = True
peer = True
agent = True
shared = True
docs = True
cordis.patch.yml = True
scripts/dsh-ide-open.mjs = True
README.md = True
LAYERS.md = True
icon.svg = True
```

覆盖缺口数 = **0 / 13**。

`git ls-files --others --exclude-standard dsh-ide-plugin` 输出含生产文件：`launch/borrow/manifest.mjs`、`launch/ready-stamp.mjs`、`launch/startup-window.mjs`、`peer/json-body.mjs`、`peer/startup-routes.mjs`（均被 `launch/**` / `peer/**` 通配覆盖，故不计入 `files[]` 缺口；未跟踪状态本身归 V3-04 处理）。

V3-06 双探针验收：
- 命令 `node dsh-ide-plugin/scripts/probe-locale-sync.test.mjs` → 见回执验收输出。
- 命令 `node dsh-ide-plugin/scripts/probe-package-manifest.test.mjs` → 见回执验收输出。
- locale 实测：`catalog/locale/` 有 `en.json` / `zh.json`；`exports['./locale/*.json']` 与 `files[]` 的 `catalog/**` 机械一致。

## 步骤 5 · 文档矛盾扫描（V3-15）

### 5.1 「抄自 GitHub、勿手改」 vs 本地新增 editor-peer

- 文档声明：`dsh/client/README.md:1`「抄自 GitHub」；`:3`「零件来源是官方仓库，**不是**从本机 asar / 现有 DSH-IDE 运行时反拆」；`:15`「用 `scripts/sync-dsh-client.ps1` 从 GitHub 再抄一轮，勿手改上游源当长期分叉」。
- 命令输出：`git show --name-status e8fab210 -- dsh/client/connection` → 15 个文件；其中 `A dsh/client/connection/src/editor-peer.ts`、`A dsh/client/connection/lib/types/editor-peer.ts`、`A dsh/client/connection/lib/types/editor-peer.d.ts`；另有 12 个 `M`（含 `lib/client.browser.js`、`lib/client.node.js`、`lib/index.js`、`lib/types/client/index.js`、`lib/types/index.d.ts`、`lib/types/rpc-host.d.ts`、`lib/types/rpc.d.ts`、`src/client/index.ts`、`src/index.ts`、`src/rpc-host.ts`、`src/rpc.ts`、`tests/fetch-routes.host.spec.ts`）。
- 上游核对命令输出：`git -C .build/dsh-source rev-parse HEAD` = `da0d9842537f4ce472691d53ad9467eaa5a0b0a8`；`git -C .build/dsh-source ls-tree -r --name-only dsh-v0.2.3-alpha.4 -- packages/client/connection/src/editor-peer.ts` → **空**；上游 `.../connection/src` 列表含 `peer.ts` 但无 `editor-peer.ts`。
- 矛盾 1：README:1/3/15 的「纯抄上游、勿手改」与本地 commit `e8fab210` 新增/修改 15 个 `dsh/client/connection` 文件冲突；这是**已登记分叉**，不是纯拷贝。
- 注意：`.build/dsh-source/packages/client/connection/src/editor-peer.ts` 的 `Test-Path` = `True`，但那是工作树中叠加的本地文件；tag 树中没有该文件，不能作为上游证据。

### 5.2 SOURCE.md commit 与上游 tag 实际内容

- 文档声明：`dsh/client/SOURCE.md:5` `Commit: da0d9842537f4ce472691d53ad9467eaa5a0b0a8`；`:6` `Tag: dsh-v0.2.3-alpha.4`；`:10` `Do not invent packages from the IDE tree. Re-sync from GitHub when upgrading.`
- 命令输出：`git -C .build/dsh-source log -1 --format='%H %d %s'` = `da0d9842537f4ce472691d53ad9467eaa5a0b0a8  (grafted, HEAD, tag: dsh-v0.2.3-alpha.4, origin/master, origin/HEAD, master) Merge pull request #9900 ...`
- tag/commit 对应本身**一致**；但 SOURCE.md:10 的「勿凭 IDE 树发明包」与本地 `e8fab210` 新增 `editor-peer.ts`（上游 tag 树无此文件）冲突。
- 矛盾 2：SOURCE.md:5-6 正确指向上游 tag，但 tag 树内容与本仓 `dsh/client/connection` 的实际内容不同；文档未登记该偏离。

### 5.3 分层表一致性（架构分层.md vs LAYERS.md）

- `docs/DSH-IDE-架构分层.md:39-42`：L1 Catalog / `catalog/`；L2 Launch / `launch/`（含 `borrow/`）；L3 Peer / `peer/`；L4 Agent / `agent/`。
- `dsh-ide-plugin/LAYERS.md:16-19`：`catalog/ L1`、`launch/ L2`、`peer/ L3 EditorPeer`、`agent/ L4`。
- `dsh-ide-plugin/README.md:119-124` 的 Allowed/Forbidden 表与 `docs/DSH-IDE-架构分层.md:39-42` 同名同职责（唯一细节差：架构文档在 L2 明列 `borrow/`、L4 明列 `import Launch` 禁令；LAYERS.md:17 以 `(+ apply-time Host peer wiring ...)` 补充，LAYERS.md:29 单列 `Agent → Launch **no**`）。
- 结论：4 层名/职责一致，**矛盾 0 条**；差异属于详略，不是冲突。

矛盾合计：**2 条**（5.1、5.2），均在 `dsh/client` 文档，行号如上。

## 步骤 6 · workaround 全扫描（V3-16）

命令（任务书原样）：`rg -n "TODO|HACK|FIXME|legacy|compat|workaround|临时|兜底|fallback" dsh-ide-plugin --glob '!node_modules' --glob '!scripts/**'`
- 本机 pwsh 无 `rg`：`rg: 术语 'rg' 不会被识别为 cmdlet...`。
- 等价命令（PowerShell 原生，逐文件逐行匹配，排除 `scripts/**` / `node_modules`）：遍历 `catalog/` `launch/` `peer/` `agent/` `shared/` 全部文件以及根级 `config.mjs` `index.js` `README.md` `LAYERS.md`，正则 `TODO|HACK|FIXME|legacy|compat|workaround|临时|兜底|fallback`，输出 `count=33`。
- grep 工具默认只显示 33 条中的前 19 条；PowerShell 逐行脚本为权威计数（含 grep 截断未显示的 14 条）。

**范围内命中总数 = 33 条**。逐行归类：

| # | 文件:行 | 命中文本（摘要） | 归类 |
|---:|---|---|---|
| 1 | `catalog/client.js:633` | `Markdown-compatible #L12` | 非补丁 |
| 2 | `catalog/README.md:11` | `多选择器兜底梯子` | 注释 |
| 3 | `launch/controller.mjs:17` | `migrateLegacyAutoLaunch`（import 标识符） | 非补丁 |
| 4 | `launch/controller.mjs:38` | `One-way: a legacy autoLaunch: true` | 注释 |
| 5 | `launch/controller.mjs:41` | `migrateLegacyAutoLaunch(...)` 调用 | 补丁 |
| 6 | `launch/controller.mjs:43` | `trace(migrated from legacy)` | 非补丁 |
| 7 | `launch/controller.mjs:308` | `Does not echo the legacy autoLaunch flag` | 注释 |
| 8 | `launch/install-prepare.mjs:48` | `compile required; no GUI handoff fallback` | 非补丁 |
| 9 | `launch/startup-window.mjs:18` | `legacy input` | 注释 |
| 10 | `launch/startup-window.mjs:153` | `legacy plugin-row` | 注释 |
| 11 | `launch/startup-window.mjs:158` | `@returns ... 'legacy-auto-launch'` | 注释 |
| 12 | `launch/startup-window.mjs:173` | `source: 'legacy-auto-launch'` 分支 | 补丁 |
| 13 | `launch/startup-window.mjs:197` | `One-way migration: a legacy autoLaunch` | 注释 |
| 14 | `launch/startup-window.mjs:202` | `export function migrateLegacyAutoLaunch` | 非补丁 |
| 15 | `launch/startup-window.mjs:208` | `reason: 'legacy flag off'` | 非补丁 |
| 16 | `launch/borrow/materialize.mjs:130` | `copy is the cross-volume fallback` | 注释 |
| 17 | `peer/credential.mjs:3` | `Scheme D replaces legacy DshIde tickets` | 注释 |
| 18 | `peer/session.mjs:97` | `fallback: raw.fallback !== undefined` | 补丁 |
| 19 | `agent/auto-context.mjs:107` | `4s heartbeat remains idle fallback` | 注释 |
| 20 | `shared/host-package.mjs:9` | `explicit Desktop fallback; this module is that mechanism` | 注释 |
| 21 | `config.mjs:7` | `shared Host-package fallback` | 注释 |
| 22 | `config.mjs:21` | `'Legacy. Prefer Settings...'` | 注释 |
| 23 | `index.js:9` | `Host-package fallback` | 注释 |
| 24 | `README.md:15` | `plain compose only as text fallback` | 注释 |
| 25 | `README.md:53` | `same bootstrap fallback ...` | 注释 |
| 26 | `README.md:62` | `Legacy. Used only when ...` | 注释 |
| 27 | `README.md:96` | `autoLaunch is a legacy input` | 注释 |
| 28 | `README.md:97` | `legacy input ... migrates one-way` | 注释 |
| 29 | `README.md:114` | `Host-package fallback` | 注释 |
| 30 | `README.md:239` | `cross-volume fallback is deliberate` | 注释 |
| 31 | `README.md:276` | `compose text fallback` | 注释 |
| 32 | `README.md:297` | `compose 仅文本兜底` | 注释 |
| 33 | `LAYERS.md:9` | `Desktop install fallback` | 注释 |

归类计数：**补丁 3**（#5 `launch/controller.mjs:41`、#12 `launch/startup-window.mjs:173`、#18 `peer/session.mjs:97`）；**注释 24**（#2,4,7,9,10,11,13,16,17,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33）；**非补丁 6**（#1,3,6,8,14,15）。合计 `3+24+6=33`。

说明：
- `shared/host-package.mjs:9` 与 `launch/borrow/materialize.mjs:130` 的关键词命中行为注释，但其描述的机制分别由 `HOST_PACKAGE_ROOTS`（同文件 :17-20）和 `CrossDeviceLinkError → 'copy'`（同文件邻近行）实现；按「关键词所在行是否含运行期分支」的机械口径归注释。运行期兼容分支按关键词行直接命中归补丁（3 条）。
- `scripts/**` 全量命中 61 - 范围内 33 = 28 条，按任务书排除，不纳入台账。
## 步骤 7 · 「文档更新记录」候选

### A. 过期修正（≤10）

| # | 文件:行 | 现状 | 建议修正 |
|---|---|---|---|
| 1 | `dsh/client/README.md:1,3,15` | 宣称纯抄 GitHub / 勿手改 | 改为「基于上游 tag 的 in-tree 零件；`connection` 含本地 EditorPeer 分叉（commit e8fab210），升级时需重放」 |
| 2 | `dsh/client/SOURCE.md:5-6,10` | 记录上游 commit/tag，但未登记本地偏离 | 增加 Local delta 段：`e8fab210` 15 文件、上游 tag 树无 `editor-peer.ts` |
| 3 | `docs/DSH-IDE-控制面契约.md`（待主智能体定位具体行） | 未标注 `dsh.client.inject` 官方字段语义 | 补注 `informational package-name dependencies, not Cordis service injection`，引用 `types.d.ts:85-86` |
| 4 | `dsh-ide-plugin/README.md:96-97` | `autoLaunch` 标为 legacy | 保留；与 `launch/startup-window.mjs:18,197` 一致（无需修正，仅确认） |
| 5 | `01-verification-checklist.md:13` (V3-06) | 描述 locale + package manifest 探针 | 与任务书第 14 行「files[] 覆盖」不一致；建议统一 ID 定义（本核对按 checklist 原文） |

### B. 契约缺口补写（≤10）

| # | 文件:行 | 缺口 | 建议补写 |
|---|---|---|---|
| 1 | `dsh-ide-plugin/package.json:48-59` 对应文档 `docs/DSH-IDE-控制面契约.md` | 未解释 inject 名不在本仓 pnpm-lock / node_modules 的原因 | 说明 in-tree client 零件来自上游源码包名，走 ModuleLoader `*/lib`，非 workspace 安装名 |
| 2 | `docs/DSH-IDE-控制面契约.md` | `immediately=true` 的 boot 屏障语义未在插件侧文档说明 | 引用 `types.d.ts:87-88` 并说明 `package.json:47` 的含义 |
| 3 | `docs/DSH-IDE-控制面契约.md` | `external` 字段（module-table 请求）未说明 | 引用 `types.d.ts:89-94`；插件当前未声明（baseline externals） |
| 4 | `dsh-ide-plugin/LAYERS.md:24-32` | 依赖表未覆盖「Catalog → Launch 仅经 EditorPeer 控制面」的 Mechanical gate 命令 | 补 `probe-boundary-closure` / `probe-config-cold-start` 命令为可执行判据（现仅在 :9 叙述） |
| 5 | `dsh-ide-plugin/README.md:119-124` | 4 层 Forbidden 表无机械 gate 命令索引 | 与 LAYERS.md:9 的探针名互链 |

## 验收命令原文（回执引用）

```
git show --name-status e8fab210 -- dsh/client/connection
git -C .build/dsh-source log -1 --format='%H %d %s'
git -C .build/dsh-source ls-tree -r --name-only dsh-v0.2.3-alpha.4 -- packages/client/connection/src/editor-peer.ts
Get-FileHash '.build/dsh-source/packages/util/package-manifest/lib/types/types.d.ts' -Algorithm SHA256
node dsh-ide-plugin/scripts/probe-locale-sync.test.mjs
node dsh-ide-plugin/scripts/probe-package-manifest.test.mjs
node -e "const p=require('./dsh-ide-plugin/package.json'); console.log(p.dsh.bundle.patch, p.dsh.client.platform, p.dsh.manifestVersion, Object.keys(p.exports))"
```
