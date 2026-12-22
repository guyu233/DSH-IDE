# 开工提示词 · 多窗口与无窗口 IDE 能力（AO-17）

> 说明：本文件是 **AO-17 专项子提示词**；本会话全部讨论（AO-1–AO-18 与 AO-14/15/16/17/18 等伴随项）的全量总开工提示词见 [`开工提示词-整体架构优化.md`](./开工提示词-整体架构优化.md)（总提示词引用了本文件的 P0–P2 细节）；**35 号方案换轨完成后，本专项代码一律按 35 号 Overlay 规则（new-files / patches）落，不得手改 `packages/workbench`。**
>
> 用途：把下面整段发给接手 AI。方案真源：[`33-多窗口与无窗口IDE能力方案.md`](./33-多窗口与无窗口IDE能力方案.md)；决策真源：[`../笔记/重写决策台账.md`](../笔记/重写决策台账.md) **§15 AO-17**（含 Q4/Q8/Q13 修订，Q23 保留）；底稿：[`31-整体架构优化方案.md`](./31-整体架构优化方案.md) §15（§15.2–§15.3.13）；讨论记录：[`32-整体架构优化记录.md`](./32-整体架构优化记录.md) §8。
> 状态：**方案定稿（2026-12-22 综合拍板），未改代码**。本提示词用于施工；不要再重新讨论已定稿决策。

---

你接手 DSH-IDE（`D:\DSH-IDE`，Windows，PowerShell；远端 `origin/main`）的 **AO-17：多窗口并存 + 关窗后 IDE 能力供给**施工。目标：同一时刻多个 DSH-IDE 窗口互不串；关闭最后一个 IDE 窗口（窗口真实销毁，**不要隐藏窗口**）后，DSH 仍能调用无头 IDE 能力，且**报错诊断 / 格式化 / LSP 必须可用**（走 LSH 语言服务宿主，**不做模型 C**）。

开工前按顺序通读，以它们为准（冲突时以台账 §15 与 33 号方案为准）：
1. `docs/方案/33-多窗口与无窗口IDE能力方案.md`（**唯一方案真源**，全文）
2. `docs/笔记/重写决策台账.md` §15：**AO-17**、Q4、Q8、Q13、Q23；并看 AO-15 / AO-16 / AO-18 / AO-14 与本项的联动
3. `docs/方案/31-整体架构优化方案.md` §15（底稿：§15.2 缺口、§15.3.1–§15.3.13）、§12–§16；`docs/方案/32-整体架构优化记录.md` §8
4. `docs/architecture/03-骨架与触点.md`（进程骨架、C1–C4）、`docs/architecture/04-Workbench契约基线.md`、`AGENTS.md`（§0.0 底线、门禁命令、产品事实）
5. 相关源码（先读再改）：`packages/host/src/kernel/capability/inbox.ts`、`kernel/lifecycle/open-ide.ts`、`adapters/dsh-channel/{editor-session.ts,bridge.ts}`、`kernel/process/{registry.ts,ownership.ts}`、`packages/host/src/controller.ts`、`packages/host/src/adapters/runtime/launch.ts`、`packages/host/LAYERS.md`；Workbench 侧 `contrib/dsh/browser/capabilities/dshCapabilityHandlers.ts`、`dshCapabilities.contribution.ts`、`dshLink.ts`、`platform/lifecycle/electron-main/lifecycleMainService.ts`、`platform/extensions/electron-main/extensionHostStarter.ts`；既有探针与门禁脚本 `scripts/dsh-opt-*.mjs`、`scripts/dsh-opt-gates.mjs`、`probe-*`

## 已定稿决策（逐条照做，不再询问）

- **产品形态铁律（台账 Q59，2026-12-22 用户定死，不可谈判）**：DSH-IDE 是、且永远是 **DSH 桌面端（DeepSeek Harness Desktop）的一个插件**（Host 插件 `dsh-ide`；一个 tgz 内带 IDE `app/`，npm/tgz 装进 DSH profile；运行期借本机 DSH Desktop 的 Electron/Node，不自带 exe）；DSH Host 是唯一 Agent 运行时，一棵进程树、一个生命周期权威（插件 fiber，Q23 零残留）；B1/B2/B3 共存 + P1–P4 安装可移植。**不做独立 IDE 产品/独立安装包/独立 Agent 运行时/独立常驻服务/云端 agent**；任何与此冲突的方案、施工、外部对照或「性能优化」默认拒绝（fail-closed），只有用户本人显式重新拍板才可修订。 多窗口/无窗口/LSH 全部在插件形态内：关窗后台 main 与 LSH 是插件生命周期内的按需组件（Host 管理、Q23 零残留、显式退出即停），不是独立常驻服务。
- **R1 多窗口**：按 workspace 路由；同 folder 再开 → 聚焦已有窗口；默认不允许同 folder 多窗，仅显式 `--new-window` 例外；同一 DSH 会话双开 v1 单写者（第二窗只读/提示）。
- **R2 关窗后能力**：
  - **模型 B（无窗口核心）**：Electron main 在无窗口时保活（窗口/renderer/EH 真实销毁，**绝无隐藏 BrowserWindow**），无头能力 `ide.searchView` / `ide.scmStatus` / `ide.buffers`（关窗快照，`stale`）/ `statPath` 由 main/utility 提供；`ide.context` / `ide.terminalTail` / `ide.testFailures` / `ide.bus` 返回 typed `no-window`；UI 动作（`ide.openFile` / `ide.showDiff` / `dsh.ide.newTerminal` / `openBrowser`）自动唤起目标 workspace 窗口（`focus:false`，不抢焦点，可设置关闭），显式退出后不自动起、返回 `no-window`。
  - **模型 C 否决、模型 A 否决**；**LSH 语言服务宿主（P2）**：Host 插件管理的按需 sidecar（Node/TS 起步；Rust sidecar 仅在测量后按 AO-6 闸评估），标准 LSP 客户端，不加载 Workbench/EH/窗口；复用包内 `extensions/json-language-features/server/jsonServerMain.js`、`css-language-features/server/cssServerMain.js`、`html-language-features/server/htmlServerMain.js`；TS/JS 首选 tsserver 薄适配（复用 `extensions/node_modules/typescript/lib/tsserver.js`），若成本过大再考虑打包 `typescript-language-server`（需称重记账）；其他语言可配置 LSP 命令表；Markdown v1 不覆盖。**窗口开着时 `ide.diagnostics` / `ide.format` 仍走现有 renderer 路径，仅无窗口时 Host 路由到 LSH**；诊断静默/上限沿用 180 ms / 2.5 s；响应形状与现有保持一致；无 server 返回 typed `no-language-service`；`.dshignore`、workspace 边界、Host/LSH 双侧校验。
  - **集中式派发器**：inbox 长轮询从 renderer 改为 IDE main 唯一消费者（main 已持凭据），按 target 派发到窗口（IPC + correlationId + 超时）或无头执行器；`workerId` 校验归属；禁止串窗。
  - 生命周期：`window-all-closed` 保活分支（默认 `background.enabled=true`；`idleMinutes=30`，0=关窗即退，≥5）；显式退出立即停（含 LSH）；空闲回收 S6 零残留；Q23 原样保留（Host 退出/被杀 1 s 级清零，全部子进程进 Host 进程注册/看门狗）；升级/停用/HMR 先停旧后台。
  - 资源：新增 S1–S6 状态，S4 关窗后台空闲独立小预算（先测后定，不摊进「整体空闲 −25%」），S6 零残留；多窗每窗增量单列；S5 活跃（LSH + 语言 server）实测记账；`watchIdeExit` 改事件驱动。
  - 设置默认：`background.enabled=true`、`background.idleMinutes=30`、`windowless.autoOpenWindow=true`、`lsh.idleMinutes=10`、`lsh.maxServers=2`、`lsh.startupTimeoutMs=10000`、`lsh.diagnosticQuietMs=180`、`lsh.diagnosticMaxMs=2500`。

## 施工顺序与阶段验收

**阶段 P0 · 多窗口正确性（先做）**
- 窗口注册表（windowId、归一化 workspace、focused、state、renderer 身份）；C1 新增 `POST /dsh-ide/ide/window`、`GET /dsh-ide/ide/windows`；job 加 `target {windowId?, workspace?}`、`required 'ui'|'headless'|'any'`、`workerId`；per-window presence + `headlessReady`；`/launch {workspace,newWindow?,background?,focus?}` → `{windowId?,pid,reused}`；C4 注入 `windowId`、路由按当前窗/workspace 窗；auto-context 按窗作用域；同 folder 聚焦、`--new-window`、`second-instance` 参数、`lastSurface`/多窗恢复；in-flight 三分类（只读/写/UI）。
- 验收：A/B 两窗交叉 `ide.openFile` / `ide.bus` 不串窗；同 folder 聚焦已有窗；关 A 窗 B 正常；多窗主题/语言/设置/账号广播一致；现有门禁/探针/CDP 审计全绿；记录 S2/S3 基线。

**阶段 P1 · 无窗口核心（模型 B）**
- `lifecycleMainService` 的 `window-all-closed` 分支 + 状态机 `stopped → starting → ready(N) → windowless → reaping → stopped`；`ideSurfaceClosed` 拆「无窗口 / 不可用」；无头执行器提供 `ide.searchView` / `ide.scmStatus` / `ide.buffers`（关窗快照，`stale`）/ `statPath`；UI 动作自动开窗（`focus:false`）与策略；显式退出、空闲回收、按需唤起（非显式退出时可懒启动）；attach 重开；崩溃恢复；升级/HMR/凭据轮换；单实例/多 Host fail closed；后台 main/utility 进进程登记与看门狗。
- 验收：关最后一个窗口 → DSH 调无头能力成功且形状一致；无窗口能力分级符合 33 §6.3；`ide.openFile` 等自动唤起不抢焦点；显式退出后不自动起；超时 S6 零残留；Host 退出/强杀无残留（Q23 探针照绿）；S4/S5 采样落盘并设预算。

**阶段 P2 · LSH 语言服务宿主（可与 P1 并行，Host 侧独立）**
- `packages/host` 按 `LAYERS.md` 新增语言服务模块（kernel 接口 / adapters 实现）；LSH sidecar 进程（Node/TS；借 DSH 自带 Node/Electron，包内 app 路径定位，不引用开发机）；stdio JSON-RPC：`lsh/initialize`、`lsh/status`、`lsh/diagnostics`、`lsh/format`、`lsh/shutdown`；标准 LSP 客户端（`vscode-jsonrpc` / `vscode-languageserver-protocol` 或等价）；JSON/CSS/HTML 复用包内 server 入口；TS/JS 适配；可配置 LSP 表；诊断 180 ms/2.5 s 稳定等待（file 范围；workspace 范围返回已缓存诊断）；格式化应用 edit 原子写盘、同形状返回；空闲 TTL、LRU（≤2）、CPU 看门狗、启动失败 typed 错误、`$/cancelRequest`；窗口开着走 renderer、无窗口走 LSH、窗口重开 LSH 短 grace 后回收；LSH 与语言 server 全进 Host 进程注册/看门狗（Q23）；S4 空闲退出（≈0），S5 实测。
- 验收：关窗后 `ide.diagnostics` / `ide.format` 对 JSON/CSS/HTML/TS/JS 正确；路径越界/`.dshignore`/无 server/Markdown 返回正确错误；server 崩溃隔离；窗口开着不双起 server；LSH 空闲回收、进程登记、门禁全绿。

**后置（不在本轮，除非另获批）**：Rust sidecar（先测量，按 AO-6/BC-3 测量闸）；headless EH shim（仅当必须覆盖非 LSP 扩展）；终端无头保活；多根工作区。

## 纪律与门禁（不得放宽）

- **产品形态铁律（Q59）优先于一切**：DSH-IDE 永远是 DSH 桌面端的一个插件；不得演化为独立 IDE 产品/安装包/独立运行时/常驻守护；冲突默认拒绝、停手上报，只有用户显式重新拍板才可修订。
- **不绕路、不兜底、根治不打补丁**；不碰 DSH 本体与第三方插件源码；Host 保持 additive（B1/B2/B3 + P1–P4 + 凭据只在 main/Host）。
- 无隐藏窗口、无模型 C、无 detached daemon；Q23 不破；不改旧探针口径来「变绿」——按 33 §9.2 明确更新为新口径（「stopped 后零残留（S6）」）并补新场景。
- 资源数字必须同机同口径实测（S1–S6、3 轮中位），不写死未测阈值，不伪造真机验收；真机手动验收仍是用户手动。
- 全量门禁（每次阶段完成复跑）：相关 typecheck → `dsh:quality`（含 `probe-host-isolation` / `probe-plugin-coexistence` / `probe-desktop-ide-coexistence`）→ 边界/overlay 校验 → `dsh-opt-gates`（18/18 + 新场景）→ gulp + stage + `dsh:build-plugin` → CDP 审计；文档回写后 `node scripts/gen-ledgers.mjs --check`。
- 施工记录落 `docs/方案/34-多窗口与无窗口IDE能力记录.md`（前值 → 后值 → 差 → 证据路径 → 门禁 → 提交号）；阶段绿后按 OO-12 `git commit` + `git push origin main`（Windows schannel 失败用 `git -c http.sslBackend=openssl push`），未绿不提交；用户未要求不要改写既有方案文档真源（只追加记录/回写状态）。
- 停手上报条件：要动未拍板边界（MCP/新增窗口模型/改 DSH 本体）、要砍功能、资源预算无法达标且需要改验收口径、门禁因既有问题无法区分归属——报证据与选项，不擅自放宽。

从 **P0** 开始施工；P0 全绿并记录后进入 P1，P2 可并行或随后；最后更新 `docs/方案/32-整体架构优化记录.md` §8 / 台账 AO-17 状态（或按用户指定记录位置），并回报交付物。