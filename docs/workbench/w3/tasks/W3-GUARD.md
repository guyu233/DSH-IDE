# 任务书 W3-GUARD · 最终回归守卫（只读 · 全量）

**归属表**：① 全部 V3 行复测；② 全部偏差关闭证据；⑤ 回执。

## 任务

对 W3-FIX-1..4 后的工作树做**一次性全量回归**，只回四列结果（项 / 命令 / exit / 关键行），不改任何文件。

## 命令清单（全部在 `D:\DSH-IDE`）

### G1 全量门禁
```
pnpm run dsh:probe-plugin        → exit 0；末行 `N offline probes passed`（期望 83）
pnpm run dsh:quality             → exit 0；末行 `DSH quality gate passed`
pnpm run dsh:build-plugin        → exit 0；`artifact: ... (NNNNN bytes)` + `files: N`
pnpm run dsh:size                → exit 0；`packed X MB (NNNNN B) / unpacked Y MB (NNNNN B) / N files`
```

### G2 仓库可重建（索引树，不 commit）
```
$tree = (git write-tree).Trim()
$tmp = Join-Path $env:TEMP ("w3-tree-"+[guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -ItemType Directory $tmp | Out-Null
git archive $tree dsh-ide-plugin | tar -x -C $tmp
node "$tmp/dsh-ide-plugin/scripts/probe-config-schema.test.mjs"      → exit 0
node "$tmp/dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs"   → exit 0
Get-ChildItem "$tmp/dsh-ide-plugin" -Recurse -File | Measure-Object  → 文件数
```
同时对照：`git archive HEAD dsh-ide-plugin`（提交态）是否仍缺文件 → 记录「HEAD 缺口数」，这决定是否必须 commit。

### G3 产物真值
```
tar -tzf dsh-ide-plugin/dist/dsh-ide-0.2.3-alpha.5.tgz > entries.txt
```
断言：
- 条目数 = build 报的 files 数
- 不含 `agent/tools.js`
- 含 `peer/json-body.mjs` / `peer/startup-routes.mjs` / `launch/ready-stamp.mjs` / `launch/startup-window.mjs` / `launch/borrow/manifest.mjs` / `shared/dsh-home.mjs` / `shared/host-package.mjs`
- 含 `catalog/locale/en.json` / `zh.json` / `icon.svg` / `cordis.patch.yml`

### G4 可逆性复测
```
node dsh-ide-plugin/scripts/probe-lifecycle-double-instance.test.mjs  → `OK lifecycle double-instance: isolated`
node dsh-ide-plugin/scripts/probe-host-exit-hooks.test.mjs            → `OK host exit hooks install and release cleanly`
node dsh-ide-plugin/scripts/probe-client-lifecycle.test.mjs           → `OK client lifecycle: ...`
node dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs           → `OK plugin lifecycle: ... unload left no residue ...`
```
并记录：`process.listenerCount` 三信号在全部探针跑完后是否回到基线（写一段小脚本：跑前记录、require 各探针后记录）——若探针自身在子进程跑则跳过，说明「子进程隔离」即可。

### G5 死代码复测
```
Test-Path dsh-ide-plugin/agent/tools.js → False
git grep -n "registerIdeTools" -- dsh-ide-plugin  → 应 0 行（生产+探针均已清）
git grep -n "agent/tools.js" -- dsh-ide-plugin    → 应仅剩文档/历史说明或 0
```

### G6 体积账本
- 记录当次 packed 字节 / files；
- 与 W3 基线对比：`baseline 100618 B / 58 files`（W3-VERIFY 当次）→ 当次值；给 delta 与百分比；
- 与 Wave-2 台账 `97887 B / 58 files` 对比并说明不可比原因（基线漂移）。

## 回执格式

```
任务 ID: W3-GUARD
G1: probe=<N> quality=<exit> build=<bytes>/<files> size=<packed B>/<files>
G2: index-tree probe-config-schema=<exit> probe-lifecycle=<exit> files=<N>；HEAD 缺口=<N>
G3: entries=<N>；无 tools.js=<bool>；关键模块齐全=<bool>
G4: 四探针 exit=<...>
G5: tools.js=<bool>；registerIdeTools 命中=<N>；agent/tools.js 命中=<N>
G6: 当次 <B>/<N>；W3 基线 <B>/<N>；delta=<±B>（<±%>）；
结论: 通过 | 失败 | 阻塞
阻塞项:
需主智能体裁决:
```

## 禁止项

- 禁止修改任何文件（只写回执与 `_raw` 日志）
- 禁止 `git add` / `git commit`
- 禁止跑在线探针（bridge/launch-focus/apps/ide-cdp-blank）
- 禁止把 `dsh:size` stderr 噪声当失败
