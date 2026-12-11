# M2–M6 最终状态（主智能体 · 2026-12-11）

> **⚠ 本文件是 2026-12-11 的历史进度账，部分内容已过期，不构成当前事实。**
> 已确认过期：`:70` 的 `ide.searchView` 读 `[data-dsh-search-view]` —— 该选择器已删除，实现改为 `searchViewModelService.searchModel`（`src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilityHandlers.ts:489`）。
> 当前事实以 `dsh-ide-plugin/README.md` / `LAYERS.md` / `docs/known-issues.md` 为准。

## 交付总览

| 批次 | commit | 文件 | 验收 |
|---|---|
| 1–3（Wave-3 收口 + 版本解耦 + 上游裁决） | `5cb1a54a` | 208 | 80 probes / quality / packed 97754 B·57 |
| M2 审计工具 | `fe2aef05` | 2 | `dsh-adaptive-audit` 6/6 ok |
| M4 §2 七项 tool + IDE 4 capability | `8e913cad` | 14 | 81 probes / quality / tsc 0 errors |
| M5 Accounts 手势 | `ba491c90` | 6 | 82 probes / quality / tsc 0 errors |

## M2 — 宿主盒布局根（G14）

| 轴 | 状态 | 证据 |
|---|---|---|
| 宽度轴 600/720/900/1100/1400/1920 | **通过** | `node scripts/dsh-adaptive-audit.mjs --port 9229` → `all 6 surface/width pairs clean`，exit 0 |
| Settings 轴（General/Models/Agent presets/Remote connection × 600/900/1400） | **通过（2026-12-11）** | `dsh-settings-audit` **12/12 ok**；DEF-02 复验：embedded `min-width:720` + host `overflow:auto` |
| DEF-01/02/03 静态根因 | **已拆** | 无 `contain:strict`（仅无关的 AnimatedRows）、无 `min-width:720`、无 `Math.max(...,1200)` |

**审计工具修复（真实缺陷，已入库）**：
1. `scripts/dsh-cdp-window.mjs`：native fallback 曾用 CDP CSS 像素匹配 Win32 物理像素，在 150% DPI 永远失败 → 改为「按面积选 PID 最大可见窗口 + 直接 Win32 坐标」。
2. `scripts/dsh-launch-debug.mjs`：FIX-1 引入的 `launch() requires lifecycle` 回归 → 补 `createLifecycle()`。

**解锁条件（P0）**：重启 DSH Desktop（宿主会重新读取 profile 的 `dsh-ide` 依赖），然后：
```
node scripts/dsh-launch-debug.mjs          # 起 IDE（需 ELECTRON_RUN_AS_NODE 未设置）
node scripts/dsh-settings-audit.mjs --port 9229
```

## M3 — 显式附加通路（G17 → G2/G3/G12 → G4）

| 项 | 状态 |
|---|---|
| G17 拖放适配器 `installIdeMimeDropAdapter` | **代码已落地**（`catalog/client.js`），`probe-attach-p1-gaps` 断言绿 |
| G12 `queueAttach` 一槽队列 | **代码已落地**，`probe-client-lifecycle` 覆盖 abort 清理 |
| G17 真机 CU | **未验证（环境阻塞）** |
| G2（诊断/Diff/终端原子附加） | **代码已落（2026-12-11）**：`tryAtomicAttachSelection`；探针钉 |
| G3（Quote 回跳 path+#L） | **代码已落（2026-12-11）**：Diagnostics `L…` + `isActivatableIdeFilePath`（ui-primitives lib 已单包重建） |
| G4（watermark/tip 死链） | **代码已落（2026-12-11）**：改挂 `dsh.toggleChat` |
| G2/G3/G4/G12 真机 CU | **未验证（环境阻塞）** |
| §0.1c 摘记 | [`.build/refactor/m3-g2-g3-g4-source-review.md`](../../../.build/refactor/m3-g2-g3-g4-source-review.md) |

## M4 — 模型 tool（§2 / G6）— **已关闭**

### 插件侧 `agent/tools.js`（新增，~250 行）

七项，全部 `deferLoading: true`：

| Tool | 范围 | 底层 capability |
|---|---|---|
| `ide_diagnostics` | IDE-only | `ide.diagnostics` |
| `ide_buffers` | IDE-only | `ide.buffers` |
| `ide_open_diff` | IDE-only | `ide.showDiff` |
| `ide_test_failures` | IDE-only | `ide.testFailures`（新增） |
| `ide_search_view` | IDE-only | `ide.searchView`（新增） |
| `ide_scm_status` | Shared | `ide.scmStatus`（新增） |
| `ide_terminal_tail` | Shared | `ide.terminalTail`（新增） |

- IDE-only 五项随 inbox presence 挂载/卸载；Shared 两项无 IDE 时返回 `{ available: false, reason }` 而非抛错。
- 全部薄封装 `inbox.ask(ide.*)`；L4 不 import `peer/` 或 `launch/`。
- `attach.mjs` 懒加载 `tools.js` + `@deepseek-ai/dsh-tools`（冷启动不加载 defineTool 运行时）。

### IDE 侧 `dshCapabilityHandlers.ts`（+321 行）

新增 4 个**只读** handler：

| Handler | 读什么 | 绝不做什么 |
|---|---|---|
| `ide.testFailures` | 最近一次 `ITestResultService.results` 的 failed 项 | 不 `runTests` |
| `ide.searchView` | `[data-dsh-search-view]` 的 DOM 切片（**已过期 → 见文件头**） | 不发起搜索 |
| `ide.scmStatus` | `ISCMService.repositories` 的 group 计数 | 不 stage/commit |
| `ide.terminalTail` | 活动 `ITerminalInstance.xterm.getBufferReverseIterator()` | 无 sendText/sendKey/shell |

`DshIdeCapabilityName` union 扩 4 项；contribution 注入 `ITestResultService` / `ISCMService` / `ITerminalService`。

### 验收

```
node dsh-ide-plugin/scripts/probe-ide-tools-registration.test.mjs
→ OK ide tools registration: 7 tools, deferLoading, presence-safe shared fallback, reversible  (exit 0)
npx tsc --noEmit -p src/tsconfig.json
→ exit 0, 0 errors
pnpm run dsh:probe-plugin → 81 offline probes passed
```

## M5 — Accounts 手势（G15）— **已关闭（静态）**

| 手势 | 改前 | 改后 |
|---|---|---|
| 悬浮 | 姓名+contact+「双击开 Harness/右键菜单」长提示 | **仅姓名**（无名则 Accounts） |
| 左键单击 | `onLeftClick` no-op | **打开/聚焦 Desktop + 鲸鱼喷水动效**（700ms，`prefers-reduced-motion` 关闭） |
| 左键双击 | `openDesktop()` → `dshMainService.launch()`（**实为 IDE launch**） | **不再作为第二条路径**（单击已覆盖） |
| 右键 | DSH Settings + DeepSeek 账号块 + AccountsContext | **仅 DSH Settings + AccountsContext** |

`openDesktop()` 改为**只走 `dsh://open`**（Desktop 注册协议）；删除 `dshMainService.launch()` 的 IDE 窗口路径——这是 G15 的根因。删除只服务旧主菜单的 `buildAccountActions` 死代码。

### 验收

```
node dsh-ide-plugin/scripts/probe-accounts-gesture.test.mjs
→ OK accounts gesture: Desktop-only open, name-only hover, click+spout, trimmed right-click  (exit 0)
npx tsc --noEmit -p src/tsconfig.json → 0 errors
pnpm run dsh:probe-plugin → 82 offline probes passed
```

**未验证**：Computer Use 真机截图（需宿主重启 + IDE 运行）。

## 旁路 — 编辑器 AI 独立模型两槽（2026-12-11）· **代码已落 · 验收未关**

产品权威：[`编辑器耦合` §4](../../DSH-IDE-编辑器耦合.md)（非本表 SSOT）。

| 项 | 状态 |
|---|---|
| `peer/editor-ai-store.mjs` + `editor-ai-routes.mjs`（`GET/POST /dsh-ide/editor-ai`） | **已落** |
| Settings 两槽 UI + `resolveEditorAiRoute`（禁会话 `modelSelection`） | **已落** |
| IDE `kind: tab \| inlineEdit`（Tab / Inline / Fix / 终端 NL） | **已落** |
| 离线探针（含 `probe-editor-ai-store`；全套 `dsh:probe-plugin`） | **绿（83）** |
| Host 插件同步进 Desktop profile + 重启后 Settings 可见 | **未做完** |
| Computer Use（无会话 complete；两槽独立生效；无 activation 回归） | **未做完** |
| G6 Tab 多行 | **未做**（仍属 M4 余量） |

## M6 — 扩展产品面

**未启动**（文档明确「远期、不阻塞 M1–M5」）。范围：Browser 人机 vs Host `browser-use`；Checkpoint / Plan / Computer Use 交织；纪律优先 HOST-EXTEND。

## 提交透明度说明（重要）

工作树在本会话开始前已有大量未提交改动（`git status` 800+ 项）。我的四个 commit 分别只含：
- `5cb1a54a`：Wave-3 插件收口（208 files，均为我/子智能体产出）
- `fe2aef05`：M2 审计工具 2 文件
- `8e913cad`：M4 14 文件（**含 `dshCapabilityHandlers.ts` 里会话前已存在的 auto-context 增强**：`contextSnapshot(args)` 参数化、selection 投影、`lastEditedPath` —— 同属 IDE capability 面，未单独拆分）
- `ba491c90`：M5 6 文件（**含 `globalCompositeBar.ts` 里会话前已存在的 `setInterval(refresh, 5000)` 删除** —— 该轮询移除与 M5 的 focus 触发刷新配套，未单独拆分）

两处「顺带」都是同一文件、同一功能面的既有改动，已随 `82 probes` + `tsc 0 errors` 验证。若需严格拆分，可 `git show <commit>` 后单独 revert 这两段。

## 最终账本

| 指标 | 值 |
|---|---|
| 离线探针 | **82 passed**（Wave-3 起点 80 → +2：tools registration + accounts gesture） |
| quality | 通过 |
| packed | **100637 B / 58 files**（Wave-3 起点 97754/57；+2883 B/+1 来自 §2 七项 tool 模块） |
| `tsc -p src/tsconfig.json` | **0 errors** |
| commit | 4 个：`5cb1a54a` / `fe2aef05` / `8e913cad` / `ba491c90` |

## 剩余未决（按优先级）

1. **P0 宿主重启 / 插件同步**：解锁 M2 Settings 轴、M3 G17 CU、M5 CU、**编辑器 AI 两槽** Settings/CU。同步 `dsh-ide` 包进 Desktop profile 后重启 Host。
2. **P1 编辑器 AI 两槽 CU**：无会话 Tab/Inline；改两槽各自生效；Fix/终端 NL 跟 Inline；无 `waiting for activation`。
3. **P1 M2 整项 G14 关闭**：需 Settings 轴 + 全表面 CU 通过。
4. **P1 M3 整项 CU**：G17/G2/G3/G4/G12 代码已落；需宿主重启后 Computer Use。
5. **P2 M4 CU**：G6 **代码已落**（`allowMultiline`）；自动上下文代码已落；余写后/窄宿主 CU。
6. **P2 G8**：workspace rename/delete **代码已落**（`isDshIdeShell`）。
7. **P3 M6**：远期。

## 文档同步

| 文档 | 更新 |
|---|---|
| `docs/README.md` | M 波次拆分状态；旁路「编辑器 AI 两槽」 |
| `docs/DSH-IDE-编辑器耦合.md` | §4 两槽权威展开 + §4.2 未做完；§5/§7/§8/§9/§10 同轨 |
| `docs/DSH-IDE-形态重构-Cursor对齐.md` | M4 拆分（§2 已关 · 余量未关） |
| `docs/DSH-IDE-给DSH补充能力.md` | §2 已实现；§3 编辑器 AI 两槽状态 |
| `docs/DSH-IDE-控制面契约.md` | 编辑器 AI 行 + 验收未关指针 |
| `docs/DSH-IDE-架构分层.md` | L1/L3 + `dshEditorAi` / peer editor-ai |
| `docs/DSH-IDE-缺陷根因清单.md` | IDE-DEF-16 / IDE-DEF-15 关闭（既有） |
| `AGENTS.md` | 开放主线与两槽事实 |
| `docs/workbench/w3/M2-M6-PROGRESS.md` | 本文件（含两槽旁路账本） |
