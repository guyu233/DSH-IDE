# ④ 补丁台账 · Wave-4（代码层 / 配置层分开）

**规则：** 每条必须写「为什么存在 / 撕下条件 / 当前阻塞 / 回归探针」。无回归探针的条目**不得**进入撕下批次。

## A. 配置层

| ID | 位置 | 内容 | 为什么存在 | 撕下条件 | 回归探针 | 状态 |
|---|---|---|---|---|---|---|
| CFG-1 | `dsh-ide-plugin/cordis.patch.yml` | `insert: [{id: dsh-ide, name: dsh-ide, config: {}}]` | 让 bundle 在 profile 里有一行可配置的插件记录 | 不改（这是插件的唯一合法挂载点） | `probe-config-schema` / `probe-package-manifest` | **保留** |
| CFG-2 | `$DSH_HOME/cordis.patch.yml`（用户层） | 待 W4-CONTRACT 核实是否另有 `dsh-ide` 行 | 用户/profile 覆盖层 | 若与 CFG-1 重复覆盖 → 删用户层冗余行 | 待 | **待核实** |

## B. 代码层

| ID | 位置 | 内容 | 为什么存在（溯源） | 撕下条件 | 回归探针 | 状态 |
|---|---|---|---|---|---|---|
| C1 | 历史：EditorPeer polyfill 9151 B | 自造 `createEditorPeer` 改写 Host 工厂 | Host asar 无该 API | **已撕（Wave-3 FIX-6）** | `probe-editor-session` | **已撕** |
| C1b | 历史：in-tree `dsh/client/connection` 分叉 6 文件 | 自造连接层 | 同上 | **已删（Wave-3 FIX-8）** | `probe-client-lib-manifest` | **已删** |
| C2 | 历史：native auth/fetch wrap | `installAuthenticationElevation` | 随 C1 | **已删（Wave-3）** | — | **已删** |
| C3 | `launch/launch.mjs` 等 | `--disable-extension` ×5 | 产物仍带 5 个测试扩展 | 产物侧确认去掉测试扩展后 | `probe-launch-reuse` / `probe-launch-hygiene` | **保留**（阻塞：产物侧） |
| C4 | 历史：`autoLaunch` legacy 字段 | 迁移期字段 | major 已到 1 | **已删（Wave-3 FIX-5）** | `git grep autoLaunch` 0 行 | **已删** |
| C5 | `catalog/client.js` 单文件 75 KB | 客户端模块单文件 bundle | 无构建器；DSH 以单文件加载 client | 引入 client 构建链后 | `probe-client-runtime` / `probe-client-lib-manifest` | **保留**（评估中，见 WI-010 候选） |
| C6 | `launch/borrow/*` | 跨卷 `linkOrCopy` | Windows 跨卷硬链接失败 | 无（平台事实） | `probe-borrow-cross-volume` | **保留** |
| C7 | `launch/lifecycle.mjs` | 2 s 存活轮询 | IDE 进程退出无法事件化 | 上游提供退出事件后 | `probe-plugin-lifecycle` | **保留** |
| C8 | `shared/host-package.mjs` | Host 包回退解析（含 profile 回退） | asar shim 需 Electron fs patch | 上游修复 asar 解析 | `probe-config-cold-start` / `probe-import-timing` | **保留** |
| **C9（新）** | `agent/auto-context.mjs` `tools/pre-execute` / `post-execute` | 对**任何会话**的每次 tool 调用都可能 await IDE inbox（20 s / 15 s / 20 s） | 为实现「写后 format + Problems 回贴」 | **本轮不撕**：需先有 characterization 覆盖（WI-002 用例 C1–C6 落地） | 缺（`W4-DEF34` 待产出） | **待撕候选（无探针，禁撕）** |
| **C10（新）** | `agent/attach.mjs` 单一 presence 布尔控制 7 项工具挂载 | 简化实现 | 当时未区分 Shared/IDE-only | 需 C9 一起做（同簇 `C-INBOX-BLOCK`） | 缺 | **待撕候选（同簇，禁单独撕）** |
| **C11（新）** | `agent/tools.js:47` `SHARED_TOOLS` 常量 | 定义后**未被 `registerIdeTools` 任何分支使用**（死常量） | 台账语义遗留 | 随 C10 一起改（要么用它分流，要么删） | `probe-ide-tools-registration` 是否断言过它？待核 | **待撕候选（死代码粘连）** |
| **C12（新）** | `~/.dsh/profiles/desktop/cordis.patch.yml:696-701`（**用户 profile 层**，非本仓代码） | 手写 `- id: dsh-ide / config: {appDir: D:\DSH-IDE}`，并附注释「installed plugin cannot discover appDir via pluginRoot/..」 | 插件 `launch/app-dir.mjs` 无法从 `pluginRoot/..` 发现编译产物目录，只能靠人填绝对路径 | **撕下条件**：`launch/app-dir.mjs` 能从 `pluginRoot/../out` 或 `DSH_DESKTOP_DSH_DIR` 自行解析出 `appDir` → 该 profile 行可整段删除 | 缺（需新增 `probe-app-dir-discovery`） | **待撕候选（无探针，禁撕）** |
| **C13（新）** | `~/.dsh/profiles/desktop/node_modules/dsh-ide` → `SymbolicLink` → 工作树 | 开发期热加载 | 快速迭代 | **撕下条件**：用户改用 `npm i <tgz>` 安装产物（`build-plugin.mjs` 已能产出 106701 B 的 tgz） | `probe-installed-plugin-freshness` / `probe-package-closure` | **保留（开发期）· 已登记 WI-012** |
| **C14（新）** | `agent/auto-context.mjs:220,280,298,324` 四个零调用函数 + `:33 DIAG_SPILL_CHARS` | DEF-34 fire-and-forget 改造后遗留；原本用于把 diagnostics 回贴到 tool 结果 | 撤回阻塞式 post-execute 时，回贴机制整体失去调用点，但函数未删 | **撕下条件**：①先把 `probe-spill.test.mjs` 改成断言「spill 机制已移除」或删该探针 → ②删四个函数 + 常量 → ③`dsh:probe-plugin` 回到 86/86 | 当前**缺**（`probe-spill` 红，见 WI-019） | **待撕候选（门禁红，先修探针）** |
| NP-1..NP-4 | `launch/*` | Windows 进程树 / 嵌套 spawn 等平台绕行 | 平台事实 | 无 | 各自探针 | **保留** |

## C. 撕下批次约束

1. **批次必须按簇**：`C9+C10+C11+C14` 同属 `C-INBOX-BLOCK`，一次改动覆盖，禁止分几次孤立修。其中 `C9`/`C10` 已由**并行写入者**在 12:12–12:15 改动（fire-and-forget + 不共享挂载），但**未经验收、且留下 `C14` 死代码与 `probe-spill` 红**（WI-019）。→ 本簇仍需一次**完整**改动：完成 C4 即时降级 + C6 背压 + C11/C14 清理 + 探针收口。
2. **先测后改**：`C9`/`C10` 的 characterization 覆盖**已存在**（`probe-desktop-ide-coexistence`、`probe-auto-context-visibility`，均 exit 0）。但 `C14` 的覆盖是**反向**的（`probe-spill` 断言旧行为）→ 必须先改正探针，再删代码。
3. `C5`（75 KB 单文件 client）是**体积**候选，不是补丁；处置要走「体积与启动剖析」任务，不进撕补丁批次。
4. `C12`/`C13` 在**用户 profile**，不在本仓。撕它们属「配置层补丁治理」，必须先在仓库内的 `launch/app-dir.mjs` 补齐发现能力，再动 profile；否则会把用户环境改坏。
