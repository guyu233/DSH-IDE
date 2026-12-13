# dsh-ide-plugin 重构收口账本

**范围：仅 Host 插件工程**（补丁 / 可逆性 / 死代码 / tear-gate / 门禁指针）。  
**不是**产品缺口 / 形态 M 主表 / Runtime 壳缺陷——G → [`编辑器耦合`](./DSH-IDE-编辑器耦合.md) §8；M → [`形态重构-Cursor对齐`](./DSH-IDE-形态重构-Cursor对齐.md)；**IDE-DEF** → [`缺陷根因清单`](./DSH-IDE-缺陷根因清单.md)。索引 → [`README.md`](./README.md)。  
形态重构中插件侧**死代码/双轨/tear-gate 收口**仍记入本账，并与对应 M 波次对照。

> **现行基线：** 计数与体积以命令输出为准；禁止将历史轮次条数/字节当作当前真相。  
> **文风：** 可验证技术术语与可判定条件；禁止隐喻与口语化表述。  
> 仓级节奏（Computer Use → 推主分支）见 [`DSH-IDE-质量纲领.md`](./DSH-IDE-质量纲领.md) §3.1–§3.2。

| 门 | 命令 | 说明 |
|---|---|---|
| 离线探针 | `pnpm run dsh:probe-plugin` | 去掉 4 条 opt-in（`probe-bridge` / `probe-launch-focus` / `probe-apps` / `probe-ide-cdp-blank`） |
| 质量门 | `pnpm run dsh:quality` | probe-plugin + shell 契约/回归（R-18） |
| 构建 | `pnpm run dsh:build-plugin` | `dist/dsh-ide-<ver>.tgz` + `SHA256SUMS.txt` |
| 体积 | `pnpm run dsh:size` | 插件 packed/unpacked；`out/` 属 IDE 产物 |

**2026-12-10 Wave-2 复跑指针（superseded by Wave-3）：** 离线探针 **82 passed**；`dsh:quality` 绿；历史打包 **97,887 B / 58 files**（sha256 `f2716b72…`；历史快照，非当前真相）。当前 packed/unpacked 精确字节与文件数**以 `pnpm run dsh:size` 当次输出为准**，台账不写死具体数字。工作台判决：[`workbench/receipts/W2-FINAL-JUDGMENT.md`](./workbench/receipts/W2-FINAL-JUDGMENT.md)。补丁可撕=0；死代码建议删=∅；**C8** `shared/host-package.mjs` 已 **staged**（commit 待用户）。

---

## 1. 补丁处置表（活）

### 1.1 配置层（`cordis.patch.yml`）

| 条目 | 处置 | 回归 |
|---|---|---|
| `insert: [{ id: dsh-ide, … }]` | **保留**（唯一合法挂载） | `probe-config-schema` / `probe-plugin-coexistence` |

配置层无废弃行、无重复覆盖 → 零欠债。

### 1.2 代码层（须保留直至撕下条件满足）

| ID | 位置 | 治什么 | Host 现状 | 处置 | 回归 |
|---|---|---|---|---|---|
| C1 | `peer/install-editor-peer-contract.mjs` | 装 `createEditorPeer` | 上游只有 `createPeer`；官方 `authentication.register` 可用 | **已撕（Wave-3 FIX-6：无 Host mutation，polyfill 删除）** | `probe-editor-session` / `probe-plugin-lifecycle` |
| C2 | 同上 native 分支 auth/fetch wrap | 外来 provider 提权 | 官方 effect registration 无需 wrap | **已撕（Wave-3 FIX-6：无 Host mutation，polyfill 删除）** | `probe-editor-session` / `probe-plugin-lifecycle` |
| C3 | `launch/launch.mjs` 5× `--disable-extension` | 冷启不加载测试扩展 | packaged 仍需 | **保留** | `probe-launch-reuse` / `probe-scrub-env` |
| C4 | `config.mjs` `autoLaunch` | 旧双决策 → `target: ide` | — | **已删（Wave-3）** | `probe-startup-window` |
| C5 | `catalog/client.js` 内联 sessionDirectory | ModuleLoader 单文件契约 | 未修复 | **保留** | `probe-client-runtime` |
| C6 | `launch/host-peers.mjs` asar / 跨盘 | ESM 读 asar、EXDEV | 跨卷已 `linkOrCopy` | **保留** | `probe-borrow-cross-volume` 等 |
| C7 | `launch/controller.mjs` 2s 存活轮询 | Windows 无子进程句柄 | — | **保留**；`teardown` 停表 | `probe-plugin-lifecycle` |
| C8 | `shared/host-package.mjs` Desktop 包回退 | Host 先导入 `config.mjs` 再 `apply`；冷 profile 无 peer | — | **保留**（与 `dsh-update-checker` 同机制） | `probe-config-cold-start` |
| NP-1 | `launch/spawn-windows.mjs` | Host 内 spawn 嵌套 Electron 无 code.lock；禁用 WMI（丢 env） | `33d087dc` | **保留** | `probe-launch-reuse` / `probe-launch-hygiene` |
| NP-2 | `launch/lifecycle.mjs` | taskkill /T /F 树杀 + exit/SIGINT/SIGTERM 钩子 | `33d087dc` | **保留** | `probe-plugin-lifecycle` / `probe-host-exit-hooks` |
| NP-3 | `launch/scrub-env.mjs` | 剥离 `ELECTRON_RUN_AS_NODE`/`VSCODE_*`，stamp `DSH_PARENT_PID` | `33d087dc` | **保留** | `probe-scrub-env` |
| NP-4 | `agent/inbox.mjs` presence/ask 分离 | 长轮询 25 s 窗口使工具扩展反复挂载；关闭后 ask 空等 20 s | 本轮新增 | **保留** | `probe-inbox`（fast-fail 用例 + 负向对照） |

### 1.2b Wave-3 已处置（勿重做）

| 项 | 原状 | 处置 | 回归 |
|---|---|
| 空壳工具链 | `agent/tools.js` 注册 0 工具 + `attach.mjs` 74 行 inject/懒加载/presence | **已删**（tools.js 110 行；attach 97→31 行）；peer `@deepseek-ai/dsh-tools` 同步移除 | `probe-ide-tools-contract` / `probe-agent-boundary` / `probe-layers-wire` / `probe-host-peers` / `probe-host-isolation` / `probe-l4-inject-crash`；83 probes |
| 模块级状态 | `launch/lifecycle.mjs` 4 状态；`catalog/client.js` 4 状态 | **工厂化 / 闭包复位**：`createLifecycle()` + `resetBridgeState()`；G16 `workspacePath` 为唯一例外（LAYERS.md 明文） | `probe-lifecycle-double-instance` / `probe-client-lifecycle` / `probe-host-exit-hooks` |
| in-tree 分叉 | `dsh/client/connection/editor-peer.ts` 等 6 文件本仓新增/修改，无登记 | **已删（Wave-3 FIX-8）**：in-tree `editor-peer` 分叉移除，恢复 upstream alpha.4；仅保留 `DSH_IDE_CONNECTION_PUBLISH` | `probe-editor-session` |

### 1.3 已撕（摘要 · 勿重做）

Door body 预算 / hello 外泄行配置 / `ide.openFile` 缺 `endLine` / TEMP compose 助手 / create 降级车道 / `launch/borrow/index.mjs` barrel — 均已撕；由对应 `probe-*` 钉住。

### 1.4 stock 死钩

| 项 | 结论 |
|---|---|
| `viewPaneContainer` `forceOrientation` / `hidePaneHeaders` | **已删除（2026-12-10，R1 关闭）**：接口 2 字段 + orientation forced 分支 + updateViewHeaders 分支；测试见 `viewPaneContainer.test.ts`「default (no private options)」 |
| 其余 HOOK | 见 [`stock补丁清单`](./DSH-IDE-stock补丁清单.md) |

---

## 2. 可逆性（活约束）

判据：外部资源必须有 disposer，且由 `ctx.effect()` / `inject` 作用域持有。

覆盖：inbox 定时器、auto-context hooks、进程退出钩子、IDE 存活轮询、EditorPeer 官方 session disposer、9 条控制路由、remoteAccess policy、`__DSH_IDE__` 桥。

**目标态：** 裸注册 = 0。证据：`probe-plugin-lifecycle`（含 re-apply 幂等）+ `probe-client-lifecycle` + `probe-lifecycle-regressions`（inject flap 不 teardown Launch、并发 launch 串行化、auto-context 无裸 timer）。

---

## 3. 契约面健康（插件）

| 面 | 期望 | 证据 |
|---|---|---|
| 模型 `ide_*` tool | §2 实现前 **零注册** | `probe-ide-tools-contract` |
| EditorPeer session | 官方 `createPeer` + `authentication.register`；零 Host 工厂改写 | `probe-editor-session` / `probe-plugin-lifecycle` |
| 空 folder → 清 bridge | `setWorkspace('')` | `probe-attach-depth` / `-p1-gaps` |
| G12 排队 API | `queueAttach` / `getQueuedAttach` | `probe-attach-p1-gaps` / freshness |
| 安装态 = 源码态 | profile 插件字节对齐仓库 | `probe-installed-plugin-freshness` |
| 跨卷 borrow | EXDEV → 显式 copy | `probe-borrow-cross-volume` |
| 探针隔离 | 每 probe 临时 `DSH_HOME` | runner + freshness |

2026-12-10 验证快照报告已删；活状态以本账 + `pnpm run dsh:probe-plugin` 为准。

---

## 4. 死代码与体积（原则）

- 运行期文件须从 `index.js` / `catalog/client.js` / shipped CLI 可达。
- 未引用导出 = 0（`probe-export-surface`）。
- 体积/文件数：**以 `pnpm run dsh:size` 当次输出为准**（占位：`packed … (… B) / unpacked … (… B) / … files`）；`dsh:build-plugin` 用于产物门禁。本账本不锁死字节。

---

## 5. 架构决策（仍有效）

| 决策 | 选择 | 依据 |
|---|---|---|
| 启动窗口 | IDE 层决策 + Host `--dsh-restore-windows` 意图 | C7；用户显式 > 启动意图 > stock |
| 插件分层 | catalog / launch / peer / agent | 跨层违规 0 |
| `catalog/client.js` | **不拆** | ModuleLoader 单文件工厂 |
| 死代码扫描 | 不上 knip（未声明依赖，`npx --no-install` 拒绝） | 动态 `apply(ctx)` 误报多；靠专用 probe + 可达性扫描（122 导出 0 未引用、46 runtime 文件 0 孤儿；21 项仅 probe 引用保留=探针即契约） |
| EditorPeer session | **官方 `createPeer` + `authentication.register`** | 上游无 `createEditorPeer`；effect registration 可撤回 |

---

## 6. 未决（插件工程）

| # | 项 | 现状 | 阻塞 / 下一步 |
|---|---|---|---|
| ~~R1~~ | ~~`viewPaneContainer` 死钩~~ | **已关闭**：两选项零调用方，2026-12-10 删除；默认路径 characterization test + `typecheck-files` 0 diagnostics + `layersChecker` exit 0 | — |
| ~~R2~~ | ~~C1 native 分支~~ | **已关闭（Wave-3 FIX-6）**：Host mutation polyfill 删除 | `probe-editor-session` |
| R3 | `DETAIL.md` / `.zh` | 仅预览图 | 保留；不扩张 |
| R4 | 用户机 `app.asar.bak-editorpeer` | 历史残留 | 用户自删；插件不再生成 |
| R5 | 4 条在线探针 | opt-in | 保持；不进离线门 |
| R6 | ~~`autoLaunch` legacy~~ | **已删（Wave-3）**：行配置字段、迁移逻辑与 profile 默认值均已清除；hello 协议别名保留 | — |
| ~~D10~~ | ~~安装中卸载不可取消~~ | **已关闭**：controller `AbortController` → `installPrepare` 写入前后检查；`probe-install-cancel` 断言 aborted 不落 stamp | — |

产品缺口 **G16/G14/G15/G12 验收** 不在本表更新。

---

## 7. 已关闭工程轮次（摘要）

详细日记已收敛；需要证据链时查 git 历史或验证报告。

| 主题 | 结果 |
|---|---|
| 构建链 / typecheck-client / lint | 绿线可跑；DSH 合法 querySelector 告警保留 |
| idle 轮询删除 | 事件驱动；`probe-idle-cost` |
| G14 高度轴 | `minimumBodySize` 按 orientation；audit `--heights`；**G14 产品验收关闭仍开** |
| IDE「Choose workspace」移除 | 壳内无选择器；身份静态 |
| CLI 文件夹参数 | 借用 Electron 下不再剥 folder arg |
| **G13 空窗 CDP** | **已关**（2026-12-10） |
| 跨卷 borrow / 探针 DSH_HOME 隔离 / inbox 监听泄漏 / auto-context inject scope / 无 IDE 不发 post-edit | 已根治并探针钉住 |
| 安装中卸载取消（D10） | `teardown` 即 abort；aborted install → `ok:false` 且无 ready stamp；`probe-install-cancel` |
| 真机 IDE 连接路径（D12） | `POST /dsh-ide/launch` 冷启 7s 出窗；inbox 轮询 200；卸载时 `kill idePid` 后进程消失、双文件清空 |
| 空 folder 清 bridge | 已补；勿与 G16 混淆 |

---

## 8. 修订

| 日期 | 说明 |
|---|---|
| 2026-12-10 | 文档整理：活账本收束；历史轮次压成 §7；数字改「命令为准」；交叉链验证报告为快照 |
