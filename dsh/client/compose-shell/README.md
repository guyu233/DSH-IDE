# compose-shell

IDE 薄 root：代替 Host `@deepseek-ai/dsh-client-ui-layout` 的 **AppFrame**，仍以同一 module id 注册，满足 `bootClient` 必需包审计。

## 行为

- 仍一次 `uiRenderer.mount`（`#root` 为停泊根）
- `ComposeShell` 通过 `globalThis.__DSH_IDE_CANVAS__` 读取 ViewPane 画布，用 `createPortal` 把 `sidebar` / `main` 渲进 CanvasHost
- 侧栏 owner 宽度来自画布 `ResizeObserver`（禁止与 ViewPane 打 `!important` 战争）
- `rightbar` / `shell.*` 留在停泊根（隐藏）
- 复用 ui-layout 的 `createLayoutStore` / `LayoutController` / `ThemePresenter`

## 构建

由 `node scripts/build-dsh-client.mjs` 末步调用 `build-compose-shell.mjs`。

产出：`lib/client.js`（ModuleLoader 格式，id = `@deepseek-ai/dsh-client-ui-layout`）。

## 运行时接线

`mountDshNativeShell` 始终：

1. 从 boot combo batches 去掉 ui-layout（保留 entry）
2. 将 `/plugins/@deepseek-ai/dsh-client-ui-layout/...` 重映射到本包 `lib/client.js`
3. IDE `IDshSurfaceService.mount*Canvas` 登记画布；本包 portal 进去
