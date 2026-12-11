# ④ 补丁台账 · Wave-4（代码层 / 配置层分开 · 终态）

**规则：** 每条必须写「为什么存在 / 撕下条件 / 当前阻塞 / 回归探针」。无回归探针的条目**不得**进入撕下批次。
**终态日期：** 2026-12-11 · HEAD `f0ed3d82`

## A. 配置层

| ID | 位置 | 内容 | 为什么存在 | 撕下条件 | 回归探针 | 状态 |
|---|---|---|---|---|---|---|
| CFG-1 | `dsh-ide-plugin/cordis.patch.yml` | `insert: [{id: dsh-ide, name: dsh-ide, config: {}}]` | 让 bundle 在 profile 里有一行可配置的插件记录 | 不改（插件唯一合法挂载点） | `probe-config-schema` / `probe-package-manifest` | **保留** |
| CFG-2 | `$DSH_HOME/cordis.patch.yml`（用户全局层） | 仅 `rea-mcp` 一条，**无** `dsh-ide` 行 | 用户全局覆盖层 | 已核实无重复覆盖 | W4-CONTRACT A6 | **无冲突** |
| CFG-3 | `~/.dsh/profiles/desktop/cordis.patch.yml:696-701` | 手写 `- id: dsh-ide / config: {appDir: D:\DSH-IDE}` + 注释「installed plugin cannot discover appDir via pluginRoot/..」 | `app-dir.mjs` 在干净安装下四候选全落空，只能靠人填绝对路径 | **WI-052 打包流水线落地 + 切 profile 到 tgz**（WI-012 已授权） | 缺（需 `probe-app-dir-discovery`） | **待撕**（阻塞于 WI-052） |
| CFG-4 | `~/.dsh/profiles/desktop/node_modules/dsh-ide` → `SymbolicLink` → 工作树 | 开发期热加载 | 快速迭代 | 同 CFG-3 | `probe-installed-plugin-freshness` | **待撕**（阻塞于 WI-052） |

## B. 代码层

| ID | 位置 | 内容 | 为什么存在（溯源） | 撕下条件 | 回归探针 | 状态 |
|---|---|---|---|---|---|---|
| C1 | 历史：EditorPeer polyfill 9151 B | 自造 `createEditorPeer` 改写 Host 工厂 | Host asar 无该 API | **已撕（Wave-3 FIX-6）** | `probe-editor-session` | **已撕** |
| C1b | 历史：in-tree `dsh/client/connection` 分叉 6 文件 | 自造连接层 | 同上 | **已删（Wave-3 FIX-8）** | `probe-client-lib-manifest` | **已删** |
| C2 | 历史：native auth/fetch wrap | `installAuthenticationElevation` | 随 C1 | **已删（Wave-3）** | — | **已删** |
| C3 | `launch/launch.mjs` 等 | `--disable-extension` ×5 | 产物仍带 5 个测试扩展 | 产物侧确认去掉测试扩展后 | `probe-launch-reuse` / `probe-launch-hygiene` | **保留**（阻塞：产物侧） |
| C4 | 历史：`autoLaunch` legacy 字段 | 迁移期字段 | major 已到 1 | **已删（Wave-3 FIX-5）** | `git grep autoLaunch` 0 行 | **已删** |
| C5 | `catalog/client.js` 单文件 75 KB | 客户端模块单文件 bundle | 无构建器；DSH 以单文件加载 client | 引入 client 构建链后 | `probe-client-runtime` / `probe-client-lib-manifest` | **保留**（体积候选，非补丁） |
| C6 | `launch/borrow/*` | 跨卷 `linkOrCopy` | Windows 跨卷硬链接失败 | 无（平台事实） | `probe-borrow-cross-volume` | **保留** |
| C7 | `launch/lifecycle.mjs` | 2 s 存活轮询 | IDE 进程退出无法事件化 | 上游提供退出事件后 | `probe-plugin-lifecycle` | **保留** |
| C8 | `shared/host-package.mjs` | Host 包回退解析（含 profile 回退） | asar shim 需 Electron fs patch | 上游修复 asar 解析 | `probe-config-cold-start` / `probe-import-timing` | **保留** |
| **C9** | `agent/auto-context.mjs` `tools/pre-execute` / `post-execute` | 对**任何会话**的每次 tool 调用都可能 await IDE inbox（20 s / 15 s / 20 s） | 为实现「写后 format + Problems 回贴」 | — | `probe-desktop-ide-coexistence` + `probe-auto-context-visibility` | **已撕（R2）** fire-and-forget；T0 20 015 ms → T1 0.12 ms |
| **C10** | `agent/attach.mjs` 单一 presence 布尔控制 7 项挂载 | 简化实现 | 当时未区分 Shared/IDE-only | — | `probe-desktop-ide-coexistence` | **已撕（R6）** 改为不挂共享注册表 + HOST-EXTEND session-scoped |
| **C11** | `agent/tools.js` `SHARED_TOOLS` + `askShared` + `isSharedIdeTool` | 台账语义遗留 | R8 取消过滤后失效 | — | `probe-ide-tools-registration` | **已撕（R6/R7）** 全仓 grep 0 命中 |
| **C14** | `agent/auto-context.mjs` 四个零调用函数 + `DIAG_SPILL_CHARS` | DEF-34 fire-and-forget 改造后遗留 | 回贴机制失去调用点 | — | `probe-spill-removed`（反向断言） | **已撕（R2）** −75 行 |
| **C15** | `agent/attach.mjs` 200 行 → 76 行 | R6 删除 tools import / inject / registerIdeTools 引用 | R8 三分 | — | `probe-ide-tools-contract` | **已撕（R6）** |
| NP-1..NP-4 | `launch/*` | Windows 进程树 / 嵌套 spawn 等平台绕行 | 平台事实 | 无 | 各自探针 | **保留** |

## C. 处置统计

| 处置 | 条数 | ID |
|---|---:|---|
| **已撕 / 已删** | **9** | C1 · C1b · C2 · C4 · C9 · C10 · C11 · C14 · C15 |
| **保留（附理由与探针）** | **8** | CFG-1 · CFG-2 · C3 · C5 · C6 · C7 · C8 · NP-1..4 |
| **待撕（阻塞于 WI-052）** | **2** | CFG-3 · CFG-4 |
| **合计** | **19** | — |

## D. 撕下批次约束（终态复盘）

1. **按簇根治已执行**：`C9 + C10 + C11 + C14` 同属 `C-INBOX-BLOCK`，R2 一次改动覆盖（fire-and-forget + 背压 + timeout 闸 + 死代码清理 + 探针收口），R6 补齐 R8 三分。**未逐条孤立修。**
2. **先测后改已执行**：`C9`/`C10` 的 characterization 覆盖在撕之前已存在（`probe-desktop-ide-coexistence`）；`C14` 的覆盖是反向的，先把 `probe-spill` 改成 `probe-spill-removed` 再删代码。
3. **C5** 是**体积**候选不是补丁；处置走「体积与启动剖析」，不进撕补丁批次。
4. **CFG-3 / CFG-4 在用户 profile**，不在本仓。撕它们属「配置层补丁治理」，必须先在仓库内补齐发现能力（WI-052 打包流水线），再动 profile；否则会把用户环境改坏。

## E. 死代码口径（WI-029 裁决）

「死代码删除后 `git grep` 应 0 命中」**不可同时满足** —— 反向断言探针必须引用符号名才能断言其不存在。终态口径：

- `dsh-ide-plugin` 内**非 `scripts/`** 的代码：**0 命中**
- `scripts/` 内仅允许出现在**反向断言的字面量列表**中（实测 6 个符号全部只在 `probe-spill-removed` / `probe-ide-tools-registration`）
