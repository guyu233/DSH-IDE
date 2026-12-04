# DSH-IDE 架构分层（权威磁盘地图）

> 日期：2026-12-03  
> 与本文冲突时：控制面以 `DSH-IDE-控制面契约.md` 为准；前端 Runtime 语义以 `DSH-前端-Chat容器-原生Shell分层.md` 为准；**文件夹落点以本文为准**。

目标：在 **VS Code 原有分层**（`base` → `platform` → `editor` → `workbench.services` → `workbench.contrib` → `code`）上改造，**一事一房**，禁止把 boot / 连接 / 产品宿主 / 门协议堆进同一个目录。

---

## 1. VS Code 层 × DSH 房间

| VS Code 层 | DSH 房间 | 路径 | 允许做什么 | 禁止 |
|---|---|---|---|---|
| `base` | 品牌 | `src/vs/base/common/productBrand.ts` | 产品名常量 | 业务逻辑 |
| `platform/dsh` | L0 控制面 | `src/vs/platform/dsh/` | 门协议、Link、Origin、boot HTML 过滤、主进程 IPC | React/UI、ViewPane |
| `workbench/services/dshConnection` | 连接控制面 | `…/services/dshConnection/` | 连接状态机、IDE ConnectionIndicator、退避重连、与 Host Indicator 交接 | Cordis 挂载、slot adopt |
| `workbench/services/dshShell` | L2–L5 Shell | `…/services/dshShell/` | ModuleLoader / shell 挂载、frame/#root、transport、boot drop、shortcuts 桥、in-tree 资产映射、compose 空壳策略 | ViewPane、设置页 UI |
| `workbench/services/dshSurface` | L1 Runtime API | `…/services/dshSurface/` | `IDshSurfaceService`：ensureBooted / CanvasHost(`mount*Canvas`) / portal；**断连仍保留 IDE 壳** | 假顶栏、连接绘制；SlotHost DOM steal（已删除） |
| `workbench/services/dshAccount` | 账户投影 | `…/services/dshAccount/` | Host account RPC / 登录 / 拉起桌面端 | ViewPane、设置页 DOM |
| `workbench/services/keybinding` | 键位策略 | `…/services/keybinding/common/dsh*` | 产品键目录与策略 | DSH UI |
| `platform/dsh` product guards | 产品开关 | `platform/dsh/common/dshProductGuards.ts` | Agents 窗关闭、`refuseAgentsWindow`、Stock Chat Editor 关闭、强制 Modern UI、隐藏 Manage | UI |
| `workbench/contrib/dsh` | L6 产品宿主 | `…/contrib/dsh/` | Chat/Sidebar/Settings 薄宿主、**View 注册**、命令、产品键、chrome 默认、布局门闩；CanvasHost 挂载 `main`/`sidebar` | 持票；整页 AppFrame embed；ChatService 会话真相源 |
| `dsh/client/` | L4 client 源码（in-tree） | 仓库根 `dsh/client/` | 从 [deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) `packages/client` **抄入**（`scripts/sync-dsh-client.ps1`）；`lib/` 由 `scripts/build-dsh-client.mjs` 在 `dsh/harness` 跑完整 Typert/tsc/tsdown 后回填；Host combo URL 只作为**模块清单**读取，运行时按条目拆成单包加载（本地 `lib/` 优先，第三方走 Host 单包 combo），ui-layout 单包映射 compose-shell；会话 **直连** Mux | 从 asar/IDE 反拆猜包；整仓 web-frontend；ChatService 门面 |
| `workbench/contrib/modernUI` | 上游 chrome | `…/contrib/modernUI/` + `floatingPanels.css` | 保持上游；DSH 只强制默认开启 | 塞进 `dsh*` |
| `code/electron-main` | 接线 | `app.ts` 等 | 注册 `IDshMainService`、关掉 Agents 窗 | 业务实现 |
| `dsh-ide-plugin/` | Host 门插件 | 仓库根 | Door / Bridge / launch / endpoint | IDE 渲染逻辑 |

**Runtime ≠ Part。** `IDshSurfaceService` 是窗口单例；AuxBar / Sidebar / Editor 只提供 DOM 宿主。

---

## 2. 控制面单链路（不可拆）

```
Renderer → DshOrigin(127.0.0.1) → Door(/dsh-ide/*) → Host Peer
```

稳定面：`dshProtocol` 通道名、`dshLink`/`dshOrigin`、票不出主进程、`IDshSurfaceService` 公共方法、eslint workbench ↛ electron-main。

---

## 3. 服务目录

```
services/dshConnection/     # 连接 FSM + IDE indicator
services/dshShell/          # native shell / chrome / transport / shortcuts / asset source / layout policy
services/dshSurface/        # IDshSurfaceService API only
```

注册顺序：`dshConnection` → `dshSurface`。

仓库根：

```
dsh/client/                 # L4 in-tree 零件；compose-shell 双画布 portal 进 Chat/Sidebar ViewPane
```

---

## 4. 产品宿主目录

```
contrib/dsh/browser/
  hosts/         # Chat / Sidebar / Settings（组合根宿主）
  layout/        # View 宽度门闩
  chrome/        # Modern UI 等产品默认
  commands/      # 选区/文件/诊断 + launchHarness
  keybindings/
  media/
```

---

## 5. 文档分级

| 文档 | 地位 |
|---|---|
| `DSH-IDE-控制面契约.md` | 控制面权威 |
| `DSH-前端-Chat容器-原生Shell分层.md` | Runtime 语义权威 |
| `DSH-IDE-架构分层.md`（本文） | 磁盘落点权威 |
| `DSH-快捷键恢复与重叠清单.md` | 快捷键权威 |
| `docs/archive/` | 历史设计，不作现状 |

---

## 6. 原则

1. 一事一房。  
2. 先 VS Code 层，再 DSH 房。  
3. `contrib/dsh` 薄宿主，不持票、不 boot。  
4. **按需**把 client 零件（含其 React/slot/Cordis 依赖闭包）迁入 `dsh/client/`；禁止无差别整包 `dsh-web-frontend`。会话数据默认 **直连** Door/Mux/RPC，不建第二套 ChatService 真相源。  
5. **services 不依赖 contrib**（布局策略在 `dshShell`）。  
6. 搬家与改 IPC 名拆开做。  
7. **零件自建、非整页嵌入**；Door/Mux 失败时 IDE 壳/骨架仍显示，连接态只影响数据与重连指示。
