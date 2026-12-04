# 会话面闭包（从 GitHub `packages/client` 抄入）

Upstream: https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/client  

本目录已落入的包（sparse 自 GitHub，非 asar）：

## 运行时 / 槽位 / 连接

- `modules` — `@deepseek-ai/dsh-client-modules`
- `ui-slots`
- `connection`
- `shortcuts`
- `store`
- `config`
- `locale`
- `resources`
- `web`
- `file-upload`

## 会话主路径 UI

- `ui-conversation`
- `ui-chat`（conversation 的 chat target；缺了会漏零件）
- `ui-trajectory`
- `ui-sidebar`
- `ui-workspace`
- `ui-layout`（过渡期；整页 AppFrame 退役后可再裁）
- `ui-session` / `ui-session-status` / `ui-session-panel`
- `ui-theme` / `ui-primitives` / `ui-renderer` / `ui-dockkit` / `ui-responsive`
- `ui-tool` / `ui-attachment` / `ui-reference` / `ui-commands`
- `ui-model-selection` / `ui-input-trigger` / `ui-context-menu`
- `ui-approval` / `ui-user-questions` / `ui-secret-mask` / `ui-message-feedback`
- `ui-brand-official`

## 刻意未抄（后置）

- `ui-plugin-market` / `ui-plugin-manager` / 大量 settings-* / sidebar-terminal 等非会话主路径
- `packages/` 下 Host 进程侧 `session-*` 持久化包（前端直连 RPC 即可）

缺依赖时：**回 GitHub `packages/client` 再加目录**，不要从 asar 猜。

## 本地 bundle

- 源码以 GitHub `src/` 为准。
- **构建**：`node scripts/build-dsh-client.mjs` → `dsh/harness` 完整上游图（Typert → host/client `tsc` → host/client `tsdown`，CSS modules 走 lightningcss）→ 回填 `dsh/client/*/lib` → `compose-shell`。
- 预设：`dsh/client/tsdown.client.ts`。
- **运行时**：单包 `/plugins/@deepseek-ai/dsh-client-*` 始终映射到 `dsh/client/*/lib`；combo（`??`）与 shell bootstrap 仍走 Host。

## 组合壳

- Chat/Sidebar 为 SlotHost，分别 adopt `main` / `sidebar`。
- **`compose-shell/`**：由 `build-dsh-client.mjs` 末步打成 `lib/client.js`，以 `@deepseek-ai/dsh-client-ui-layout` id 替换 Host AppFrame；boot combo 去掉 ui-layout 字节，单包 URL 重映射到本包。
