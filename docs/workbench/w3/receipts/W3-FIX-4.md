# W3-FIX-4 回执

- 任务书：`docs/workbench/w3/tasks/W3-FIX-4.md`
- 工作目录：`D:\DSH-IDE`
- 结论：**通过**
- `git status --short dsh-ide-plugin | Measure-Object`：前 **108** 行 → 后 **108** 行（未跟踪项已转入 staged，插件工作树总计不变；无 commit）

## A. 工作树入库

操作：按任务书 A 段显式 `git add` 6 个运行期文件，`dsh-ide-plugin/scripts/` 下全部 `probe-*.mjs` / `probe-*.test.mjs`，以及 parent 指定的 `dsh-ide-plugin/scripts/probe-host-isolation.test.mjs`（原为 tracked 修改，stage 后为 `M `）与未跟踪文档 `docs/DSH-IDE-给DSH补充能力.md`；未执行 `git add -A`，未 add `src/**`。

验收命令与结果：

```powershell
git ls-files --others --exclude-standard dsh-ide-plugin | Where-Object { $_ -notmatch '/scripts/' }
# plugin non-scripts untracked count: 0（无输出）

git ls-files --others --exclude-standard dsh-ide-plugin/scripts
# plugin scripts untracked count: 0（无输出）

git status --short dsh-ide-plugin | Select-String '^A '
# 58 行 A（含 6 个运行期文件、全部新增 probe-*.test.mjs、probe-bridge.mjs、probe-ide-cdp-blank.mjs、shared/host-package.mjs）
# 关键行：
A  dsh-ide-plugin/launch/borrow/manifest.mjs
A  dsh-ide-plugin/launch/ready-stamp.mjs
A  dsh-ide-plugin/launch/startup-window.mjs
A  dsh-ide-plugin/peer/json-body.mjs
A  dsh-ide-plugin/peer/startup-routes.mjs
A  dsh-ide-plugin/shared/dsh-home.mjs
A  dsh-ide-plugin/scripts/probe-contract-tear-gate.test.mjs
A  dsh-ide-plugin/scripts/probe-lifecycle-double-instance.test.mjs
# `dsh-ide-plugin/scripts/probe-host-isolation.test.mjs` 原为 tracked 修改（M ），已按 parent 要求一并 stage，不是新增（A ）。
```

说明：任务开始前仓库已有若干产品轨 staged 项（含 `src/vs/workbench/contrib/dsh/browser/chrome/dshThemeSync.ts`、`src/vs/workbench/services/dshShell/common/dshHostThemeApply.ts` 等）。本任务没有新增、修改或 stage 任何 `src/**` 文件，也没有做路径全仓 `git add`。由于这些既有 staged 产品轨项已存在，A 段“`Select-String '^A '` 列表”准确地说是“本次任务负责的新增 staged 列表”，而非全仓所有 `^A ` 的穷尽列表。

A 段结果：**通过**。

## B. 体积精确化

改动：
- `scripts/dsh-size-audit.mjs`：在 shebang/JSDoc 后加入 stderr 抑制说明；packed/unpacked 行追加精确字节。
- `dsh-ide-plugin/README.md`：历史体积改为“以 `pnpm run dsh:size` 当次输出为准”并给 `packed … (… B) / unpacked … (… B) / … files` 占位。
- `docs/DSH-IDE-重构台账.md`：Wave-2 历史 97,887 B 行保留但标注 `superseded by Wave-3`；体积原则改为当次 `dsh:size` 输出占位。
- `package.json` 的 `dsh:size` 已是 `node scripts/dsh-size-audit.mjs`，无需修改。

验收命令与结果：

```powershell
pnpm run dsh:size
# exit 0
# packed 0.1 MB (100241 B) / unpacked 0.3 MB (302057 B) / 57 files
# wrote scripts\dsh-size-report.json
# stderr: Node DEP0190 警告（npm stderr 非权威；脚本开头已注明只认 exit code + packed line）

Select-String -Path scripts/dsh-size-audit.mjs -Pattern 'parsed\.size\} B'
D:\DSH-IDE\scripts\dsh-size-audit.mjs:131: console.log(`packed ${mb(parsed.size)} (${parsed.size} B) / unpacked ${mb(parsed.unpackedSize)} (${parsed.unpackedSize} B) / ${parsed.entryCount} files`)
```

B 段结果：**通过**。

## C. 分叉登记 + tear-gate 叙事修正

改动：
- `dsh/client/README.md` 末尾追加“已登记分叉（有意偏离上游）”表与升级规则。
- `dsh/client/SOURCE.md` 在 `Do not invent packages...` 后追加 `Local divergence (registered)` 句。
- `dsh-ide-plugin/scripts/probe-contract-tear-gate.test.mjs`：仅改 message 与文件头注释；GAP OPEN/CLOSED 判据未动。

验收命令与结果：

```powershell
node dsh-ide-plugin/scripts/probe-contract-tear-gate.test.mjs
# exit 0
# OK contract tear-gate: GAP OPEN asar=C:\Users\xiaow\AppData\Local\Programs\DeepSeek Harness\resources\app.asar createEditorPeer=0 → polyfill required

Select-String -Path dsh/client/README.md -Pattern '已登记分叉'
D:\DSH-IDE\dsh\client\README.md:22:## 已登记分叉（有意偏离上游）

Select-String -Path dsh/client/SOURCE.md -Pattern 'Local divergence'
D:\DSH-IDE\dsh\client\SOURCE.md:12:**Local divergence (registered):** `connection/editor-peer.ts` + 5 files from `e8fab210` are not upstream. See README §已登记分叉.
```

附加核对：文件头含 `The in-tree lib is a registered fork, not upstream: the tear decision is made ONLY from the Desktop asar bytes.`；message 为 `in-tree connection FORK must ship createEditorPeer (upstream tag lacks editor-peer.ts)`。

C 段结果：**通过**。

## D. 文档补写

改动：
- `dsh-ide-plugin/README.md` 契约段追加 `### dsh.client.inject semantics` 与所要求的 informational package-name dependency 说明。
- `docs/DSH-IDE-控制面契约.md` 在“插件契约”节追加同一句。
- 分层表 `agent/` 行已是 FIX-3 后的 `L4 auto-context（§2 落地前无 tool 模块）` 同义表述，未重复改写。

验收命令与结果：

```powershell
Select-String -Path dsh-ide-plugin/README.md -Pattern 'Informational package-name dependencies'
D:\DSH-IDE\dsh-ide-plugin\README.md:55:`dsh.client.inject` is **informational package-name dependency metadata**（官方 `DshClientManifest`：*Informational package-name dependencies, not Cordis service injection*），不是 Cordis service 注入。列出的 10 项均为 `@deepseek-ai/dsh-*` 源码包名；它们不需要出现在 profile 的 `pnpm-lock.yaml`/`node_modules`——IDE 侧的 `dsh/client/*/lib` 是 in-tree 构建产物。

Select-String -Path docs/DSH-IDE-控制面契约.md -Pattern 'Informational package-name dependencies'
D:\DSH-IDE\docs\DSH-IDE-控制面契约.md:348:`dsh.client.inject` is **informational package-name dependency metadata**（官方 `DshClientManifest`：*Informational package-name dependencies, not Cordis service injection*），不是 Cordis service 注入。列出的 10 项均为 `@deepseek-ai/dsh-*` 源码包名；它们不需要出现在 profile 的 `pnpm-lock.yaml`/`node_modules`——IDE 侧的 `dsh/client/*/lib` 是 in-tree 构建产物。
```

D 段结果：**通过**。

## 全量门禁

```powershell
pnpm run dsh:probe-plugin
# exit 0
# 83 offline probes passed

pnpm run dsh:quality
# exit 0
# 83 offline probes passed
# DSH quality gate passed
# compose-shell-resize: SKIP react/react-dom not resolvable（质量门自身判定 green）

pnpm run dsh:build-plugin
# exit 0
# manifest OK: dsh-ide@0.2.3-alpha.5 · 56 shipped files · locales en/zh
# artifact: dsh-ide-plugin\dist\dsh-ide-0.2.3-alpha.5.tgz (100241 bytes)
# sha256: 90f895e1093f6680f4c29f975b86617d42d770cd23343dcc5568c3ddb5962eef
# build OK
```

## 与任务书的差异

- 无功能性差异。`probe-host-isolation.test.mjs` 在任务开始时已是 tracked 修改（parent 提示其为未跟踪与现场状态不一致），本次已一并 stage，但状态为 `M ` 而非 `A `；parent 额外点名的未跟踪文档 `docs/DSH-IDE-给DSH补充能力.md` 已一并 `git add`。
- 仓库在本次任务开始前已有产品轨 `src/**` staged 项；本任务未创建、修改或 stage 任何 `src/**`。
- 任务书 B 段示例中的 `100618 B` 仅为格式示例；本仓当次精确值为 `100241 B`。
- A 段额外 `git add` 了 `probe-bridge.mjs` 与 `probe-ide-cdp-blank.mjs`：二者均匹配任务书“scripts 下全部 `probe-*.mjs`”，且属于 opt-in 探针脚本，不是 `src/**`。
- 未执行 `git commit`；未 add `src/**`；未改 tear-gate GAP 判据；未在台账写入新的具体字节数。
