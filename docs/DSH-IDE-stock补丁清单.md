# DSH-IDE Stock 补丁清单（相对 VS Code 基线）

> 索引：[`README.md`](./README.md)。  
> 目的：触达 stock 的改动分成「已归房 / 必须留钩 / 待收口」。磁盘落点 → 架构分层；产品形态 → 控制面 §0；**形态重构不复活 PEEL 掉的 stock Chat**（[`形态重构-Cursor对齐`](./DSH-IDE-形态重构-Cursor对齐.md) §0.3 / §5）。  
> **文风：** 可验证技术术语与可判定条件；禁止隐喻与口语化表述。  
> Code/Electron 升级后按本清单复验 HOOK / ROOM / PEEL。

分类：

- **ROOM** — 已在 `platform/dsh` / `services/dsh*` / `contrib/dsh` / `dsh-ide-plugin`
- **HOOK** — 必须留在 stock（DI/入口/CSS 挂载点），只准薄注释 + 调房间 API
- **PEEL** — Agents/Copilot 剥皮残渣，行为是「关掉或改文案」，不必搬家，但要登记

---

## 1. 已归房（ROOM）

| 房间 | 路径 |
|---|---|
| L0 门 | `src/vs/platform/dsh/**` |
| 产品开关 | `platform/dsh/common/dshProductGuards.ts`（Agents / Modern UI / Manage；Stock Chat 改道由 `revealDshProductChat` 承担，无常量） |
| 账户 | `workbench/services/dshAccount/**` |
| 连接 | `workbench/services/dshConnection/**` |
| Shell | `workbench/services/dshShell/**` |
| Runtime | `workbench/services/dshSurface/**` |
| 键策略 | `workbench/services/keybinding/common/dsh*` + `keychordLeader.ts` |
| 产品宿主 | `workbench/contrib/dsh/**`（含 `chrome/dshChromeDefaults`：`window.title` 模板 + Command Center） |
| Host 门 | `dsh-ide-plugin/**` |

---

## 2. 主进程 stock（全部走 ProductGuards）

| 文件 | 改动 | 状态 |
|---|---|---|
| `code/electron-main/app.ts` | 注册 `IDshMainService`、boot/launch IPC、Agents URL/`--agents` | HOOK + `refuseAgentsWindow` |
| `platform/launch/.../launchMainService.ts` | `--agents` → 普通窗 | HOOK + `refuseAgentsWindow` |
| `platform/windows/.../windowsMainService.ts` | `openAgentsWindow` no-op；`getRestoreWindowsSetting` 先读用户显式值，再读 `--dsh-restore-windows` 启动意图（防静默覆盖） | HOOK + `refuseAgentsWindow` + `readDshRestoreIntent`（房：`platform/dsh/electron-main/dshWindowRestore.ts`） |
| `platform/native/.../nativeHostMainService.ts` | `openAgentsWindow` / `showAgentsLauncher` no-op | HOOK + `refuseAgentsWindow` |
| `platform/workspaces/.../workspacesHistoryMainService.ts` | Jump List Agents 任务已删除；Recents 过滤 agent-sessions | PEEL（A2 消产品面，非 guard 隐藏） |
| `platform/onboarding/.../onboardingTryoutHandoff.ts` | Agents tryout 拒绝 | HOOK + `DSH_AGENTS_WINDOW_DISABLED` |
| `platform/environment/*/argv.ts` | `dsh-parent-pid` / `dsh-open-settings` / `dsh-restore-windows` CLI | HOOK（argv 定义必须在此） |
| `src/mainImpl.ts`（仓库根 `src/`，非 `src/vs/`） | 安装 parent lifecycle + borrowed tool PATH | HOOK |
| `extensions/git/src/main.ts` | `DSH_IDE_BORROWED_GIT` 优先进 `pathHints`（与 Host PATH-first `resolveExecutable('git')` 对齐；非第二套 git） | HOOK |

---

## 3. Workbench stock 钩子

| 文件 | 改动 | 状态 |
|---|---|---|
| `workbench.common.main.ts` | import dsh* contributions | HOOK |
| `browser/parts/globalCompositeBar.ts` | 账号 UI + Manage 隐藏 | HOOK + `DSH_HIDE_MANAGE_ACTIVITY` |
| `browser/parts/titlebar/titlebarPart.ts` | Manage 齿轮 | HOOK + `DSH_HIDE_MANAGE_ACTIVITY` |
| `browser/parts/titlebar/windowTitle.ts` / `commandCenterControl.ts` | 标题与 Command Center 标签解析 | **勿改死文案**；产品默认只经 `dshChromeDefaults` 的 `window.title` 模板变量（契约 §0.2） |
| AuxBar / ViewPane / Editor 盒模型 | DSH 画布宿主尺寸 | **G14 全表面**：IDE 只保证 `layout`→100% 盒；整棵 DSH 树在 client/compose-shell 根治+美观（契约 §0.3）；禁 overflow 遏制 CSS / 只修一两处 |
| `browser/parts/globalCompositeBar.ts` Accounts 头像 | 悬浮/单击/双击/右键 | **G15 未实施**（契约 §0.4）：勿在现 no-op/`openDesktop→ide launch` 上打补丁 |
| `browser/parts/auxiliarybar/auxiliaryBarPart.ts` | AuxBar 最小宽度 360（DSH 会话画布下限） | HOOK + 布局门禁 |
| `base/browser/ui/actionbar/actionbar.ts` | `getWidth` 100ms 宽度缓存（避免 sash 拖动时每个 action 的 `clientWidth` 强制全文档 layout） | HOOK + 注释 |
| `browser/parts/views/viewPaneContainer.ts` | ~~`forceOrientation` / `hidePaneHeaders`~~ **已删（R1 关闭）**：历史双 ViewPane 遗留，产品已单 pane 内嵌侧栏且零调用方；默认路径基线由 `viewPaneContainer.test.ts`「default (no private options)」钉住 | 已删（2026-12-10） |
| `browser/layout.ts` | 强制 Modern UI | HOOK + `DSH_FORCE_MODERN_UI` |
| `browser/workbench.contribution.ts` | modernUI 描述/默认 | PEEL（上游 chrome 文案） |
| `browser/media/floatingPanels.css` | DSH 四边描边 | HOOK（CSS 挂载点） |
| `contrib/modernUI/**` | 上游实验；DSH 强制开 | ROOM 外依赖，不迁 |
| `services/keybinding/browser/keybindingService.ts` | 调用 dsh 键策略 | HOOK（薄） |
| `contrib/dsh/browser/dsh.contribution.ts` | import `dshWelcomeBanner`（`gettingStarted.ts` 已无该导入；2026-12-10 机械核对更正） | HOOK |
| `contrib/welcomeGettingStarted/.../gettingStarted.contribution.ts` | `workbench.startupEditor` 默认 `none`（DSH 会话是启动面，避免第二棵 Welcome 布局树） | HOOK |
| `code/.../workbench.html(.dev)` | CSP / trusted-types `dshBoot*` | HOOK |
| `build/next/transpile.ts` | 保留/回填 side-effect CSS import（`VSCODE_DEV=1` import map 前置） | HOOK + 单测 |
| `product.json` / `productBrand` / `nls` rebrand | 产品身份 | HOOK |
| `eslint.config.js` | workbench↛electron-main 墙 | HOOK |

---

## 4. Chat / MCP / Copilot 剥皮（PEEL）

权威分层见 [`DSH-IDE-控制面契约.md`](./DSH-IDE-控制面契约.md) §1.0（脊柱 KEEP / 产品门 DOOR / 产品面 PEEL）。

| 层 | 现状 |
|---|---|
| **脊柱 KEEP** | `IChatService` / agents / LM / tools / `IChatSessionsService` / `IChatDebugService` / `IAgentHostConnectionsService` 等仍 DI；扩展 API 不断 |
| **产品门 DOOR** | 唯一入口 `dsh.toggleChat` → `revealDshProductChat` → `DshChatViewPane`（占用 `ChatViewId`）；`IChatWidgetService` 的 reveal/openSession 只薄改道，不返回 stock widget |
| **产品面 PEEL** | stock Chat F1/menus/welcome、ChatEditor、Models/Customizations、MCP/Sessions 产品菜单、silent open **Action** 桥、Agents 窗、marketplace Null、大量 tips/timeline 死树 — **产品打开桥已撕** |

| 区域 | 策略 |
|---|---|
| 产品打开门 | 仅 `dsh.toggleChat` → `revealDshProductChat`（无 Action2 `chat.open`） |
| **G4 残留** | **已改挂（2026-12-11）**：watermark + `tip.planMode` → `dsh.toggleChat`。无产品 Action2 `chat.open`；`openModelPicker`/`openModePicker` 等前缀命令仍活跃（非基命令死链）。跟踪：耦合 **G4** · 缺陷 **IDE-DEF-14**（代码已落 · 余 CU 真机验收）。 | **代码已关** · 余 CU 真机验收 |
| Agents Window | Jump List 删；`--agents` → `refuseAgentsWindow` |
| stubs | `contrib/dsh/browser/stubs/` Null MCP / marketplace / chat 产品面 |

**禁止**将整棵 `contrib/chat` 迁入 `contrib/dsh`；**禁止**再加 silent `chat.open` Action 桥。

### 4.1 整树剥除（PEEL · 2026-12-11）

| 路径 | 原用途 | 裁决 |
|---|---|---|
| **`cli/`**（Rust `code-cli`） | 上游 `code tunnel` / agent host / 独立 CLI 二进制；Azure `product-build-*-cli` 打包进 `bin/` | **已删**。DSH-IDE 产品路径不依赖：插件只校验 **`out/cli.js`**（`src/cli.ts`→TS）；运行时 PATH 借 Desktop `resources/runtime/cli/bin`。与仓库根 `cli/` 无关。上游 PR 的 `pr-linux-cli-test` 在 `cli_affected=false` 时跳过；完整 VS Code CLI 发行管线若重跑会缺源（本仓非合入目标） |
| **`build/gulpfile.cli.ts`** | 仅服务根目录 `cli/` 的 gulp 入口（未被主 `gulpfile` import） | **已删**（随 `cli/` PEEL） |
| **`build/azure-pipelines/cli/**`** + **`product-build-*-cli.yml`** | 上游 CLI 打包/测试作业 | **已删**（随 `cli/` PEEL） |
| **`build/azure-pipelines/copilot-shim/**`** | 上游 Copilot shim 管线 | **已删**（本仓无 Copilot 产品面） |
| **`test/sanity`** · **`test/smoke`** · **`test/automation`** | 上游 sanity / Playwright smoke 与共享 automation | **已删**。DSH 质量门走 `dsh:probe-plugin` / `dsh:quality`，不跑上游 smoke。`package.json` 的 `smoketest*` 已去；`pnpm-workspace` / `build/npm/dirs.ts` 已摘成员。Azure `product-build*.yml` 仍可能引用 `sanity-tests.yml`（模板已删）——本仓非上游合入目标 |
| **`extensions/mermaid-markdown-features`** | Mermaid 预览扩展（~百 MB 依赖；本就未进 workspace / 产品包） | **已删**；gulp `compile-extensions` 已摘 tsconfig |
| **`extensions/vscode-api-tests`** · **`vscode-colorize-tests`** · **`vscode-colorize-perf-tests`** · **`vscode-test-resolver`** | 仅供上游 integration/smoke 的测试扩展 | **已删**；workspace / gulp / `excludedExtensions` 已摘 |
| **`screenshots/`** | 本地 CDP/UI 截图草稿（未入产品、未 gitignore） | **已删** |
| **`.agents/skills/launch/**`** | Cursor Agents「launch IDE」技能脚本 | **已删**（磁盘已空则整树去掉）；非 DSH 产品面 |

---

## 5. 不迁清单（永远 HOOK）

- `app.ts` DI 注册与 IPC `handle`
- `argv` 字段定义
- `workbench.html` CSP
- `product.json` 品牌
- `keybindingService` 里一行策略调用
- `globalCompositeBar` 账号按钮渲染
- `revealDshProductChat` 调用点（仅 `dsh.toggleChat` + `IChatWidgetService`）

## 6. DSH 头部 stock 文件补登记（R-25）

> 来源：`node scripts/check-stock-registration.mjs`（2026-12-14）。该脚本扫描 `src/vs` 前 400 字节里
> 带 `DSH-IDE contributors` 版权头的文件，要求每一个都在本清单中被点名；否则视为「未登记的 stock 补丁」报红。
> 本节登记的是此前各节按目录概括、未逐文件点名的部分。

| 文件 | 类型 | 说明 |
|---|---|---|
| `src/vs/platform/chatContracts/common/mcpConfigTypes.ts` | 新增房间 | MCP 配置契约类型（chat 剥离后保留的类型面） |
| `src/vs/workbench/services/dshEditorAi/browser/dshEditorAi.contribution.ts` | 新增房间 | 编辑器 AI 槽注册 |
| `src/vs/workbench/services/dshEditorAi/browser/dshEditorAiService.ts` | 新增房间 | 编辑器 AI 槽服务 |
| `src/vs/workbench/services/dshEditorAi/common/dshEditorAi.ts` | 新增房间 | 编辑器 AI 槽契约 |
| `src/vs/workbench/contrib/onboarding/browser/nullOnboarding.contribution.ts` | PEEL 替换 | 上游 onboarding 面移除后的空实现 |
| `src/vs/workbench/contrib/speech/browser/nullSpeech.contribution.ts` | PEEL 替换 | 上游 speech 面移除后的空实现 |
| `src/vs/workbench/contrib/chat/browser/chatPetService.ts` | PEEL 替换 | chat pet 面移除后的空服务 |
| `src/vs/workbench/contrib/chat/browser/chatStatus/chatStatusItemService.ts` | PEEL 替换 | chat 状态项 |
| `src/vs/workbench/contrib/chat/browser/speechToText/chatSpeechToTextServiceUnavailable.ts` | PEEL 替换 | 语音转写不可用占位 |
| `src/vs/workbench/contrib/chat/browser/widget/input/chatInputOnboardingHosts.ts` | PEEL 替换 | chat 输入区 onboarding 宿主 |
| `src/vs/workbench/contrib/inlineChat/browser/inlineChatSessionServiceStub.ts` | PEEL 替换 | inline chat DI 桩（R-22 需清理） |
| `src/vs/workbench/browser/parts/auxiliarybar/test/browser/dshAuxiliaryBarMinimumWidth.test.ts` | 测试 | AuxBar 最小宽度门禁 |
| `src/vs/workbench/contrib/welcomeGettingStarted/test/browser/dshStartupEditorDefault.test.ts` | 测试 | 启动编辑器默认 none 门禁 |
| `src/vs/workbench/services/keybinding/test/browser/dshKeybindingPolicy.test.ts` | 测试 | 键位策略门禁 |
| `src/vs/workbench/services/keybinding/test/browser/dshKeychordLeader.test.ts` | 测试 | 键弦 leader 门禁 |
| `src/vs/workbench/services/keybinding/test/browser/keychordLeader.test.ts` | 测试 | 上游键弦 leader 测试（含 DSH 调整） |
