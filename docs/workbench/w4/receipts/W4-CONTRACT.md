# W4-CONTRACT 回执

**任务 ID**：`W4-CONTRACT`
**产出物路径**：`docs/workbench/w4/receipts/W4-CONTRACT.md`（本文件；唯一写入）
**核对日期/环境**：2026-12-11；`git rev-parse --show-toplevel` = `D:/DSH-IDE`；运行 Host `0.2.3-alpha.4`（`cordis_inspect(host Runtime.getVersion)`）；工作树非 HEAD 干净态（W4-INTAKE 已记录，本任务不处理）。
**结论汇总**：8 条强制断言中 **通过 3 / 偏差 5 / 无法判定 0**；另在主智能体补充输入上实测 3 项，均发现偏差/需裁决事项。

---

## 1. 验收命令原文 + 输出（按断言）

### A1. Layer 边界（L1 ↛ launch/peer/agent；L4 ↛ peer/launch）

命令：
```powershell
git grep -n -E 'from .*(\.\./)+(launch|peer|agent)/|import\(.*(\.\./)+(launch|peer|agent)/' -- dsh-ide-plugin/catalog; if ($LASTEXITCODE -eq 1) { 'NO_MATCH' }
git grep -n -E 'from .*(peer|launch)/|import\(.*(peer|launch)/' -- dsh-ide-plugin/agent; if ($LASTEXITCODE -eq 1) { 'NO_MATCH' }
git grep -n -E 'from .*agent/|import\(.*agent/' -- dsh-ide-plugin/peer dsh-ide-plugin/launch; if ($LASTEXITCODE -eq 1) { 'NO_MATCH' }
```
输出：
```text
NO_MATCH
NO_MATCH
NO_MATCH
```
结论：**通过**。`dsh-ide-plugin/index.js:20-24` 作为 assembly 合法 import 四层；`LAYERS.md:26-32` 的 forbidden 方向为 0。

### A2. Shared/IDE-only 语义 vs presence 实现（P0 的关键证据）

命令：
```powershell
git grep -n -E 'SHARED_TOOLS|available: false|subscribePresence|dropTools|ensureTools|registerIdeTools' -- dsh-ide-plugin/agent/attach.mjs dsh-ide-plugin/agent/tools.js
git grep -n -E 'agent/tools\.js|not registered yet|no longer exists|§2 is not implemented|IDE-only follow presence|Shared degrade|IDE-only tools follow presence' -- dsh-ide-plugin/README.md dsh-ide-plugin/LAYERS.md dsh-ide-plugin/agent/attach.mjs dsh-ide-plugin/agent/tools.js
```
输出（关键行）：
```text
dsh-ide-plugin/agent/attach.mjs:67: const ensureTools = () => {
dsh-ide-plugin/agent/attach.mjs:70: loading = Promise.all([import('./tools.js'), import('@deepseek-ai/dsh-tools')])
dsh-ide-plugin/agent/attach.mjs:73: unregister = registerIdeTools(tools, inbox, api)
dsh-ide-plugin/agent/attach.mjs:93: if (wantLive) ensureTools()
dsh-ide-plugin/agent/attach.mjs:94: else dropTools('no IDE poller')
dsh-ide-plugin/agent/attach.mjs:97: const stopPresence = typeof inbox.subscribePresence === 'function'
dsh-ide-plugin/agent/attach.mjs:98:   ? inbox.subscribePresence(onPresence)
dsh-ide-plugin/agent/attach.mjs:99:   : (wantLive = true, ensureTools(), () => {})
dsh-ide-plugin/agent/attach.mjs:109: dropTools('dispose')
dsh-ide-plugin/agent/tools.js:47: const SHARED_TOOLS = new Set(['ide_scm_status', 'ide_terminal_tail'])
dsh-ide-plugin/agent/tools.js:182: return { available: false, reason: String(error?.message ?? error) }
dsh-ide-plugin/agent/tools.js:203: return { available: false, reason: String(error?.message ?? error) }
dsh-ide-plugin/agent/tools.js:221: return SHARED_TOOLS.has(name)

dsh-ide-plugin/LAYERS.md:34: ... IDE-only tools follow presence, Shared tools stay mounted and answer `{ available: false }`.
dsh-ide-plugin/README.md:289: ... IDE-only follow presence, Shared degrade to `{ available: false }`
dsh-ide-plugin/README.md:311: ... IDE-only 随 presence，Shared 降级 `{ available: false }`
（同命令另命中 README.md:3、67 的「工具未注册 / tools.js 不存在」旧声明，见 A7）
```
补充证据：
```powershell
$p='dsh-ide-plugin\agent\attach.mjs'; (Get-Content -LiteralPath $p)[112..129] | ForEach-Object -Begin {$n=113} -Process {'{0}: {1}' -f $n++, $_}
```
输出：`attach.mjs:113-118` 无条件 `ctx.effect(() => installIdeAutoContext(ctx, inbox, trace), 'dsh-ide: auto context')`；`tools.js:47` 的 `SHARED_TOOLS` 仅由 `isSharedIdeTool` 返回（`tools.js:220-221`），`registerIdeTools` 不在 presence=false 时按集合分挂，而是 `dropTools` 全卸。

结论：**偏差 2 行**。
- A2a（代码缺陷）：实现 vs 台账意图不符；能力台账已在 `docs/DSH-IDE-给DSH补充能力.md:35` 自认「现状偏差（IDE-DEF-34）」。不是「台账撒谎」，是挂载实现未对齐意图。
- A2b（文档偏差）：`README.md:289,311` 与 `LAYERS.md:34` 仍写「Shared 常驻/降级」，未同步 IDE-DEF-34 的「presence 真→七项全挂、假→七项全卸」。

### A3. `files[]` 覆盖运行期模块

命令：
```powershell
Get-Content -LiteralPath 'dsh-ide-plugin\package.json' | Select-Object -Skip 17 -First 17 | ForEach-Object -Begin { $n=18 } -Process { '{0}: {1}' -f $n++, $_ }
node -e 'const fs=require("fs"),p=require("path"); for (const f of ["dsh-ide-plugin/peer/editor-ai-routes.mjs","dsh-ide-plugin/peer/editor-ai-store.mjs","dsh-ide-plugin/scripts/dsh-ide-open.mjs","dsh-ide-plugin/catalog/locale/en.json","dsh-ide-plugin/catalog/locale/zh.json"]) { const p=require("path").resolve(f); const ok=require("fs").existsSync(p); console.log(ok?"OK":"MISSING", f) }'
git ls-files -- dsh-ide-plugin/peer/editor-ai-*.mjs
```
输出：
```text
18:   "files": [
19:     "index.js",
20:     "config.mjs",
21:     "catalog/**",
22:     "launch/**",
23:     "peer/**",
24:     "agent/**",
25:     "shared/**",
26:     "docs/**",
27:     "cordis.patch.yml",
28:     "scripts/dsh-ide-open.mjs",
29:     "README.md",
30:     "LAYERS.md",
31:     "icon.svg"
32:   ],
OK dsh-ide-plugin/peer/editor-ai-routes.mjs
OK dsh-ide-plugin/peer/editor-ai-store.mjs
OK dsh-ide-plugin/scripts/dsh-ide-open.mjs
OK dsh-ide-plugin/catalog/locale/en.json
OK dsh-ide-plugin/catalog/locale/zh.json
dsh-ide-plugin/peer/editor-ai-routes.mjs
dsh-ide-plugin/peer/editor-ai-store.mjs
dsh-ide-plugin/scripts/dsh-ide-open.mjs
```
结论：**通过**（`peer/**` 已覆盖未跟踪但存在的 editor-ai 两文件；`scripts/dsh-ide-open.mjs` 显式列入）。

### A4. `exports` 目标存在性（含 `./locale/*.json`）

命令：
```powershell
node -e 'const fs=require("fs"),p=require("path"); const base="dsh-ide-plugin"; const m=require("./dsh-ide-plugin/package.json").exports; for (const k of Object.keys(m)) { if (k==="./locale/*.json") { for (const f of fs.readdirSync(p.join(base,"catalog","locale")).filter(x=>x.endsWith(".json"))) { console.log(k, "./catalog/locale/"+f, fs.existsSync(p.join(base,"catalog","locale",f))?"OK":"MISSING"); } } else { const v=m[k]; console.log(k, v, fs.existsSync(p.join(base,v.replace(/^\.\//,"")))?"OK":"MISSING"); } }'
```
输出：
```text
. ./index.js OK
./client ./catalog/client.js OK
./cordis.patch.yml ./cordis.patch.yml OK
./locale/*.json ./catalog/locale/en.json OK
./locale/*.json ./catalog/locale/zh.json OK
./icon ./icon.svg OK
./package.json ./package.json OK
```
结论：**通过**。

### A5. engines/peerDependencies 与运行 Host

命令：
```powershell
cordis_inspect(host Runtime.getVersion)
node -e 'const p=require("./dsh-ide-plugin/package.json"); const peers=p.peerDependencies||{}; console.log("PEER_COUNT="+Object.keys(peers).length); for(const [k,v] of Object.entries(peers)) console.log(k+" "+v); console.log("ENGINES_DSH="+p.engines.dsh);'
```
输出：
```text
{"version":"0.2.3-alpha.4"}
PEER_COUNT=3
@deepseek-ai/dsh-subprocess ^0.2.3-alpha.4
@deepseek-ai/schemastery ^3.19.0 || >=3.20.0-0 <4.0.0-0
@deepseek-ai/dsh-tools ^0.2.3-alpha.4
ENGINES_DSH=^0.2.3-alpha.4
```
Host 侧真实可解析（用运行 Electron 执行 `require.resolve`）：
```text
@deepseek-ai/dsh-subprocess OK 0.2.3-alpha.4
@deepseek-ai/schemastery OK 3.20.0-alpha.3
@deepseek-ai/dsh-tools OK 0.2.3-alpha.4
EXIT=0
```
插件本地 peer 目录（`ensureHostPeers` apply 时链接）：
```powershell
node -e 'const fs=require("fs"),path=require("path"); const base=path.join("dsh-ide-plugin","node_modules","@deepseek-ai"); for(const n of ["dsh-subprocess","schemastery","dsh-tools"]){const p=path.join(base,n,"package.json"); if(fs.existsSync(p)){let v="";try{v=JSON.parse(fs.readFileSync(p,"utf8")).version}catch{} console.log("OK",n,v,p)}else console.log("MISSING",n,p)}'
```
输出：
```text
OK dsh-subprocess 0.2.3-alpha.4 dsh-ide-plugin\node_modules\@deepseek-ai\dsh-subprocess\package.json
OK schemastery 3.20.0-alpha.3 dsh-ide-plugin\node_modules\@deepseek-ai\schemastery\package.json
OK dsh-tools 0.2.3-alpha.4 dsh-ide-plugin\node_modules\@deepseek-ai\dsh-tools\package.json
```
结论：**部分偏差**。engines 与 3 个 peer 声明均可解析且版本匹配运行 Host；但 `docs/workbench/w3/W3-FINAL-JUDGMENT.md:82` 写「peer 依赖 3 → 2」与实际 3 项不一致（账未同步）。`dsh.client.inject` 的 10 个包名按 README 语义为 informational（不要求在 profile `node_modules`），本任务不把它当 peer 解析失败。

### A6. cordis.patch.yml insert-only + 多层覆盖（含 profile/symlink）

命令与输出：
```powershell
$lines = Get-Content -LiteralPath 'dsh-ide-plugin\cordis.patch.yml'; ...  # 逐行编号
```
```text
1: - insert:
2:     - id: dsh-ide
3:       name: 'dsh-ide'
4:       config: {}
COUNT=4
INSERT_MATCHES=1
NONINSERT_RECORDS=0
```
```powershell
git grep -n -E 'dsh-ide|insert:|remove:|update:|disable:' -- dsh-ide-plugin/cordis.patch.yml
```
```text
dsh-ide-plugin/cordis.patch.yml:1:- insert:
dsh-ide-plugin/cordis.patch.yml:2:    - id: dsh-ide
dsh-ide-plugin/cordis.patch.yml:3:      name: 'dsh-ide'
```
用户 profile 全局层：
```powershell
$p = Join-Path $env:USERPROFILE '.dsh\cordis.patch.yml'; $lines = Get-Content -LiteralPath $p; ... 'DSH_IDE_MATCHES=' + (@($lines | Select-String -Pattern 'dsh-ide' -SimpleMatch)).Count
```
```text
1: - insert:
2:     - id: rea-mcp
...
COUNT=15
DSH_IDE_MATCHES=0
```
desktop profile 层：
```powershell
$p=Join-Path $env:USERPROFILE '.dsh\profiles\desktop\cordis.patch.yml'; Select-String -LiteralPath $p -Pattern 'dsh-ide','disabled: false' -SimpleMatch | ForEach-Object { '{0}: {1}' -f $_.LineNumber,$_.Line }
```
```text
437:   disabled: false
470:   disabled: false
646:   disabled: false
651:   disabled: false
696: # DSH-IDE checkout: installed plugin cannot discover appDir via pluginRoot/..
697: - id: dsh-ide
698:   name: dsh-ide
700:     appDir: D:\DSH-IDE
701:   disabled: false
```
符号链接：
```powershell
$p = Join-Path $env:USERPROFILE '.dsh\profiles\desktop\node_modules\dsh-ide'; $i=Get-Item -LiteralPath $p -Force; 'ATTRIBUTES=' + $i.Attributes; 'LINKTYPE=' + $i.LinkType; 'TARGET=' + ($i.Target -join '|')
```
```text
ATTRIBUTES=Directory, ReparsePoint
LINKTYPE=SymbolicLink
TARGET=D:\DSH-IDE\dsh-ide-plugin
```
实际加载版本：`LOADED_VERSION=1.0.0-dev.2`；trace 实证：
```text
2026-12-11T03:01:20.372Z apply start appDir=D:\DSH-IDE startup=desktop launchIde=false source=default
```
判定：
- 插件内 patch 本身是 insert-only、唯一 id `dsh-ide`。
- 全局 `~/.dsh/cordis.patch.yml` 无 `dsh-ide` 行 → 无 dsh-ide 重复。
- desktop profile `cordis.patch.yml` 有第二条 `id: dsh-ide` 行（扁平行，非 `- insert:` 形式），与插件内 insert 构成**同 id 重复覆盖/配置层叠加**；其 `config.appDir=D:\DSH-IDE` 覆盖插件内 `config:{}`（插件 `index.js:38` 直接读 `settings.appDir`；`trace.log` 证明最终生效 `appDir=D:\DSH-IDE`）。`disabled:false` 只显式启用，不参与 appDir 取值。
- `node_modules/dsh-ide` 是 SymbolicLink → `D:\DSH-IDE\dsh-ide-plugin`，Host 从工作树加载，不是 dist tgz；这是 WI-001「基线不可重建」的实际影响面。

结论：**偏差 1 行**（配置多层覆盖；非「插件内 patch 非 insert-only」）。优先级的完整 Cordis 合并语义未由本只读任务直接执行，按实际 trace 判定最终值。

### A7. 可执行示例（README）

命令：
```powershell
node -e 'const fs=require("fs"); const paths=["dsh-ide-plugin/scripts/probe-plugin-coexistence.test.mjs","dsh-ide-plugin/scripts/probe-host-isolation.test.mjs","scripts/probe-bridge.mjs","scripts/probe-apps.test.mjs","scripts/probe-launch-focus.test.mjs","scripts/probe-ide-cdp-blank.mjs","package.json","out/main.js","out/cli.js"]; for (const p of paths) console.log(fs.existsSync(p)?"OK":"MISSING",p);'
node -e 'const p=require("./package.json"); for (const n of ["dsh:probe-plugin","dsh:quality","dsh:build-plugin"]) console.log(n, p.scripts[n]??"MISSING");'
git grep -n -E 'autoLaunch|agent/tools\.js|not registered yet|no longer exists|§2 is not implemented' -- dsh-ide-plugin/README.md
```
输出：
```text
OK dsh-ide-plugin/scripts/probe-plugin-coexistence.test.mjs
OK dsh-ide-plugin/scripts/probe-host-isolation.test.mjs
MISSING scripts/probe-bridge.mjs
MISSING scripts/probe-apps.test.mjs
MISSING scripts/probe-launch-focus.test.mjs
MISSING scripts/probe-ide-cdp-blank.mjs
OK package.json
OK out/main.js
OK out/cli.js
dsh:probe-plugin node scripts/dsh-probe-plugin.mjs
dsh:quality node scripts/dsh-quality.mjs
dsh:build-plugin node dsh-ide-plugin/scripts/build-plugin.mjs
dsh-ide-plugin/README.md:3:... model `ide_*` tools: catalog §2 approved · not registered yet ...
dsh-ide-plugin/README.md:67:... `agent/tools.js` no longer exists; capability §2 is not implemented ...
dsh-ide-plugin/README.md:195:`{ ok, ..., autoLaunch, startup: { target, launchIde, source }, ... }`
dsh-ide-plugin/README.md:196:`autoLaunch` is a wire alias of `startup.launchIde`, .
```
README:261 的四个 live probe 文件实际位于 `dsh-ide-plugin/scripts/`（根 `scripts/` 不存在），按 README 原文路径执行会失败。README:3/67 与 125/289/311 自相矛盾且与实际 `agent/tools.js` 存在冲突。README:195-196 的 `autoLaunch` 作为 wire alias 在 `dsh-ide-plugin/peer/session.mjs:185-190` 真实存在，不能按 W3-FINAL-JUDGMENT.md:92「删 autoLaunch 行」误判为死字段（行配置确已删除）。

结论：**偏差 1 行**（README 示例路径失效 + 工具注册声明内部矛盾；两处同属文档可执行性）。

### A8. `M2-M6-PROGRESS.md:70` 过期选择器

命令：
```powershell
git grep -n -E '\[data-dsh-search-view\]|data-dsh-search-view' -- .
git grep -n -E 'searchViewModelService\.searchModel|ISearchViewModelWorkbenchService' -- . | Select-String -Pattern 'dshCapabilityHandlers|dshCapabilities.contribution|searchViewModelWorkbenchService.ts'
```
输出：
```text
docs/workbench/w3/M2-M6-PROGRESS.md:70:| `ide.searchView` | `[data-dsh-search-view]` 的 DOM 切片 | 不发起搜索 |
dsh-ide-plugin/scripts/probe-ide-tools-registration.test.mjs:56:// ide_search_view once scraped '[data-dsh-search-view]', a selector that never
dsh-ide-plugin/scripts/probe-ide-tools-registration.test.mjs:62:assert.doesNotMatch(handlersSrc, /data-dsh-search-view/, 'ide.searchView must not use a phantom DOM selector')

src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilityHandlers.ts:22:import { ISearchViewModelWorkbenchService } from '../../../search/browser/searchTreeModel/searchViewModelWorkbenchService.js';
src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilityHandlers.ts:489:  const model = this.searchViewModelService.searchModel;
src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilities.contribution.ts:21:import { ISearchViewModelWorkbenchService } from '../../../search/browser/searchTreeModel/searchViewModelWorkbenchService.js';
src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilities.contribution.ts:58:  @ISearchViewModelWorkbenchService searchViewModelService: ISearchViewModelWorkbenchService,
src/vs/workbench/contrib/search/browser/searchTreeModel/searchViewModelWorkbenchService.ts:14:  searchModel: ISearchModel;
```
`git grep -n 'data-dsh-search-view'` 的 3 处均非运行期 DOM 消费者（1 处过期文档、1 处注释、1 处反向断言）；实现改为 `searchViewModelService.searchModel`（`dshCapabilityHandlers.ts:489`）。`docs/workbench/w3/M2-M6-PROGRESS.md:70` 属于 **progress/M 账表**，不是 G 表；按 AGENTS.md 权威表，G 唯一表在 `docs/DSH-IDE-编辑器耦合.md` §8，IDE-DEF 表在 `docs/DSH-IDE-缺陷根因清单.md`。该行在登记册拟登记类型应为「文档偏差」（非死代码、非 G、非 DEF 新增）。

结论：**偏差 1 行**（过期文档）。

---

## 2. 结论表（8 条强制断言）

| # | 断言 | 结论 |
|---|---|---|
| 1 | Layer 边界 | **通过** |
| 2 | Shared/IDE-only 语义 | **偏差**（A2a 代码缺陷 IDE-DEF-34；A2b 文档偏差） |
| 3 | files[] 覆盖 | **通过** |
| 4 | exports 目标存在 | **通过** |
| 5 | engines/peerDependencies 一致 | **偏差**（W3-FINAL-JUDGMENT.md:82 账未同步） |
| 6 | patch insert-only / 多层覆盖 | **偏差**（profile 层重复 id + appDir 覆盖） |
| 7 | README 可执行示例 | **偏差**（路径失效 + 工具声明矛盾） |
| 8 | searchView 选择器断言 | **偏差**（M2-M6-PROGRESS.md:70 过期） |

无「无法判定」项。

---

## 3. 对工作台建议变更（每条拟登记问题含登记册全部字段）

> ② 偏差表路径为 `docs/workbench/w4/02-deviation-log.md`（本任务不写，交主智能体合并）。字段沿用 W3 ② 表：`ID | 偏差摘要 | 复现命令 | 期望 | 实际 | 影响 | 状态 | 关联`。

| ID | 偏差摘要 | 复现命令 | 期望 | 实际 | 影响 | 状态 | 关联 |
|---|---|---|---|---|---|---|---|
| **DEV-W4-CONTRACT-01** | A2a：`docs/DSH-IDE-给DSH补充能力.md:35,41-42` 的意图「Shared 无 IDE 仍挂 / IDE-only 仅 presence」与 `agent/attach.mjs:90-99` 的 presence 真→`registerIdeTools` 七项全挂、假→`dropTools` 全卸不符；`tools.js:47` 的 `SHARED_TOOLS` 未被挂载分支使用，`available:false` 仅在 `ask` catch（`:182,203`）生效 | `git grep -n -E 'SHARED_TOOLS\|available: false\|subscribePresence\|dropTools\|ensureTools\|registerIdeTools' -- dsh-ide-plugin/agent/attach.mjs dsh-ide-plugin/agent/tools.js` | Shared 两项无 IDE 常驻；IDE-only 五项随 presence | presence 真时七项全挂进共享 Host Agent，假时全卸；台账已自认 IDE-DEF-34 | P0 共存：Desktop 会话工具面带入 IDE-only、auto-context 仍 await inbox | **开放** | IDE-DEF-34；W4-DEF34 |
| **DEV-W4-CONTRACT-02** | A2b：`dsh-ide-plugin/LAYERS.md:34`、`README.md:289,311` 仍写「Shared tools stay mounted / Shared degrade to available:false」，未同步 IDE-DEF-34 的全挂全卸；README:3,67 另残留「tools 未注册 / tools.js 不存在」旧声明并与 125,289,311 自相矛盾 | `git grep -n -E 'IDE-only tools follow presence\|Shared degrade\|agent/tools\\.js\\|not registered yet' -- dsh-ide-plugin/README.md dsh-ide-plugin/LAYERS.md` | 插件文档与实现、能力台账一致 | 同一 README 内三种口径并存 | 文档失真；误导判定工具面与共存边界 | **开放** | DEV-W4-CONTRACT-01；CHECK-REPORT B4/B5 |
| **DEV-W4-CONTRACT-03** | A5：`docs/workbench/w3/W3-FINAL-JUDGMENT.md:82` 写 peer 依赖 `3 → 2`，但 `dsh-ide-plugin/package.json:36-39` 声明 3 项且三者在运行 Host 与插件本地均可解析 | `node -e 'const p=require("./dsh-ide-plugin/package.json");console.log(Object.keys(p.peerDependencies).length)'`；`Get-Content docs/workbench/w3/W3-FINAL-JUDGMENT.md` 第 82 行 | 账与清单一致 | package.json=3；判决书=2 | W3 终态账失真；影响「删 peer 降依赖」叙事 | **开放** | W3-FINAL-JUDGMENT §6 |
| **DEV-W4-CONTRACT-04** | A6：插件内 `cordis.patch.yml:1-4` 仅 insert `dsh-ide` 且 `config:{}`；`$env:USERPROFILE\.dsh\profiles\desktop\cordis.patch.yml:696-701` 又有 `id:dsh-ide`、`appDir:D:\DSH-IDE`、`disabled:false`，构成同 id 多层覆盖；最终生效值由 trace 证实为 `D:\DSH-IDE`；`profiles/desktop/node_modules/dsh-ide` 为 SymbolicLink→`D:\DSH-IDE\dsh-ide-plugin` | `Get-Content dsh-ide-plugin/cordis.patch.yml`；`Select-String -LiteralPath (Join-Path $env:USERPROFILE '.dsh\profiles\desktop\cordis.patch.yml') -Pattern 'dsh-ide'`；`Get-Item (Join-Path $env:USERPROFILE '.dsh\profiles\desktop\node_modules\dsh-ide') -Force` | 单一配置来源或显式声明覆盖顺序；安装物来自 tgz | profile 层覆盖 appDir；Host 从工作树符号链接加载 | WI-001 基线不可重建的实际来源；配置优先级需裁决 | **开放** | WI-001；契约 §0.0 additive |
| **DEV-W4-CONTRACT-05** | A7/A8 文档过期：`README.md:261` live probes 写成根 `scripts/`，实际在 `dsh-ide-plugin/scripts/`；`docs/workbench/w3/M2-M6-PROGRESS.md:70` 仍称 `ide.searchView` 读 `[data-dsh-search-view]`，但运行期已无该选择器，实现为 `dshCapabilityHandlers.ts:489` 的 `searchViewModelService.searchModel` | `node -e '...existsSync...'`（A7）；`git grep -n 'data-dsh-search-view'`；`git grep -n 'searchViewModelService.searchModel' -- src/vs/workbench/contrib/dsh/browser/capabilities` | 文档示例可执行；M 账描述当前实现 | 4 个 probe 路径 MISSING；选择器仅剩过期文档/注释/反断言 3 处；实现已迁 model | 「文档偏差」登记；不可误判为死代码或新增 G/DEF | **开放** | CHECK-REPORT B1；M2-M6-PROGRESS.md:70 |

---

## 4. 需裁决问题

1. **DEV-W4-CONTRACT-01/02 的登记归属**：是把 A2a 作为 `IDE-DEF-34` 的既有代码证据（不新开 DEF），还是新开插件侧 DEV 行并把 `LAYERS.md:34`/`README.md:289,311` 标为文档偏差？本任务建议前者 + A2b 独立「文档偏差」。
2. **DEV-W4-CONTRACT-04 的配置优先级与基线定义**：desktop profile `cordis.patch.yml:697-701` 明确覆盖 `appDir`，且 `node_modules/dsh-ide` 指向工作树；是否把「从工作树加载 + profile 覆盖」正式记为 WI-001 的构成条件，并决定是否在后续轮次消除 profile 覆盖（本轮只读不改）。
3. **DEV-W4-CONTRACT-05 的 `M2-M6-PROGRESS.md:70` 登记类型**：本任务判定为「文档偏差」并归入 M 账，不新增 G/IDE-DEF；请主智能体确认是否同意该归属。
4. **A7 的 `autoLaunch` 语义**：`W3-FINAL-JUDGMENT.md:92` 声称「删 autoLaunch 行」，但 `README.md:195-196` 与 `peer/session.mjs:185-190` 把它作为 wire alias 保留且实测存在；建议登记为「判决书表述过期」而非死字段，请裁决。
