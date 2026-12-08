# DSH-IDE 架构分层（权威磁盘地图）

> 日期：2026-12-05  
> 与本文冲突时：控制面以 `DSH-IDE-控制面契约.md` 为准；前端 Runtime 语义以 `DSH-前端-Chat容器-原生Shell分层.md` 为准；质量标准以 `DSH-IDE-质量纲领.md` 为准；**文件夹落点以本文为准**。

产品定位：**DSH-IDE = DSH 的编辑器插件产品**（`dsh-ide-plugin` + IDE 壳）。编辑器引擎沿用 Code-OSS 分层，但工程目标不再是「维护 VS Code fork / 合入上游」。

目标：在编辑器分层（`base` → `platform` → `editor` → `workbench.services` → `workbench.contrib` → `code`）上改造，**一事一房**，禁止把 boot / 连接 / 产品宿主 / 门协议堆进同一个目录。

---

## 1. 编辑器层 × DSH 房间

| 编辑器层 | DSH 房间 | 路径 | 允许做什么 | 禁止 |
|---|---|---|---|---|
| `base` | 品牌 | `src/vs/base/common/productBrand.ts` | 产品名常量 | 业务逻辑 |
| `platform/dsh` | L0 控制面 | `src/vs/platform/dsh/` | 门协议、Link、Origin、boot HTML 过滤、主进程 IPC | React/UI、ViewPane |
| `workbench/services/dshConnection` | 连接控制面 | `…/services/dshConnection/` | 连接状态机、IDE ConnectionIndicator、退避重连、与 Host Indicator 交接 | Cordis 挂载、slot adopt |
| `workbench/services/dshShell` | L2–L5 Shell | `…/services/dshShell/` | ModuleLoader / shell 挂载、frame/#root、transport、boot drop、shortcuts 桥、in-tree 资产映射、compose 空壳策略 | ViewPane、设置页 UI |
| `workbench/services/dshSurface` | L1 Runtime API | `…/services/dshSurface/` | `IDshSurfaceService`：ensureBooted / CanvasHost(`mount*Canvas`) / portal；**断连仍保留 IDE 壳** | 假顶栏、连接绘制；SlotHost DOM steal（已删除） |
| `workbench/services/dshAccount` | 账户投影 | `…/services/dshAccount/` | Host account RPC / 登录 / 拉起桌面端 | ViewPane、设置页 DOM |
| `workbench/services/keybinding` | 键位策略 | `…/services/keybinding/common/dsh*` | 产品键目录与策略 | DSH UI |
| `platform/dsh` product guards | 产品开关 | `platform/dsh/common/dshProductGuards.ts` | Agents 窗关闭、`refuseAgentsWindow`、Stock Chat Editor 关闭、强制 Modern UI、隐藏 Manage | UI |
| `workbench/contrib/dsh` | L6 产品宿主 | `…/contrib/dsh/` | Chat/Sidebar/Settings 薄宿主、**View 注册**、命令、**ide.* 能力执行（inbox 轮询）**、产品键、chrome 默认、布局门闩；CanvasHost 挂载 `main`/`sidebar` | 持票；整页 AppFrame embed；ChatService 会话真相源 |
| `dsh/client/` | L4 client 源码（in-tree） | 仓库根 `dsh/client/` | 从 **DSH** `packages/client` **抄入**（`scripts/sync-dsh-client.ps1`）。**DSH-IDE 没有 harness**——DSH（Host/Desktop/Mux）就是后端。构建缓存 `.build/dsh-source`（或 `DSH_SOURCE`）仅供 `build-dsh-client.mjs` 编译回填 `lib/`。Host combo URL 只作**模块清单**；本地 `lib/` 优先；ui-layout → compose-shell；会话 **直连** Mux | 在 `dsh/` 下再塞一份 DSH 源码树；从 asar/IDE 反拆猜包；整仓 web-frontend；ChatService 门面 |
| `workbench/contrib/modernUI` | 上游 chrome | `…/contrib/modernUI/` + `floatingPanels.css` | 保持上游；DSH 只强制默认开启 | 塞进 `dsh*` |
| `code/electron-main` | 接线 | `app.ts` 等 | 注册 `IDshMainService`、关掉 Agents 窗 | 业务实现 |
| `dsh-ide-plugin/` | Host 插件包（**包内四层**） | 仓库根 | 见下表；`index.js` 只装配 | IDE 渲染 / ViewPane / CanvasHost；禁止在 IDE 侧再抄一份 borrow |

**Runtime ≠ Part。** `IDshSurfaceService` 是窗口单例；AuxBar / Sidebar / Editor 只提供 DOM 宿主。

### 1.1 `dsh-ide-plugin/` 包内分层（一事一房）

层边界不可逾越；层内可增删实现。权威细节见 [`dsh-ide-plugin/README.md`](../dsh-ide-plugin/README.md)。

| 层 | 路径 | 允许 | 禁止逾越 |
|---|---|---|---|
| L1 Catalog | `catalog/` | 菜单、`__DSH_IDE__`、locale；经 EditorPeer 控制面 `POST /dsh-ide/launch` 打开 | 持凭据；borrow；注册 `ide.*`；import Launch |
| L2 Launch | `launch/`（含 `borrow/`） | 安装期 borrow + ready-stamp；热路径 stamp-only CLI；scrub；杀树；open 决策 | 热路径 materialize；Mux/RPC；`tools.register` |
| L3 Peer | `peer/` | EditorPeer 挂载、无票发现、控制面方法、credential 文件、inbox 运输 | spawn Electron；拼 systemPrompt |
| L4 Agent | `agent/` | `ide.*`、auto-context、写后 format/diag（经 inbox ask） | 决定 cold/focus；写 borrow-manifest；import Launch |
| shared | `shared/` | `trace` 等非业务助手 | 业务逻辑 |

依赖：`L1 → EditorPeer 控制面 → L3 → L2`；`L4 → L3`（inbox 语义）；禁止 `L4 → L2`。

---

## 2. 控制面单链路（不可拆）

```
Renderer → DshOrigin(127.0.0.1) → EditorPeer 控制面(/dsh-ide/*) → Host
数据面：Origin 直连 Host /api、/assets、mux（无 /dsh-ide/web）
```

稳定面：`dshProtocol` 通道名、`dshLink`/`dshOrigin`、凭据不出主进程、`IDshSurfaceService` 公共方法、eslint workbench ↛ electron-main。
---

## 3. 服务目录

```
services/dshConnection/     # 连接 FSM + IDE indicator
services/dshShell/          # native shell / chrome / transport / shortcuts / asset source
services/dshSurface/        # IDshSurfaceService API only
```

注册顺序：`dshConnection` → `dshSurface`。

仓库根：

```
dsh/client/                 # L4 in-tree 零件；compose-shell 双画布 portal 进 Chat/Sidebar ViewPane
# （禁止 dsh/harness — 已删除；构建缓存只许 .build/dsh-source）
```

---

## 4. 产品宿主目录

```
contrib/dsh/browser/
  hosts/         # Chat / Sidebar / Settings（组合根宿主）
  layout/        # View 宽度门闩
  chrome/        # Modern UI 等产品默认
  commands/      # 选区/文件/诊断（人机 compose）+ launchHarness（拉起 Desktop，非 IDE harness）
  capabilities/  # ide.* Host→IDE 反向能力（handlers + inbox 轮询）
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
| `DSH-IDE-质量纲领.md` | 稳定 / 流畅 / 占用 / 前端 / 门禁 |
| `DSH-快捷键恢复与重叠清单.md` | 快捷键权威 |
| `DSH-IDE-重构基线.md` | 版本钉（借用 Desktop Electron + P0–P1；非 IDE harness） |
| `DSH-IDE-stock补丁清单.md` | rebase / 升级时的 ROOM·HOOK·PEEL 清单 |
| `DSH-IDE-与Cursor体感差异.md` | 意图参考（非控制面；本轮不做皮肤贴合） |

---

## 6. 原则

1. 一事一房。  
2. 先编辑器层，再 DSH 房。  

3. `contrib/dsh` 薄宿主，不持票、不 boot。  
4. **按需**把 client 零件（含其 React/slot/Cordis 依赖闭包）迁入 `dsh/client/`；禁止无差别整包 `dsh-web-frontend`。会话数据默认 **直连** Host Mux/RPC，不建第二套 ChatService 真相源。  
5. **services 不依赖 contrib**（布局策略在 `dshShell`）。  
6. 搬家与改 IPC 名拆开做。  
7. **零件自建、非整页嵌入**；EditorPeer/Mux 失败时 IDE 壳/骨架仍显示，连接态只影响数据与重连指示。
