# DSH-IDE 整理账本

> 日期：2026-12-06  
> 目标：删垃圾、重写错误路径；**不做 Cursor 体感贴合**。差异见 [DSH-IDE-与Cursor体感差异.md](./DSH-IDE-与Cursor体感差异.md)。  
> **前提**：DSH-IDE **没有** harness；**DSH 就是后端**。

## 1. 已删

| 路径 | 原因 |
|---|---|
| `dsh/harness/` | 误导性「IDE 内 harness」；~2.5GB 构建垃圾；产品房间禁止 |
| `scripts/ensure-dsh-harness.mjs` | 改为 `ensure-dsh-source.mjs` → `.build/dsh-source` |
| `scripts/overlay-dsh-client-into-harness.mjs` | 改为 `overlay-dsh-client-into-source.mjs` |
| `scripts/_stock-quarantine/`（含 chat-simulation） | 非产品路径；直接删除不留 quarantine |
| `perf:chat*` npm scripts | 指向已删 stock 套件 |
| `dsh/client/**/*.map`、`voiceWsUrl` | 运行时无用 |
| `docs/archive/**`、plugin `dist-fallback` / `discover` / `runtime` | 过时档案与死路径（磁盘已删，待进提交） |
| `out/`、`.build/`（含一次性 CDP probe）、`dsh-size-report.json` | 本地编译/探测垃圾（`pnpm run dsh:clean`） |
| `.build-dsh-client.{log,err}`、根目录误放 `index.js`、示例 `lefthook.yml` | 构建日志 / Desktop 卷进根目录的 bundle / 未用钩子模板 |

## 2. 已重写

| 项 | 结果 |
|---|---|
| 构建脚本 | `DSH_SOURCE` / `.build/dsh-source`；文档与 stamp 不再写 `dsh/harness` |
| host-asar 死轨 | **已删**（仅 in-tree）；settings/plugin 已 in-tree |
| `nativeBuild.target` | **44.11.5** |
| Surface boot | `decideDshSurfaceBootOutcome` 纯函数 |
| AGENTS / 架构分层 / 重构基线 / CLOSURE / LIB_SOURCE | 钉死「无 IDE harness」 |
| `dsh-ide-plugin` 分层 | **四层**：`catalog/` `launch/` `peer/` `agent/` + `shared/`；`index.js` 只装配 |
| 根治补丁债 | 撤 inbox 挂 Launch、L4→L2 folders、401 静默重试、fetch 前缀兜底、host-asar hybrid、quiet debounce、cli GUI fallback、假 locale/legacy composer |
| L2 Launch 拆补丁 | 见 §2.0：fixOut / Win32 focus / folder 缓存 / coalesce / HTTP-in-L2 / scrub 双路径 / asar 谎 / copy 降级 / 定时器 / soft-adopt 等已全部拆除 |
| L2 方案 γ | **L2 层完成**（2026-12-06）：γ 合同 + 22/22 probes；本机 `out/` 已 transpile、`ready-stamp` 有效、`assertReady` ok。**活 Host 尚未 reload**（在线 launch 仍报旧文案 `IDE application not found at (null)`） |
| L3 Peer / 方案 D | **根治推进**（2026-12-06）：仓内 lib 含 createEditorPeer；door/ticket 删除；credential 经 env+文件；旧 Desktop 合同回填；E5 仍降级 Host |

## 2.0 L2 Launch 全量问题 × 根因（2026-12-06）

> 范围：**仅 Host 插件 L2 `launch/`**（含 borrow）。补丁已拆；**产品路径 = 方案 γ**。下列缺口由安装期门禁 / CLI 合同承接，禁止热路径纸糊。  
> 机检快照（2026-12-06 晚）：`resolveAppDir=D:\DSH-IDE`；`out/main.js`+`cli.js`+workbench **在**；`ready-stamp` 有效；Desktop `44.11.5`；`nls.messages.json` 仍缺（非 L2 stamp 门禁）。活 Host 未 reload → 在线 launch 仍走旧代码。

### A. 编译 / 应用根（本机）

| # | 问题 | 根因 | 正确落点 |
|---|---|---|---|
| A1 | ~~`resolveAppDir` null~~ | 曾无 `out/` | **已清**（`transpile-client`） |
| A2 | ~~`out/cli.js` 缺失~~ | 同上 | **已清** |
| A3 | `nls.messages.json` 仍缺；全量 `pnpm run compile` 仍红 | transpile 不产 nls；mermaid symlink 断 + peel 类型图 | 工作台语言包/全量 compile 另修；**不挡 L2 stamp** |

### B. 冷启动合同（补丁撤掉后必露）

| # | 问题 | 根因 | 正确落点 |
|---|---|---|---|
| B1 | `out/` 与 `src` 不同图（旧 stub：`iconReplacement`、`platform/agentHost/*`、remoteAgentHosts；policy 仍走 Channel） | peel/源码已改 Null managed-settings，但历史 bundle 仍旧路径；Launch 曾发明文件 | **重建 `out/` 与当前 `src` 同图**；Policy 所有权在 `desktop.main.ts` Null 服务 |
| B2 | spawn 后立刻读 `code.lock`，写晚则抛错 | 无一等 IDE-ready；曾用 poll/preferPid/1s watch 冒充主 PID | **IDE 写 lock 合同**（或 Door ready 事件）；L2 保持 fail-closed |
| B3 | 把 second-instance helper 当产品 PID → 闪窗/重拉 | 单实例 handoff 短命进程；曾 trackFocusPid 又矛盾地 teardown 杀 | 只认 `code.lock` 主 PID（已改）；勿再登记 helper |
| B4 | Host 外 `loadScrubbedParentEnv` 抛错 | 无本地 scrub 双路径；凭证过滤必须与 Host 一致 | 插件只在 **DSH Host 模块图** 跑；CLI/探针勿绕 Host spawn GUI |
| B5 | PATH_ONLY 对 `app.asar` 内路径 → `missing-source` | 纯 Node `existsSync` 看不到 asar 虚路径；曾 asar-virtual 谎 | **Electron 内解析**或改 catalog 不依赖 asar 虚路径 |
| B6 | hardlink/junction 失败即抛（跨卷/非 NTFS） | 曾 silent copy 改语义与体积 | 保证 borrow 落在支持硬链的本地盘；失败显式报错 |
| B7 | Desktop 未安装 → `discoverDsh` 失败 | L2 依赖借用 Desktop Electron，无自带 runtime | 产品前提：本机有 DeepSeek Harness；或另立正式 runtime 分发（非 L2 补丁） |

### C. 打开/聚焦语义

| # | 问题 | 根因 | 正确落点 |
|---|---|---|---|
| C1 | Door 无一等「聚焦窗口」RPC | 曾 Host Win32 `SetForegroundWindow` | **`out/cli.js` 单实例 handoff**（已改） |
| C2 | live+path 一律 `open-folder`（同夹也 CLI） | Host `ideFolders` 第二记忆会 stale，已删 | 接受 CLI 幂等；若要省 handoff，应由 **IDE 回报 folders** 经 Door 当次传入，不在 L2 缓存 |
| C3 | 并发 `start` 可双 spawn | `startInFlight` coalesce 会吞第二次 path/focus，已删 | **Door/菜单串行**或接受 VS Code 单实例吸收 |
| C4 | kind 与 live 不符不再静默改 cold | 曾 race fall-through 掩盖决策错误 | 调用方重新 `decideOpenIde({ live:false })` |
| C5 | `DSH_IDE_CDP=1` 不再默认 9229 | 魔数端口属脚本策略，不属 L2 | 调试脚本显式端口号 |

### D. Borrow / 生命周期残留风险

| # | 问题 | 根因 | 正确落点 |
|---|---|---|---|
| D1 | Desktop 升级后硬链过期 | 热路径曾偷跑 materialize | **γ**：stamp 含 electronVersion/dshRoot；不符 → 未就绪，须 `repair`/`reload`（不在 start 偷修） |
| D2 | `ELECTRON_RUN_AS_NODE` 泄漏会杀 GUI | Host/open-in-app 环境污染；L2 必须 strip 后再给 CLI 重设 | 保持 `ideLaunchEnv` strip；CLI 路径单独 stamp（已有） |
| D3 | checkout 缺 `VSCODE_DEV=1` 或 packaged 误 stamp | 源码树靠 DEV 解析 node_modules/CSS；slim app 不能 stamp | `isPackagedAppDir` 判定（已有）；错树显式失败 |
| D4 | `DSH_PARENT_PID` / 杀树 | 曾 detached 不 reap → 锁住 vscode-data/runtime | Host teardown + IDE 自监视双保险（产品，非补丁） |
| D5 | autoLaunch 时机 | 曾 1500ms 墙钟；现 Peer endpoint 发布后 `onPeerReady` | 若仍偶发早启，根因在 Door 注册序，修 Peer 不修定时器 |

### E. 卫生（非行为补丁）

| # | 问题 | 根因 | 正确落点 |
|---|---|---|---|
| E1 | `normalizeIdePath` / `sameIdePath` | folder 缓存决策已删；L2 决策不用 | **已删**；同夹 focus 只在 L1 `launchBodyForPath` |
| E2 | `linkOrCopy` 名 / `action==='copy'` | 复制降级已删 | **已改** `hardlinkOnly`；prune 不再认 `copy` |
| E3 | README / LAYERS 文档滞后 | 曾写启动时 materialize、folder memory | **已清**（安装期 borrow；Peer→Launch 无 folder memory） |

### 已拆补丁 ↔ 根因索引

| 原补丁 | 对应问题 |
|---|---|
| `fix-out` stubs/policy/nls/stamp | A2–A3, B1 |
| Win32 `focus-window` | C1 |
| Host `ideFolders` + wrapInbox | C2 |
| `startInFlight` | C3 |
| code.lock poll / preferPid / 1s watch / soft-adopt | B2, B3 |
| scrub 本地双路径 | B4 |
| asar-virtual / copy 降级 | B5, B6 |
| `resolveAppDir` 假成功 | A1 |
| autoLaunch 1500ms | D5 |
| kind 推断 / focus→cold fall-through | C4 |
| CDP 默认 9229 | C5 |
| `launch/open-path` HTTP | 非缺口：所有权归 Peer（已迁） |

## 3.0 L3 Peer 全量问题 × 根因 × 方案 D（2026-12-06）

> 范围：Host 插件 **`peer/`** + IDE 侧 Door 客户端（`DshLink` / `DshOrigin` / `dshProtocol`）。  
> 方式同 L2：先全量盘点 → 分层根因 → 再谈架构分叉。  
> **卫生已清**（B/C/D 下表「已改」）。  
> **选型钉死（2026-12-06）：已选 δ / 方案 D**；α 永驻 Door **关闭**；γ/ε **禁止**。  
> 硬约束：单链路、凭据不出渲染进程、无第二 Electron / IDE harness、L1/L2/L4 房间不并入 L3。

### 0. 现状（As-Is）

```
IDE Renderer ──HTTP──► DshOrigin(127.0.0.1) ──HTTP──► Door(/dsh-ide/*)
                                                              │
                         ┌────────────────────────────────────┼──────────────────────────┐
                         │                                    ▼                          │
                         │  ticket guard + owner Peer                                   │
                         │  ┌─ /hello /apps /launch          → L2 start（本层决策边）   │
                         │  ├─ /ide/inbox|/result            → L4 inbox 运输            │
                         │  ├─ /api/*  → sharedFetchHandler  → Host /api                │
                         │  ├─ /render|/asset → readResource → Host 静态/资源           │
                         │  ├─ /web/*  → findRoute → readResource | loopback http       │
                         │  └─ /ws     → upgrade → Host /api/remote.mux                 │
                         │                                                              │
                         │  发现：写 ~/.dsh/dsh-ide-endpoint.json（port+ticket+paths）   │
                         └──────────────────────────────────────────────────────────────┘
```

L3 今天的产品身份是 **HTTP 反代门 + 磁盘发现 + owner Peer 借用**，不是 Host 一等「编辑器 Peer」会话面。

---

### A. 已干净（勿再打回）

| # | 项 | 证据 |
|---|---|---|
| A1 | open-path / `forceFocus` 属 Peer | `open-path.mjs`、`open-routes.mjs`；Launch 无 HTTP body |
| A2 | 无 Peer spawn / materialize / folder memory / fixOut | 边界探针 + 源码 |
| A3 | autoLaunch 无墙钟 | `whenWebServerPort` → `onPeerReady` → L2 stamp |
| A4 | 票仅 Authorization | `ticket.mjs` + `probe-auth-header` |
| A5 | L1 不 import L2；经 Door 调 launch | catalog + LAYERS |

---

### B. 纸糊 / 软降级（卫生轮 · 已撕）

| # | 问题 | 根因 | 状态 |
|---|---|---|---|
| B1 | `ensurePeer`/`ensureHandler` catch→null | 重建失败仍假装可服务 | **已改** throw→Door 503 |
| B2 | `registerProvider` catch→undefined | boot 软吞 | **已改** throw |
| B3 | launch 全 502 | 掩盖 stamp/install | **已改** `mapLaunchFailure` |
| B4 | 无 Door 串行 | L2 删 coalesce 后缺口上移 | **已改** `launch-busy` 409 |
| B5 | `auth: anonymous` 易误解 | Host token ≠ Door 票 | **已注**（Door 自 guard） |

---

### C. 线合同漂移（卫生轮 · 已对齐）

| # | 问题 | 根因 | 状态 |
|---|---|---|---|
| C1 | IDE `launch` 注释 focus、体无 focus | omit=ensure-only | **已改** `focus: true` |
| C2 | `IDshHello` 与 Door hello 不一致 | 类型滞后 | **已改** `appDir\|null` + `installOk` |
| C3 | 在线 probe 名/义不符 | 文档漂移 | **已改** 注释 |

---

### D. 卫生杂项（已清）

| # | 问题 | 状态 |
|---|---|---|
| D1 | attach/createDoor 无用返回 | **已删** |
| D2 | 乱码注释 | **已清** |
| D3 | README peer 图不全 | **已补** |
| D4 | auth probe 绕 barrel | **已改** |

---

### E. 结构性残留（方案 D · 已解 / 降级）

| # | 问题 | 状态 |
|---|---|---|
| E1 | 三面一体「连 Host」 | **已解**：`createEditorPeer` + Origin 直连 Host；无 owner 借用反代 |
| E2 | `/web` 双转发 | **已解**：产品路径删除 `/dsh-ide/web` loopback |
| E3 | 磁盘 endpoint 含 ticket | **已解**：endpoint v2 无票；credential 独立文件 |
| E4 | 票→owner 叠床 | **已解**：`principal.kind: 'editor'` + `DshEditor` |
| E5 | 端口就绪靠 trap | **降级为 Host 非 L3 项**（仍 `when-port`；待 Host listening 事件） |
| E6 | 状态机 DoorUp 三跳 | **已解缩跳**：契约 `PeerLive` 替换 `DoorUp` |
| E7 | inbox HTTP 长轮询 | **已解为 EditorPeer 控制面方法**（auth required）；L4 ask/take/complete 语义保留；非旧 Door 表 |
| E8 | launch 与数据面同门 | **已解**：控制面方法 vs Origin→Host 数据面分离 |
| E9 | 无 IDE 会话对象 | **已解**：`createEditorPeer` / `EditorPeerHandle` |
| E10 | 活 Host 未 reload | **运维**（须 reload 插件 + 匹配 Desktop connection） |

---

### F. 根因分层（不要在症状层打补丁）

| 层 | 根因一句话 | 典型症状 | 错误治法 |
|---|---|---|---|
| F1 合同 | Host 没有「Editor 专用 Peer」产品面 | 三面转发、磁盘票、anonymous+guard | 再加一条 HTTP 旁路 |
| F2 发现 | 会合点是文件不是会话 | endpoint 竞态、expectPort、chmod | 多写几个 stamp 文件 |
| F3 身份 | IDE 只能借 owner，不能成为主体 | 票+owner 双轨 | cookie 进渲染进程 |
| F4 生命周期 | 端口/Peer/Origin 无单一 dispose 树 | trap、半开 Door、重连语义分裂 | 定时器轮询 port |
| F5 边界 | L3 越俎代庖变「万能代理」 | door.js 膨胀、双转发 | 把 L2/L4 逻辑搬进 door |

**卫生轮只拆了 F5 上的纸糊（软 null、错码扁平、busy）。F1–F4 必须用架构分叉回答。**

---

### G. 方案对照（含方案 D）

与 L2 的 α–ε 不同：L3 **没有**多套 borrow 产品路径可选；分叉是「门的形态」。

| 方案 | 一句话 | 优点 | 代价 / 风险 | 与约束 |
|---|---|---|---|---|
| **α 永驻 Door** | ~~关闭~~ | — | — | **已拒选** |
| **β 瘦门** | 过渡战术（非终态） | — | — | 不单独作为产品终态 |
| **γ 双轨长期** | Door HTTP + EditorPeer 并行 | — | **退化车道** | **禁止** |
| **δ 方案 D（已选产品路径）** | Host 一等 **EditorPeer**；发现/鉴权/invoke/inbox 同一会话；旧 Door HTTP **退役** | 对准 F1–F4 | Desktop 须同合同；fail-closed | **仓内 lib + Desktop asar 已同步 createEditorPeer** |
| **ε 命名管道/自定义传输** | 自研 IPC | — | 第二控制面 | **禁止** |

#### 方案 D 定义（钉死）

**EditorPeer = Host 承认的 IDE 会话主体**，至少具备：

1. **身份**：Principal 为 `editor`（或等价），不再长期「借 owner + 自签 DshIde 票」作为产品主路径。  
2. **发现**：Host 启动/插件 apply 时挂载或回传连接句柄；**产品路径不依赖** `dsh-ide-endpoint.json` 持票（文件最多残留调试）。  
3. **调用面**：render/api/asset/mux/inbox/result/launch 收成 Peer 方法或单一多路复用通道（可以是现有 mux 语义），而不是 11 条 HTTP 路由表 + 双转发。  
4. **生命周期**：Peer abort ≡ DoorDown；与 `OriginUp`/`MuxLive` 的映射变短（理想：PeerLive 覆盖今日 DoorUp+部分 Origin）。  
5. **边界不变**：仍不 spawn Electron；仍不 `tools.register`；L2 只收 `start`；L4 只经 inbox 语义（运输可换）。

#### 方案 D 解决 / 不解决

| 靶心 | D 是否解决 |
|---|---|
| E1 三面一体 | **是**（收成会话） |
| E2 双转发 | **是** |
| E3 磁盘票 | **是**（产品路径） |
| E4 身份叠床 | **是**（Editor 主体） |
| E5 port trap | **部分**（若挂载不经 webServer.port；否则仍要 Host listening 合同） |
| E6 状态机三跳 | **减跳**（不能消灭 Origin，壳仍要本机代理时可保留一跳） |
| E7 inbox 形态 | **运输可换**；L4 合同（ask/take/complete）保留 |
| E8 launch 同门 | **变为 Peer 方法**；语义保留 |
| E9 无 IDE 会话对象 | **是**（定义性） |
| L2 stamp / code.lock / 编译 | **否**（仍属 L2/IDE） |
| 方案 D 落地前的活 Host reload | **否** |

#### 方案 D 分期（已完成）

| 期 | 内容 | 状态 |
|---|---|---|
| D0 | 合同草案 + 账本钉死 δ | **完成** |
| D1 | Host `createEditorPeer` + 插件挂载 + 无票 endpoint | **完成** |
| D2 | 控制面 session；删 `/web` loopback；door 退役 | **完成** |
| D3 | IDE PeerLive 切面；探针绿；文档收口 | **完成**（在线需 reload Desktop+插件） |

**反模式（D 实施中禁止）：** 新 Peer 已通仍保留旧 HTTP 门「以防万一」并两边写票；渲染进程持新凭据；为 D 再下 `.build/electron`。

---

### H. 结论

1. **已选 δ / 方案 D**；α 关闭；γ/ε 禁止。  
2. **L3 终态 = EditorPeer**：Host `createEditorPeer`、无票发现、控制面 session、Origin 直连数据面。  
3. E5（listening 事件）显式降级为 Host 合同项，不挡 L3 收口。  
4. 在线绿需 **reload Host 插件 + Desktop 同合同 connection**。

## 2.1 第一层收口（质量纲领 · 阶段 1 硬化）

范围（只此层）：文档术语、壳阶段可观测、主题单轨、host-asar 死轨删除；禁止项（整树 chat / shadow DOM / body 观察兜底）未做。

| 判据 | 证据 |
|---|---|
| 文档术语 | 产品文档钉「无 IDE harness」；`CLOSURE` 无 host-asar 回退文案 |
| 壳阶段可观测 | `data-dsh-shell-stage` 含 `failed`；`dshShellStage` 可解析 |
| 主题单轨 | ThemePresenter 仅写 `__DSH_IDE_THEME__` 根；CSS 安装改写 |
| host-asar 死轨 | `dshClientAssetSource` 恒 in-tree；probe-host-asar-guards |
| 离线门 | `pnpm run dsh:quality` + `pnpm run dsh:r5-check` |

下一阶段（体感 / 打磨）**不计入**第一层。L3 EditorPeer 已另表收口。

## 2.2 第二层审查（质量纲领 · 阶段 2 体感）

范围：契约 §1.1 四层 + 重构基线 §5 P0/P1。**本轮只审查**，不扩 `ide.goTo*`、不进阶段 3。

| 判据 | 结果 | 证据 |
|---|---|---|
| 自动上下文 | **DONE** | `agent/auto-context.mjs` ← `ide.context`；写后 `ide.format` + 诊断回灌/spill |
| 显式附加 `@` | **DONE** | F1/`compose`：`dsh.sendSelection/File/Folder/Diagnostics/Diff/Terminal` |
| 模型工具 `ide.*` | **DONE** | 仅四件：`diagnostics`/`openFile`/`showDiff`/`buffers`（`probe-ide-tools-contract`） |
| `ide.format` 非模型工具 | **DONE** | inbox 钩子；未进 `tools.js` |
| 禁表工具缺席 | **DONE** | 无 `ide.goTo*` / `ide.selection` tool / `ide.git` tool |
| Diff 人机 Accept/Reject | **DONE** | F1 `dsh.acceptProposedDiff` / `reject` / `list`；内存提案、重启不写盘 |
| `.dshignore`（IDE） | **DONE** | `dshIgnore.ts` + `probe-dshignore` |
| 诊断 spill / 写后 format | **DONE** | `spillStore`（>6k）+ `ide.format` |

软缺口（不挡「代码路径已齐」，体感皮肤仍可加）：

1. Composer 内 `@` 选择器 UI 不在本仓（F1/快捷键注入文本）
2. Diff Accept/Reject 仅 F1，无 Diff 编辑器标题栏按钮/专键
3. Host `grep` 仍尊 gitignore，不读 `.dshignore`

探针：`node dsh-ide-plugin/scripts/probe-ide-tools-contract.test.mjs`、`probe-dshignore.test.mjs` → OK（2026-12-06）。

## 3. 非第一/二层完成项（产品安装变换 / 下一过渡）

| 项 | 说明 |
|---|---|
| stylesheet → `__DSH_IDE_THEME__` 根 | 安装时改写全局选择器；非 chrome 守卫片 |
| shortcuts `dispatch` 围栏 | VS Code 拥键；保留 `invoke` |
| boot module drop | 删 `ui-shortcuts` / better-sidebar / inspector |
| Door → EditorPeer（方案 D） | **L3 完成**：createEditorPeer + 无票发现 + 控制面 session + Origin 直连 |

## 4. 仍可选

| 项 | 说明 |
|---|---|
| `DSH_SOURCE=<checkout> node scripts/build-dsh-client.mjs` | 正式再编一遍 lib，避免漂移 |
| 真机 CDP audit/perf | 需 Door 已启 |

## 5. 质量门

```bash
pnpm run dsh:quality
pnpm run dsh:r5-check
```
