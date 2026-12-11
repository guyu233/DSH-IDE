# DSH-IDE 质量纲领

> 索引：[`README.md`](./README.md)。程序：[`形态重构`](./DSH-IDE-形态重构-Cursor对齐.md)。缺陷：[`缺陷根因清单`](./DSH-IDE-缺陷根因清单.md)。问题状态：[`known-issues`](./known-issues.md)。能力：[`给DSH补充能力`](./DSH-IDE-给DSH补充能力.md) §2–§3。  
> 地位：产品工程标准。行为边界以控制面契约与架构分层为准；本文约束**合格判定条件**。  
> **文风：** 可验证技术术语与可判定条件；禁止隐喻与口语化表述。

本仓产品定位：**DSH 的编辑器插件产品**（`dsh-ide-plugin` + IDE 壳）；IDE 拥有编辑器事实面；DSH Host = 唯一 Agent 运行时；产品表面经 CanvasHost 挂载于 Part / ViewPane / EditorPane。交织（interweave）对齐 Cursor IDE **机制**；UI 保持既有 DSH 产品表面（形态重构程序 §0.1a）。  
程序与波次：[`DSH-IDE-形态重构-Cursor对齐.md`](./DSH-IDE-形态重构-Cursor对齐.md)。不以「VS Code fork / 上游合入」为工程目标；不以 Cursor Chat 视觉/IA 替换为工程目标。

## 0. 单轨（硬约束）

| 只允许 | 禁止 |
|---|---|
| DSH Desktop **借用 Electron** + EditorPeer 拉起 | 另下 Code-OSS `.build/electron` 当产品/质量路径 |
| 根因修复（正确所有权、正确安装变换） | 绕过根因的 fallback、双写、body 观察再搬迁、workbench overflow 遏制 CSS 掩盖串染 |
| **复杂度收敛**（全局架构 + 局部模块）；分层可重划并回写文档 | 重构后概念增多、双轨残留、文档与磁盘房间不一致 |
| 形态波次内同步工程优化 + 相关缺陷根治 | 「形态先行、缺陷/死代码延期」 |
| 实施前/中对照 GitHub **成熟相关源码**（程序 §0.1c）；Host 面须含 **DSH 官方源码/文档** | 无外部源码对照摘记而定案或验收关闭 |
| 宿主兼容 / 产品底线（契约 **§0.0**）：装 `dsh-ide` 后 **Desktop、第三方插件、IDE 内 DSH** 三条面同时可用（同一 Host 后端） | 关 DSH 消冲突；改写 sibling；污染 Desktop；IDE 开着拖死 Desktop；拖垮 Host；第二 harness |
| 安装可移植（契约 **§0.0** P1–P4）：他人仅凭可安装产物在干净机器上可用；不耦合本机开发环境 | 产品默认依赖工作树软链；`cordis.patch` / 配置写入开发机绝对路径；「必须 clone 本仓」 |
| 产品秉持（契约 **§0.0**）：无伤 · 高性能 · 低占用 · 体积小 · 操作舒适 · token/上下文占用小 | 功能优先牺牲共存；无界上下文/诊断灌入；把非产品树打进插件包；无反馈卡顿 |
| 断连/缺根 → 显式离线/错误态 | 以第二套实现维持「降级仍可运行」的产品路径 |
| 主题只写 `__DSH_IDE_THEME__` 根（含 `getFloatingPortalRoot()`）；CSS 安装时已改写到宿主 | ThemePresenter 写 `document.body`；浮层落到无 token 的 body；全局 `base.css` 直挂 head（见缺陷清单 IDE-DEF-20/06/04） |

歧义即缺陷：同一能力不得存在两条可运行路线。重构细则见形态重构程序 **§0.1b**。

## 1. 硬标准（含 §0.0 秉持）

| 标准 | 含义 | 不合格信号 |
|---|---|---|
| **稳定 / 无伤** | EditorPeer / 凭据 / 父进程生命周期 / 单实例可预测；断连仍保留 IDE 壳；Host 插件实例隔离与可逆 unload；**B1∧B2∧B3**（契约 §0.0） | 孤儿进程、凭据泄漏到渲染进程、第二套会话真相源；拖垮 Host / 串扰其他插件 / 拖死 Desktop |
| **安装可移植** | 他人仅装**含 IDE app** 的 tgz / Plugins 即可用；不依赖本仓 checkout、工作树软链、开发机绝对 `appDir`（契约 §0.0 **P1–P4** · **WI-042 包内携带**） | 产品默认耦合开发机；复制开发机 patch 才能启动；「必须有本仓」；可分发包缺 app |
| **流畅 / 操作舒适** | 拖拽、切换画布、Settings 滚动无不可接受卡顿；主操作可达；交互有清晰反馈 | sash 拖动强制全文档 layout、空白闪烁、伪加载态、裁切主按钮 |
| **高性能 / 低占用** | 不持有第二 Electron；借用 Desktop；按需加载；事件驱动；idle CPU / 工作集可复测（§2.4） | 整页 AppFrame embed、重复 asar 反拆、无界缓存、无 deadline 轮询 |
| **语言边界** | TS/JS 主体；边车仅热路径且过架构 **§7** 闸（WASM → 二进制 → napi）；服从安装可移植 | 整仓多语言重写；无度量引入 `.node`；用换语言「降 Electron 占用」 |
| **体积小** | 插件产物（**含包内 IDE app**）与安装后目录只含产品必要物；**持续**压 tgz 与安装后占用；上游死树已 PEEL（stock §4.1）；`dsh-size-audit` 可回归 | smoke/sanity/mermaid/测试扩展等进入 `files[]`；包内携带后放任体积不审计 |
| **token / 上下文占用小** | 自动上下文 = 短事实 + 上限；Problems 按需；显式附加才钉正文；IDE-CAP 不进共享 tool schema | 默认灌全文/全量诊断；写工具同回合回贴 Problems；presence 全量挂 `ide_*` |
| **前端高标准** | 产品 UI = 官方 DSH client portal；**每一个** IDE 内 DSH 页面布局根 = **Part/ViewPane/EditorPane 宿主盒**（契约 §0.3）；对照 VS Code·Cursor·成熟实现后根治；任意尺寸变更不撑文档、**右侧不裁切**、主操作可达且满足视觉质量验收；主题不串染 | Desktop 整页布局嵌入窄宿主；仅测外框宽；Settings Account 右侧缺字仍标绿；仅修局部 slot；workbench overflow 遏制；SlotHost DOM steal |
| **后端架构优秀** | 单链路 Origin→EditorPeer→Host；一事一房；services ↛ contrib | 双轨、房间串味、渲染进程持凭据 |

代码质量：一事一房、薄 HOOK、可测、无死常量绕路；新增 DSH 代码优先单测 + probe。  
形态重构：每波次交付相对开干前路径更短、分叉更少；架构/分层变更须同步 [`架构分层`](./DSH-IDE-架构分层.md)。

## 2. 绿线（宣称质量前必须过）

### 2.1 离线（无 Host 也可）

```powershell
pnpm run dsh:quality
# 等价于 probe-plugin（含 launch hygiene）+ compose-shell portal/resize 单测
```

覆盖控制面路径、`DshEditor` 鉴权、endpoint、locale 同步、scrub、borrow、asar 守卫、Launch 启动卫生（`VSCODE_DEV` / 无伪 `product.commit` / `settleBootOutcome` / 侧栏并排 **660**）等（见 `dsh-ide-plugin/scripts/probe-*.test.mjs`）。GitHub 必绿检查为 workflow **DSH Product**（`.github/workflows/dsh-product.yml`），不以整仓 Code-OSS PR Gate 为产品交付定义。

### 2.2 运行时（需 CDP）

IDE 以 `--remote-debugging-port=9229` 启动且已挂 DSH 面：

| 命令 | 期望 |
|---|---|
| `pnpm run dsh:audit-adaptive -- --port 9229` | 各表面无文档撑宽 / 硬裁切 |
| `pnpm run dsh:audit-settings -- --port 9229` | Settings 各节在窄宿主内可滚、不撑文档 |
| `pnpm run dsh:perf-resize -- --port 9229` | 产出 CPU profile；回归时对比 sash 热点 |

### 2.3 有 Host 时

```powershell
cd dsh-ide-plugin
node scripts/probe-bridge.mjs
node scripts/probe-apps.test.mjs
# 可选冷启动：node scripts/probe-launch-focus.test.mjs
```

### 2.4 性能基线（本机实测 2026-12-09/10，借用 DSH Electron 44.11.5）

| 指标 | 实测 | 口径 |
|---|---|---|
| 冷启动到首个 workbench 页面 | **437–514 ms**（2026-12-10 复测 437ms） | 真实 profile + `--dsh-restore-windows=one`（产品启动路径） |
| 同上但恢复两个窗口 | ~8.4 s | 仅测量脚本误留的第二个空窗口；产品路径不会发生（launcher 必带 restore intent） |
| 空闲 CPU（5 个进程合计） | **~0.4% 单核** | 启动后静置 15s，再采样 10s |
| 工作集（5 进程） | ~1.0 GB | Electron + 对话面基线 |

规则：**DSH 窗口级服务禁止用 `setInterval` 轮询**（事件驱动；有界短轮询须自带 deadline 与清理）。`probe-idle-cost.test.mjs` 会拦回归。

> 注：`out/` 全量重建后的**首次**启动实测 ~8s（操作系统文件缓存/杀软扫描新产物）；第二次起 ~0.4–0.5s。这是磁盘冷缓存，不是代码路径。数字以本机复测为准。

## 3. 工程分期（整仓边界）

| 阶段 | 目标 | 不做 |
|---|---|---|
| **0 身份与门禁** | README / package / AGENTS / 质量脚本明确「DSH 插件产品」 | 上游合入 |
| **1 硬化** | **已完成**：文档术语、壳阶段可观测、主题单轨、host-asar 死轨删除、Door→EditorPeer（`dsh:quality` / `dsh:r5-check`） | 搬迁整棵 `contrib/chat`；整树 shadow DOM；body 观察 fallback |
| **2 控制面单路径** | 契约 §0 / §1.1 可演示：蓝字→编辑器、变更卡→Diff、终端→stock、Browser→Integrated | 扩 `ide.goTo*` 等禁表工具；Rightbar 再注册文件/终端/预览 |
| **3 形态重构 / 质量收敛** | 程序 **M1–M5**（G16→G14→G17/G2–G4/G12→§2/G6→G15）：每波次根治后经 **§3.2 真机验收**（当前定案：**DSH Computer Use**）通过再按 §3.1 推主分支；CDP audit/perf 配套（**G13 / G16(M1) 已关闭**；§2/G6/G1/G9/DEF-07–09 代码已关；编辑器 AI 两槽代码已落·余 CU；**M0 文档已落**） | 自研第二 Electron；个案补丁；workbench overflow 遏制；仅探针绿即宣称关单；未过 M3 开 M6 Checkpoint 大片 |

Electron：**只借用**本机 DSH Desktop（§0 单轨）。产品 **G** 缺口只在 [`编辑器耦合`](./DSH-IDE-编辑器耦合.md) §8；程序 **M** 波次只在 [`形态重构程序`](./DSH-IDE-形态重构-Cursor对齐.md)。离线探针数以 `pnpm run dsh:probe-plugin` 输出为准（当前 skip 4 条在线 opt-in）。

### 3.1 重构期间的里程碑落盘（主分支）

整仓形态重构与质量收敛（程序 M1–M5；含 G16 工作区身份、G14 宿主盒布局、G17 显式附加等）**禁止**多波次未验收堆积后一次性合入。纪律：

1. **划清里程碑**：以程序 **单个 M 波次**（或可独立演示的子验收项）为单位——可演示、可验收；禁止半成品 WIP 充当里程碑。  
2. **外部源码对照（程序 §0.1c）**：该波次动手前须阅读 GitHub 成熟相关项目源码（及本仓 workbench），形成摘记后再实现；**禁止无对照摘记定案**。涉及 Host 插件时摘记须含 **DSH 官方源码/文档**。提取机制与所有权；禁止复制 Cursor Chat 视觉/IA。  
3. **宿主兼容门禁 / 产品底线与秉持（契约 §0.0）**：`dsh:probe-plugin` 含 `probe-host-isolation` / `probe-plugin-coexistence` / `probe-desktop-ide-coexistence` 通过；真机（**DSH Computer Use**）验 **B1**（IDE 开着 Desktop 仍可用）与 **B3**（IDE 内 DSH 可用）；sibling（**B2**）不被本波次破坏；**安装可移植 P1–P4 + WI-042 包内携带**（tgz 内含 IDE app；借用本机 Desktop Electron；不把开发机软链/`appDir` 当产品默认；**持续**压 tgz 与安装后体积）；本波次不得回退高性能/低占用/体积/上下文经济（§1）。  
4. **真机验收通过（§3.2）**：该里程碑须达 **人类验收标准**；执行方为 **DSH Computer Use**（2026-12-11 产品定案：原「人手」项一律改由 CU 代行，标准不变）。未通过不得当作里程碑落盘。交织宣称最低条件见程序 §6（**M1 ∧ M2 ∧ M3**）。  
5. **先推主分支**：通过后的代码（及必要文档）**先提交并推送到仓库主分支**（`main` / 默认主干），使主线始终保有可继续的基线。  
6. **再继续下一里程碑**：推送成功后再开下一项；禁止长期仅在本地或长寿命特性分支上堆积未落盘里程碑。  
7. **推送前底线**：离线绿线（优先 `pnpm run dsh:quality`）+ §3.2 真机验收均过；禁止将已知红线故意推进主干。用户显式要求提交/推送时再执行 git 操作。

目的：重构期可回滚、可接力；主分支始终是「已完成且已真机验收」的真相源。

### 3.2 真机验收（人类标准 · **执行方 = DSH Computer Use**）

代理：改代码、跑探针，并用 **DSH Computer Use（CUA）** 操作真实 Desktop / DSH-IDE 窗口验收。**自 2026-12-11 晚间产品定案：** 原「人手真机验收 / 余人手」项**一律改由 DSH Computer Use 代行**；通过杠仍是人类标准（布局/主路径/共存），不因换执行方降标。

| 要求 | 含义 |
|---|---|
| **验收执行方** | **DSH Computer Use**（当前定案）；操作对象为本机已启动的 DSH Desktop / DSH-IDE |
| **通过杠** | **人类验收标准**：主路径可用、布局无挤丢/裁切、视觉质量满足契约 §0.3 / 架构 §5 / 程序 M2；禁止「脚本绿但布局根仍为 Desktop 整页嵌入」 |
| **与脚本关系** | `dsh:quality` / `audit-adaptive` / `audit-settings` / perf 必要但不充分；真机交互与视觉质量由 CU 补齐；二者都过才算里程碑通过 |
| **失败处置** | 真机验收未达人类标准 → 继续根治并重验，**不算**里程碑，**不**推主分支伪称完成 |
| **禁止** | 将仅 CDP/探针数值通过、未做真机交互/视觉复核当成 G14 等缺口已关闭；伪造 CU 结果 |
| **通道阻塞** | 若 CUA 枚举/驱动不可用（登记册 **WI-049**），须先恢复通道再关单；**不得**退回「无人手签字则永久未决」——通道恢复后由 CU 关闭 |

适用：程序 **M2–M5**、**WI-002 / WI-008** 及阶段 2/3 其它需真机行为验收的关闭条件（**G13 / G16 已关闭**，回归靠探针）。文档中「余人手验收」一律读作 **余 DSH Computer Use**（同人类标准）。

## 4. 禁止清单（持续有效）

- 第二套 Chat / 模型 / MCP UI  
- 凭据出主进程  
- 无差别整包嵌入官方 web-frontend  
- 以「对齐上游 VS Code」为由回滚产品行为  
- 将 stock Chat 整树迁入 `contrib/dsh`（只允许薄 `revealDshProductChat`；脊柱 KEEP / 产品门 DOOR 见控制面契约 §1.0）  
- **废弃既有挂载、平行实现 Cursor Chat 视觉克隆或第二套会话 UI 后流量切换**（程序 §0.1a：既有树内允许深度适配；表面连续性 ≠ 视觉冻结）  
- IDE 上用 Rightbar 承载 Files / Terminal / 文档预览 / changes-review（须走 §0 命令桥或 stock 面）  
- 用 workbench 遏制 CSS / 一次性 Part 加宽、或只改一两处 slot，掩盖全量 DSH 在标签·View·面板内的溢出（须按契约 §0.3 / 架构 §5 / 程序 §0.1a：对照研究 → **既有表面**容器根全表面**根治** → 视觉质量达标；禁止补丁伪称适配）  
