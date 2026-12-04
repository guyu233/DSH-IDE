# compose-shell

IDE 薄 root：代替 Host `@deepseek-ai/dsh-client-ui-layout` 的 **AppFrame**，仍以同一 module id 注册，满足 `bootClient` 必需包审计。

## 行为

- `ComposeShell`：`display:contents` 渲染 `sidebar` / `main` / `rightbar` / `shell.*`
- 固定侧栏 owner：`collapsed:false, width:280`（避免 adopt 后进入 rail）
- 复用 ui-layout 的 `createLayoutStore` / `LayoutController` / `ThemePresenter`

## 构建

由 `node scripts/build-dsh-client.mjs` 末步调用 `build-compose-shell.mjs`。

产出：`lib/client.js`（ModuleLoader 格式，id = `@deepseek-ai/dsh-client-ui-layout`）。

## 运行时接线

`mountDshNativeShell` 始终：

1. 从 boot combo batches 去掉 ui-layout（保留 entry）
2. 将 `/plugins/@deepseek-ai/dsh-client-ui-layout/...` 重映射到本包 `lib/client.js`
