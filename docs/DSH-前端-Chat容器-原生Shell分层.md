# DSH 前端 · 窗口级 Runtime 与原生 Shell 分层

> 日期：2026-12-03（CST）  
> 结论：DSH 官方前端（ModuleLoader / Cordis / slots / React AppFrame）是 **窗口级 IDE 核心基础设施**（`IDshSurfaceService`），与 `IViewsService` / layout 同级；**不是** Chat 容器私货。Chat 会话面板、侧栏面板、设置标签页都只是薄宿主。

---

## 一、分层总览

| 层 | 归属 | 代码 | 说明 |
|---|---|---|---|
| L0 · Boot 契约 | main process | `platform/dsh/` | 过滤后的 `__DSH_BOOT__`、injections、官方 shell JS/CSS / bootstrap URL |
| L1 · Runtime API | workbench **services** | `services/dshSurface/` | 每窗口唯一 Runtime API：`ensureBooted`、attach / adopt / park / portal |
| L1b · Connection | workbench **services** | `services/dshConnection/` | 连接状态机 + IDE ConnectionIndicator；官方 chrome 起来后让位 Host |
| L2–L5 · Shell | workbench **services** | `services/dshShell/` | frame/#root、骨架、transport、ModuleLoader/AppWebEntry、shortcuts 桥、AppFrame 左栏策略 |
| L4 · Blocks | DSH plugins | Host plugins | ~48 个官方 slot（`sidebar`、`main.conversation`、`settings.launcher`…） |
| L6 · Product hosts | `contrib/dsh` | `hosts/` / `layout/` / `chrome/` / `commands/` | 只提供 DOM 宿主与产品默认，不拥有 globals / boot |

磁盘落点权威见 `docs/DSH-IDE-架构分层.md`。

**Runtime ≠ Part。** Runtime 是 document 级单例；VS Code 的 Sidebar / AuxBar / Editor 只是宿主区域。

### 1.1 三类宿主

| 宿主 | API | 产品 |
|---|---|---|
| SurfaceHost | `attach` / detach→park | `DshChatViewPane`（会话） |
| SlotHost | `adoptBlock` / `parkBlock` / `releaseBlock` | `DshSidebarViewPane`（侧栏） |
| PortalHost | `findDocumentPortal` / `adoptPortal` | `DshSettingsEditor`（设置标签页） |

工作台 `AfterRestored` 调用 `ensureBooted()`：无面板时 shell 停在隐藏 **surface parking**；Chat `attach` 只做 re-parent；关闭 Chat **不**卸载 Cordis 树。

没有 iframe，没有第二份 `__ModuleLoader__`。`#root` 在共享 `.dsh-surface-host` 上，可挂在 parking 或会话面板里。

---

## 二、Boot 契约

`DshOrigin.boot()` 在过滤 `__DSH_BOOT__` 后，额外解析：

```ts
interface IDshShellBoot {
	manifest: unknown;                   // 过滤后的 __DSH_BOOT__
	injections: DshIndexInjection[];     // __DSH_REMOTE_ACCESS__ / __DSH_INSPECTOR__ / __DSH_CONTACT_CONFIG__
	bootstrapUrl: string;                // @deepseek-ai/dsh-client-modules/client.js
	scriptUrl: string;                   // /assets/index-*.js
	styleUrl?: string;                   // /assets/index-*.css
}
```

`IDshBootPayload.shell` 是可选字段。没有官方 shell 资产时，`dshSurfaceService` 仍保留旧的 ordered-step replay 作为兼容路径；当前 Host 有 `assets/index-*.js`，走原生 shell。

### 2.1 `__ModuleLoader__` 的顺序

官方 shell 的 `AppWebEntry.run()` 会调用 `__ModuleLoader__.create`。因此渲染层必须先：

1. 安装 `__ModuleLoader__` facade（`mode: 'queue'`，`pendingQueue`）；
2. 先加载 `@deepseek-ai/dsh-client-modules/client.js`，让它的 registration 进入队列；
3. 再加载 `assets/index-*.js`，让官方 shell 调 `create`；
4. `create` 里切到 `mode: 'live'`，后续 bundle 走 `loadBundle`。

`patchDshBootModuleDrop` 在 facade 安装后立即包上：boot 剔除列表（`ui-shortcuts` 等）再注册会被丢弃；核心 `dsh-client-shortcuts` 保留并套上 dispatch 围栏。

### 2.2 `__DSH_TRANSPORT__` 与 fetch

- `loadBundle`：把 `plugins/??...` 放到 `payload.baseUrl` 上，再 append script；这是模块系统唯一安全的注入点。
- `resolveAsset`：把 `plugins/`、`assets/` 相对路径改成绝对地址。
- `fetch`：给 DSH 连接客户端用。
- IDE 还额外替换 `globalThis.fetch`，只改写 DSH 的请求路径：`api/`、`sidebar/api/`、`dsh-market/`、`dsh-context/`、`timeline/`、`open-in-app/`、`experimental-inspector/`、`michengai/`、`dsh-free-search-settings/`、`dsh-session-log-export/`。不是 DSH 的请求原样放行，避免影响 VS Code 自己的网络。

---

## 三、DOM 三层

```
.dsh-surface-host            (workbench 唯一 host)
└── .dsh-shell-surface       [data-dsh-layer="surface"]
    └── .dsh-shell-frame     [data-dsh-layer="frame"]
        └── #root            [data-dsh-layer="root"]
            └── AppFrame
                ├── [data-slot="root"]        [data-dsh-block="root"]
                ├── [data-slot="sidebar"]     [data-dsh-block="sidebar"]
                ├── [data-slot="main"]        [data-dsh-block="main"]
                │   └── [data-slot="main.conversation"]
                │       ├── [data-slot="conversation.session"]
                │       └── [data-slot="conversation.composer"]
                ├── [data-slot="rightbar"]
                └── [data-slot="shell.bottom"]
```

### 3.1 三层各自负责什么

- **surface**：Runtime 唯一 `.dsh-surface-host`；挂在 SurfaceHost 时吃面板宽高，挂在 parking 时保持最小可布局盒。`overflow: hidden` / contain 限制 fixed 浮层。
- **frame**：DSH AppFrame 的宿主，100% 宽高，official shell CSS 与 `#root` 落位。
- **root**：官方 `AppWebEntry` 挂载点；AppFrame 与 slot 树在此。

### 3.2 块标记

官方 DSH 的每个 slot 元素本来就有 `data-slot`。`dshShellChrome` 不伪造节点，只做两件事：

1. 给每个 `[data-slot]` 元素加 `data-dsh-block="<slot>"`；
2. 在 host 上写 `data-dsh-blocks="<数量>"` 和 `data-dsh-block-names="<排序后的 slot 列表>"`。

当前真机 48 个块，包括：

```text
root
sidebar
sidebar.workspaces
main
main.conversation
conversation.header
conversation.session
conversation.composer
conversation.input.dock
conversation.input.model
rightbar
shell.bottom
settings.launcher
...
```

IDE 侧后续要接自己的状态条、命令、设置入口时，优先按 `[data-slot="..."]` 找块，不要再靠 DSH CSS Module 的哈希类名。

---

## 四、Boot 骨架屏

官方 shell 启动前，`.dsh-shell-surface` 里先放一个 `.dsh-boot-skeleton`。它不是永久 mock，也不是独立的第二套 UI，只是 DSH block 出现前的占位层：

- 顶栏：品牌小块、两条 pill、右侧动作点；
- 左侧 rail：4 个 rail 按钮占位；
- 主区：标题条、三行消息占位；
- 底部 composer：圆角输入框占位；
- 使用 `--vscode-*` 变量，跟随 VS Code 主题；
- `prefers-reduced-motion` 时关闭 shimmer。

`dshShellChrome` 用 MutationObserver 监听 `#root`：

- 看到 `main.conversation` 和 `conversation.composer` 同时存在 → 说明真实会话块和输入块已挂载；
- 给骨架加 `is-revealed`，200ms 淡出后删除；
- host 的 `data-dsh-shell-stage` 从 `surface → module-loader → bootstrap → shell → blocks`，
  `data-dsh-skeleton` 从 `boot` 变成 `revealed`。

骨架屏不注册任何 DSH 事件、不拦截键盘，也不参与 DSH 的 slot 合并。

---

## 五、生命周期

- `ensureBooted()`（工作台 AfterRestored / 设置打开）：创建 parking host（若需要）并 `startBoot`；不依赖 Chat 已打开。
- `attach(container)`（会话 SurfaceHost）：把已有 host **re-parent** 到面板；`detach` 时 park 回服务，**不** dispose Cordis。
- `mountDshNativeShell()`：chrome → globals / ModuleLoader / transport → bootstrap → 官方 shell。
- Ready 后 SlotHost / PortalHost 可 adopt；设置页打开走 `dsh.openSettings`，portal 收养进 Editor，Chat 不显示设置。
- `dispose`（窗口销毁）：回收 chrome、plugin styles、document portals、globals。

---

## 六、真机验证

| 项 | 结果 |
|---|---|
| `dshDesktopBoot` | `object`，说明走的是官方 shell 的 desktop 分支，不是纯 web 分支 |
| `__DSH_TRANSPORT__.loadBundle` | `function` |
| `__DSH_TRANSPORT__.resolveAsset` | `function` |
| `globalThis.fetch` | 已被 IDE bridge 替换 |
| Chat 容器 DOM | `.dsh-shell-surface` → `.dsh-shell-frame` → `#root` 三层都在，尺寸 300 × 731 |
| DSH block | `data-dsh-blocks=48`；`data-dsh-block-names` 含 `main.conversation`、`conversation.composer`、`sidebar`、`rightbar` |
| 骨架屏 | 启动后已 `is-revealed` 并移除；最终界面是官方 DSH UI |
| 渲染方式 | 无 iframe；`#root` 直接在工作台文档里；无 Host HTML 重放 |
| 输入框 | `[data-slot="conversation.composer"]` 存在，内部 `div[contenteditable=true]` 尺寸正常 |
| 快捷键 | Host 核心 + dispatch 围栏 + Cursor 产品层（见 `DSH-快捷键恢复与重叠清单.md`） |

---

## 七、边界与未收口

1. **只改 DSH-IDE**。独立 DSH webapp / 桌面端未改；它们仍走自己的 `apps/web/src/main.ts`。
2. **官方 shell 资产来自 Host**，不在 DSH-IDE 里复制 React/Cordis 依赖；这样版本和 Host 完全一致。
3. **快捷键混合模型**：保留核心 `@deepseek-ai/dsh-client-shortcuts`（inject + `invoke`），`dispatch` 围栏永久 pass；boot 只删 `ui-shortcuts`。权威说明见 `DSH-快捷键恢复与重叠清单.md`。
4. **少数第三方插件端点仍 404**：`dsh-market/update-notifications`、`dsh-context/facts`、`timeline/locale`、`open-in-app/apps`、`michengai/...` 等在原生 shell 里仍会打向 `vscode-file://…/workbench.html/...`，说明这些请求不是走 `fetch`，而是插件自己的 realm / XHR / 资源加载路径。核心会话、composer、侧栏可用；这些非核心端点需要按插件逐个补，不能靠一个全局 fetch 桥全部解决。
5. **`__dshSidebarModuleSystem__` 的 graphRows 仍可能保留 removed leaf 的一行**；boot 表已剔除，loader 层会丢弃 registration，UI 不激活。属于 DSH 页内第二份图的控制台噪音。
6. **官方 shell 的 CSS 仍进工作台 document.head**；`DshSurfaceService` 已保存/恢复 body 背景，但更细的全局 token 还没有做 shadow DOM 隔离。

---

## 八、下一步块

1. **状态条**：把 `data-dsh-shell-stage` / blocks 接到 IDE 状态展示。
2. **设置入口**：Accounts → DSH Settings / `Ctrl/Cmd+Shift+J` → 等 bridge ready → `invoke('settings.open')` → 收养 Host settings portal。
3. **窄容器布局**：外置侧栏策略继续参数化，不动 AppFrame 内部。
4. **非核心插件路由**：按 404 清单逐个补，不扩大全局 fetch 改写。
5. **收口 `__dshSidebarModuleSystem__`**：裁掉 UI leaf 噪音。
