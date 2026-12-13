# chat 本地改动迁移清单（R-02）

> 对应 `docs/DSH-IDE-重构方案.md:80` R-02；分类口径见架构 §10.5「三方归属」（随上游删除 / 迁移到 contrib/dsh / 重写）。
> 扫描命令：`git grep -l -E "DSH_IDE_|DSH-IDE|isDshIdeShell|openIdeFile" -- src/vs/workbench/contrib/chat` → **13 个文件**（架构 §10.5 记「约 15 个」）。
> 逐行核对后：**12 处为注释或版权头，1 处为真实配置项**（`dsh.hostBaseUrl`）。

| # | 文件 | 本地改动 | 处置 | 说明 |
|---|---|---|---|---|
| 1 | `browser/actions/chatActions.ts` | A1：EditorContext「Generate Code」/ AuxBar 可见性开关 / ... 相关 action 已被裁剪 | 随上游删除 | 裁剪后无残留；DSH 侧不重实现 |
| 2 | `browser/agentSessions/agentHost/agentHostCustomizationService.ts` | peel stub：完整 Agents-window Agent Host 定制服务已移除 | 迁移到 contrib/dsh | 类本体仅剩空壳，随 chat 删除后由 AL-040 的 dshRemovedChatServices 同款方式承接（DI 令牌已在 DSH 侧） |
| 3 | `browser/chat.shared.contribution.ts` | A1：ChatAgentActionsContribution + getCustomModesWithUniqueNames 已删除；另含 dsh.hostBaseUrl 配置项 | 混合：配置项迁移 / 其余随删除 | hostBaseUrl 属 Host 连接配置，须迁 contrib/dsh；CTX 类删除项随上游 |
| 4 | `browser/chatPetService.ts` | 版权头改为 DSH-IDE contributors（本地化文件） | 迁移到 contrib/dsh | 与 AL-040 已下沉的 IDshChatPetService 合流 |
| 5 | `browser/chatStatus/chatStatusItemService.ts` | 版权头改为 DSH-IDE contributors | 随上游删除 | 无 DSH 专有逻辑，仅版权头 |
| 6 | `browser/sessionTypeAvailability.ts` | 已移除 Copilot setup 命令，改为指向 Host connect | 重写 | 行为已改指 Host；随 chat 删除时必须保留该指向 |
| 7 | `browser/speechToText/chatSpeechToTextServiceUnavailable.ts` | 版权头 + 抛错文案「Dictation is not available in DSH-IDE」 | 随上游删除 | 文案随 chat 一起消失；语音能力不在裁剪清单内 |
| 8 | `browser/widget/chatContentParts/chatAnonymousRateLimitedPart.ts` | 限流提示去掉 Copilot setup CTA | 随上游删除 | 纯裁剪 |
| 9 | `browser/widget/chatWidget.ts` | Agent Host 目录选择器/工作目录门禁关闭；不提供 Continue/Open Conversation 桥 | 随上游删除 | widget 整体随 chat 删除 |
| 10 | `browser/widget/input/chatInputOnboardingHosts.ts` | 版权头改为 DSH-IDE contributors | 随上游删除 | 无专有逻辑 |
| 11 | `browser/widget/input/modelPicker/modelPickerItemPrimitives.ts` | 去掉 Copilot plan 升级 CTA | 随上游删除 | 纯裁剪 |
| 12 | `browser/widget/input/modelPicker/modelPickerWidget.ts` | 去掉模型选择器的 Copilot 登录 CTA | 随上游删除 | 纯裁剪 |
| 13 | `electron-browser/chat.contribution.ts` | 产品 voice / CLI ChatCommandLine / AgentHost openNewSession 等注册被裁剪 | 随上游删除 | 裁剪后保留项须在 R-22 时逐一确认 |

**处置统计**：随上游删除 10 · 迁移到 contrib/dsh 2 · 混合 1（chat.shared.contribution.ts）· 重写 1（sessionTypeAvailability.ts）—— 共 13。

**风险提示**：`chat.shared.contribution.ts` 的 `dsh.hostBaseUrl` 与 `sessionTypeAvailability.ts` 的 Host connect 指向，是 R-22 裁剪时**必须先迁移**的两处，否则删除 chat 会连带丢失 Host 连接配置与引导。
