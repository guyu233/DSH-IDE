任务 ID: W3-CONTRACT
产出物路径: docs/workbench/w3/receipts/W3-CONTRACT.md；完整核对表 docs/workbench/w3/_raw/W3-CONTRACT.md

验收命令原文:
- `node -e "const p=require('./dsh-ide-plugin/package.json');console.log(p.dsh.bundle.patch, p.dsh.client.platform, p.dsh.manifestVersion)"` + `Get-Content dsh-ide-plugin/cordis.patch.yml`
- `rg -n "TODO|HACK|FIXME|legacy|compat|workaround|临时|兜底|fallback" dsh-ide-plugin --glob '!node_modules' --glob '!scripts/**'`（本机改用 PowerShell 逐行等价扫描，排除 scripts/**）
- `git show --name-status e8fab210 -- dsh/client/connection`
- `git -C .build/dsh-source ls-tree -r --name-only dsh-v0.2.3-alpha.4 -- packages/client/connection/src/editor-peer.ts`
- `node dsh-ide-plugin/scripts/probe-locale-sync.test.mjs`
- `node dsh-ide-plugin/scripts/probe-package-manifest.test.mjs`

验收输出（关键行 ≤20）:
```
./cordis.patch.yml web 1 .,./client,./cordis.patch.yml,./locale/*.json,./icon,./package.json  [EXIT=0]
types.d.ts:85  /** Informational package-name dependencies, not Cordis service injection. */
types.d.ts:87  /** Boot phase-one registration barrier; absent means the shared application batch. */
types.d.ts:89-92 /** Exact module-table requests beyond the implicit client baseline, including subpaths such as `<pkg>/client`; absent means baseline externals only. Type-only imports are erased and create no module request. */
inject 10/10 client 包名, 错配=0 (源码包名集合匹配 total=444, 逐项 True)
exports 4/4 Test-Path=True; files[] 13/13 Test-Path=True, 缺口=0
git e8fab210: 15 files under dsh/client/connection (3A/12M, 含 src/editor-peer.ts)
git tag tree dsh-v0.2.3-alpha.4 -- packages/client/connection/src/editor-peer.ts: (空)
probe-locale-sync: OK locale sync (27 keys × en/zh) + L1 launch constants  [EXIT=0]
probe-package-manifest: OK bundle manifest (exports, files, locale, detail, icon, patch)  [EXIT=0]
workaround 范围内命中=33; 补丁=3, 注释=24, 非补丁=6
文档矛盾=2 (dsh/client/README.md:1,3,15; SOURCE.md:5-6,10 vs e8fab210)
```

六行判据与结论（按 01-verification-checklist 原文；任务书第 5 行的 files[] 覆盖另注）:
| ID | 判据 | 结论 |
|---|---|---|
| V3-01 | `package.json:43` patch=./cordis.patch.yml（Test-Path True）；`:46` platform=web；`:61` manifestVersion=1；注入 10 项全部包名（错配 0） | 通过 |
| V3-02 | `types.d.ts:85` `inject` = informational package-name dependencies, not Cordis service injection；10/10 均为 `@deepseek-ai/dsh-(client|api)-*` 包名（package.json name 集合 444 项中逐项 True），无 service 名混入；`:47` immediately=true 与 `:87-88` boot 屏障一致；`:46` platform=web 与 `:83-84` 一致 | 通过 |
| V3-03 | exports 四类齐全=true（4/4）：`./client`→catalog/client.js True；`./locale/*.json`→catalog/locale/en.json True（zh.json 亦在）；`./icon`→icon.svg True；`./cordis.patch.yml`→cordis.patch.yml True | 通过 |
| V3-06 | checklist 原文为 locale+manifest 双探针：`probe-locale-sync` EXIT=0（27 keys×en/zh）、`probe-package-manifest` EXIT=0；任务书第 14 行的 files[] 覆盖缺口=0（13/13 Test-Path True） | 通过（双口径均通过） |
| V3-15 | 矛盾 2 条：① README.md:1/3/15 宣称纯抄上游勿手改 vs `git show --name-status e8fab210` 15 文件本地新增/修改（含 A src/editor-peer.ts）；② SOURCE.md:5-6/10 指向 tag da0d9842 且禁 invent，但 tag 树无 editor-peer.ts（命令输出空），本地树有（Test-Path True）。分层表 4 层一致（架构文档:39-42 vs LAYERS.md:16-19），矛盾 0 | 失败 |
| V3-16 | 范围内命中总数 33；补丁 3（launch/controller.mjs:41、launch/startup-window.mjs:173、peer/session.mjs:97），注释 24，非补丁 6；另有 scripts/** 28 条按任务书排除 | 部分通过（机械归类已给；补丁台账是否逐条登记需主智能体核对 04-patch-ledger.md，本轮未改台账） |

结论: 失败
（V3-01/V3-02/V3-03/V3-06 通过；V3-15 存在 2 条未登记文档矛盾；V3-16 已完成归类但台账覆盖未由本任务裁决。整体按最弱项判失败。）

对工作台建议变更:
- ① checklist V3-15 状态：未验证 → 失败，证据列填 `receipts/W3-CONTRACT.md`
- ① checklist V3-16 状态：未验证 → 部分通过，附 33 命中归类
- ② 偏差表新增 DEV-W3-CONTRACT-01：`dsh/client/README.md:1,3,15` 纯抄声明与 `e8fab210` 本地 15 文件分叉矛盾
- ② 偏差表新增 DEV-W3-CONTRACT-02：`dsh/client/SOURCE.md:5-6,10` 未登记 tag 与本地 `editor-peer.ts` 偏离
- ④ 补丁台账补 3 条运行期兼容分支：`launch/controller.mjs:41`、`launch/startup-window.mjs:173`、`peer/session.mjs:97`
- 统一 checklist V3-06 定义：现为 locale+manifest 双探针，而 W3-CONTRACT 任务书第 14 行写 files[] 覆盖（建议将 files[] 覆盖并入 V3-04 或新增 ID，避免行号漂移）

需主智能体裁决:
1. `dsh.client.inject` 字段错配是否要改？**本核对结论：不改。** 10 项均为官方定义的 informational 包名依赖（逐项包名集合匹配 True），不是 Cordis service 名；若改到 service inject 字段反而违反 `types.d.ts:85`。真正待裁决的是文档补写：需说明 inject 名来自源码包名，不要求在 pnpm-lock.yaml / node_modules 中出现（实测 10/10 False，属 in-tree lib 策略而非错配）。
2. `dsh/client/README.md` / `SOURCE.md` 是否允许登记「本地分叉例外」（明确 e8fab210 的 15 文件为有意偏离），还是要求回写上游后再同步？本轮只读未改。
3. V3-16 的 33 条中 24 条纯注释、6 条非补丁是否也要进 ④ 补丁台账，还是仅 3 条补丁入账（按任务书「补丁/注释/非补丁」三类，建议仅 3 条入账、其余标注「非补丁」备查）。

附：本机 `rg` 不可用，已用 PowerShell 原生逐行等价扫描（排除 `scripts/**`）完成；count=33 为命令输出。
