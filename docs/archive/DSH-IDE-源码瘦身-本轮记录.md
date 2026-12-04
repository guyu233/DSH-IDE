# DSH-IDE 源码瘦身 · 本轮记录

> 日期：2026-12-02  
> 原则：只删有证据的死代码 / 断链测试 / 已解耦产品面；不碰 `dsh-ide-plugin`、现行 `docs/DSH-*.md`、DSH surface 接线。

## 已删除

| 项 | 说明 |
|---|---|
| `platform/remoteTunnel/**`（13）+ `contrib/remoteTunnel/**`（2） | VS Code Remote Tunnel 产品面；已从 `workbench.desktop.main` 与 `sharedProcessMain` 解耦 |
| 孤儿测试约 15 个 | 指向已删的 `platform/agentHost`、`parts/sessions`、tunnel 实现等 |
| `test/**/componentFixtures/**`（44） | 依赖已丢失且未进 git 的 `fixtureUtils`；整树删除，避免留下更大断链 |
| tunnel 断链测试 2 个 | `selfSignedCert` / `tunnelProxy` 实现已不在 |

## 第二轮（dictation 剥离 + 删 Voice 栈）

| 项 | 说明 |
|---|---|
| `voiceGlow` / `voiceGlowController` | 迁入 `speechToText/`，供 dictation mic glow 复用 |
| dictation 引用 | 麦克风存储键保留历史 `agentsVoice.microphoneDevice`；菜单/onboarding/actions 去掉 Voice Mode |
| 已删目录 | `contrib/agentsVoice`、`chat/browser/voiceClient`、`voiceInputMode`、`chat/common/voiceClient`、`voicePlaybackService` 及对应测试 |
| `chat.shared.contribution` | 不再注册 Voice Mode / voiceClient 服务 |

## 第三轮（agentSessions 拆到根后删除）

| 项 | 说明 |
|---|---|
| DSH 欢迎入口 | 迁到 `chat/browser/dshWelcomeBanner.ts`（保留 `workbench.action.openAgentsWindow` → `dsh.launch()`）；欢迎页去掉空 `AgentsWindowGraphic` |
| Provider 助手 | 迁到 `chat/common/agentSessionProviders.ts` |
| Session type 可用性 | 迁到 `chat/browser/sessionTypeAvailability.ts` |
| Local model / terminal output | 迁到 `modelPicker/` 与 `accessibility/` |
| Null 服务面（过渡） | 曾用 `nullAgentSessions` / `nullAgentHostCustomization` / `nullAgentHostStubs` 承接 DI；已在「Null 三次收口」整段删除 |
| 已删目录 | `chat/browser/agentSessions/**`（57）+ `chat/electron-browser/agentSessions/**`（1） |
| 配置 | `agentSessionsConfiguration.ts`（含 `dsh.hostBaseUrl`）保留在 browser 根 |

### Null 二次收口

从 `nullAgentHostStubs` 去掉已无真实调用的服务：ActiveClient / UntitledProvisional / NewSessionFolder / PolicyContinuation / TitleBarStatus / EditorActivity / RepositoryPicker / sessionOpener / chat-owner helpers。消费者改为空路径或 transcript-only。

### Null 三次收口 → 删除

| 项 | 说明 |
|---|---|
| 消费者 peel | 去掉 `IAgentSessionsService` / `IAgentHostCustomizationService` / ImportConversationStore / SessionSummaryHover / ToolSetEnablement 的 DI 与 Agent Host 空路径；Continue-in 仅 transcript；toolsListWidget 本地空 enablement |
| 已删文件 | `nullAgentSessions.ts`、`nullAgentHostCustomization.ts`、`nullAgentHostStubs.ts` |
| `chat.shared.contribution` | 去掉三处 side-effect `import './nullAgent*.js'` |
| 保留 | `platform/chatContracts/.../nullAgentHostService.ts`（`IAgentHostService` 平台桩，另轨） |

## 误删后恢复

| 项 | 说明 |
|---|---|
| `services/files/browser/elevatedFileService.ts` | 从 HEAD 恢复（浏览器桩，测试 / web 需要） |
| `services/textfile/browser/browserTextFileService.ts` | 从 HEAD 恢复 |

## 类型检查收口（2026-12-02）

| 项 | 说明 |
|---|---|
| Electron 类型 | 项目不自带 Electron 二进制（运行借用外部）；`node build/npm/electronTypes.ts` 只下载 `.build/typings/electron.d.ts`（`tsconfig` 已 path-map） |
| 非 peel 断链 | 修 `RepositoryRef`、`coarseDiffCount`、Copilot CLI 残留、MCP/extHost、marketplace、attachment、scroll/DnD 等 |
| peel 残留 | `agentSessionProviders` 相对路径、`mcpCommands` ActionItem 类型、`genericChipsLane`、Continue-in `model`、unused DI 一并清掉 |
| 验收 | `tsc --project src/tsconfig.json --noEmit --skipLibCheck` → **0 errors** |

## 验收

- `workbench.desktop.main.ts` / `workbench.common.main.ts` / `sharedProcessMain.ts` 不再 import remoteTunnel
- `rg agentSessions/ src` 无生产路径引用（仅文档注释）
- `rg nullAgentSessions|nullAgentHostCustomization|nullAgentHostStubs src` 无命中
- `tsc` client `--noEmit` 0 errors（需已生成 `.build/typings/electron.d.ts`）
- 运行入口仍为 `out/`（本轮未改构建产物）

## 本轮问题收口状态

- 类型检查 / Null peel / Electron typings：**已全部解决**（`tsc --noEmit` = 0）
- 仍保留、不在本轮“断链清理”范围内：`platform/chatContracts` 的 `NullAgentHostService`（仍有真实 DI 消费者）
- 建议下一步（产品/工程，非报错）：再建 git 基线；按需再评估 Agent Host 契约面收窄

## IDE 进程生命周期（随 Harness 退出）

| 侧 | 文件 | 行为 |
|---|---|---|
| 插件 | `dsh-ide-plugin/lib/lifecycle.mjs` + `launch.mjs` + `index.js` | 跟踪 `idePid`；卸载/`exit`/`SIGTERM` 时 `taskkill /T /F` + `clearEndpoint`；启动传入 `DSH_PARENT_PID` / `--dsh-parent-pid` |
| IDE | `src/vs/platform/dsh/electron-main/dshParentLifecycle.ts`（`mainImpl` 最早接入） | 父进程消失则 `app.quit()`，超时强制退出，释放 user-data / runtime 占用 |
| 端点 | `~/.dsh/dsh-ide-endpoint.json` | 增加 `idePid`；宿主退出时删除 |
