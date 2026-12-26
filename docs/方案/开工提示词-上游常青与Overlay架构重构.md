# 开工提示词 · 上游常青与 Overlay 架构重构（全项目换轨）· 续工版（2026-12-27 第 147 轮核对 git）

> 说明：本文件是 **35 号方案的全量施工入口**，覆盖用户 2026-12-22 拍板「整个项目都重来，改成这种更好的机制」；覆盖 VS Code Workbench + DSH client 两条上游的常青维护机制。AO-17 专项子提示词另有 [`开工提示词-多窗口与无窗口IDE能力.md`](./开工提示词-多窗口与无窗口IDE能力.md)（其代码必须按本提示词的 overlay 规则落）。
> 方案真源：[`35-上游常青与Overlay架构重构方案.md`](./35-上游常青与Overlay架构重构方案.md)；决策真源：[`../笔记/重写决策台账.md`](../笔记/重写决策台账.md) **§15 AO-18（已修订为全项目 Overlay 化）**、§14 OV-1–OV-7；背景：[`31-整体架构优化方案.md`](./31-整体架构优化方案.md) §16/§17、[`32-整体架构优化记录.md`](./32-整体架构优化记录.md) §9–§11；并行方案：[`33-多窗口与无窗口IDE能力方案.md`](./33-多窗口与无窗口IDE能力方案.md)、[`29-Overlay机制优化方案.md`](./29-Overlay机制优化方案.md)；**进度真源**：[`36-上游常青与Overlay架构重构记录.md`](./36-上游常青与Overlay架构重构记录.md)（最新 §174）。
> 状态（2026-12-27 第 147 轮收口后）：**换轨主体已落地，Phase 2 瘦身出口未达**——分支 `overlay-migration`；VS Code 基座 **1.151.1**（overlay：`patches 374 / chat 196 / forks 13 / new-files 550 / transforms 21 条 136 targets`，verify `compared 7826`，`applied3way 0`）；DSH client 基线 **dsh-v0.4.0-alpha.1**（`e018ed8b99`，24 包 / 79 文件 = 68 patch + 7 fork + 4 delete）；tgz **41,919,941 B / 2704 files / sha256 `382a82c2…`**；最近整树门禁 **`ov-final-bi` 21/21**（含第 21 道 `upstream-patch-budget` 棘轮门禁，上限 374/196，forks 上限 13，出口目标 40/0）；CDP 七审计 `ok=true`（`run-2026-12-26T06-52-59-539Z`，对 batch37 构建，首跑即过）；长期基线 **`ov-final-bi`**（`scripts/dsh-opt-baseline.recorded.json`，recordedAt `2026-12-26T06:56:11Z`）；desktop profile 已同步、freshness OK。**进度真源已写至记录 36 §185**（§147–§170 = 第 129–132 轮，§171–§174 = 第 133–136 轮，§175–§186 = 136–147 轮）。下一次门禁 label 用 `ov-final-bj`。不要重新讨论已定稿决策。

---

你接手 DSH-IDE（`D:\DSH-IDE`，Windows，PowerShell；远端 `origin/overlay-migration`）的**换轨收口施工**：机制已换成「**上游只读 + Overlay 为唯一真源 + materialize 生成构建树 + 产品层独立 + CI patch budget**」，VS Code 基座已走新机制升到 1.151.1，DSH client 已升到 0.4.0-alpha.1。接下来按 35 号方案的 Phase 2 出口继续瘦身，并把 AO 阶段 5 剩余项、长期基线与文档收口做干净。

## 0. 开工前必读（按顺序；冲突时以 35 号方案与台账 §15 为准）

1. `docs/方案/35-上游常青与Overlay架构重构方案.md`（全文，唯一方案真源）
2. `docs/笔记/重写决策台账.md` §15 **AO-18**（含 2026-12-22 修订：全项目 Overlay 化）与 AO-1–AO-17、§14 OV-1–OV-7；Q23/Q4/Q8/Q59 等底线
3. `docs/方案/36-上游常青与Overlay架构重构记录.md` **§147–§186**（第 129–147 轮：materialize stale-cleanup、批次 13–37 瘦身 531→374 + prune 33 个上游零引用孤儿（batch35 27 + batch36 级联 6；prune.globs 2138），batch37 新增 6 条主题 transform（吸收 22 条补丁）、prune 孤儿 mcpGalleryService.ts + mcpSync.ts、rpm code.xpm 改归 fork、7 个单行缝并入 transform、Rust A=0、CI fetch→materialize→verify、patch budget 棘轮门禁第 21 道 + fork 棘轮、CDP ok、长期基线 `ov-final-bi`）——**续工入口以该记录尾部为准**
4. `docs/方案/31-整体架构优化方案.md` §16/§17、`docs/方案/32-整体架构优化记录.md` §9–§11、`docs/方案/33-多窗口与无窗口IDE能力方案.md`、`docs/方案/29-Overlay机制优化方案.md`（DSH client OV-1–OV-5 规格真源；独立提示词已归档 `docs/archive/overlay-optimization/`，只作追溯）
5. `AGENTS.md`（§0.0 底线、门禁命令、产品事实）；`docs/architecture/03-骨架与触点.md`、`04-Workbench契约基线.md`；`docs/方案/03-补丁台账.md`；`docs/README.md` / `docs/方案/README.md`
6. 现有工具/数据：`scripts/dsh-upstream-materialize.mjs` / `dsh-upstream-verify.mjs` / `dsh-upstream-sync.mjs` / `dsh-upstream-doctor.mjs`、`dsh/upstream.lock.json`、`dsh/workbench-overlays/**`（`manifest.json` 374 条 patch / chat 196（prune.globs 2138 行）、`prune.globs`、`patches/`、`fork/`、`new-files/`、`transforms/` 15 条 114 targets；`fork/` 13 个整文件替换）、`scripts/dsh-overlay-sync.mjs`、`scripts/dsh-client-upgrade.mjs`、`scripts/dsh-client-patch.mjs`、`scripts/gen-client-overlays.mjs` / `sync-client-overlays.mjs` / `verify-client-overlays.mjs` / `materialize-dsh-client.mjs`、`scripts/dsh-opt-*.mjs`、`scripts/dsh-opt-gates.mjs`、`scripts/gen-ledgers.mjs`、`scripts/dsh-browser-audit.mjs`（自带本地 LAN 内容服务器）、`.build/ov-dsh04-run-cdp.mjs`（Electron-as-node 的 CDP 审计包装器）、`packages/workbench`（materialize 生成物，**不是源码真源**）、`packages/host`、`dsh/client`、`dsh/ide-overlays`

> **工作树保护（第一件事）**：先 `git status` 与 `git log -3` 核对现场；若存在并发/未提交改动（另一会话或用户正在改），**不得回退、覆盖、丢弃**，先提交/协调。`packages/workbench` 手改会被 `dsh-upstream-verify` 拒绝——凡是 workbench 改动一律改 `dsh/workbench-overlays/**` 后 materialize。`docs/DSH-IDE-台账.md` 由 `gen-ledgers` 生成，勿手改。

> **本轮（第 128 轮）已修、下轮不要回退**：① overlay `patches/168.patch` + `169.patch`（preload `validateIPC` 白名单）含 `dsh-ide:capability-dispatch|capability-result|capability-worker-ready|buffers-snapshot` 四个 channel + 新探针 `new-files/test/dsh-probes/probe-preload-ipc-whitelist.test.mjs`；② overlay `patches/000.patch`（`.moduleignore` 只忽略非 win32 平台与 pdb）+ 新 `patches/905.patch`（`gulpfile.vscode.ts` unpack globs 含 win32-x64 conpty）+ `scripts/dsh-stage-slim-app.mjs` 的 `ASAR_DELETE_PATHS`/`ASAR_UNPACK_GLOBS`（终端 `conpty.node` 缺失根修）；③ `scripts/dsh-browser-audit.mjs` 自带本地内容服务器（去外网依赖）；④ `probe-g8-workspace-menus.test.mjs` 断言 DSH 0.4 的 `workspace.edit`（原 `workspace.rename` 已改名）；⑤ `scripts/dsh-opt-connected.mjs` 每次调用新建 `runs/run-<ISO>/` 目录。

## 1. 已定稿原则（不得偏离）

- **产品形态铁律（台账 Q59，2026-12-22 用户定死，不可谈判）**：DSH-IDE 是、且永远是 **DSH 桌面端（DeepSeek Harness Desktop）的一个插件**（Host 插件 `dsh-ide`；一个 tgz 内带 IDE `app/`，npm/tgz 装进 DSH profile；运行期借本机 DSH Desktop 的 Electron/Node，不自带 exe）；DSH Host 是唯一 Agent 运行时，一棵进程树、一个生命周期权威（插件 fiber，Q23 零残留）；B1/B2/B3 共存 + P1–P4 安装可移植。**不做独立 IDE 产品/独立安装包/独立 Agent 运行时/独立常驻服务/云端 agent**；任何与此冲突的方案、施工、外部对照或「性能优化」默认拒绝（fail-closed），只有用户本人显式重新拍板才可修订。换轨只改维护机制，不改插件交付形态（tgz 内带 `app/`、`engines.dsh ^0.4.0-alpha.1` pin、借用 DSH 运行时、B1/B2/B3 + P1–P4 + Q23 全部不变）。
- **上游只读**：VS Code 上游缓存（`.build/vscode-upstream/<tag>`）与 DSH 上游源树只读；不手改、不提交上游原文件；`packages/workbench` 是 **materialize 生成目录**（在 `.gitignore` 内）。
- **Overlay 是唯一真源**（VS Code）：`dsh/upstream.lock.json` + `dsh/workbench-overlays/**`（`manifest.json`、`prune.globs`、`patches/`、`fork/`、`new-files/`、`transforms/`）。
  - `prune.globs`：目录/文件级声明裁剪；上游在 prune 内的变化自动忽略。
  - `patches/`：**仅上游 seam 文件**的最小 unified diff + manifest 元数据（id/target/reason/owner/tests/lastVerifiedTag）；目标 ≤ ~40 个上游文件、chat 目录直接 patch = 0（**当前 374 / chat 196 / forks 13，未达；棘轮门禁上限即当前值，只降不升**）。
  - `fork/`：极少量整文件替换（优先 patch；确需才用）。`new-files/`：产品自有代码（含探针与 DSH 产品层），目标路径上游不得同名；同名碰撞 fail。`transforms/`：构建期确定性机械变换；同一上游文件只能属于 prune/patches/fork/transforms 之一。
- **DSH client**：沿用 `dsh/ide-overlays` 注册表 + 混合借用（24 包 / 79 文件 = 68 patch + 7 fork + 4 delete，含 AO-14 `ui-settings-account`）；OV-1–OV-5 工具已落（`dsh-overlay-sync`、materialize 防丢 guard、`gen-client-overlays` 生成 `docs/前端分叉登记.md` 受控块 + `--check`、`dsh-client-upgrade` 冲突报告、`dsh-client-patch` 视图）；升级走 dry-run → 修 overlay → verify → 重建 lib/staged app → 门禁；overlay 包数只减不增；OV-6 单源化可后续。
- **进度不后退**：base bump 先 dry-run，失败不推进 `upstream.lock.json`；不冻结版本（lock 只是当前快照指针）；不丢现有功能/决策；不碰 DSH 本体/第三方插件源码；无隐藏窗口、无模型 C、无 detached daemon、无云 agent；B1/B2/B3 + P1–P4 + Q23 不破。
- **Rust / 原生加速**：沿用 31 §6 AO-5/AO-6 与 BC-3——无测量不立项（A 级 0 / B 级 5：R-C1–R-C5 + 观察候选 R-C6 LSH sidecar、R-C7 overlay 工具链）；DSH 插件层只能 TS/JS，Rust 只能 NAPI（默认 `packages/host/native` 单 crate `dsh-ide-native`）或过测量闸的 sidecar；renderer 侧默认 WASM；不重写语言分析、不替换上游原生件、不换渲染栈。Rust 源码/产物归产品层，不写进 `workbench-overlays/patches`。CPU 看门狗 Rust 改动需本机 `cargo`（**当前机器没有**，见 §5 待拍板）。
- **外部成熟实践对照（35 §11）**：quilt / pnpm patchedDependencies / VSCodium / Yocto devtool / GitLab Web IDE fork 同构；`git apply -3` 等价三方合并、`git range-diff` 审计轨迹属「先测再改」候选，不阻塞。

## 2. 施工阶段与验收（详细步骤见 35 号方案 §6）

**Phase 0 · 冻结与保护（已完成，勿重做）**：tag `pre-overlay-migration` / `pre-vscode-1.151.1`，分支 `overlay-migration`。

**Phase 1 · Overlay 工具链与等效验证（已完成）**：`dsh/upstream.lock.json` + materialize/verify/sync/doctor 四工具；`packages/workbench` 移出 git 成为生成物；快照等效 11264/11264。

**Phase 2 · Workbench 瘦身（进行中：patches 374 / forks 13 / new-files 550 / transforms 21 条 136 targets，chatPatches 196；棘轮预算上限 374/196，forks 上限 13，出口 ≤ ~40、chat=0）**
- 五桶拆分：prune / transforms / new-files / patches / 恢复上游原样；每批提交、每批门禁绿：
  1. `prune.globs` 已是目录级（142 条）声明裁剪；
  2. 本地新增文件在 `new-files/`；
  3. 机械修改下沉 transforms（现 46 条）；
  4. 剩余 seam 改最小 patches 并登记元数据；**逐类归类**：本地 semantic 改动仍以 patch 形式存在（374 条，其中非 chat 178 个），需继续归入 prune / transforms / new-files 或恢复上游原样；**先做 `dsh-upstream-doctor` / `dsh-workbench-upgrade` 报告盘点再动手**；
  5. 验证等效 + 全量门禁。
- **出口标准**：patched upstream files ≤ ~40（不得把大量改动藏进 fork）、chat 目录直接上游 patch 数 = 0、prune 无泄漏、`verify --check` 绿、`patch budget` 门禁启用；`packages/workbench` 可干净 materialize 重建。

**Phase 3 · AO-18 升级到 1.151.1（已完成：1.148.0 overlay 形态 → 新机制升 1.151.1，Electron 44.11.5 沿用 DSH 借用）**
- 语言包按 AO-16 取 1.151.1（7 非英文包 + en，+10.82 MB 单列记账）；`configureLocale` 在 IDE 壳门控（patch 902）。

**Phase 3.5 · Rust 原生加速轨道（可并行/后置，不阻塞）**
- 完成 B 级候选逐项测量与升降表（R-C1 asar、R-C2 ensureHostPeers、R-C3 docpreview、R-C4 工程脚本、R-C5 已倾向降 C、R-C6 LSH sidecar、R-C7 overlay 工具链）；达阈值者才按 AO-5/AO-6 立项（NAPI 单 crate 优先；sidecar 过 BC-3 测量闸）；未达标降 C 如实留账；A 级为空就写 0。

**Phase 4 · DSH client overlay 统一（已完成 OV-1–OV-5；DSH 基线已进 `dsh/upstream.lock.json`，DSH 0.4.0-alpha.1 升级已落 `2b98a5cb`）**
- DSH bump 流程：fetch pristine 上游 → `dsh-client-upgrade` dry-run → 修 overlay（`dsh-client-patch` 视图）→ `dsh-overlay-sync` → verify → 重建 lib/staged app → 门禁 → 重装 profile + freshness。

**Phase 5 · 文档、CI 固化与收口（进行中）**
- 已：`AGENTS.md` / `docs/README.md` / `docs/方案/README.md` / `docs/architecture/**` 写明 overlay 机制、bootstrap、升级流程；`gen-ledgers` 产出 `docs/DSH-IDE-台账.md`（含 build-snapshot tgz 行）；`docs/前端分叉登记.md` 受控块由 `gen-client-overlays` 生成；门禁 `probe-overlay-tooling`（第 19 道）/ 整树 20 道含 overlay-tooling。
- 未完：AO 阶段 5 剩余（交付报告 37 的未完成项、长期基线随包体变化再刷、`docs/方案/32` 与 `README`/`AGENTS` 的当前数字同步）；CI/patch budget 固化（`verify --check`、patch budget 门禁已有，需确认 CI 挂载）；tgz 预算缺口（见 §5 待拍板）。

## 3. 纪律与门禁（不得放宽）

- **产品形态铁律（Q59）优先于一切**：换轨/升级/优化不得改变插件交付形态；冲突默认拒绝、停手上报。
- 不绕路、不兜底、根治不打补丁；不碰 DSH 本体与第三方插件源码；Host 保持 additive；凭据只在 main/Host；Q23 不破；无隐藏窗口、无模型 C、无 detached daemon、无云 agent、不新增独立 Agents Window。
- **唯一入口**：换轨后任何上游路径改动只能通过 overlay；`packages/workbench` 手改被 `verify --check` 拒绝；CI 必须从干净 checkout + 缓存上游 materialize 后构建通过。
- **Rust 纪律**：无测量不立项；NAPI 单 crate 优先；sidecar 过测量闸（BC-3）。
- **体积纪律**：tgz 只降不升（AO-16 语言包增量单列豁免/记账）；DSH overlay 只减不增。
- **门禁顺序**（按经验排序，耗时在括号里）：
  1. `node scripts/dsh-upstream-materialize.mjs`（~3–4 min）→ `node scripts/dsh-upstream-verify.mjs`（expect `patches 374 / newFiles 550 / compared 7826` 一类数字）；
  2. 重建 app（**不要用 `pnpm run gulp`**）：`$env:PATH="C:\Program Files (x86)\Windows Kits\10\bin\10.0.26100.0\x64;$env:PATH"; node --experimental-strip-types --max-old-space-size=8192 ./node_modules/gulp/bin/gulp.js vscode-win32-x64-min`（~2.25 min，输出 `D:\VSCode-win32-x64\resources\app`，**signtool 在 PATH 里否则 `spawn signtool.exe ENOENT`**）→ `node scripts/dsh-stage-slim-app.mjs` → `node packages/host/scripts/build-host.mjs` → `node packages/host/scripts/build-plugin.mjs`（135 offline probes；产出 tgz 并打印 bytes/files/sha256）；
  3. `node scripts/dsh-quality.mjs`（~2.5 min；失败先看 `.build/quality*.log` 末尾是哪个探针）→ `node scripts/gen-ledgers.mjs --check` → `node scripts/dsh-opt-gates.mjs ov-final-<next>`（~10 min，含 `upstream-sync-selfcheck` 与第 21 道 `upstream-patch-budget`；**最新 label `ov-final-bi` 21/21，下一个用 `ov-final-bj`**）；
  4. CDP 七审计：**必须用 Electron-as-node 包装器** `node .build\ov-dsh04-run-cdp.mjs`（内部 `DeepSeek Harness.exe` + `ELECTRON_RUN_AS_NODE=1` spawn `scripts/dsh-opt-cdp-audits.mjs`，日志 `.build/ov-cdp-dsh04.log` 末尾看 `DONE ok=true`；可用 `AUDIT_ONLY="settings,browser"` 窄跑；裸 `node` 跑会因 asar 的 ESM import 失败）；
  5. connected 采样（长期基线）：`$env:ELECTRON_RUN_AS_NODE='1'; & "C:\Users\xiaow\AppData\Local\Programs\DeepSeek Harness\DeepSeek Harness.exe" scripts/dsh-opt-connected.mjs --runs 3 --idle-seconds 5 --settle-seconds 8 --drift-seconds 120 --drift-runs 1 --multi-window --out .build/opt/connected/report.json`（~4 min）→ `node scripts/dsh-opt-baseline.mjs --label <label> --record`（写 `scripts/dsh-opt-baseline.recorded.json` + `.build/opt/baseline/<label>.json`）；
  6. desktop profile 重装：`%USERPROFILE%\.dsh\profiles\desktop` 下删 `node_modules\dsh-ide` → `pnpm add "file:D:/DSH-IDE/packages/host/dist/dsh-ide-1.0.0-dev.2.tgz" --force`（**可能在外网依赖解析上挂起**：若 CPU 长时间不动则终止 pnpm，核对安装树文件数= tgz 条目数、`app/out/**/preload.js` 含 `capability-dispatch`、`node-pty/prebuilds/win32-x64/conpty.node` 在位）→ `node packages/host/scripts/probe-installed-plugin-freshness.test.mjs`（expect `OK installed-plugin freshness ... matches repo bytes`）；
  7. 真机手动验收由用户本人做，不代签、不伪造。

## 4. 操作坑位（本轮实测，务必遵守）

- **EBUSY on `node_modules.asar`**：清理 `D:\VSCode-win32-x64\resources\app` 前先查持有者；可能是用户运行中的 Desktop host 派生的泄漏 worker（如 `dsh-ptc-runtime-node/lib/process.js`）。**绝不杀用户运行中的 Desktop host**（本轮它是 pid 32036 / 根 28836）；只杀持锁的泄漏子进程（用 NtQueryObject/DuplicateHandle 句柄枚举定位，脚本在 `C:\Users\xiaow\AppData\Local\Temp\dsh-handlefind2.ps1`，不要用会卡死的 `NtQueryObject` 直调版）。
- **清 run 目录禁用 `Remove-Item -Recurse`**：Windows 递归删除**跟随 junction**（`host-home/profiles/cdp/node_modules/dsh-ide` → `packages/host`、runtime 的 `resources/app`），曾删掉 `packages/host/app` 2218 文件。只用 lstat 后逐项删（符号链接只 unlink）。`dsh-opt-connected.mjs` 已改为每次新建 `runs/run-<ISO>/`；旧目录清理请手动安全删。
- **CDP browser 审计不得依赖外网**：系统代理 `127.0.0.1:17897`（`ProxyEnable=1`，`ProxyOverride` 含 `localhost;127.*;10.*;172.16-31.*;192.168.*`）会把 `example.com` 走代理、TLS 握手偶发卡 8 s+，guest 停在 `about:blank#<lease>` → 审计超时假红。`scripts/dsh-browser-audit.mjs` 默认自带 LAN IPv4 上的本地内容服务器（`/a`、`/b`、`/popup`）+ `expectedHost` 推导；不要改回外网 URL。
- **`pnpm run gulp` 不可用**（pnpm 尝试安装 pnpm-engine 12.26.0 → symlink os error 2）：用 `node --experimental-strip-types ./node_modules/gulp/bin/gulp.js …` 直调。
- **CDP 审计时段的 renderer `renderer evaluation timed out` 两类来源**：① conpty 缺失期的 startdoors/terminal（已随 conpty 修复消失）；② browser 审计的外网卡顿（已随本地服务器消失）。若复现先查这两处是否被回退。
- **`dsh:quality` 里的 `probe-g8-workspace-menus`**：DSH 0.4 已把右键 `workspace.rename` 改名 `workspace.edit`（门控 `if (isDshIdeShell()) return []` 不变）；探针在 overlay `new-files/test/dsh-probes/` 里，改了要重新 materialize 才生效。
- **new-files 里的探针改了要重跑 materialize**（`packages/workbench` 是生成物）；探针文件不进 tgz（tgz 数字不变）。

## 5. 待用户拍板（集中放最后；未拍板前不擅自执行）

1. **tgz 体积**：当前 42,000,735 B（2807 files）距预算 31,739,511 B 差 ~10.3 MB。删减候选：`typescript/lib`（~13.6 MB）、语言包（10.82 MB，AO-16 用户拍板 8 语种）、`docpreview`（~9 MB）、`pdfjs`（~3.5 MB）、`msal`（~3.1 MB）、onboarding webp（~2.4 MB）。删哪些由用户定。
2. **`html[lang]` 单一写入方**与**第三方 DSH 语言插件规则**。
3. **`contrib/mcp` 删除**（未批准只列不删）。
4. **CPU 看门狗 Rust 改动**：需本机 `cargo` 重编原生 sampler，当前机器没有 cargo。
5. **真机手动验收**：按既定规则全部由用户本人做、不代签（含升级 DSH 0.4 后的 IDE 实际使用、多窗口/无窗口、终端与预览等）；另需用户在方便时**重启 DSH Desktop**，让 profile 里新装的插件生效。
6. **壳身份对齐（BC-4）**：`dshDesktop`/`dshOnboarding` 能力子集对齐仍待拍板（AO-14 分支保持 `desktop=false`）。

## 6. 交付物

- 代码/工具：`dsh/upstream.lock.json`、`dsh/workbench-overlays/**`、materialize/verify/sync/doctor 脚本、package.json 脚本、`dsh-overlay-sync` 等 OV 工具；`packages/workbench` 生成目录机制与 bootstrap 文档；本轮新增 `patches/905.patch`、`probe-preload-ipc-whitelist.test.mjs`、`dsh-browser-audit.mjs` 本地服务器、conpty 打包修复。
- 升级成果：VS Code 1.151.1 + 语言包 1.151.1（AO-16 拍板参数）+ DSH client 0.4.0-alpha.1 + AO-14/15/16/17（P0 多窗口 11 批、P1 无窗口核心 25 批、P2 LSH 44 批）全部按 overlay 规则落地；整树门禁 `ov-final-at` 21/21；CDP 七审计 ok；长期基线 `ov-final-at`；`36-上游常青与Overlay架构重构记录.md` 续写至 §170（第 132 轮）。
- 文档：AGENTS/docs/architecture/台账/索引/生成登记同步；Rust 轨道交付物为 35 §10 候选测量/升降表（如有达标项：NAPI 模块/sidecar、测试/探针/预算/回退）。

从 **核对 `git status` / `git log -3`** 开始，按 35 号方案 §6 的 Phase 2 出口 → Phase 3.5 测量 → Phase 5 收口推进；每阶段绿后 `git add` + commit + push（OO-12；Windows schannel 失败用 `git -c http.sslBackend=openssl push`），文档回写并把待拍板项留给用户。