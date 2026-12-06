# DSH 前端 · 窗口级 Runtime 与原生 Shell 分层

> 日期：2026-12-05（CST，主题收纳落地）  
> 产品：DSH-IDE 编辑器壳挂载官方 DSH 前端；质量标准见 `DSH-IDE-质量纲领.md`。  
> 结论：DSH 官方前端（ModuleLoader / Cordis / slots / React AppFrame）是 **窗口级 IDE 核心基础设施**（`IDshSurfaceService`），与 `IViewsService` / layout 同级；**不是** Chat 容器私货。Chat 会话面板、侧栏面板、设置标签页都只是薄宿主。

---

## 一、分层总览

| 层 | 归属 | 代码 | 说明 |
|---|---|---|---|
| L0 · Boot 契约 | main process | `platform/dsh/` | 过滤后的 `__DSH_BOOT__`、injections、官方 shell JS/CSS / bootstrap URL |
| L1 · Runtime API | workbench **services** | `services/dshSurface/` | 每窗口唯一 Runtime API：`ensureBooted`、CanvasHost `mount*Canvas`、portal（Settings）；无 SlotHost / SurfaceHost `attach` |
| L1b · Connection | workbench **services** | `services/dshConnection/` | 连接状态机 + IDE ConnectionIndicator；官方 chrome 起来后让位 Host |
| L2–L5 · Shell | workbench **services** | `services/dshShell/` | frame/#root、骨架、transport、ModuleLoader/AppWebEntry、shortcuts 桥、AppFrame 左栏策略 |
| L4 · Blocks | DSH plugins | Host plugins | ~48 个官方 slot（`sidebar`、`main.conversation`、`settings.launcher`…） |
| L6 · Product hosts | `contrib/dsh` | `hosts/` / `layout/` / `chrome/` / `commands/` | 只提供 DOM 宿主与产品默认，不拥有 globals / boot |

磁盘落点权威见 `docs/DSH-IDE-架构分层.md`。

**Runtime ≠ Part。** Runtime 是 document 级单例；VS Code 的 Sidebar / AuxBar / Editor 只是宿主区域。

### 1.1 三类宿主

| 宿主 | API | 产品 |
|---|---|---|
| CanvasHost | `getMainCanvas` / `mountMainCanvas` / `parkMainCanvas` | `DshChatViewPane`（会话主栏，AuxBar） |
| CanvasHost | `getSidebarCanvas` / `mountSidebarCanvas` / `parkSidebarCanvas` | `DshSidebarViewPane`（会话侧栏，AuxBar 并排） |
| CanvasHost | `getRightbarCanvas` / `mountRightbarCanvas` / `parkRightbarCanvas` | `DshSidebarEditor`（官方右侧栏标签页） |
| PortalHost | `findDocumentPortal` / `adoptPortal` | `DshSettingsEditor`（设置标签页） |

工作台 `AfterRestored` 调用 `ensureBooted()`：无面板时 shell 停在隐藏 **surface parking**；ViewPane 领养窗口级常驻画布后，`compose-shell` 用 `createPortal` 把 `sidebar`/`main` 渲进对应容器。画布节点跨窗格常驻：面板隐藏或销毁时只把节点停泊到 surface parking，**不**注销 portal、**不**卸载 Cordis 树，所以再次打开不会重挂 DSH 子树。

没有 iframe，没有第二份 `__ModuleLoader__`。`#root` 在共享 `.dsh-surface-host` 上（boot 前骨架 / 非画布槽位停泊）；产品 UI 在 AuxBar ViewPane 画布上。

### 1.2 开发态 CSS 硬前置

`VSCODE_DEV=1` + workbench `cssModules` import map 是开发态硬前置：`out/**/*.js` 里的 side-effect `import "./xxx.css"` 必须存活，否则 AuxBar composite/splitview/sash 高度链塌成 0。`build/next/transpile.ts` 会校验并回填被掏空的 CSS import。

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

`IDshBootPayload.shell` 是可选字段，但**原生 shell 是唯一路径**：`dshSurfaceService` 在缺少 `assets/index-*.js` 时直接进入 Error（保留骨架与重连），不再回放 Host HTML，也不存在第二套 ordered-step replay。当前 Host 有 `assets/index-*.js`，走原生 shell。

### 2.1 `__ModuleLoader__` 的顺序

官方 shell 的 `AppWebEntry.run()` 会调用 `__ModuleLoader__.create`。因此渲染层必须先：

1. 安装 `__ModuleLoader__` facade（`mode: 'queue'`，`pendingQueue`）；
2. 先加载 `@deepseek-ai/dsh-client-modules/client.js`，让它的 registration 进入队列；
3. 再加载 `assets/index-*.js`，让官方 shell 调 `create`；
4. `create` 里切到 `mode: 'live'`，后续 bundle 走 `loadBundle`。

`patchDshBootModuleDrop` 在 facade 安装后立即包上：boot 剔除列表（`ui-shortcuts` 等）再注册会被丢弃；核心 `dsh-client-shortcuts` 保留并套上 dispatch 围栏。

运行时把 multi-module combo 当作**模块清单**处理：`loadBundle` 读取条目后逐包加载——本地 `dsh/client/*/lib` 优先，第三方走 Host 的单包 combo（`plugins/??<id>/client.js&rev=…`），ui-layout 单包重映射到 compose-shell。这样 in-tree 源码是唯一实际运行的 DSH 客户端，collapsed process 组的惰性挂载与后续性能修复才能真正生效。

### 2.2 `__DSH_TRANSPORT__` 与 fetch

- `loadBundle`：把 `plugins/??...` 放到 `payload.baseUrl` 上，再 append script；这是模块系统唯一安全的注入点。
- `resolveAsset`：把 `plugins/`、`assets/` 相对路径改成绝对地址。
- `fetch`：给 DSH 连接客户端用。
- IDE 还额外替换 `globalThis.fetch`，只改写 DSH 的请求路径：`api/`、`sidebar/api/`、`dsh-market/`、`dsh-context/`、`timeline/`、`open-in-app/`、`experimental-inspector/`、`michengai/`、`dsh-free-search-settings/`、`dsh-session-log-export/`。不是 DSH 的请求原样放行，避免影响 VS Code 自己的网络。

---

## 三、DOM 三层

```
.dsh-surface-host            (workbench 唯一 host；boot 前停泊)
└── .dsh-shell-surface       [data-dsh-layer="surface"]
    └── .dsh-shell-frame     [data-dsh-layer="frame"]
        └── #root            [data-dsh-layer="root"]  compose 停泊根
            └── ComposeShell park + rightbar / shell.* overlays

AuxBar CanvasHosts:
  .dsh-main-canvas[data-dsh-canvas=main]       ← createPortal(main)
  .dsh-sidebar-canvas[data-dsh-canvas=sidebar] ← createPortal(sidebar)
      └── [data-slot="sidebar"] / [data-slot="main"] …
            └── [data-slot="main.conversation"] …
```

### 3.1 三层各自负责什么

- **surface**：Runtime 唯一 `.dsh-surface-host`；默认停泊在 surface parking，保持最小可布局盒。`overflow: hidden` / contain 限制 fixed 浮层。
- **frame**：compose 停泊宿主，100% 宽高，official shell CSS 与 `#root` 落位。
- **root**：官方 `AppWebEntry` 挂载点；ComposeShell 在此 mount，再 portal 进 ViewPane 画布。

窄画布时 Conversation 在 `__DSH_IDE_CANVAS__` 下走 `variant=embedded`（`.embeddedBody` 宽度轴），避免独立页 680px 最小内容列在 AuxBar 溢出。画布几何在 `dshCanvasHost.css`；侧栏拉伸在 Host `[data-dsh-canvas=sidebar]` 规则。DSH 会话/侧栏 ViewPane 同时设置 `minimumBodySize`，旧布局或窗口缩放不会把聊天压到 170px。

会话侧栏（`sidebar`）挂在 AuxBar 与会话主栏并排：`DshViewLayoutContribution` 按宽度策略显隐。会话头部 `[data-sidebar-right-expand]` 由 compose-shell 拦截为 `dsh-ide:toggle-sidebar-panel`，开关会话侧栏 ViewPane；侧栏内 `[data-sidebar-toggle]` 在 IDE 画布上隐藏（入口只留头部按钮）。官方右侧栏（`rightbar`）仍可由命令打开为编辑器标签（`DshSidebarEditor`）。

性能：拖拽 sash 时 ComposeShell 不逐帧发布画布宽度，静默 80ms 后只发布一次；画布本身固定为已发布宽度，DSH 转录在拖动过程中不重排。AuxBar 工具栏 `ActionBar.getWidth` 做 100ms 宽度缓存，避免每个 action 的 `clientWidth` 在拖动帧里反复强制全文档 layout；sash `.active` 期间 DSH canvas 关闭 pointer-events，避免每次 mousemove 对转录 DOM 做完整 hit-test/style 重算。恢复的 stock Welcome 标签由布局贡献在首次打开 DSH 会话时关闭（产品启动面是 DSH）。

`dsh/client/ui-chat` 的 process group 在折叠后只保留 group shell，成员子树最多延迟 220ms 卸载；历史会话因此不再为几千个不可见过程行支付每帧 style/hit-test 成本（实测 DOM 6.7k→4.6k，20 步 sash trace 的 `RunTask` 3.9s→0.6s；50 步 CPU 探针约 1.2s）。DSH Settings 编辑器在窄 editor group 内以 720px 最小阅读宽度横向滚动，避免设置控件被裁切。

可复核探针：`node scripts/dsh-perf-resize.mjs --port 9229 --sash-x <x>`（IDE 需以 `--remote-debugging-port` 启动）；输出各函数自耗时与 `.build/dsh-perf-resize.cpuprofile`。

自适应探针：`node scripts/dsh-adaptive-audit.mjs --port 9229` 在 720/900/1100/1400px 下逐个切换 Chat / Trajectory / Context，检查文档与画布是否横向溢出、是否存在没有任何裁剪祖先的越界节点；结果 12/12 clean 才算通过。探针等待画布几何稳定（sash 动画结束）再测量，避免把过渡帧误判为缺陷。

Settings 探针：`node scripts/dsh-settings-audit.mjs --port 9229`（先 Ctrl/Cmd+Shift+J 打开 DSH Settings）在 600/900/1400px 下切换 Account / General / Models / Agent presets / Skills / Remote connection / Archived sessions / Browser；每个分节要求 host 可横向滚动到 720px 内容且 document 不溢出。`Plugins` 是官方独立页面（选中会关闭 Settings 并打开发布页），不属于 settings section。

### 3.2 块标记

官方 DSH 的每个 slot 元素本来就有 `data-slot`。`dshShellChrome` 不伪造节点，只做两件事：

1. 给每个 `[data-slot]` 元素加 `data-dsh-block="<slot>"`；
2. 在 host 上写 `data-dsh-blocks="<数量>"` 和 `data-dsh-block-names="<排序后的 slot 列表>"`。

当前真机 47 个块（随 Host 插件启停浮动），包括：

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

`dshShellChrome` 订阅 ComposeShell 发布的 `__DSH_IDE_BLOCKS__`（portal 树自观察后 setNames）；**不**对 `#root`/body 做 MutationObserver 发现：

- 看到 `main.conversation` 和 `conversation.composer` 同时存在 → 说明真实会话块和输入块已挂载；
- 给骨架加 `is-revealed`，200ms 淡出后删除；
- host 的 `data-dsh-shell-stage` 从 `surface → module-loader → bootstrap → shell → blocks`，
  `data-dsh-skeleton` 从 `boot` 变成 `revealed`。

骨架屏不注册任何 DSH 事件、不拦截键盘，也不参与 DSH 的 slot 合并。IDE 画布下 Host `settings.launcher` / rail toggle 在源码侧按 `__DSH_IDE_CANVAS__` 省略（`DSH_IDE_SHELL_CHROME`），不用 CSS `display:none` 守卫片。

---

## 五、生命周期

- `ensureBooted()`（工作台 AfterRestored / 设置打开）：创建 parking host（若需要）并 `startBoot`；不依赖 Chat 已打开。
- `getMainCanvas` / `getSidebarCanvas` + `mount*Canvas` / `park*Canvas`（CanvasHost）：画布节点窗口级常驻，ViewPane 只领养（append）或停泊（park）；compose-shell `createPortal` 的容器不变，DSH 子树不重挂；**不** dispose Cordis。
- `mountDshNativeShell()`：chrome → globals / ModuleLoader / transport → bootstrap → 官方 shell。
- Ready 后 CanvasHost 已登记则 compose 门户渲染零件；设置页打开走 `dsh.openSettings`，portal 收养进 Editor，Chat 不显示设置。
- `dispose`（窗口销毁）：回收 chrome、plugin styles、document portals、globals。

---

## 六、真机验证

| 项 | 结果 |
|---|---|
| `dshDesktopBoot` | `object`，说明走的是官方 shell 的 desktop 分支，不是纯 web 分支 |
| `__DSH_TRANSPORT__.loadBundle` | `function` |
| `__DSH_TRANSPORT__.resolveAsset` | `function` |
| `globalThis.fetch` | 已被 IDE bridge 替换 |
| Chat 容器 DOM | `.dsh-shell-surface` → `.dsh-shell-frame` → `#root` 三层都在；会话画布实测 409 × 699（AuxBar 最小 420 策略） |
| DSH block | `data-dsh-blocks=47`；`data-dsh-block-names` 含 `main.conversation`、`conversation.composer`、`sidebar`、`rightbar` |
| 骨架屏 | 启动后已 `is-revealed` 并移除；最终界面是官方 DSH UI |
| 渲染方式 | 无 iframe；`#root` 直接在工作台文档里；无 Host HTML 重放 |
| 输入框 | `[data-slot="conversation.composer"]` 存在，内部 `div[contenteditable=true]` 尺寸正常 |
| 快捷键 | Host 核心 + dispatch 围栏 + Cursor 产品层（见 `DSH-快捷键恢复与重叠清单.md`） |

---

## 七、边界与未收口

1. **只改 DSH-IDE**。独立 DSH webapp / 桌面端未改；它们仍走自己的 `apps/web/src/main.ts`。
2. **官方 shell 资产来自 Host**，不在 DSH-IDE 里复制 React/Cordis 依赖；这样版本和 Host 完全一致。
3. **快捷键混合模型**：保留核心 `@deepseek-ai/dsh-client-shortcuts`（inject + `invoke`），`dispatch` 围栏永久 pass；boot 只删 `ui-shortcuts`。权威说明见 `DSH-快捷键恢复与重叠清单.md`。
4. **第三方端点已收口到单 origin**：`fetch` 与 `XMLHttpRequest` 都经过 `rewriteDshFetchTarget` 的 loopback 改写；路由表实测 `/api/michengai/dsh-archive-manager/sidebar-entry` 返回 200，`/dsh-builtin-browser/bridge-status` 返回 200，`reference/deliveries` 在缺参数时返回 400（不再是 `net::ERR_FAILED`）。插件 UI 级逐页回归仍待补。
5. **`__dshSidebarModuleSystem__` 的 graphRows 仍可能保留 removed leaf 的一行**；boot 表已剔除，loader 层会丢弃 registration，UI 不激活。属于 DSH 页内第二份图的控制台噪音。
6. **主题与 shell CSS 单轨**：IDE 下 `ThemePresenter` 只写 `__DSH_IDE_THEME__` 根（永不 `document.body`）；`styleUrl` 与 ModuleLoader stylesheet 经 `rewriteDshShellGlobalSelectors` 安装到 DSH 宿主。Desktop 无桥时仍写 body。Settings 经 `__DSH_IDE_SETTINGS_HOST__` 直挂 editor tab（不再 body 隐藏片）。

---

## 八、下一步块

1. ~~**壳阶段可观测**~~：`data-dsh-shell-stage` 写在 native shell host（`surface → … → blocks|failed`）；IDE 状态栏只画连接相位（`dshStatusBar`），Host ConnectionIndicator 起来后让位。
2. ~~**主题单轨**~~：ThemePresenter → 主题根；shell/module CSS 安装改写。
3. ~~**host-asar 毕业**~~：policy/assets 死文件已删；资产仅 in-tree。
4. **窄容器布局**：外置侧栏策略继续参数化，不动 AppFrame 内部。
5. **非核心插件路由 / 页级回归**：按 404 清单与质量纲领 CDP 审计补齐。
6. **收口 `__dshSidebarModuleSystem__`**：裁掉 UI leaf 噪音。
7. ~~**Settings 直挂 editor host**~~：`__DSH_IDE_SETTINGS_HOST__` + embedded 面板；body 隐藏片与 `!important` adopt 战争已撤。
8. ~~**Connection 全局发布**~~：`__DSH_CONNECTION__` 由 Host connection install 写出。
9. ~~**GeneralSection divider wrap**~~：源码 CSS 变量；boot wrap 已删。
