# DSH-IDE 架构文档

> 状态：**草稿（架构 SSOT）**。本文是架构与模块边界的唯一权威源；验收报告只记录“验没验过”，不重复架构结论。
> 基线：`HEAD=3a5daa59`（2026-12-12）；本轮更新：2026-12-13。
> 范围：模块划分、进程边界、协议、资源借用、健康故障、两侧内部结构、上游裁剪、门禁。波次执行与任务清单见 [`../DSH-IDE-重构方案.md`](../DSH-IDE-重构方案.md)。
> 标记：**【已定】** 已逐条确认；**【建议】** 已给出但尚未确认；**【待定】** 后续讨论。
> 对照依据：本文结论同时对照 DSH 源码（`.build/dsh-source/`）、VS Code 源码（`src/vs/`）与 DSH-IDE 本地实现，源码路径见 §14。

---

## 1. 概述

### 1.1 定位

DSH-IDE 是 **DeepSeek Harness 的编辑器产品**：一个装载进 DSH 的 **Host 模块**，和一个只做编辑器事情的 **IDE 模块**。两者不共享运行时代码与可变状态，只通过一份逐齿定义的协议通信；IDE 模块的任何故障都不改变 DSH 的可用性。

### 1.2 基线与体量（2026-12-13 实测）

| 项 | 数值 |
|---|---|
| 基线提交 | `3a5daa59` |
| 离线门禁 | 91/91 全绿（真机验收项由用户手动关闭，不代理伪造） |
| 交付包基线 | tgz 51,477,325 B / 3,782 files；包内 app 169.7 MB（含其 `node_modules`） |
| 主 chunk | `workbench.desktop.main.js` 17.15 MB（三块上游栈 JS 合并进此 chunk） |
| 插件源码 | catalog 3 文件 / 85.9 KB；launch 20 / 97.5 KB；peer 17 / 51.7 KB；agent 4 / 30.0 KB；shared 4 / 8.6 KB |
| 前端包清单 | `dsh/client/` 82 个子项（29 符号链接 / 53 复制目录）；`lib-manifest.json` 收录 52 个入包包；11 个包有本地改动 |
| IDE 服务房 | `dshConnection` 4、`dshSurface` 7、`dshShell` 16、`dshAccount` 3、`dshEditorAi` 3；`contrib/dsh` 43 个 TS 文件 |

### 1.3 现状构成

```
DeepSeek Harness（宿主进程，自带 Electron 运行时）
   │  spawn（DSH_PARENT_PID 握手）
   ▼
DSH-IDE 主进程（自己的 Electron app，借用宿主那份 Electron 二进制）
   │
   ▼
renderer / workbench
  ├── CanvasHost：Conversation / Sidebar / Rightbar
  ├── DSH client 运行时（ModuleLoader / Cordis / slots / React）
  └── VS Code 工作台（编辑器、终端、搜索、Git、调试、扩展宿主）
```

现状为单 bundle 插件 + Code-OSS 壳；目标形态见 §3。

---

## 2. 目标架构总览

### 2.1 两模块与进程边界【已定】

| | Host 模块（DSH 侧） | IDE 模块（编辑器侧） |
|---|---|---|
| 目录（现状 2026-12-14 实测） | `packages/host/`（R-06 已迁入，170 文件） | `packages/ide/`：`src/` `build/` `extensions/` `resources/` `test/` `product.json` 已迁入（P2-c，11,231 文件） |
| 目录（目标） | `packages/host/` | `packages/ide/`（见 §3.1 归属分类） |
| 进程 | DSH Host 进程内 | 独立 Electron 进程 |
| 故障后果 | 只作废本插件 fiber | 只影响 IDE 窗口 |

**落地状态**：进程边界、「相对导入图上互不引用」（T1 探针）、「原生 lint 双向拦截含 bare specifier」（T2，反证 4/4）**均已成立**；P2 物理搬迁已完成主体（P2-a～c），P2-d 收尾见 §3.2。

### 2.2 三条硬边界【已定】

1. **不 import**：两侧代码不得互相引用；`packages/ide` 不引用 `packages/host`，反之亦然。
2. **不共享运行时状态**：不共享对象、单例、内存缓存、事件总线；唯一共享物是磁盘文件与 HTTP。
3. **只经协议**：一切交互落在 §5 的 8 齿之内；协议之外新增交互必须先加齿。

**边界兜底的两级（2026-12-14 实测）**：

| 级别 | 机制 | 现状 |
|---|---|---|
| T1 静态探针 | `packages/host/scripts/probe-process-boundary.test.mjs`：在相对导入图上断言 `src/**` ↔ `packages/host/**`、`packages/host/**` → `packages/ide/**` 无跨模块引用。实跑 exit 0（src 6752 / host 170 / ide 8384） | **已落地** |
| T2 原生 lint | `eslint.config.js` 的 `no-restricted-imports`，双向禁 import，**同时覆盖相对路径与 bare specifier**；反证探针 `probe-boundary-lint.test.mjs` 实测 4/4 跨模块 import 为 lint error | **已落地**（R-29，`b91f012b`） |

### 2.3 职责划分（描述性，不入架构）

“指挥 / 后勤 / 作战”只是对工作内容的形容，不产生额外分层。

- **Host 模块（指挥 + 后勤）**：生命周期决策（起 / 复用聚焦 / 退出清理 / 单实例）、连接服务端（EditorPeer、endpoint、凭据、inbox 运输、权限策略）、能力调度（IDE-CAP 询问、自动上下文、`scm_status` Host 工具）、状态与健康、指令入口；资源借用（探测、物化、stamp、env 清理）、打包与产物校验、插件元数据、运行时助手。
- **IDE 模块（作战）**：编辑器本体，以及所有跑在 IDE 进程里的东西——主进程控制面、渲染侧服务与宿主、内置前端、引擎、构建与产物。明细见 §9。

**两条边界规则【已定】**

1. **后勤不持有物资本体**：Host 模块只负责把 `app/` 运到、校验、下令开火（spawn），不改写 app 内部。只能读 `package.json`、`out/main.js`、`out/cli.js` 做存在性校验，不解析、不裁剪、不替换。现状 `PRUNE_AFTER_BORROW` 在用户机器上 `rmSync` app 内多平台目录，违反本条，处置见 §6.8。
2. **主力携带 DSH 配发装备**：`dsh/client/`、`contrib/dsh/` 物理上跑在 IDE 进程里，来源是上游 DSH，不是 IDE 自造。单列一层“vendored DSH 表面”，登记来源版本与分叉点；既不回 Host 进程，也不允许 IDE 侧当作引擎代码随意改。

### 2.4 为什么值得多一个进程【已定】

生态主流是“不跑第二个应用进程”：`dsh-synapse` 的 patch 明确写着“复用现有 DSH server，不跑第二个应用进程”。我们反向选择，理由只有一条：**IDE 是 137 MB（不含其 `node_modules`）的 Electron 应用，它的崩溃模式——renderer OOM、GPU 进程退出、原生模块段错误——无法在 Host 进程内被隔离**。VS Code 用独立 extension host 换来“misbehaving extension cannot impact VS Code”，我们用独立 IDE 进程换同一件事。代价是协议面与生命周期复杂度，由 §5 与 §8 约束住。

---

## 3. 仓库形态

### 3.1 目标布局【已定：packages 拆分布局】

```
packages/
  host/                  # Host 模块：Cordis 插件（R-06 已迁入，169 文件）
    index.js  config.mjs
    catalog/  launch/  peer/  agent/  shared/
    cordis.patch.yml  package.json  scripts/
  ide/                   # IDE 模块：编辑器引擎 + 构建 + 产物（P2-c 已迁入）
    src/  build/  extensions/  resources/  test/
    product.json  package.json
    app/                 # 打包输入（out/main.js、out/cli.js）
```

**归属分类（2026-12-14 P2 收尾实测定案，见台账 D-13 / D-14）**：

| 归入 `packages/ide/` | 留仓库根 | 排除（不属源码搬迁） |
|---|---|---|
| `src/`（7,891 文件 / 109.6 MB）、`build/` 构建脚本、`extensions/`（4,583 / 131.6 MB）、`resources/`（117 / 10.6 MB）、`test/`（1,602 / 31.7 MB）、`product.json` | `node_modules/`、`.build/`（构建缓存与 pristine 快照）、`docs/`、仓库级 `scripts/`、`pnpm-workspace.yaml`、根 `package.json`、`.vscode/`、`.eslint-plugin-local/`、**`dsh/`**、**`vendor/`**、**`native/`**、**`client.js`**、**`preload-app.cjs`** | `cli/`（Rust crate，`target/` 约 1.3 GB 为构建产物）、`out*` 构建产物、`*-d12.log` 临时日志、`.config/`、`.devcontainer/` |

**为什么后五项留根**（原分类表曾把它们列为迁移对象，实测推翻）：

| 项 | 实测性质 | 若迁移的后果 |
|---|---|---|
| `client.js`（128 KB） | `git check-ignore` 命中 `.gitignore:90`，`git ls-files` = 0 条；内容是 DSH 模块加载产物（`window.__ModuleLoader__.load({id:'@deepseek-ai/dsh-experimental-session-inspector'…})`） | 把产物当源码搬 |
| `preload-app.cjs`（142 KB） | `.gitignore:91`，`git ls-files` = 0 条，构建产物 | 同上 |
| `native/`（93 文件） | `.gitignore:156`，`git ls-files` = 0 条；由 `scripts/link-dsh-client-tsconfig.mjs:85` 以 junction 投影 `.build/dsh-source/native` | 上游投影当源码 |
| `vendor/`（957 文件） | `link-dsh-client-tsconfig.mjs:78` 生成 junction | 同上 |
| `dsh/`（4,804 tracked） | 55 个 junction 投影上游 + `client/`（52 真实包）+ `ide-overlays/`。**`dsh/client/<pkg>/` 的 tsconfig 以「上三级 = repoRoot」为锚点**：`ui-layout/tsconfig.json:2` = `"extends": "../../../tsconfig.base.client.json"`、`:15` = `"path": "../../../vendor/cordis"`；52 包中 **37 个**含 `../../` 及以上引用 | 37/52 包 tsconfig 解析全断；须连带迁 `vendor/` + 55 junction + 改 40 行 `.gitignore` 否定包含规则 |

**`dsh/` 的定性**：跨模块共享的**构建期解析设施**，与 `.build/`、`vendor/`、`node_modules/` 同类，不是任一模块的私有源码。改动层（`ide-overlays/` + `client/` 生成物）在语义上归 IDE 模块（§9.5），物理位置留在仓库根以维持相对路径锚点。

### 3.2 迁移两步【已定】

- **P1 边界成立（已完成）**：`packages/host` 已迁入插件全量；`packages/ide` 为薄壳，引擎仍在根 `src/`，以相对路径引用。
- **P2 物理搬迁（已完成 P2-a～c，P2-d 收尾中，R-30）**：引擎源迁入 `packages/ide/`，同步全部路径基准。

**P2 子步骤与实测结果**：

| 步 | 内容 | 结果 |
|---|---|---|
| P2-a | 路径基准普查 | ✅ 已完成：`docs/S1.5-P2a-路径基准普查表.md`（539 行） |
| P2-b | 配置先行，改路径基准 + `packages/ide` 入 workspace | ✅ 已完成（AL-051 已落实） |
| P2-c | 物理搬迁 `src/` `build/` `extensions/` `resources/` `test/` `product.json` | ✅ 已完成（`e2e7e9b8`，11,231 文件 / 11,117 rename） |
| P2-d | 路径收尾 + 4 项资产定性 + 文档同步 | 见下 |

**P2-d 的实测结论（与初版计划不同）**：

初版把 `native/`、`client.js`、`preload-app.cjs`、`dsh/client/`、`dsh/ide-overlays/` 一并列为迁移对象。实测三者的性质是产物或上游 junction，`dsh/` 的相对路径锚定 repoRoot（见 §3.1 两张表），**全部留根**，共 5 项不做搬迁。台账 D-13 / D-14 记录取证。

因此「两个对等包」的验收口径修正为：**引擎源（`src/` `build/` `extensions/` `resources/` `test/` `product.json`）在 `packages/ide/`，构建期解析设施（`dsh/` `vendor/` `native/` `.build/`）共用留在根**——这是工程约束下的正确形态，不是未完成。

---

## 4. 交付形态【已定：单包内嵌】

- **一个 tgz**，包内携带 IDE app（`app/`），安装一步完成；WI-042 的“包内携带”继续有效。
- `appDir` 解析顺序：`config.appDir` → 包内 `app/` → `DSH_IDE_APP_DIR`（开发旁路）。前两级之外不得作为分发默认。
- **版本锁步**：`protocolVersion` 同时写入插件 manifest 与 `endpoint.json`；启动前比对，不一致拒绝启动并给码（`IDE-BOOT-06`）。该值锚定 Desktop 的 `release.hostProtocolVersion`（本机实测为 `5`），不另行造数。
- 不做协议兼容窗口（N/N-1）：单一消费方不维护无人测试的兼容矩阵。

---

## 5. 拉链协议（8 齿）【已定】

**定义**：拉链协议指两侧沿同一条接缝逐齿配对、每齿都有确定接口与唯一真源的通信约定；它不是一条可以任意塞入新调用的通用 RPC 通道。

| # | 齿 | 内容 | 唯一真源 | 校验 |
|---|---|---|---|---|
| 1 | 发现 | `endpoint.json`：version、host、port、peerId、instanceId、pid、idePid、borrowManifest、updatedAt | 协议定义文件 | 字段 schema |
| 2 | 凭据 | `editor-credential.json`：authScheme、credential、peerId、instanceId | 协议定义文件 | 只进 IDE 主进程；渲染进程不可见 |
| 3 | 控制面 | 9 条路由：hello / render / routes / apps / launch / startup / inbox / result / notify | 路由常量表 | 方法、状态码、错误码 |
| 4 | 数据面 | `/api`、`/assets`、`/api/remote.mux`，Origin 直连 Host | Host 既有契约 | 不经插件转发 |
| 5 | 能力 | 10 项 IDE-CAP 及入出参 schema：context / diagnostics / openFile / showDiff / buffers / format / testFailures / searchView / scmStatus / terminalTail | 能力 schema 表 | 名称与 schema 一致 |
| 6 | 人机命令 | `dsh.ide.*`（openFile / showDiff / newTerminal / statPath …）+ `command-ack` 回执语义 | 命令表 | 存在性检查 + requestId 回执 |
| 7 | 状态回写 | `ide.surface.closed`、startup 策略与 phase | 状态枚举 | 单写入者 |
| 8 | 拆卸 | 清 endpoint / credential、杀进程树、按 instanceId 代次清理 | 拆卸清单 | 代次匹配才允许删除 |

**真源规则【已定】**

- 一份文件，只含**常量、枚举、类型 / schema**；不含运行时代码、不含可变状态、不含凭据。
- 两侧构建期内联；不引入运行时共享包。
- **Peer 侧由真源生成，不手工镜像**：`dshProtocol.ts`（IDE 侧）是唯一真源，插件侧 `peer/paths.mjs` 由它生成；不再允许两份手工维护的镜像。生成产物永远对得上，不需要基线校验。
- 新增一齿必须同时改两侧与探针，否则不许合入。

---

## 6. 借用与资源清单【已定】

### 6.1 时机

- **物化只在 apply 期**（`installPrepare`）；运行期 start 只验戳，不做 hardlink。
- install 在后台执行，状态进 phase（`installing`）；IDE 启动不等待 install 之外的额外工作。
- 历史事实：现状是“每次插件加载都全量走一遍 catalog”，幂等（`reuse` / `present`），但 5 + 12 + 12 项每次都要过。

### 6.2 探查源

- **主源**：`<Desktop>/resources/app.asar/dsh/desktop-runtime.json`。该文件是 asar 成员，非 Electron 的 fs 看不到，需按 Pickle 头解析成员。
  - 本机实测：**5,083,105 B**
  - `release = { version: "0.3.0-rc.1", hostProtocolVersion: 5, nodeVersion: "24.22.3", pnpmVersion: "11.28.5" }`
  - `sharedPackages`：**390** 条 `{name, version, path}`，注释定位为 *"Host-owned package available to external plugins through a directory link"*
  - `files`：**21,985** 条 `{path, bytes, sha256, executable}`
- **次源**：`resources/runtime/versions.json`、`resources/runtime/primary-runtime/runtime.json`（现状已用，`payloadDigest` 在此）。
- **fallback**：4 个候选路径 + asar header 解析（现状 `host-peers.mjs` 的做法）降级为兜底，并在清单里记录 `origin: 'fallback'`。

官方对照：`apps/desktop/src/runtime-tree.ts` 定义 `DesktopRuntimeDescriptor` / `DesktopRuntimeFile`，`verifyDesktopRuntime` 按 sha256 全量比对；`packages/boot/app-boot/src/profile.ts` 用 hoisted linker + `autoInstallPeers: false`，让“missing peers use the runtime resolution, so every plugin shares the installation's single cordis instance instead of a duplicate”。

### 6.3 清单契约（三层）

1. **声明层（IDE 模块内，编译期唯一真源）**
   - `DshBorrowId` 联合类型：`electron | ripgrep | nodePty:conpty | node | pnpm | python | git | dshCliBin | clientModules | asar | unpacked | primaryRuntime | versionsJson | runtimeJson | shimBin`
   - `IDshBorrowEntry { required, kind, path, bytes?, sha256?, origin }`
   - 作用：表达“我要哪些 id、哪些不能少”；代码引用未声明的 id 在 tsc 即报错。
2. **实例层（Host 模块写，落公共区）**
   - `$DSH_HOME/state/dsh-ide/borrow.json`【已定】
   - 内容：`schemaVersion`、`contractVersion`、`release { desktopVersion, hostProtocolVersion }`、`entries`、`degraded[]`、`generatedAt`
   - 路径解析照 DSH `packages/util/home-paths/src/index.ts`：显式 → `$DSH_HOME`（空白视为未设）→ `~/.dsh`；归类为 `state`（可重建的派生记录）
   - 理由：两侧都能独立算出该路径，不需要谁通过 env 告知，这是“齿”而不是“绳”
3. **消费层（IDE 内单入口）**
   - `DshBorrowService`：**只在主进程维护一份**，启动时读一次、校验一次、暴露强类型 getter；启动时以 env 快照投影给界面进程，界面进程不另建服务、不重复读清单【已定】。
   - 其它代码禁止直接读 `DSH_IDE_BORROWED_*`。

**判据【已定】**：清单是唯一真相源，env 是唯一跨进程通道，两者都不是可选项。

- 主进程：**manifest 优先**。现状 `src/vs/platform/dsh/node/dshBorrowPaths.ts:43-53` 是 env 优先、manifest 兜底，顺序要反转。
- 渲染进程 / 子进程：只读 env。硬约束：渲染进程在沙箱内无 fs（`contrib/terminal/electron-browser/localTerminalBackend.ts:320-329` 注释：`Renderer/sandbox has no bare process; use the shared safe env.`），只能从 `processEnv` 快照取；pty / task / 调试器 / 扩展宿主均继承父进程 env。

### 6.4 条目种类与语义

| kind | 含义 | 由谁保证 |
|---|---|---|
| `package-skeleton` | 包目录骨架必须在（如 `node_modules/node-pty`） | 打包；缺失即致命，不得往里灌 |
| `native-binary` | 文件内容可被借用填充（可校验 `bytes`/`sha256`） | 借用 |
| `path-only` | 只需要一个绝对路径（git / node / python / shimBin） | 借用或系统 PATH |

`layout: 'asar' | 'checkout'`【已定】作为清单头等字段，目标路径由 `layout × id` 推导，不手写绝对落点。

**借用语义【已定】**：自带件缺失或版本不符才填，不做无条件覆盖。

- 包里自带的 `rg.exe`（5,429,760 B）与 `conpty.node`（291,328 B）本就可用；无条件覆盖等于把稳定自带件换成随 Desktop 升级漂移的借用件。
- 版本比对：`desktop-runtime.json` 的 `sharedPackages` 带 `{name, version}`，app 自带件的版本读其 `package.json`；两边一致则跳过，不一致才填。
- 跳过也记入清单（`origin: 'shipped'`），保持“清单 ↔ 实物”双向可核。

### 6.5 借用 = 后端借用【已定】

**本项目中“借用”一律指后端借用的单一含义**：从宿主（DSH Desktop 运行时）取**原生件、后端服务、路径**这三类东西，IDE 侧自带 UI。

- 属于借用：Electron 可执行、`node-pty` 的 `conpty` 原生件、`rg.exe`、node / pnpm / python / git 路径、pty 服务、浏览器引擎。
- 不属于借用：`dsh/client`（内置 DSH 前端）与 `contrib/dsh` 是**随 IDE 一起发布的配发装备**，见 §2.3 规则 2，走 vendored 登记，不进借用清单。
- 推论：借用的供给方只能是 Host 进程或 Desktop 运行时提供的东西；“内置浏览器”这一能力由 vendored 的 `ui-sidebar-browser` 承接展示、由 `browserUse` 承接自动化，两者都不新增借用项，但 IDE 不再自建浏览器（见 §10.2）。

### 6.6 校验三段【已定】

| 段 | 时机 | 强度 |
|---|---|---|
| install | 物化后 | `bytes` + `sha256`（学 `DesktopRuntimeFile`） |
| start | 每次启动 | `exists` + `size`；size 不符才补算哈希 |
| audit | 门禁 | 清单 ↔ 代码消费点双向：清单条目必须有消费点，代码引用必须在 schema 内 |

### 6.7 失败分档【已定】

- **硬阻断**（不写 ready、拒启）：Electron exe、`resources/app` junction、`out/cli.js`
- **可降级**（写 ready，但记 `degraded[]` 并在 UI 显示“IDE 有损”+码）：`ripgrep`、`node-pty:conpty`
- 约束：`installPrepare` 的 ok 条件必须覆盖“关键件全部到位”，现状只看 shim 和 runtime exe，见 §6.9 第一条。

### 6.8 漂移锚与裁剪【已定】

- **漂移锚**：`dshRoot + release.version + hostProtocolVersion`。不再以 `electronVersion` 为唯一锚——Desktop 升 rc 而 Electron 版本不变时，现状 stamp 不会失效。
- **裁剪**：`PRUNE_AFTER_BORROW` 搬回打包期，安装期只填不删。对照 VS Code：`build/lib/ripgrep.ts:40` 的 `getRipgrepExcludeFilter` 在打包时把 13 个平台目录裁到 1 个，运行期零裁剪。

### 6.9 现状缺陷（2026-12-13 实测，作为改造依据）

1. **戳在、货不在**：`%LOCALAPPDATA%/dsh-ide/ready-stamp.json` 写于 2026-12-12 13:49，`appDir` 指向 `~/.dsh/profiles/desktop/node_modules/dsh-ide/app`，该目录已不存在；`borrow-manifest.json` 的 5 项 `link-into-app` 全部 `missing-target-package`，12 项 `prune` 全部 `skipped`，而 `installPrepare` 仍返回 `ok: true`。
2. **目标路径与 asar 布局错位**：catalog 写 `node_modules/node-pty/build/Release/…`、`node_modules/@vscode/ripgrep-universal/bin/win32-x64/rg.exe`；实物在 `app/node_modules.asar.unpacked/node-pty/build/Release/…`（`conpty.node` 291,328 B）与 `app/node_modules.asar.unpacked/@vscode/ripgrep-universal/bin/win32-x64/rg.exe`（5,429,760 B）。`app/node_modules/@vscode/` 下只有 `sandbox-runtime`。结果是这 5 项在 asar 布局下**从未生效**，但因包里自带同款件，IDE 仍能跑，91 个探针无一发现。
3. **插件落点是 pnpm 盲区**：`dsh-ide` 不在 profile 的 `dependencies` 里（只有 `dsh-rewind-plugin`），任何一次 `pnpm install` 都会清掉它，而 stamp 不变。**修法【已定】**：把 `dsh-ide` 写进 profile 的 `dependencies`，使插件落点纳入包管理器管辖，不再靠 stamp 单写者兜底。
4. **借用从未真正胜过自带件**：5 项 `link-into-app` 因第 2 条全部落空，“包内自带件可用”掩盖了这个事实。改造后必须在 `audit-borrow` 里显式区分 `origin: 'borrowed' | 'shipped'`，否则无法回答“这次借用到底生效了没有”。

---

## 7. 健康与故障【已定】

### 7.1 状态机

单写入者：Host 模块的 launch 状态机。现有 phase：`idle / installing / install-failed / ready / launched / running / stopped / failed`。IDE 侧只回传事实（closed、inbox 结果），不改写 phase。

### 7.2 错误码

| 族 | 码 | 触发 |
|---|---|---|
| IDE-BOOT | 01 app 缺失 / 02 stamp 失效 / 03 borrow 安装失败 / 04 spawn 失败 / 05 入口目录无效 / 06 协议版本不匹配 | IDE 没起来 |
| IDE-LINK | 01 端口未发布超时 / 02 凭据不匹配 / 03 控制面 401·403 / 04 launch busy 409 | 起来但连不上 |
| IDE-RUNTIME | 01 进程中途退出 / 02 renderer 空白或无响应 / 03 inbox 超时 | 连上后损坏 |

### 7.3 展示与开关

- 位置：DSH 插件详情页的 **IDE 运行时组件行**，行内显示“故障 + 码 + 一句原因”。
- DSH 会话菜单保留入口；点击时提示同一码，不静默失败。
- **故障态 ≠ `disabled`**：故障不改写 profile 配置；开关只表达用户意图。重试 = 用户点“重试”（等价于关再开）。
- 保留最近 3 次故障记录；**不自动重启**。保留最近 3 次故障记录；不做 VS Code extension host 式退避重启（现状单实例锁 + Host 退出钩子按“退出即清理”写）。

### 7.4 隔离能力的诚实边界

Host 模块与 DSH 同进程。`cordis-host-runner` 的 guard 能隔离：同步抛出、未捕获异步拒绝、注入失败、服务注册冲突。**不能隔离**：OOM、原生模块段错误、事件循环长时间阻塞。后者仍会拖垮 Host，不得在文档或 UI 中承诺“绝不连坐”。

---

## 8. Host 模块内部【已定：沿用 L1–L4】

| 层 | 路径 | 允许 | 禁止 |
|---|---|---|---|
| L1 Catalog | `catalog/` | 菜单、`__DSH_IDE__` 桥、locale、启动入口 | 持凭据、borrow、`tools.register` |
| L2 Launch | `launch/`（含 `borrow/`） | apply 期借用与 stamp、spawn / focus、进程树清理、`appDir` | 热路径 materialize、Mux / RPC、`tools.register` |
| L3 Peer | `peer/` | EditorPeer 挂载、无票发现、控制面方法、凭据文件、inbox 运输 | spawn Electron、拼 systemPrompt |
| L4 Agent | `agent/` | `scm_status`（HOST-TOOL）、自动上下文、IDE-CAP inbox 询问 | 决定 cold / focus、写 borrow manifest、import Launch |

**依赖方向**：`L1 → 控制面 HTTP → L3 → L2 start`；`L4 → L3`（inbox 语义）；`L4 ↛ L2`。装配只在 `index.js`。

**隔离与共存纪律**（沿用 `packages/host/LAYERS.md`）：

- Host 故障不得拖垮 Desktop Host；同步抛错只应导致本插件 enable 失败。统一走 `shared/host-safe.mjs`（`reportPluginFault` / `hostSafeCallback` / `hostSafePromise`），不得 `queueMicrotask(throw)` 或未处理异步拒绝。
- 共存基线 B1/B2/B3：装好 `dsh-ide` 后，Desktop DSH、兄弟第三方插件、IDE 内的 DSH 界面三者必须都可用；插件只做增量，不移除 / 禁用兄弟插件，不改写它们的 `node_modules`，不把 Host 核心种进 profile 根；菜单与槽位保持 `dsh-ide.*`。
- 注销合同：插件加到 Host 既有对象上的一切，dispose 时全部撤回（连接变更、退出钩子、会话路由、访问策略、systemPrompt 上下文、发现文件）。一次 `webServer`/`connection` 抖动只重跑该代注入范围，不得 dispose 外层 scope 持有的 Launch 控制器。
- 能力归属：DSH 既有工具走 `tools.register` HOST-TOOL；仅 IDE 环境可用的能力走 IDE-CAP（inbox / `dsh.ide.*`），不进共享注册表；编排 / 确认 / 子代理工具为 DROP。

---

## 9. IDE 模块内部

### 9.1 三子面与服务房

| 子面 | 位置 | 职责 |
|---|---|---|
| 主进程控制面 | `src/vs/platform/dsh/` | DshLink、DshOrigin、父进程生命周期、窗口还原、借用清单读取 |
| 渲染进程 | `src/vs/workbench/services/dsh*`、`src/vs/workbench/contrib/dsh/` | 服务与薄宿主、命令、能力、编辑器 AI |
| in-tree client | `dsh/client/` | 会话 UI 与槽位运行时；`lib/` 为运行时真源 |

服务房：`dshConnection`、`dshSurface`、`dshShell`、`dshAccount`、`dshEditorAi`、`dshCapabilities`（§9.8）。

### 9.2 DSH 官方前端六层模型（读 `dsh/client` 的地图）

官方前端不是“一个应用”，而是一棵插槽树 + 一条服务总线，一层一层拼出来的。

| 层 | 包 / 机制 | 作用 |
|---|---|---|
| 0 宿主页面 | `index.html` 内联 `__DSH_BOOT__`（模块表 + batch 清单） | 声明要加载哪些包、从哪些 URL 拿 |
| 1 模块加载器 | `@deepseek-ai/dsh-client-modules`，装 `window.__ModuleLoader__` | 按 id 找包、按依赖顺序执行、缓存结果；解析 `require("@deepseek-ai/cordis")` / `require("react")` |
| 2 服务总线 | cordis（browser face） | 每包是 `inject=[...]` + `apply(ctx)` 插件；包间不互相 import，只通过 `ctx.xxx` 拿服务 |
| 3 插槽契约 | `ui-slots`，`SlotMap` | 一次 `register` = 交一个组件 + 声明子槽位；**声明即独占渲染权** |
| 4 布局骨架 | `ui-layout` 的 `AppFrame` | 注册进唯一的 `root` 槽位，画三列网格，声明六个子槽位：`sidebar` / `main` / `rightbar` / `shell.bottom` / `shell.overlay` / `shell.leading`；提供 `ctx.layout` 与主题投射 |
| 5 业务部件 | `ui-conversation` / `ui-chat` / `ui-sidebar` / `ui-session` / `ui-settings-*` / `ui-trajectory` / `ui-tool` … | 各自注册进某个槽位 |
| 6 基础件 | `ui-primitives` / `ui-theme` / `ui-renderer` / `ui-dockkit` / `ui-responsive` | 按钮菜单弹层、配色、block 渲染、停靠、响应式 |

两条横切：`connection` / `remote-connection`（RPC 与连接状态）；`store` / `config`（状态座与订阅）。

启动时序：载入 HTML → 读 `__DSH_BOOT__` → 装 loader → 执行官方 web shell（创建 cordis 树）→ 执行 bootstrap 批次 → cordis 按依赖顺序启动各包 → 部件往插槽里填出界面。

### 9.3 官方与 DSH-IDE 对照

| 层 | 官方 | DSH-IDE | 差异 |
|---|---|---|---|
| 0 宿主页面 | Desktop `index.html` | 同一个，启动前过滤 4 个冲突模块 | 删注册不删字节 |
| 1 模块加载器 | `dsh-client-modules` | 同一个（bootstrap 也从 Host 拿） | 无 |
| 2 服务总线 | cordis | 同一个 | 无 |
| 3 插槽契约 | `ui-slots` | 同一个 | 无 |
| 4 布局骨架 | `ui-layout` | **壳接管**，见 §9.4 | 整层替换 |
| 5 业务部件 | 会话 / 侧栏 / 设置 / 轨迹… | 52 个本地副本，11 个改过 | 适配 |
| 6 基础件 | primitives / theme / renderer | 同上 | 适配 |

**只有第 4 层是“换”，第 5、6 层是“改”，第 0–3 层原封不动。**

IDE 独有的部分：`contrib/dsh`（Chat ViewPane、设置编辑器、侧栏编辑器、状态栏、主题同步、命令、快捷键）、`services/dsh*` 服务层、IDE-CAP 十项能力，以及整个 VS Code（编辑器、终端、搜索、Git、调试、扩展宿主）。

**删掉的 4 个模块**（`filterDshBootManifest` 只从 `entries` 删，batch URL 保持字节一致，否则 Host 按精确 URL 供包会整批 404）：

- `@deepseek-ai/dsh-client-ui-shortcuts`（快捷键速查表 + 编辑快捷键 UI）
- `dsh-better-sidebar`（第三方侧栏增强）
- 两个 `@deepseek-ai/dsh-experimental-inspector` 实验性调试面板

**三个已知隐藏耦合**：

1. `ui-layout` 只保留 `src/`、不产出 `lib/`，列宽常量被壳引用；上游改默认值 IDE 被动跟随。
2. `ui-reference` 的 `SessionDrop` 跨层注册到 `shell.overlay`，该槽位现由壳渲染，重构时链路容易断。
3. 被删模块的代码仍留在 Host 的 batch 字节里，只是不执行；`ui-shortcuts` 的体积一分没省。

### 9.4 壳接管：删除 compose-shell，overlay 改造 AppFrame【已定 · 已执行 2026-12-14】

**决定**：删除 `dsh/client/compose-shell/` 整个目录，不再自维护替身壳；改为用改动层（§9.5）直接改造 `ui-layout` 的 `AppFrame`。接受由此带来的“与上游永久分叉、需人工跟随”的维护成本。

**为什么必须换壳**：官方 `AppFrame` 假设自己独占整个窗口——它管三列 grid、拖拽手柄、列宽求解、响应式折叠和槽位位置。IDE 里 DSH 前端只占三个面板，若保留 AppFrame 会形成两层布局套娃：宽度算两遍、拖拽争抢、折叠冲突。官方 `root` 槽位只允许一个占用者，替换“谁注册 root”不需要改任何部件。

**硬约束：接管渲染，不接管服务。**

- `ctx.layout`（`ui-layout/service.ts`，94 行）必须原样保留：部件靠它报告宽度、选主面板。禁止顺手自己实现一套 `ctx.layout`，否则把“渲染分叉”扩大成“契约分叉”，部件静默失配且无报错。
- 槽位声明、locale 注册、主题投射留在 `ui-layout/index.ts`，不改写。

**改动层分级**：

| 文件 | 分级 | 说明 |
|---|---|---|
| `ui-layout/src/client/AppFrame.tsx`（351 行） | `fork` | 整文件替换为 portal 渲染器；上游一改需人工判断吸收 |
| `ui-layout/src/client/index.ts`（246 行） | `patch` | 保留官方注册逻辑，只改渲染出口 1–2 处 |
| `ui-layout/src/client/AppFrame.module.css`（354 行） | `patch` | 只留填充 / 滚动样式，删掉三列轨道规则 |

`ui-layout` 恢复产出 `lib/` 并重新进 `lib-manifest.json`（现状“只带源码不带产物”是为整层替身而设）。

**拆除清单**：

| 对象 | 处置 |
|---|---|
| `dsh/client/compose-shell/` 目录 | 删除 |
| `scripts/build-compose-shell.mjs` | 删除 |
| `scripts/build-dsh-client.mjs` | 移除 compose-shell 调用、跳过逻辑、清单条目与注释；`ui-layout` 恢复入包 |
| `scripts/dsh-quality.mjs` | 移除 compose-shell 质量检查项 |
| `scripts/dsh-stage-client-runtime.mjs` | 移除打包阶段 compose-shell 处理 |
| `scripts/dsh-stage-slim-app.mjs` | 移除相关瘦身规则 |
| `scripts/overlay-dsh-client-into-source.mjs` | 移除“compose-shell 不覆盖 ui-layout”的注释与特例 |
| `lib-manifest.json` / `CLOSURE.md` / `README.md` | 重写“ui-layout 永远走 compose-shell”那段 |

**三条缓解措施**（落地在改动层机制内）：

1. **基线指纹**：overlay 记录“这版 `AppFrame.tsx` 基于哪个 commit”；上游变了直接报“需适配”，不默默覆盖。
2. **上游 diff 摘要**：脚本输出“上游新版 vs 基线版”差异摘要，人工决定吸收，不要求自动合并。
3. **壳的回归探针**：三列宽度、portal 挂载点、六个槽位齐全、`ctx.layout` 正常报告——必须有探针，否则改错了界面上看不出来。

### 9.5 改动层机制（三件套）【已定】

**形态**：

```
dsh/
  client-baseline.json # 上游基线哈希封存（dshTag + dshCommit + 每包每 src 文件 sha256），不落盘上游字节
  # 说明（D 类更正，BLOCK-03 裁决）：原「vendor/client/ 干净上游只读，同步而来」改为哈希封存。
  # 理由：实测 packages/client/*/lib/ 共 82 包、90 MB，落盘入库与「体积小」纪律冲突，且入的是 git 历史。
  # 现改为：改没改用哈希比（client-baseline.json），能否重建靠 scripts/seal-client-baseline.mjs 先验哈希。
  # 封面 = src（上游不发行 lib）；参照物必须是 pristine clone `.build/dsh-upstream`
  # （scripts/fetch-dsh-upstream.mjs，sparse packages/client，pinned commit）。
  # 不能用 .build/dsh-source：它在每次构建前被 overlay-dsh-client-into-source.mjs 换成 dsh/client 的副本，
  # 对它做 diff 只能得到「上次构建之后的改动」（实测把 13 包 45 文件误报成 5 包 11 文件，见台账 D-04）。
  # 这同时解决「两台机器同 commit 产不同 client」的问题。
  ide-overlays/         # 唯一允许手改的地方
    client/<pkg>/<相对路径>...   # R-14 已搬迁：13 包 45 文件（与 registry 逐文件同哈希）
    client-overlays.json
  client/               # 生成物，可随时删掉重建，不手改
    lib-stamp.json      # 每个 lib/ 是从哪份 src 树构建的（build-dsh-client 写；probe-client-lib-freshness 校验）
```

构建四步：`sync` 拉干净上游 → `overlay` 逐文件覆盖生成 `client/` → `build` 编译出 `lib/` → `verify` 比对清单与实物。

**分级规则**：

- `patch`：小粒度补丁，只改几行，上游小改可人工合；记录基线 commit + 文件指纹。
- `fork`：整文件替换，上游一改就要人工判断；必须登记分叉原因。
- 实测分级（2026-12-13，台账 D-04）：13 包 / 45 文件中 39 个是 `patch`（改上游已有文件）、6 个是 `fork`
  （上游没有的新文件：`ideBridge.ts`、`floatingPortalRoot.ts`、`PluginsSettingsLink.tsx`、
  `StartLauncherButton.tsx` + `.module.css`、`GuideLauncher.tsx`），逐文件清单见 `dsh/ide-overlays/client-overlays.json`。
  `AppFrame.tsx` 的整文件接管属 R-16，当前尚未发生。

**两条清理项**：

1. 【R-15 已落实 2026-12-14】三个“编译后打字节”的补丁（`_patch-ide-shell-chrome-libs.mjs`、`_patch-settings-embed-libs.mjs`、`_patch-connection-publish.mjs`）经核验本就只读（0 处 `writeFileSync`），已与 `patch-client-env-defines.mjs` 合并为单一验证器 `scripts/verify-client-overlays.mjs`（只断言，不改字节）；唯一仍在写产物的 `scripts/_tmp-patch-nav-lib.mjs` 已删除。压缩后的字节上游一升级就静默失效，不许留在产物层。
2. 【R-15 已落实】`{}.DSH_CLIENT_*` 坏掉的常量替换属于构建配置 bug，已从构建配置根（`build-dsh-client.mjs` 的 `officialClientEnv()` → client tsdown env）修掉；`verify-client-overlays.mjs` 只做残留断言，不留补丁层。

**`src/vs`（VS Code 上游文件）不套改动层**：`dsh/client` 是 vendored 副本（有干净上游可对照，同步是“先删后拷”覆盖式），`src/vs` 是整个 VS Code 仓库的 fork（同步走 `git merge`，git 三方合并已承担保护）。给 fork 仓库再维护一份干净基线是重复成本。`src/vs` 的纪律见 §9.7。

### 9.6 干净包运行时从宿主读【已定】

`lib-manifest.json` 给每个前端包标 `source: 'host' | 'in-tree'`：

- **未改动的包（clean）**：`source: 'host'`，运行时从 Host 读取，不进 IDE 包。**R-19 实测（2026-12-14）**：38 个包；暂存客户端树 27.48 → 14.61 MB（-12.87 MB）；tgz 51 482 458 → 46 202 137 B（-5 280 321 B / -10.26%，文件数 3 782 → 2 800）。原「约 40 个 / 约 14 MB / 37 MB」为估算，按实测记：包数 38，客户端树接近估算，tgz 只到 46.2 MB（打包已压缩，且同期删掉 compose-shell）。
- **后续实测（2026-12-14，R-20/R-22/R-23 之后重打）**：tgz **41 242 960 B / 2 399 文件**；主 chunk **17 226 586 B**。取数：`(Get-Item packages/host/dist/dsh-ide-1.0.0-dev.2.tgz).Length`；`tar -tzf` 计数。口径：含末行、含全部包内条目。详见 `docs/known-issues.md` BLOCK-10R。
- **改动包**：`source: 'in-tree'`，留在树内，走 §9.5 改动层编译进包。**实测 14 个** = 原 13 个分叉包 + R-16 起转为分叉的 `ui-layout`。
- **manifest 形状**：`packages` 保持字符串数组，含义收窄为 in-tree 子集；`sources` 覆盖全部已构建包；`hostPackages` 是 host 子集。这样 native shell / stager / 探针的既有读取面不变，分包仍可机械核验（`scripts/audit-borrow.mjs`）。
- **宿主读取失败降级码**：`DSH_IDE_HOST_ASSET_UNREACHABLE`（clean 包取不到，升级或重试）与 `DSH_IDE_CLIENT_ASSET_MISSING`（两边都缺，安装不一致）。`error.name` 即码。
- 代价：未改动包的界面行为随宿主版本被动漂移，IDE 不能单独修它们的 UI。接受前提：已有严格锁步 + 协议不匹配拒启，该策略与第 0–3 层“本来就在宿主”一致。

### 9.7 上游台账与 stock 纪律

**台账【已定】**：一份 JSON 由脚本生成，MD 从它渲染；不手写。覆盖九类：

| 类 | 内容 |
|---|---|
| 1 前端 UI 包 | `ui-*` 系列 |
| 2 骨架神经包 | `modules` / `connection` / `remote-connection` / `hmr` / `script-realm*` / `locale` / `resources` / `shortcuts` / `store` / `config` / `web` / `file-upload` / `product-analytics` |
| 3 注入清单 | `package.json` 的 `dsh.client.inject`（10 项，含两个 `dsh-api-*-controller`） |
| 4 插件 peer 依赖 | `dsh-subprocess` / `schemastery` / `dsh-tools` |
| 5 借用资源 | §6.4 的 15 项后端借用 |
| 6 构建期快照 | `.build/dsh-source`（tag `dsh-v0.3.0-alpha.1`，commit `741a7ae1…`） |
| 7 协议真源 | §5 的单份协议文件 |
| 8 stock 改动 | `src/vs` 内改动的 VS Code 文件 |
| 9 运行时挂载 | web shell `assets/index-*.js`、bootstrap 批次、`__DSH_BOOT__`、`__DSH_REMOTE_ACCESS__`、`__DSH_CONTACT_CONFIG__`、cordis(browser face)、react——不进包，运行时从 Host 拿 |

每条记录：名称、上游与版本锚、本地形态（link / copy / fork / own）、位置、体积、同步方式；`fork` / `patch` 必填原因与基线。

**借用清单不并入台账**：台账是开发期静态数据，借用清单是安装期动态生成，生命周期不同。

**`src/vs` stock 纪律【已定】**（不套改动层）：

1. 优先入口替换：注册自己的服务、加装配行，不改 VS Code 方法体。
2. 必须改时：打 DSH 版权头并登记台账（文件、原因、对应上游版本）。
3. 门禁：stock 目录出现 DSH 版权头但台账未登记 → 检查报红。

**同步脚本两处缺陷（2026-12-13 实测，待修）**：

1. `sync-dsh-client.ps1:7` 默认 `Ref = 'dsh-v0.2.3-alpha.4'`，落后于 `SOURCE.md` 记录的 `dsh-v0.3.0-alpha.1`；不带参数跑同步会把前端包退回两个版本之前。
2. 包名单硬编码 51 个，与 `dsh/client` 现有 82 个子项不一致；名单与实物脱节、过时无人知晓。台账脚本化后此名单由清单生成取代。

### 9.8 服务房内部分层【已定】

- **`dshShell` 拆五簇**：`shell-runtime` / `client-assets` / `theme` / `shortcuts` / `layout`，各成独立目录，不再混在一个服务房里。
- **能力执行侧归服务层**：`contrib/dsh/browser/capabilities` 的执行类 `DshCapabilityHandlers` 收进 `services/dshCapabilities`；`contrib` 只留注册。
- **桥文件**：与所属房同目录，统一 `*Bridge` 命名，只暴露窄接口；不集中堆到一层。

---

## 10. 上游栈裁剪【已定：范围；建议：执行方式】

### 10.1 现状：三组能力各有两个实现

`src/vs/workbench/workbench.desktop.main.ts` 同时装配：

```
153: ./contrib/terminal/electron-browser/terminal.contribution.js
177: ./contrib/browserView/electron-browser/browserView.contribution.js
193: ./contrib/chat/electron-browser/chat.contribution.js
 51: ./contrib/dsh/electron-browser/dshOpenSettingsOnLaunch.contribution.js
```

而 `dsh/client/` 自带 `ui-sidebar-terminal`、`ui-sidebar-browser`，`contrib/dsh/` 自带聊天面板与编辑器 AI。

| 能力 | IDE 内 Microsoft 上游实现 | IDE 内 DSH 实现 | 处置 |
|---|---|---|---|
| 聊天 | `contrib/chat` 514 / 163,482；`platform/chat` 5 / 299；`inlineChat` 9 / 2,749；`inlineCompletions` 3 / 387（合计 531 文件 / 166,917 行） | `dshChatViewPane` + `dsh/client` | 拔上游 |
| 浏览器 | `contrib/browserView` 44 / 13,875；`platform/browserView` 36 / 12,606；`services/browserView` 1 / 28（合计 81 文件 / 26,509 行）；另 `extensions/simple-browser` 独立扩展 | `ui-sidebar-browser`（webview/iframe，不注入 Node） | 拔上游 |
| 终端 | `platform/terminal` 48 / 10,518；`contrib/terminal` 83 / 25,561；`terminalContrib/chatAgentTools` 64 / 20,007（挂在 terminal 下，内容属 chat agent 工具） | `ui-sidebar-terminal` + `terminalController` | UI 留、pty 借；chatAgentTools 随 chat 栈处置 |

行数为源码实测（不含 `test/`）。上游归属已经 GitHub `microsoft/vscode` 目录结构与本地文件头 Microsoft MIT 版权头双重确认；DSH 源码快照（`.build/dsh-source/packages/`）不含 `src/vs/workbench/contrib`，即 DSH 侧无壳，不产生这三块的上游实现。

### 10.2 浏览器【已定：拔上游】

- 删除 `src/vs/workbench/contrib/browserView`、`src/vs/platform/browserView`、`src/vs/workbench/services/browserView`
- 拆装配点 `workbench.desktop.main.ts:177`
- 实测 `product.json` 中不存在 browserView / simpleBrowser / playwright 任何配置项，残留清理为空问题，无需额外动作
- 保留 DSH `ui-sidebar-browser`；agent 侧浏览器自动化走 DSH `browserUse`（provider：`browser-use-runtime` / `browser-use-stagehand-native`）

**最大的一块收益在这里**：`playwright-core` 是根 `dependencies` 的直接依赖（`1.61.0-alpha-2026-06-04`），源码树实测 **12.1 MB / 109 文件**。全仓库真实 import 只有两处，都在 `platform/browserView`：`playwrightService.ts:182` 的 `await import('playwright-core')` 与 `playwrightTab.ts:7` 的类型导入。删掉三目录后该依赖可整体退役，减包量级远大于 26,509 行代码本身。

注意：`contrib/browserView` 比 DSH 侧多出的唯一能力是 agent 驱动 IDE 内浏览器的 playwright 通道（`platform/browserView/node/playwrightChannel.js`、`services/browserView/electron-browser/playwrightWorkbenchService.js`）。该通道挂在 `contrib/chat` 的 `languageModelToolsService` 上，随 §10.3 一起消失。

**`extensions/simple-browser` 处置【已定：保留壳、换承接方】**

- 它的价值不是 webview，是 `enabledApiProposals: ["externalUriOpener"]` 与激活事件 `onOpenExternalUri:http/https`——**外部链接不交给系统浏览器**这条产品行为由它承载。
- 改造：`externalUriOpener` 的落点从“自带 webview 面板”改为“打开 DSH 浏览器 tab”；自带 webview 实现退役。
- `simpleBrowser.show` 命令 id 保留【已定】，行为改为打开 DSH 浏览器 tab，避免用户习惯与快捷键绑定断裂。
- 删除它等于让外链回落到系统浏览器，与“内置浏览器统一到 DSH”的目标相反，不采纳。

**前提待验证**：`externalUriOpener` 要把 URL 交给 DSH 浏览器 tab，需要该 tab 能接受“打开指定 URL 并导航”的外部指令。`ui-sidebar-browser` 的 README 只描述了侧栏 tab、原生导航历史与 webview/iframe 宿主，未提及可被外部命令导航。动手前必须先确认这条通路；不通则 `externalUriOpener` 无处落地，外链仍会落系统浏览器。

### 10.3 聊天骨架【已定：接口级剥离待办（2026-12-14 降级）】

范围：`contrib/chat`、`contrib/inlineChat`、`contrib/inlineCompletions`、`contrib/terminalContrib/chatAgentTools`，以及 `contrib/dsh/browser/dsh.contribution.ts:28-37` 列出的 DI 桩（`inlineChatSessionServiceStub`、`nullMcpGalleryManifestService`、`nullCustomizationMarketplaceService`、`nullChatProductServices`、`agentHostCustomizationService`）。


**2026-12-14 降级记录（BLOCK-08S）**：本节原定「连根拔」。反向依赖实测显示 `contrib/chat`
被 **43 个 `chat/common` 模块 / 205 个符号**编译期引用（`tasks` / `terminal` / `debug` /
`notebook` / `markers` / `scm` / `search` 直接读 `ChatAgentLocation`、`ChatModeKind`、
`ChatContextKeys` 等类型与常量），远超「3–5 个服务接口」，无法用运行时 stub 消掉。

因此性质**降级为「接口级剥离待办」**：

| 已完成（UI / 工具侧） | 文件数 | 提交 |
|---|---:|---|
| `contrib/inlineChat` | 12 | `70b37ef4` |
| `terminalContrib/chatAgentTools` | 114 | `b55daddd` |
| `contrib/browserView` ×3 + `contrib/canvases` | 152 | `01b5282d` |

**骨架 `contrib/chat` 仍在**：995 文件 / 13.86 MB / 312 960 行 ts；`workbench.desktop.main.ts:188` 仍引用。
登记为 **S5 候选**。**功能冻结**：不再接新功能、不再修 bug，唯一去向是删除或剥离。

事实依据（2026-12-13 原始记录，**2026-12-14 已限定范围**）：DSH **自己的** contrib（`src/vs/workbench/contrib/dsh/**`）对 `ILanguageModelToolsService` / `IChatService` / `IChatAgentService` 的引用为 **0 命中**。但这只说明「DSH 不直接依赖」，**不等于**「整包可以删」——BLOCK-08S 的反向依赖实测显示：**上游** contrib（`tasks` / `terminal` / `debug` / `notebook` / `markers` / `scm` / `search`）通过 **43 个 `chat/common` 模块 / 205 个符号**在编译期依赖 chat（`ChatAgentLocation`、`ChatModeKind`、`ChatContextKeys` 等类型与常量）。因此「186k 行没删干净」的结论**不成立**，正确表述是「UI/工具侧已剥离，骨架仍被上游主干编译期引用」。

**`chatAgentTools` 处置【已定】**：20,007 行整体删，不拆出保留“终端命令解析”部分。理由：`AutoApprove` / `AgentSandbox` / `BlockDetectedFileWrites` / `ShellIntegrationTimeout` 等设置的存在意义就是让 AI agent 在 VS Code 终端里跑命令；chat 栈拔掉后它们没有消费者，DSH 的 agent 跑命令走自己的 `terminalController`。连带清理：

- `terminal/terminalContribExports.ts:44-86` 中 chatAgentTools 相关枚举项与 `terminalChatAgentToolsConfiguration` 配置节点；
- `browserView/electron-browser/tools/browserTools.contribution.ts` 对 chatAgentTools 的引用（随浏览器删除一起消失）。

**执行前提【建议】**：先做 P0 只读清点（不动代码）：列出所有 import `contrib/chat` 服务的文件、仍可达的入口、空转的桩。理由：`workbench.desktop.main.ts:193` 仍在装配，DI 图未断。

### 10.4 终端【已定：不借用，保留 VS Code 终端 + 本地 pty】

**结论：不借。** 这是逐项算过体积后的否决记录，不是遗漏。

**体积账（实测）**

| 项 | 体积 |
|---|---|
| `node-pty` unpacked（含 `conpty/` 1.12 MB） | 1.94 MB |
| `ptyHostMain.js`（pty host 进程入口） | 0.34 MB |
| `node-pty` 的 JS（asar 内） | ~0.2 MB |
| bundle 里的终端代码 | **一行不减**（UI 全留，pty host 仍需存在） |
| 合计 | **≈2.5 MB / 51 MB ≈ 5%** |

**四项代价**

1. **shell integration 不兼容**：DSH backend 注入 `OSC 133;D;$?`（`terminal-bash/src/index.ts:84,96`，iTerm2 传统 prompt 标记），VS Code 认的是专有 `OSC 633;`（prompt/command 起止、cwd、exit code、decorations）。`133` 缺 command start 边界与 cwd，**不能翻译**成 `633`。后果：task 终端的命令检测、cwd 跟踪、退出码、decorations 全部退化。
2. **延迟**：VS Code 的 pty 走 renderer↔ptyhost 的 MessagePort 直连（`_connectToDirectProxy`，绕开主进程）；DSH 路径要跨进程 + HTTP。
3. **归属**：DSH 的终端是 `session + agent` 双作用域（`TerminalSessionService` 的 `SessionRecord.owner: Agent`；`create/attach` 都要 Agent，只有 `list/watch` 只要 sessionId），IDE 终端不属于任何 Agent，必须虚构一个持久 Session。
4. **寿命**：pty 在 Host 进程，Host 退出即 IDE 终端全断。

**判据**：为 2.5 MB（5%）承担上述四项，不划算；减包的主战场在 `playwright-core`（12.1 MB）与 chat 骨架（166,917 行）。

**保留的技术结论（供未来重启时复用）**

- 唯一改点是 `src/vs/workbench/contrib/terminal/electron-browser/localTerminalBackend.ts:208` 的 `createProcess`，返回 `ITerminalChildProcess`（接口 `src/vs/platform/terminal/common/terminal.ts:811`）。
- 需要新增 `DshTerminalChildProcess`，协议逐字段对得上：

| `ITerminalChildProcess` | DSH `terminalController` |
|---|---|
| `start()` | `create(agent, { id, cols, rows, shellPath })` → `attach(agent, id)` |
| `onProcessReady` | `attach` 首帧 `snapshot` |
| `onProcessReplayComplete` | `snapshot.screen`（整屏恢复） |
| `onProcessData` | `output.data` |
| `input(data)` | `write { sequence, data, typed }` |
| `resize(cols, rows)` | `resize { sequence, cols, rows }` |
| `state.writable = false` | 终端只读 |
| `onProcessExit` | 流关闭 / `state` 显示 exited |
| `shutdown()` | `close(agent, id)` |

- DSH 侧共 10 个 `@Remote` 方法：`environment` / `shells` / `list` / `create` / `watch` / `retain` / `attach` / `rename` / `handBack` / `close`。
- VS Code 上游有现成的 `TerminalBackendRegistry`（`platform/terminal/common/terminal.ts:1253-1270`，`registerTerminalBackend` / `getTerminalBackend`，按 `remoteAuthority` 选 backend，本地键为空串），未来重启时应注册 authority `'dsh'` 的独立 backend，而不是改本地 backend。
- 进程层约束：`localTerminalBackend` 在渲染进程，连 DSH 必须复用 `src/vs/workbench/services/dshConnection/` 的既有通道，不得自建带凭据的 HTTP 客户端。

**连带影响**：本地 pty 保留，则 `node-pty` 与 `conpty` 4 项借用继续存在，§6.9 第二条的 asar 路径错位**仍必须修**（不是可以随终端一起消失的问题）。

### 10.5 裁剪顺序与体积账

**裁剪执行顺序【已定：仅限本节三块】**

P0 只读清点（无代码改动）→ P1 浏览器删除（独立、收益最大）→ P2 拔 chat 骨架（最大工程量）。终端不在本批次：§10.4 已定为不借用。P1 不依赖 P2。

**三方归属**

| 能力 | VS Code 上游 `microsoft/vscode` | DSH 源码快照 `.build/dsh-source/packages/` | DSH-IDE 本地 |
|---|---|---|---|
| 聊天 | `src/vs/workbench/contrib/chat`、`platform/chat`、`contrib/inlineChat`、`contrib/inlineCompletions` | 无壳；前端在 `packages/client/*` | `contrib/dsh` + `dsh/client` 承载 |
| 浏览器 | `src/vs/platform/browserView`、`contrib/browserView`；`extensions/simple-browser` | `packages/client/ui-sidebar-browser` | 拔上游，sidebar-browser 承接 |
| 终端 | `src/vs/platform/terminal`、`contrib/terminal`、`contrib/terminalContrib/chatAgentTools` | `packages/api/terminal-controller`、`packages/terminal` | 全部保留（不借，见 §10.4） |

**产物体积（实测）**

| 项 | 体积 | 说明 |
|---|---|---|
| 主 chunk `workbench.desktop.main.js` | 17.15 MB | 三块 JS 全部合并进此 chunk，静态无法按目录抠体积 |
| `playwright-core`（根依赖，asar 内） | **12.1 MB / 109 文件** | 唯一真实 import 在 `platform/browserView`，删浏览器即可退役 |
| `node-pty`（unpacked） | 1.94 MB | 终端不借，保留 |
| chat 散文件 | 115 KB（107 张 PNG） | JS 在主 chunk |
| terminal 散文件 | 348.9 KB PSReadLine DLL + 45.5 KB shell 脚本 | JS 在主 chunk |
| browserView 散文件 | 49.3 KB `preload-browserView.js` | 主体在主 chunk |

**本地改动分布（非纯上游）**

- chat：约 15 个文件含真本地标记（删上游贡献、桩化服务、版权头）；其余约 740 个纯上游。
- browserView：2 个文件真信号，基本纯上游。
- terminal：1 处真改动（`electron-browser/localTerminalBackend.ts`），其余纯上游；测试录音除外。

**减包口径【已定：不设总量目标，按单项排序、逐项实测】**

1. 源码行数 ≠ 包体积。JS 合并进 17.15 MB chunk，删 contrib 目录只先省散文件与原生件。
2. 静态可省（散文件 + 原生件 + 可退役依赖）：浏览器 **≈12.2 MB**（playwright-core 12.1 MB + preload 49.3 KB）远大于其余各项之和。
3. chunk 内部分：必须删源码 → 重构建 → 对比 `workbench.desktop.main.js` 前后差值，才能量准；不按源码行数折算。
4. 本地改动文件是删除时必须先迁移或重写的清单，不能随上游目录一起删。
5. 每完成一项，实测四组数字：tgz 体积、`app` 体积、`workbench.desktop.main.js` 体积、原生件体积。

---

## 11. 故障域矩阵

| 故障 | 影响面 | DSH 可用 | 码 | 恢复 |
|---|---|---|---|---|
| app 缺失 / 损坏 | 无法打开 IDE | 是 | BOOT-01 | 重装插件 |
| stamp 失效 | 无法打开 IDE | 是 | BOOT-02 | 重新启用插件触发 install |
| borrow 失败 | 无法打开 IDE | 是 | BOOT-03 | 看日志；重试 install |
| borrow 降级（rg / conpty） | IDE 可用，搜索或终端受损 | 是 | BOOT-03 + `degraded` | 修好宿主件后重试 install |
| spawn 失败 | 无法打开 IDE | 是 | BOOT-04 | 看进程 / 杀软；重试 |
| 协议版本不匹配 | 无法打开 IDE | 是 | BOOT-06 | 升级插件或 IDE |
| 端口未发布 | IDE 窗口空白 / 无法回连 | 是 | LINK-01 | 重开窗口 |
| 凭据不匹配 | 控制面 401 | 是 | LINK-02 | 删凭据重新发现 |
| IDE 进程中途退出 | 窗口关闭 | 是 | RUNTIME-01 | 手动重开 |
| renderer 空白 | 窗口在但无 UI | 是 | RUNTIME-02 | 重载窗口 |
| inbox 超时 | 能力调用失败，对话不受影响 | 是 | RUNTIME-03 | 重试调用 |

终端不借用，故不存在“Host 退出导致 IDE 终端断开”这一行。

---

## 12. 门禁分组

| 组 | 内容 | 运行条件 |
|---|---|---|
| host-offline | 不依赖 IDE 的离线探针（manifest、boundary、borrow、lifecycle、coexistence） | 无 Host、无 IDE |
| ide-build | IDE 构建、tsconfig、打包产物、启动冒烟 | 需 Electron / 构建链 |
| joint-live | 控制面端到端、inbox、CDP 审计 | 需真实 Host + IDE |
| boundary-lint | 两侧不得跨模块 import（原生 `no-restricted-imports`，对应 §2.2 边界 1） | 静态 |
| stock-registry | stock 目录出现 DSH 版权头但台账未登记 → 报红（§9.7） | 静态 |
| overlay-verify | fork/patch 基线指纹校验、上游 diff 摘要、壳回归探针（§9.4/§9.5） | 静态 + 构建期 |

探针：`audit-borrow`（§6.6 第三段，区分 `borrowed` / `shipped`）、`audit-stock-ai`（§10.3 的 P0 清点固化）。

现有 91 项探针的逐项归组在波次计划里做，不在本文。

---

## 13. 术语表

| 术语 | 定义 |
|---|---|
| Host 模块 | 装载进 DSH 进程的插件模块，负责生命周期、连接、能力调度、资源借用与后勤 |
| IDE 模块 | 独立 Electron 进程内的编辑器模块，负责工作台、前端、服务与能力执行 |
| 齿 | 协议中逐齿配对的一组确定接口；新增交互必须先加齿 |
| 改动层 | vendored 上游代码之外的独立改动目录；构建时逐文件覆盖生成工作副本 |
| `patch` | 小粒度改动分级；只改几行，记录基线 commit + 文件指纹 |
| `fork` | 整文件替换分级；上游一改需人工判断吸收，必填分叉原因与基线 |
| vendored | 从上游复制进来、随 IDE 发布的代码；区别于运行时从宿主借用 |
| borrow（借用） | 从宿主运行时取原生件 / 后端服务 / 路径，IDE 侧自带 UI；不含前端包 |
| IDE-CAP | 仅 IDE 环境可用的能力，经 inbox 询问或 `dsh.ide.*` 命令调用，不进 Host 共享注册表 |
| HOST-TOOL | 注册到 Host 工具注册表的 DSH 既有工具（`scm_status`） |
| DROP | 编排 / 确认 / 子代理类工具，不落地为 IDE 能力 |
| slot（槽位） | `ui-slots` 维护的渲染位；声明即独占渲染权 |
| AppFrame | `ui-layout` 注册进 `root` 槽位的三列骨架组件 |
| lib-manifest | `dsh/client` 入包前端包清单，记录包名、产物路径与（目标）来源标记 |
| degraded | 可降级借用项缺失或不符时的记录状态；IDE 可用但界面标注有损 |
| 状态机 | Host 侧 launch phase 的唯一写入者；IDE 只回传事实不改写 phase |

---

## 14. 源码依据

### 14.1 本地（DSH-IDE）

- `packages/host/`（原 `dsh-ide-plugin/`，L1–L4、探针、`launch/borrow/`、`LAYERS.md`）；`packages/ide/`（`src/` `build/` `extensions/` `resources/` `test/` `product.json`，P2-c 已迁入）
- `src/vs/platform/dsh/`、`src/vs/workbench/services/dsh*`、`src/vs/workbench/contrib/dsh/`
- `src/vs/workbench/contrib/terminal/electron-browser/localTerminalBackend.ts`、`src/vs/platform/terminal/common/terminal.ts`（`ITerminalBackendRegistry:1253`、`registerTerminalBackend:1262`、`TerminalBackendRegistry:1270`）
- ~~`src/vs/workbench/contrib/browserView/`、`src/vs/platform/browserView/`、`src/vs/workbench/services/browserView/`~~ **已于 R-20 删除（2026-12-14，`01b5282d`）**
- `extensions/simple-browser/package.json`（`externalUriOpener`、`onOpenExternalUri:http/https`）
- `src/vs/workbench/contrib/chat/`、`src/vs/workbench/workbench.desktop.main.ts`
- `dsh/client/`（`ui-sidebar-terminal`、`ui-sidebar-browser`、`lib-manifest.json`、`SOURCE.md`、`CLOSURE.md`）
- ~~`dsh/client/compose-shell/`~~ **已于 R-17 删除（2026-12-14，`12212263`）**；`dsh/client/ui-layout/`（`AppFrame.tsx` 整文件 fork / `index.ts` / `service.ts` / `AppFrame.module.css` / `columns.ts`）
- `src/vs/platform/dsh/electron-main/dshBootHtml.ts`、`src/vs/platform/dsh/common/dshBootManifest.ts`
- `src/vs/workbench/contrib/terminal/terminalContribExports.ts`；~~`terminalContrib/chatAgentTools/`~~ **已于 R-23 删除（2026-12-14，`b55daddd`）**
- `build/gulpfile.vscode.ts`（`createAsar` unpack 清单）、`build/lib/ripgrep.ts`（构建期裁剪）
- `app/out/vs/workbench/workbench.desktop.main.js`（17.15 MB 单体 chunk）、`app/node_modules.asar.unpacked/node-pty/`、`node_modules/playwright-core/`
- `scripts/sync-dsh-client.ps1`、`build-dsh-client.mjs`、`verify-client-overlays.mjs`、`overlay-dsh-client-into-source.mjs`

### 14.2 DSH 源码快照（`.build/dsh-source/`，tag `dsh-v0.3.0-alpha.1`）

- `apps/desktop/src/runtime-tree.ts`（`DesktopRuntimeDescriptor` / `DesktopRuntimeFile` / `verifyDesktopRuntime`）
- `packages/api/terminal-controller/src/{index,types}.ts`（10 个 `@Remote`、`TerminalFrame` / `TerminalInput`）
- `packages/terminal/terminal/src/index.ts`（`TerminalSessionService`）
- `packages/boot/app-boot/src/profile.ts`（hoisted linker、`removeLinkProjections`）
- `packages/util/home-paths/src/index.ts`（`resolveDshHome`、`DshHomeCategory`）
- `packages/browser-use/browser-use/src/index.ts`（`BrowserUseRegistry` 单槽位）
- `packages/extensions/cordis-host-runner/src/guard.ts`（fiber 隔离与错误码族）

### 14.3 外部对照

- DSH 官方仓库：https://github.com/deepseek-ai/deepseek-harness
- 单包双导出范本：https://github.com/liangmianya/dsh-synapse · https://github.com/dsh-market/dsh-market
- 桌面型插件的 workspace 拆分：https://github.com/anywhere-labs/dsh-desktop
- VS Code extension host 隔离：https://code.visualstudio.com/api/advanced-topics/extension-host
- VS Code 扩展架构（独立进程 + 协议型扩展）：https://vscode-docs.readthedocs.io/en/stable/extensions/our-approach/
- 成对协议接口：https://deepwiki.org/microsoft/vscode/4.1-extension-host-and-api-protocol

---

## 15. 未决项

| # | 事项 | 状态 | 下一步 |
|---|---|---|---|
| 1 | 全项目波次划分与每波验收口径 | 待定 | 架构定稿后，见重构方案 |
| 2 | stock AI 栈 P0 只读清点（含 15 个本地改动文件的迁移清单） | 建议 | 可立即执行（只读） |
| 3 | 同步脚本两处缺陷（默认 Ref 过时、硬编码名单） | 待修 | §9.7 |
| 4 | `externalUriOpener` 到 DSH 浏览器 tab 的外部导航通路 | 待验证 | 浏览器删除批次前 |

其余历史决策已关闭或已定，见 [`../DSH-IDE-重构方案.md`](../DSH-IDE-重构方案.md) 任务清单。
