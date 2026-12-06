# 会话面闭包（从 GitHub `packages/client` 抄入）

Upstream: **DSH** `packages/client`（公开仓名历史为 deepseek-harness）。  

**DSH-IDE 没有 harness。** 运行时后端 = DSH（Door→Host）。构建缓存只许 `.build/dsh-source`（或 `DSH_SOURCE`），禁止再出现 `dsh/harness`。

本目录已落入的包（从 DSH 抄入，非 asar）：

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
- `ui-layout`（**仅** `src/` 供 compose-shell 引用；**不**进入 `lib-manifest`、不发布 AppFrame `lib/`；运行时 id 由 `compose-shell/lib/client.js` 承接）
- `ui-session` / `ui-session-status` / `ui-session-panel`
- `ui-theme` / `ui-primitives` / `ui-renderer` / `ui-dockkit` / `ui-responsive`
- `ui-tool` / `ui-attachment` / `ui-reference` / `ui-commands`
- `ui-model-selection` / `ui-input-trigger` / `ui-context-menu`
- `ui-approval` / `ui-user-questions` / `ui-secret-mask` / `ui-message-feedback`
- `ui-brand-official`

## 已毕业（原 host-asar）

- `ui-plugin-market` / `ui-plugin-manager` / `ui-plugin-recommendations`
- `ui-sidebar-terminal`
- `ui-settings` + `ui-settings-{general,account,models,session-log,shell,subagent,web-search,agent-loop}`
- `ui-directory-picker-{browse,native}`

`DSH_HOST_ASAR_PACKAGE_ALLOWLIST` 已空；默认走 in-tree `lib-manifest`。实验回退：`DSH_IDE_HOST_ASAR_ALLOW=…`。推荐 `DSH_IDE_HOST_ASAR=0`。

仍未抄：`packages/` 下 Host 进程侧 `session-*` 持久化包（前端直连 RPC 即可）。缺依赖时：**回 GitHub `packages/client` 再加目录**，不要从 asar 猜。

## 本地 bundle

- 源码以 GitHub `src/` 为准。
- **构建**：`DSH_SOURCE=<DSH checkout> node scripts/build-dsh-client.mjs`（或自动填充 `.build/dsh-source`）→ Typert/tsc/tsdown → 回填 `dsh/client/*/lib` → `compose-shell`。缓存不参与 IDE 启动。
- 预设：`dsh/client/tsdown.client.ts`。
- **运行时**：单包 `/plugins/@deepseek-ai/dsh-client-*` **优先**映射到 `dsh/client/*/lib`（`lib-manifest.json`）。未抄入且在 host-asar allowlist 上的包，可从 Desktop `DSH_IDE_BORROWED_CLIENT_MODULES` 加载（见 `dshClientHostAsarPolicy.ts`）；`ui-layout` 永远走 compose-shell。combo（`??`）与 shell bootstrap 仍走 Host。`DSH_IDE_HOST_ASAR=0` 关闭 asar 回退。

## 组合壳

- Chat/Sidebar ViewPane 为 CanvasHost；`compose-shell` 经 `__DSH_IDE_CANVAS__` + `createPortal` 挂 `main` / `sidebar`（不再 SlotHost DOM steal）。
- **`compose-shell/`**：由 `build-dsh-client.mjs` 末步打成 `lib/client.js`，以 `@deepseek-ai/dsh-client-ui-layout` id 替换 Host AppFrame；boot combo 去掉 ui-layout 字节，单包 URL 重映射到本包。
