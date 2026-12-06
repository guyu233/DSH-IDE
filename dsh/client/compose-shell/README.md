# compose-shell

IDE 薄 root：代替 Host `@deepseek-ai/dsh-client-ui-layout` 的 **AppFrame**，仍以同一 module id 注册，满足 `bootClient` 必需包审计。

## 行为

- 仍一次 `uiRenderer.mount`（`#root` 为停泊根）
- `ComposeShell` 通过 `globalThis.__DSH_IDE_CANVAS__` 读取画布，用 `createPortal` 把 `sidebar` / `main` / `rightbar` 渲进 CanvasHost
- 几何所有权归 IDE 宿主：画布与槽位只用 CSS `width: 100%`，本包不向画布或槽位写 width / position / transform；`ResizeObserver` 只把稳定后的宽度发布给布局 store
- `sidebar` → AuxBar ViewPane；`rightbar` → 编辑器标签页；无目标时停泊；`shell.*` 留在停泊根
- 复用 ui-layout 的 `createLayoutStore` / `LayoutController` / `ThemePresenter`

## 构建

由 `node scripts/build-dsh-client.mjs` 末步调用 `build-compose-shell.mjs`。

产出：`lib/client.js`（ModuleLoader 格式，id = `@deepseek-ai/dsh-client-ui-layout`）。

## 测试

`node --test dsh/client/compose-shell/tests/compose-shell-resize.test.mjs`（仓库根目录运行）。它用真实 `ComposeShell` 驱动一次带 `.monaco-sash.active` 的宽度变化，要求两个槽位始终是 `100%`、画布不被冻结或缩放；本机没有 Chrome / Chromium 时跳过。

## 运行时接线

`mountDshNativeShell` 始终：

1. 从 boot combo batches 去掉 ui-layout（保留 entry）
2. 将 `/plugins/@deepseek-ai/dsh-client-ui-layout/...` 重映射到本包 `lib/client.js`
3. IDE `IDshSurfaceService.mount*Canvas` 登记画布；本包 portal 进去
