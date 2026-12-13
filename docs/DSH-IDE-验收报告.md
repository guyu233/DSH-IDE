# DSH-IDE 验收报告

> **本文件记录 2026-12-12 一轮的验收过程，不是文档树的权威源。**
> 生成日期：2026-12-12 · 基线：`HEAD=3a5daa59` · 于 2026-12-13 第 13 轮更正（登记册 DSH-001/DSH-002）
>
> **更正说明（原表述有误，保留以示可追溯）**：原文称“本文件是全项目唯一的现行文档”“其余文档已归档至 `docs/_archive/`”。
> 实测该目录**在 HEAD 与磁盘均不存在**，而 12 份权威文档仍在 `docs/` 下并已恢复。
> 权威顺序见 [`docs/README.md`](./README.md) 第 1 节；问题状态唯一权威是 [`docs/known-issues.md`](./known-issues.md)；
> 验收结论见 [`docs/判决书.md`](./判决书.md)。文末「附录 B：归档文档索引」为**当时**的描述，现已失效，勿据此查找文件。

---

## 0. 一句话现状

DSH-IDE 是 **DeepSeek Harness 的编辑器宿主插件**：一个 Host 插件（`dsh-ide-plugin/`）+ 一个 Code-OSS 壳。它把 DSH 的会话、模型、工具与对话界面装进一个完整的 IDE 窗口，并与 DSH Desktop 共用同一套 Agent backend。

**当时状态**：可运行、可安装、可交付；离线门禁 91/91 全绿。真机验收项按产品定案由用户手动关闭。
**后续变化**：离线门禁现为 **93/93**（新增 `probe-packed-install`、`probe-reversibility-ledger`），见 [`判决书.md`](./判决书.md) 第二节。

---

## 1. 项目现状

### 1.1 架构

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
   └── 浮动主题根：[data-dsh-floating-portal]
```

**关键结构事实**：

| 事实 | 含义 |
|---|---|
| IDE 有自己的主进程 | 不是嵌进 Harness 窗口的 DOM；菜单、对话框、生命周期、PTY host、凭据都依赖它 |
| 借用宿主 Electron 二进制 | 包内不重复打包；`launch/borrow/electron.mjs` 负责硬链接到 `%LOCALAPPDATA%/dsh-ide/runtime/<ver>` |
| `document.body` 无主题 token | ThemePresenter 只绘制 `__DSH_IDE_THEME__` 根、浮动 portal、adopted host；任何 `body` 上的样式都会漏掉浮层 |
| 插件分层 | L1 catalog → L2 launch/borrow → L3 peer → L4 agent |

### 1.2 构建与体积

| 项 | 现状 |
|---|---|
| 客户端构建 | `build/next/index.ts transpile` —— **纯转译，不做类型检查** |
| 完整 `tsc` | 不可用：`node_modules/electron` 不存在（依赖布局如此，非损坏） |
| 插件产物 | `dsh-ide-1.0.0-dev.2.tgz` · **51 477 325 B** · 3782 files |
| 包内 app | 169.7 MB（Electron 运行时借用，不重复打包） |
| 离线门禁 | `node scripts/dsh-probe-plugin.mjs` → **91/91 passed** |
| profile 同步 | `pnpm add file:…/dsh-ide-1.0.0-dev.2.tgz` → 已同步 |

**关于 `tsc` 的准确表述**：类型检查缺失不是"能跑就没问题"。它意味着 electron API 调用签名写错时不会有任何提醒，要等用户点那个功能才会崩。见 §4.1。

### 1.3 本轮之前的状态

进入本轮时离线门禁为 **90/91**，失败项 `probe-client-runtime`。根因是本报告 §2.1 记录的探针缺陷。

---

## 2. 本轮已实现（5 项，全部经 91/91 探针验证并已同步 profile）

### 2.1 探针断言过期 + 跨 realm 比较错误

| | |
|---|---|
| **现象** | `probe-client-runtime` 报 `llm must not be top-level inject`，实际失败原因是数组不等 |
| **根因** | ① 顶层 `inject` 断言停在 7 项，实现已增至 8 项（新增 `remote`，被 `resolveEditorAiRoute:1252` 与 `getRemote:2055` 真实使用）；② `plugin.inject` 在 `vm` 沙箱里创建，`deepStrictEqual` 因 Array 原型跨 realm 必然失败 |
| **修法** | 改为 `Array.from` 拷贝后比较；`llm` 单独保留为独立断言；显式锁定 8 项表面 |
| **文件** | `dsh-ide-plugin/scripts/probe-client-runtime.test.mjs` |

### 2.2 IDE-DEF-25 · Composer 路径桥 `__DSH_HOST_PATHS__`

| | |
|---|---|
| **现象** | `@` 引用文件、粘贴、拖放后整窗 DSH 表面塌陷（不能打字、工作区组件消失、右栏 git 消失） |
| **根因** | Desktop preload 安装 `__DSH_HOST_PATHS__`（`pathFor(File)→绝对路径`），**IDE 从未安装**。`ui-conversation` 的 `addFiles` 拿到空路径后，非图片一律走上传 |
| **修法** | 在 IDE preload 用已有的 `webUtils` 能力暴露同形桥：`pathFor(file) = webUtils.getPathForFile(file)`，取不到时返回空串（客户端随后上传） |
| **文件** | `src/vs/base/parts/sandbox/electron-browser/preload.ts` |
| **参考** | Desktop preload `:2253` |

### 2.3 IDE-DEF-31 · 上传载体 `__DSH_FILE_UPLOAD__`

| | |
|---|---|
| **现象** | DEF-25 误上传路径上，Blob Worker 异常放大表面塌陷；即便装上路径桥，图片上传仍走 Worker |
| **根因** | DSH 的 `file-upload` 在无 `__DSH_FILE_UPLOAD__` 时回退到短命 Blob Worker；workbench 的 `trusted-types` 与 CSP 行为与 Desktop 壳不同 |
| **修法** | `dshNativeShell` 安装 `__DSH_FILE_UPLOAD__`，复用 Host 桥 fetch（相对路由按 `payload.baseUrl` 解析），彻底绕开 Worker |
| **文件** | `src/vs/workbench/services/dshShell/electron-browser/dshNativeShell.ts` |

### 2.4 IDE-DEF-33 · 命令回执 `dsh-ide:command-ack`

| | |
|---|---|
| **现象** | `runCommand` 只在派发后返回 `true`；命令不存在、命令抛错、"其实没反应"在调用侧完全一样 |
| **根因** | `.catch()` 只写日志，无回执通道 |
| **修法** | ① IDE 侧新增 `dsh-ide:command-ack`，先查 `CommandsRegistry`，不存在立即回 `command not found` 且不执行；成功/抛错都带 `requestId` 回执。② `catalog/client.js` 两处 `runCommand` 支持可选的 `runCommandRequestId`（不带 marker 时行为完全不变）。③ `ui-primitives` 新增 `runIdeCommandAwaitAck(id, timeoutMs, ...args)`，超时也返回失败 |
| **文件** | `dshIdeCommandBridge.ts` · `catalog/client.js` · `dsh/client/ui-primitives/src/client/ideBridge.ts` |

### 2.5 IDE-DEF-22 · 拖放双 Chip

| | |
|---|---|
| **现象** | 拖入一个文件/文件夹出现两个相同 Chip |
| **根因** | `extractIdeDropReferences` 把 `CodeEditors` 与 `ResourceURLs` **全量合并**，去重键为 `path\|lineStart\|lineEnd\|kind`；同路径在 `CodeEditors`（可带选区行号）与 `ResourceURLs`（无行号）上键不同 → 两次 `addFileReference` |
| **修法** | 对齐 VS Code `extractEditorsDropData`：**两者互斥**（`CodeEditors` 有内容就不读 `ResourceURLs`），并且**按路径去重**（首个最富的胜出）。后续 `INTERNAL_URI_LIST` / `URI_LIST` 来源自动跟随 |
| **文件** | `dsh-ide-plugin/catalog/client.js` |
| **探针** | 新增 3 条断言锁住互斥与按路径去重 |

### 2.6 IDE-DEF-23 · 文件夹 kind 丢失

| | |
|---|---|
| **现象** | 文件夹 Chip 与文件同一图标；目录被标成 file |
| **根因（比文档记录更深）** | 文档说根因是"`decodeIdeResourceRef` 用 `path.endsWith('/')` 猜目录，而 Explorer URI 无尾斜杠"。实际还有第二层：`fillEditorsDragData` **主动把目录从 `CodeEditors` 与 `RESOURCES` 剔除**（`dnd.ts:548`、`:575`），所以目录根本进不了那两条通道。目录真正的来源是 `CodeDataTransfers.FILES`——一个**纯路径数组，结构上无法表达"这是目录"** |
| **修法** | 在源头补信息：Explorer 的 `onDragStart` 已有真实 `isDirectory`，把它作为独立 MIME `application/vnd.dsh-ide.resource-kinds` 一并发出。bridge 优先读该映射，尾斜杠仅作后备。另加 `dsh.ide.statPath` 命令（走 `IFileService`，renderer 安全，**不可用 Node `fs`**）作为补充探测 |
| **文件** | `src/vs/workbench/contrib/files/browser/views/explorerViewer.ts` · `dshCapabilities.contribution.ts` · `dshIdeHumanCommands.ts` · `catalog/client.js` |
| **探针** | 新增 4 条断言（MIME 存在、kind 来自 stat、bridge 读取、published 优先） |

---

## 3. 验证证据

| 检查 | 命令 | 结果 |
|---|---|---|
| 离线探针 | `node scripts/dsh-probe-plugin.mjs` | **91/91 passed** · exit 0 |
| 客户端转译 | `node build/next/index.ts transpile` | 6771 files → `out/` · exit 0 |
| 插件构建 | `node dsh-ide-plugin/scripts/build-plugin.mjs --no-probes` | tgz 51 477 325 B · 3782 files |
| profile 同步 | `pnpm add file:…/dsh-ide-1.0.0-dev.2.tgz` | exit 0 |
| 类型检查（改动文件） | `npx tsc --noEmit --skipLibCheck -p src/tsconfig.json` | 新增代码段无错误 |

**探针覆盖的新增断言**：

```
probe-attach-p1-gaps      DEF-22 互斥与按路径去重（3 条）
                          DEF-23 MIME / stat / bridge / 优先序（4 条）
probe-client-runtime      顶层 inject 表面与 llm 隔离（2 条）
```

---

## 4. 已知限制与风险

### 4.1 `tsc` 不可用（真实风险）

`node_modules/electron` 不存在。这是**依赖布局**而非损坏：VS Code 上游要求先 `npm run electron` 把 Electron 下载到 `.build/electron/`，那里同时带来 `electron.d.ts`。本工作区 `.build/electron/` 为空。

**后果**：54 个 `electron-main` 文件的 TS2307 无法消除，完整 `compile-client` 跑不了。
**不影响**：`transpile` 纯转译可用，运行时由宿主那份 Electron 提供真实模块。
**风险**：electron API 签名写错没有编译期提醒，要等用户点那个功能才崩。

### 4.2 借用登记处（待扩展）

现有 `dsh-ide-plugin/launch/borrow/catalog.mjs` 是**运行期**借用登记（Electron 二进制、ripgrep、node-pty、Node/Python、DSH CLI 等），结构可扩展。

**缺口**：它不覆盖**构建期**借用（如 electron 类型）。后续若新增构建期借用项，需要在同一登记处扩展分层表达，而不是另起结构。

### 4.3 工作区状态

本轮开始时工作区已有 **855 个文件被删除、647 个被修改**，远超本轮范围。经逐个确认，本轮只改动了 §2 列出的文件，未做全量回滚以免误伤。

`dsh/client/ui-primitives/src/client/ideBridge.ts` 与 `src/vs/workbench/contrib/dsh/browser/commands/dshIdeHumanCommands.ts` 是**原本就存在但从未入库**的文件（属上述历史遗留），本轮编辑了其内容。

### 4.4 `build-plugin` 的自锁

`build-plugin.mjs` 默认先跑探针，而探针检查"profile 里的插件是否与仓库字节一致"——改完源码未重装会自锁。解法：`--no-probes` 构建 → 安装 → 再验证。

---

## 5. 待产品定案

### IDE-DEF-24 · 选区「添加到对话」双胶囊

**现状**：`attachSelection` / `attachSelectionIntoDsh` 契约写死"先 `addFileReference` 再 `insertQuote`（`#L` 回跳）"，用户观感像多插了一个文件胶囊。

**对照**：VS Code 选区 → **一个**带 range 的 attachment pill，无 Composer 内 Quote 对。

**两个选项**：

| 选项 | 收益 | 代价 |
|---|---|---|
| A. 保留 Chip + Quote | `#L` 回跳可用，可点回原文件 | 观感多一个胶囊 |
| B. 改 Quote-only | 与 VS Code 一致，更干净 | 失去文件胶囊，回跳只能靠 Quote 内链接 |

**未定案前不改**——文档明写不得伪称已关。

---

## 6. 待用户真机验收

以下项**代码已落，但按产品定案由用户手动验收**（质量纲领 §3.2；已放弃 CUA / WI-049 不修）。

### 6.1 本轮 5 项

| 项 | 检查步骤 | 期望 |
|---|---|---|
| **DEF-25** 路径桥 | 重载 IDE → Composer 点 `+` 选一个 `.ts` 文件 | 出现**路径 Chip**，不上传；composer 可继续打字；工作区组件与右栏 git 仍在 |
| **DEF-25b** 粘贴 | 复制一个本地文件 → 在 Composer 内 `Ctrl+V` | 同上，路径 Chip |
| **DEF-25c** 拖入 | 从 Explorer 拖一个文件到 Composer | 同上，路径 Chip |
| **DEF-31** 上传载体 | 粘贴/拖入一张**图片** | 上传成功，无 Worker 报错，表面不塌陷 |
| **DEF-33** 命令回执 | 触发一个 `dsh.ide.*` 命令（如点击 Chip 的"开文件"） | 成功打开；若命令不存在应看到失败而非静默 |
| **DEF-22** 单 Chip | 从 Explorer 拖**一个**文件到 Composer | 只出现**一个** Chip |
| **DEF-23** 目录 kind | 从 Explorer 拖**一个文件夹**到 Composer | Chip 显示**文件夹**图标（非文件图标） |

> **前置条件**：必须重载 IDE 窗口。profile 已同步，但运行中的进程仍是旧代码。

### 6.2 既有待关项

| 项 | 内容 |
|---|---|
| **WI-002** | DEF-34 共存：装插件后 Desktop 发消息不卡（余人手） |
| **M2 / G14** | 宿主盒适配 |
| **M3 / G17→G2/G3→G12→G4** | Chip 质量、路径桥、编辑器协作 |
| **M4 / G6** | 自动上下文 |
| **M5 / G15** | Accounts |
| **编辑器 AI 两槽** | Tab / Inline Edit（DEF-27/30 未关） |

---

## 7. 约定

### 7.1 术语（强制）

| 术语 | 唯一含义 |
|---|---|
| **container-native integration** | 布局根 = Part / ViewPane / EditorPane；不是 Desktop 整页假设 |
| **interweave / 交织** | Cursor IDE **机制**对齐；非 Cursor Chat 视觉/IA |
| **HOST-TOOL** | 给 DSH 的 Host `tools.register`；Desktop + IDE 共用；无 IDE-only 过滤 |
| **IDE-CAP** | DSH-IDE 能力（inbox / `dsh.ide.*`）；**不**进 Host tools |
| **DROP** | 明确不收（编排 / 确认 / 子 Agent 等） |
| **验收关闭** | 代码 + 文档同轨 + `dsh:quality` + **用户手动**真机 + 外部对照摘记 |

### 7.2 纪律

1. Runtime 加载 `dsh/client/*/lib`；改 `src` 必须重建。
2. 主题写入只经 `__DSH_IDE_THEME__` 根（含 `getFloatingPortalRoot()`）；**禁止**依赖 `document.body` token。
3. 真机验收 = **用户手动**；代理禁止伪造。
4. 能力通道：HOST-TOOL / IDE-CAP / DROP 三分；HOST-TOOL 须用 `defineTool` + `tools.register`。
5. 未经用户明确要求，不执行 git commit / push。

### 7.3 三条核心契约

| 契约 | 内容 |
|---|---|
| **§0.0 产品底线** | 装插件后 Desktop、第三方插件、IDE 内 DSH **同时可用**（同一 Host） |
| **§0.0 安装可移植** | 干净机只需：Harness + 含 IDE app 的 tgz；不依赖本仓/开发机路径 |
| **§0.0 产品秉持** | 无伤 · 高性能 · 低占用 · 体积小 · 操作舒适 · token/上下文占用小 |

---

## 附录 A：文件改动清单（本轮）

| 文件 | 类型 | 对应项 |
|---|---|---|
| `src/vs/base/parts/sandbox/electron-browser/preload.ts` | 修改 | DEF-25 |
| `src/vs/workbench/services/dshShell/electron-browser/dshNativeShell.ts` | 修改 | DEF-31 |
| `src/vs/workbench/contrib/dsh/browser/commands/dshIdeCommandBridge.ts` | 修改 | DEF-33 |
| `src/vs/workbench/contrib/dsh/browser/commands/dshIdeHumanCommands.ts` | 修改 | DEF-23 |
| `src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilities.contribution.ts` | 修改 | DEF-23 |
| `src/vs/workbench/contrib/files/browser/views/explorerViewer.ts` | 修改 | DEF-23 |
| `dsh-ide-plugin/catalog/client.js` | 修改 | DEF-22 / 23 / 33 |
| `dsh/client/ui-primitives/src/client/ideBridge.ts` | 修改 | DEF-33 |
| `dsh-ide-plugin/scripts/probe-attach-p1-gaps.test.mjs` | 修改 | DEF-22 / 23 探针 |
| `dsh-ide-plugin/scripts/probe-client-runtime.test.mjs` | 修改 | 探针修正 |

## 附录 B：归档文档索引

原 118 份文档已移至 `docs/_archive/`，按原目录结构保留：

| 类别 | 原文档 |
|---|---|
| 权威文档 | `DSH-IDE-控制面契约.md` · `DSH-IDE-形态重构-Cursor对齐.md` · `DSH-IDE-给DSH补充能力.md` · `DSH-IDE-编辑器耦合.md` · `DSH-IDE-架构分层.md` · `DSH-IDE-质量纲领.md` · `DSH-IDE-缺陷根因清单.md` · `DSH-快捷键恢复与重叠清单.md` · `DSH-IDE-stock补丁清单.md` · `DSH-IDE-重构台账.md` · `known-issues.md` · `README.md` |
| 工作台 | `workbench/` 全部（Wave-1 ~ Wave-4 的任务、回执、判决、探针） |

> 归档为**移动**而非删除。需要查阅历史细节时从 `docs/_archive/` 取；本报告是唯一现行依据。

---

**报告结束。**
