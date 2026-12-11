# 检查报告（2026-12-11 11:40）

对上一轮交付（`5cb1a54a` → `92b3a991`）与之后出现的未提交改动做独立复核。

## A. 门禁真值

| 项 | 结果 |
|---|---|
| `pnpm run dsh:probe-plugin` | **85 passed**（上次报告 82；+3 来自 `probe-editor-ai-store` / `probe-g6-tab-multiline` / `probe-g8-workspace-menus`） |
| `pnpm run dsh:quality` | **passed** |
| `npx tsc --noEmit -p src/tsconfig.json` | **0 errors** |
| `pnpm run dsh:build-plugin` | `dsh-ide-1.0.0-dev.2.tgz` / **60 files** |
| `pnpm run dsh:size` | packed **106701 B** |

## B. 本次检查发现并已修复的问题（5 项）

### B1. `ide_search_view` 是死工具（P0，真缺陷）

原实现在 IDE 侧用 `document.querySelector('[data-dsh-search-view]')` 抓 DOM，但**该选择器在全仓不存在**（`git grep` 仅命中它自己）。结果：工具永远返回 `{ open: false }`，模型拿到的是"Search 未打开"的永久假象。

**修复**：改读 `ISearchViewModelWorkbenchService.searchModel.searchResult`（Search 视图渲染用的同一个模型），返回真实 query / count / fileCount / matches（path:line + preview）。用 `query === null` 判"无搜索"，而不是用服务存在性。

**防回归**：`probe-ide-tools-registration` 新增断言 —— 禁止 `data-dsh-search-view` 回归文本、必须出现 `searchViewModelService.searchModel`、四个新 capability 的 `case '…':` 必须存在。

### B2. `ide_test_failures` 漏掉 Errored（P1，语义缺陷）

原实现只判 `ownComputedState === TestResultState.Failed`，把崩溃/超时的 `Errored` 排除在失败之外；`total` 也只数 `Failed`。VS Code 自己的 `isFailedState()` 明确把两者都算失败。

**修复**：改用 `isFailedState()`（来自 `testing/common/testingStates.js`），`total = Failed + Errored`。

### B3. `lastEditorAiRoutes` 卸载残留（P1，可逆性违规）

`LAYERS.md` 的卸载契约写明：除 G16 `workspacePath` 外，模块级状态必须由 `installBridge()` 的 disposer 复位。新加的 `lastEditorAiRoutes` 是模块级可变对象，但 `resetBridgeState()` 没清它 → 二次 `apply()` 会带着上一代 Host 的 model 路由。

**修复**：`resetBridgeState()` 清空两个槽。

### B4. `LAYERS.md` 承诺过期（P1，文档失真）

原文写「L4 只装 auto-context；§2 落地前没有 tool 挂载路径；`ide.*` 是 capability 不是 tool」。M4 已落地 → 现改为描述七项 tool 的实际挂载语义（deferLoading、presence 跟随、Shared 降级）。

### B5. `README.md` 三处过期（P2，文档失真）

- `agent/ L4 auto-context (inbox ask only; no tool module until §2 lands)` → 改为已含七项 tool
- 英文 capability 表漏 4 个新 capability 且断言「not model tools」→ 补全
- 中文同一行 → 补全
- 两处表格各补一行「Model tools (M4) / 模型 tool（M4）」

## C. 已验证为正确（不改）

| 项 | 验证方式 |
|---|---|
| `ide.testFailures` 的 `ITestResultService.results` / `ITestItem.extId` / `ITestTaskState.messages` | 逐个对照 `testResultService.ts` / `testTypes.ts` 类型定义 |
| `ide.scmStatus` 的 `ISCMService.repositories` / `ISCMProvider.groups[].resources` | 对照 `scm.ts:60,189` |
| `ide.terminalTail` 的 `ITerminalInstance.xterm.getBufferReverseIterator()` | 对照 `terminal.ts:1097` + `xtermTerminal.ts:390`（实现返回 `string`） |
| `ide.open_diff` 参数（path/modified/original/title） | 与 IDE `showDiff()` 的 `requiredString`/`optionalString` 一一对应 |
| `/dsh-ide/editor-ai` 的鉴权链路 | catalog 页面与 launch 走同一 `admitsLaunch`；`peerScope.principal.kind === 'owner'` 覆盖同源页面，实测路径成立 |
| `EDITOR_AI_ROUTE` 与 `SESSION_PATHS.editorAi` 与 `DSH_SESSION.editorAi` 三处常量 | 值一致（`/dsh-ide/editor-ai`） |
| `dshProtocol.editorAi` 是死常量 | 确实无消费者，但作为镜像常量与 `startup`/`notify` 同批存在，属登记性质，不构成缺陷 |
| G6 `allowMultiline` 设置 | `dshInlineCompletions.contribution.ts:35,84,158,183` 真实存在 |
| G8 `isDshIdeShell` 隐藏 rename/delete | `ui-workspace/src/client/index.ts:347-361` + `lib/client.js` 均已同步 |
| G3 `isActivatableIdeFilePath` | `QuotePreview.tsx:78,103` + `lib/client.js:486` 均已同步 |

## D. 关键环境事实（影响结论可信度）

1. **本仓有并发写入者**：`dshSurfaceService.ts` 的 mtime（11:25:25）晚于我第一次 `tsc`，且 `src/vs/workbench/services/dshShell/browser/` 是新建未跟踪目录。一次 `probe` 跑出 3 个失败（`pushWorkspace clears bridge…` 等），20 秒后重跑全绿——**是并发编辑的瞬时态，不是代码缺陷**。
2. **`dshCompose.ts` 未跟踪但被两个已跟踪文件 import**（`dshCommands.ts:38`、`dshToggleChat.ts:19`）。同类未跟踪且被 import 的 TS 共 16 个。这意味着**从干净 checkout 构建会失败**——这些文件必须入库，否则 HEAD 不可复现。
3. `docs/README.md`（AGENTS.md 指定的权威枢纽）和 `docs/DSH-IDE-编辑器耦合.md`（"唯一 G 表"）**都是未跟踪**。

## E. 未做（诚实边界）

- **未 commit**：用户未授权本轮提交。
- **未做人手验收**：按 AGENTS.md「不再以 Computer Use 关单」，M2 Settings 轴 / M3 G17 / M4 / M5 的真机验收需要人。
- **未重启宿主**：`~/.dsh/dsh-ide-endpoint.json` 仍不存在（插件未加载），所有依赖 EditorPeer 的验收仍阻塞。

## F. 建议下一步（按优先级）

1. **把未跟踪但被 import 的 16 个 TS 文件 + `docs/README.md` + `docs/DSH-IDE-编辑器耦合.md` 入库** —— 否则 HEAD 不可构建、AGENTS.md 的权威链接断。
2. **重启 DSH Desktop**（`dsh-ide` 依赖已恢复在 profile 中），解锁 M2 Settings / M3 / M5 真机验收。
3. 处理新增缺陷 **IDE-DEF-22/23/24/25**（AGENTS.md 已登记，G17 Chip 质量）。
