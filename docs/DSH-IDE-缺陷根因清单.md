# DSH-IDE 缺陷根因清单（对照 DSH Desktop 源码）

> 索引：[`README.md`](./README.md)。  
> **地位：** IDE 壳 / Runtime / 官方 client 嵌入路径上的**缺陷根因 SSOT**（`IDE-DEF-*`）。  
> **不是** G 主表（→ [`编辑器耦合` §8](./DSH-IDE-编辑器耦合.md)）；**不是** M 主表（→ [`形态重构`](./DSH-IDE-形态重构-Cursor对齐.md)）；**不是**插件工程债（→ [`重构台账`](./DSH-IDE-重构台账.md)）。  
> 对照基准：仓库内 `dsh/client/**`（Desktop 官方表面）+ 本仓 IDE 壳（`services/dshShell` / `dshSurface` / `contrib/dsh`）+ 已装第三方（profile `@michengai/*`）。  
> **文风：** 可验证技术术语与可判定条件；禁止隐喻与口语化表述。  
> **基线日期：** 2026-12-10（含浮层/Shell CB 热修后的复盘）。

## 0. 用法

| 规则 | 说明 |
|---|---|
| 编号 | `IDE-DEF-NN`；关闭后保留行，状态改「已关闭」并写证据 |
| 与 G/M | 若缺陷**就是**某 G，本表只交叉引用，不另开平行叙事 |
| 与插件台账 | Host 插件补丁/死代码 → 重构台账；本表只记产品运行时根因 |
| 验收 | 关闭须：根治代码 +（能静态钉则）probe + Computer Use（质量纲领 §3.2）按项适用 |

### Desktop vs IDE（对照轴）

| 轴 | DSH Desktop | DSH-IDE |
|---|---|---|
| 主题宿主 | `document.body` + `html[data-platform]` | 仅 `__DSH_IDE_THEME__.getRoots()`；body **无** token |
| 浮层挂载 | 多落到 body（body 即主题根） | 必须落到 `getFloatingPortalRoot()`（`data-dsh-floating-portal`） |
| 布局根 | 整窗 AppFrame | Part / ViewPane / EditorPane 宿主盒（契约 §0.3 · G14） |
| 工作区身份 | Host 多 workspace | 一窗一 `folders[0]`（G13/G16） |
| `position:fixed` | 相对视口 | 不得落在带 `transform` / `contain:paint|strict` 的祖先下并用视口坐标 |

---

## 1. 已关闭（2026-12-10）

| ID | 症状 | 根因 | 根治 | 证据 |
|---|---|---|---|---|
| **IDE-DEF-20** | Toast/Menu 背景全透或发灰；Move submenu 字近不可见 | `createDshThemeBridge` **未传**第三参 → `getFloatingPortalRoot()`≡`undefined` → 官方浮层落到无 token 的 `body`；archive Move submenu 兜底色 `#ededed` | 接线 `() => this.floatingPortal ?? this.ensureFloatingPortal()`；floating 纳入 `collectThemeRoots()` | `dshSurfaceService.ts`；CDP：`floatingOk`、portal 上 `--dsw-menu-surface-fill` 非空、body 仍空 |
| **IDE-DEF-21** | 第三方 Delete session「点了没反应」 | Shell host `transform:translateZ(0)` + `contain:layout paint` 成为 fixed 包含块；archive `.dsham_sidebarCard` 用视口 `top/left` → 坐标落到视口外（CDP `y≈-200`） | 去掉 host/surface 的 transform；host `contain: layout` only | `dshShellChrome.ts`；CDP：热修后卡入视口；对话框文案已存在证明非 RPC 死 |
| **IDE-DEF-19** | 文档状态不一致（G16 CU） | 控制面曾写「CU 待关」而形态/耦合已关闭 | 控制面/形态修订表/README 枢纽对齐；workbench 标明非产品 SSOT | docs 收口 2026-12-10 |
| **IDE-DEF-01** | 画布槽内 `position:fixed` 错位 | `createCanvas` + `dshCanvasHost.css` 曾 `contain:strict`（paint CB） | 改为 `contain: layout`（src+out）；overflow:hidden 仍裁切 | 静态：无 `contain:strict`；`dsh:quality` 绿；**余** CU 第三方卡（G14） |
| **IDE-DEF-02** | Settings→Account 右侧裁切 | `.panel.embedded { min-width:720px }` | embedded → `min-width: 0`（src CSS + lib 内联） | 静态：lib 无 `min-width:720px`；`dsh:quality` 绿；**余** CU Account（G14） |
| **IDE-DEF-03** | 窄 AuxBar 仍按宽桌面决策 | `viewportWidth: Math.max(..., 1200)` | 发布实测 `viewportWidth`（src+lib） | 静态：无 `1200` 地板；`dsh:quality` 绿；**余** CU 窄栏（G14） |
| **IDE-DEF-04** | archive 宽 Modal 等无主题（`portalToBody`→body） | 第三方不读 `getFloatingPortalRoot`；React portal 容器=body，不可硬挪 | IDE `MutationObserver` 将匹配的 body 子节点标为 `data-dsh-body-theme-orphan` 并纳入 `getRoots()`（不写 bare body） | 单元：orphan ∈ roots ∧ body ∉ roots；**余** CU archive Modal | 第三方兼容 |
| **IDE-DEF-06** | Approval / DropOverlay 等落到无主题 body | `createDocumentPortal` 固定 `doc.body.append` | 挂 `getFloatingPortalRoot()`（src + `lib/types` + `lib/client.js`） | 静态：`portalMountParent`；Desktop 仍 body | 官方浮层 |
| **G16 / M1** | 开 folder 后工作区未绑定占位 | 见耦合 §8 | 已关闭 | 形态重构 · 耦合 §8 |

半透明菜单填充（`--dsw-menu-surface-fill` ≈ 0.7 + blur）是 **Desktop 设计 token**，不是缺陷；缺陷是 token 未到达浮层宿主。  
G14 整项验收关闭仍须 `audit-settings` + Computer Use（契约 §0.3）；上表 01–03 为已拆代码根因。

---

## 2. 未关闭 · P0（优先）

| ID | 症状 | 根因（对照 Desktop） | Desktop 期望 | 落点 | 关联 |
|---|---|---|---|---|---|
| **IDE-DEF-10** | Explorer 拖入 Composer 变成路径字符串，不出 Chip | workbench 写 IDE MIME + `text/plain`；DSH `ui-attachment` 只认 `Files`；无截获时 Lexical 粘贴路径。禁接 stock `ChatDragAndDrop` | Desktop：OS 文件经 `__DSH_HOST_PATHS__` → Chip | **定案**：`catalog/client.js` `installIdeMimeDropAdapter`（capture → `addFileReference`/`queueAttach`）；见耦合 §3.0。**余** CU 验收 | **G17 / M3** |

---

## 3. 未关闭 · P1

| ID | 症状 | 根因 | 落点 | 关联 |
|---|---|---|---|---|
| **IDE-DEF-05** | Chip/Quote/`ensureAttachReady`/`compose` 在 Cordis `apply` 前不可用；warmAttach 可能空转 | eager face 仅 `focus`/`setWorkspace`/`getWorkspace`/`runCommand`/`hasCommand`；全桥在 `installBridge`；catalog 已注明 apply 可能永不 settle | `dsh-ide-plugin/catalog/client.js`；Surface warm 可观测性 | 后 G16；M3 附加就绪 |
| **IDE-DEF-07** | Toast/Modal 可能残留半透明/opacity 残影 | `floatingPortalRoot` 文档要求 IDE 瞬时开关；`Menu` 已 `isDshIdeShell` 跳过 phase；**Toast/Modal 仍 opacity 动画** | `ui-primitives` Toast/Modal | 合成器 |
| **IDE-DEF-11** | Diagnostics/Diff/Terminal 附加可能留下孤儿 Chip | `attachNamedQuoteIntoDsh` 无 phase/undo（选区路径有） | `dshCompose.ts` | **G2 / M3** |
| **IDE-DEF-12** | 非选区 Quote 常无法回跳 path+#L | Quote 激活依赖可解析 title；诊断常无 `L…` | `dshCommands` / QuotePreview | **G3 / M3** |
| **IDE-DEF-13** | busy/Goal Add-to-DSH 真机体验未钉 | `queueAttach` 已实现；缺 Computer Use | catalog + CU | **G12 / M3** |
| **IDE-DEF-16** | 模型无 IDE 专属 tool | 已根治：`agent/tools.js` 注册 §2 七项 + IDE 侧新增 4 个只读 capability | `dsh-ide-plugin/agent/tools.js`；`src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilityHandlers.ts` | **G6+§2 / M4** — 已关闭（2026-12-11） |

---

## 4. 未关闭 · P2

| ID | 症状 | 根因 | 落点 | 关联 |
|---|---|---|---|---|
| **IDE-DEF-08** | Win IDE 菜单缺 Darwin 不透明 backing | `MenuSurface` backing 仅 `html[data-platform=darwin]`；IDE 未置 Desktop 同款 platform 属性 | MenuSurface / IDE platform 策略 | 视觉 |
| **IDE-DEF-09** | 字号/字体辅助仍读写 `document.body` | `ui-theme` / `boot-theme` body 路径；IDE 主题在 `getRoots()` | `ui-theme` | 主题 |
| **IDE-DEF-14** | tip/watermark 仍链 `chat.open*` | 产品门是 `dsh.toggleChat` | `chatTipCatalog` 等 | **G4 / M3** |
| **IDE-DEF-15** | Accounts 双击开 Desktop/新窗 | 已根治：单击/双击统一走 `dsh://open`（Desktop 协议）；`openDesktop` 不再调 Host IDE launch | `globalCompositeBar.ts` / `dshAccountService.ts` | **G15 / M5** — 已关闭（2026-12-11，静态探针 + tsc） |
| **IDE-DEF-17** | IDE 仍见 workspace rename/delete 菜单 | 未按 `isDshIdeShell` 隐藏 | `ui-workspace` | **G8** |
| **IDE-DEF-18** | Session panel 只能 overlay；probe 仍被置 0 | 历史缓解：canvas 曾 `contain:strict` 致 gutter 错；DEF-01 已改 `contain:layout`，**probe 置 0 是否可撤待 CU** | `dshCanvasHost.css` + SessionPanel | 与 DEF-01 同轴 |

---

## 5. 实施优先级（与 M 波次对齐）

| 次序 | 项 | 说明 |
|---|---|---|
| 1 | **M2 / G14 验收**（DEF-01/02/03 代码根因已拆） | audit-settings + Computer Use；禁伪造 1200 / embedded 720 已不在树内 |
| 2 | DEF-07（DEF-04/06 代码根因已拆） | Toast/Modal opacity 残影；04/06 余 CU |
| 3 | **M3** ← DEF-10/11/12/13/14（G17→G2→G3→G12→G4） | 显式附加 |
| 4 | DEF-05 | eager/全桥 settle 可观测与缺口收敛 |
| 5 | **M4** ← DEF-16；**M5** ← DEF-15 | tool / Accounts |
| 6 | DEF-08/09/17/18 | 按需 |

交织宣称最低条件仍为 **M1 ∧ M2 ∧ M3**（M1 已关闭）。DEF-20/21 为壳层回归项，不替代 M2/M3。

---

## 6. 代码地图（根因落点）

| 区域 | 路径 |
|---|---|
| Theme bridge / floating portal | `services/dshShell/common/dshThemeBridge.ts`；`dshSurfaceService` `ensureFloatingPortal` / `collectThemeRoots` |
| Shell 包含块 | `services/dshShell/browser/dshShellChrome.ts` |
| Canvas 包含块 | `dshSurfaceService.createCanvas`；`contrib/dsh/browser/media/dshCanvasHost.css` |
| 官方浮层入口 | `dsh/client/ui-primitives/.../floatingPortalRoot.ts` |
| Document portal | `dsh/client/ui-renderer/.../document-portal.tsx` |
| 伪造视口 / embedded 宽 | `compose-shell/.../ComposeShell.tsx`；`ui-settings-general/.../SettingsRoot.module.css` |
| Eager face | `dsh-ide-plugin/catalog/client.js` `installWorkspaceFace` / `installBridge` |
| 第三方 archive | profile `@michengai/dsh-archive-manager`（`portalToBody`、`.dsham_sidebarCard*`） |

CDP 复盘脚本（非产品门禁）：`.build/refactor/_cu-transparency-audit.mjs`、`_cu-dialog-inspect.mjs`、`_cu-contain-fixed-test.mjs`、`_cu-archive-portal-path.mjs`。

---

## 7. 文档关系

| 文档 | 关系 |
|---|---|
| 形态重构 M2–M5 | 程序波次；本表 DEF 挂靠实施 |
| 耦合 §8 | G 唯一主表；本表不复制 G 长文 |
| 控制面契约 §0.1/§0.3 | 工作区 / 宿主盒硬约束 |
| 质量纲领 | 主题只写 theme 根；CU 关闭条件 |
| 架构分层 §5 | Runtime/CanvasHost/主题根落点 |
