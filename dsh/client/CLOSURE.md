# 会话面闭包（从 GitHub `packages/client` 抄入）

Upstream: **DSH** `packages/client`（公开仓名历史为 deepseek-harness）。  

**DSH-IDE 没有 harness。** 运行时后端 = DSH（EditorPeer → Host）。构建缓存只许 `.build/dsh-source`（或 `DSH_SOURCE`），禁止再出现 `dsh/harness`。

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
- `ui-layout`（**R-16 起正常入包**：`AppFrame.tsx` 为整文件 portal fork，`index.ts` 只改渲染出口；服务面 `ctx.layout` 仍由本包提供；进入 `lib-manifest`）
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

host-asar 双轨已删：资产源恒为 in-tree `lib-manifest`；无 allowlist / `DSH_IDE_HOST_ASAR*` 回退。

仍未抄：`packages/` 下 Host 进程侧 `session-*` 持久化包（前端直连 RPC 即可）。缺依赖时：**回 GitHub `packages/client` 再加目录**，不要猜第二资产源。

## 本地 bundle

- 源码以 GitHub `src/` 为准。
- **构建**：`DSH_SOURCE=<DSH checkout> node scripts/build-dsh-client.mjs`（或自动填充 `.build/dsh-source`）→ Typert/tsc/tsdown → 回填 `dsh/client/*/lib`。缓存不参与 IDE 启动。
- 预设：`dsh/client/tsdown.client.ts`。
- **运行时**：单包 `/plugins/@deepseek-ai/dsh-client-*` **只**映射到 `dsh/client/*/lib`（`lib-manifest.json`）；`ui-layout` 走自己的 `lib/client.js`（R-16/R-17 之后没有第二个壳包）。缺失包走 Host HTTP；**无** host-asar 双轨。

## 组合壳

- Chat/Sidebar ViewPane 为 CanvasHost；`ui-layout` 的 `AppFrame` 经 `__DSH_IDE_CANVAS__` + `createPortal` 挂 `main` / `sidebar` / `rightbar`（不再 SlotHost DOM steal）。
- **`ui-layout/`**：`build-dsh-client.mjs` 按普通包编译 `lib/client.js`，模块 id 即 `@deepseek-ai/dsh-client-ui-layout`。R-17 已删除曾经的 `compose-shell` 替身包。
