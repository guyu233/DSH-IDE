# DSH-IDE 质量纲领

> 日期：2026-12-05  
> 地位：产品工程标准。与控制面/分层文档冲突时，**行为边界**仍以控制面契约与架构分层为准；本文约束**做到什么程度才算合格**。

本仓产品定位：**DSH 的编辑器插件产品**（`dsh-ide-plugin` + IDE 壳），不再以「VS Code fork / 上游合入」为工程目标。

## 0. 单轨（硬约束）

| 只允许 | 禁止 |
|---|---|
| DSH Desktop **借用 Electron** + EditorPeer 拉起 | 另下 Code-OSS `.build/electron` 当产品/质量路径 |
| 根因修复（正确所有权、正确安装变换） | 兜底补丁、双写、body 观察再搬迁、chrome 护栏盖住串染 |
| 断连/缺根 → 显式离线/错误态 | 「降级还能凑合跑」的第二套实现 |
| 主题只写 `__DSH_IDE_THEME__` 根；CSS 安装时已改写到宿主 | ThemePresenter 写 `document.body`；全局 `base.css` 直挂 head |

歧义即缺陷：同一能力不得存在两条可运行路线。

## 1. 五条硬标准

| 标准 | 含义 | 不合格信号 |
|---|---|---|
| **稳定** | EditorPeer / 凭据 / 父进程生命周期 / 单实例可预测；断连仍留 IDE 壳 | 孤儿进程、凭据泄漏到渲染进程、第二套会话真相源 |
| **流畅** | 拖拽、切换画布、Settings 滚动不卡顿；交互有清晰反馈 | sash 拖动强制全文档 layout、空白闪烁、假加载 |
| **低占用** | 不持无第二 Electron；借用 Desktop；按需加载 client 零件 | 整页 AppFrame embed、重复 asar 反拆、无界缓存 |
| **前端高标准** | 产品 UI = 官方 DSH client portal；任意宽度不溢出文档（AuxBar 并排 ≥660 = chat420+sidebar240）；主题不串染 chrome | SlotHost DOM steal、窄窗裁切、CSS 污染 workbench；Ready+空画布永久骨架 |
| **后端架构优秀** | 单链路 Origin→EditorPeer→Host；一事一房；services ↛ contrib | 双轨、房间串味、渲染进程持凭据 |

代码质量：一事一房、薄 HOOK、可测、无死常量绕路；新增 DSH 代码优先单测 + probe，不堆注释当设计。

## 2. 绿线（宣称质量前必须过）

### 2.1 离线（无 Host 也可）

```powershell
pnpm run dsh:quality
# 等价于 probe-plugin（含 launch hygiene）+ compose-shell portal/resize 单测
```

覆盖控制面路径、`DshEditor` 鉴权、endpoint、locale 同步、scrub、borrow、asar 守卫、Launch 启动卫生（`VSCODE_DEV` / 无假 `product.commit` / `settleBootOutcome` / 侧栏并排 **660**）等（见 `dsh-ide-plugin/scripts/probe-*.test.mjs`）。GitHub 必绿检查为 workflow **DSH Product**（`.github/workflows/dsh-product.yml`），不以整仓 Code-OSS PR Gate 为产品交付定义。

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

## 3. 工程分期（整仓边界）

| 阶段 | 目标 | 不做 |
|---|---|---|
| **0 身份与门禁** | README / package / AGENTS / 质量脚本说清「DSH 插件产品」 | 上游合入 |
| **1 硬化** | ~~文档术语~~、~~壳阶段可观测（`data-dsh-shell-stage`）~~、~~主题单轨~~、~~host-asar 死轨删除~~、~~Door→EditorPeer~~（账本 §2.1 + `dsh:quality`/`dsh:r5-check`） | 搬迁整棵 `contrib/chat`；整树 shadow DOM；body 观察兜底 |
| **2 体感** | 自动上下文 / `@` / `ide.*` / 人机 Diff 对齐契约 §1.1（**代码路径审查 DONE**，见账本 §2.2；软缺口：Composer `@` 选择器 / Diff 标题栏按钮 / Host grep≠dshignore） | 扩 `ide.goTo*` 等禁表工具 |
| **3 打磨** | 插件页回归、占用与启动路径产品化 | 自研第二 Electron |

重构执行账本与版本钉死见 [`DSH-IDE-重构基线.md`](./DSH-IDE-重构基线.md)（M1–M4 / R0–R5）。

## 4. 禁止清单（持续有效）

- 第二套 Chat / 模型 / MCP UI  
- 凭据出主进程  
- 无差别整包嵌入官方 web-frontend  
- 以「对齐上游 VS Code」为由回滚产品行为  
- 把 stock Chat 整树搬进 `contrib/dsh`（只允许薄 `revealDshProductChat`；脊柱 KEEP / 产品门 DOOR 见控制面契约 §1.0）
