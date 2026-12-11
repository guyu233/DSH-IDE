# DSH-IDE → DSH 能力台账

> 索引：[`README.md`](./README.md)。边界：[`控制面契约`](./DSH-IDE-控制面契约.md)。程序：[`形态重构`](./DSH-IDE-形态重构-Cursor对齐.md)（**M4**）。缺口 G：[`编辑器耦合` §8](./DSH-IDE-编辑器耦合.md)。Runtime 缺陷：[`缺陷根因清单`](./DSH-IDE-缺陷根因清单.md)（§2 空实现 → **IDE-DEF-16**）。  
> **唯一能力 SSOT：** 并集裁决 + 通道 + 模型 tool。改能力先改本文再改代码。  
> **文风：** 可验证技术术语与可判定条件；禁止隐喻与口语化表述。  
> 2026-12-10：原《能力并集与补强方案》并入本文后删除。

---

## 1. 并集裁决

产品能力 = **DSH ∪（壳剩余补强）**。禁止关 DSH 消冲突；禁止 IDE 第二 Agent。

| 规则 | 含义 |
|---|---|
| R1 | 并集，不靠禁用 DSH |
| R2 | 同语义 DSH 能平替 → 只走 DSH |
| R3 | 壳只留 DSH 做不到的部分 |
| R4 | 无第二 harness |
| R5 | 先定通道，再谈 `tools.register` |
| R6 | 纯视图 / 授权不做 tool；两调用方共实现 |

| 标签 | 定义 |
|---|---|
| **DSH-OWN** | Host 主路径 |
| **IDE-SUPPLEMENT** | IDE 事实 / 效应补强 |
| **DUAL-SURFACE** | 两边都留、职责切开（人终端 ≠ `bash`） |
| **HOST-EXTEND** | 改 harness，插件不伪实现 |

---

## 2. 模型 tool（已实现 · M4）

`agent/tools.js` 注册七项，全部 **`deferLoading: true`**；IDE-only 三项随 presence 挂载，Shared 两项无 IDE 时降级 `{ available: false }`。IDE 侧 capability：`ide.diagnostics` / `ide.buffers` / `ide.showDiff` / `ide.testFailures` / `ide.searchView` / `ide.scmStatus` / `ide.terminalTail`。

### 2.1 范围

| 范围 | 可见性 |
|---|---|
| **IDE-only** | 仅 IDE presence=live |
| **Shared** | Desktop/Web+IDE；一名一 schema；优先 Host |

### 2.2 清单

| 工具名 | 范围 | 职责 |
|---|---|---|
| `ide_diagnostics` | IDE-only | Problems |
| `ide_buffers` | IDE-only | dirty 缓冲 |
| `ide_open_diff` | IDE-only | Diff 审阅 |
| `ide_test_failures` | IDE-only | Testing 失败 |
| `ide_search_view` | IDE-only | Search 切片 |
| `ide_scm_status` | Shared | SCM 短状态 |
| `ide_terminal_tail` | Shared | 只读人终端（禁执行） |

Inbox：`ide.diagnostics`→`ide_diagnostics` 等。`ide.openFile` / `ide.format` 不升 tool。

### 2.3 进表闸门

DSH 已有同语义 / 上下文或附加已够 / 人机已够 / 授权纯视图 → **否**。须能 inbox 薄封装 + Host 审批，否则 HOST-EXTEND。通过 → 改本表 → 新建 tool 模块（§2 落地前不存在）→ 探针。

**不进 tool：** 活动文件光标标签；选区/`@file`；审批；切 tab；平行 `read`/`edit`/`bash`/`lsp`；SCM 提交；人终端共执行。

---

## 3. 通道与非 tool

| 通道 | 模型 tool？ | 要点 |
|---|---|---|
| 工作区身份 | 否 | `setWorkspace`；**G16/M1** |
| 自动上下文 | 否 | 短事实；全文永不进；**M4** 加深 |
| 显式附加 | 否 | Chip/Quote；**G17**（插件 IDE MIME→Chip，耦合 §3.0）**/G2/G3/G12 · M3** |
| Inbox 内部 | 否 | format、诊断回灌… |
| 人机 `dsh.ide.*` | 否 | openFile / showDiff / newTerminal |
| 编辑器 AI | 否 | `complete`；**G6/M4** |
| 壳 | 否 | **G14/M2**；**G15/M5** |

---

## 4. 禁止

§2 未列 tool；平行 Host 文件/shell/LSP；终端尾执行；第二 Chat/审批面；stock Chat DnD；Cursor Chat 平行视觉/IA 替换；以表面连续性为借口拒绝宿主盒适配。

---

## 5. 代码地图

`dsh-ide-plugin/agent/attach.mjs`（auto-context；§2 落地前无 tool 模块） · `inbox.mjs` · `auto-context.mjs` · `catalog/client.js` · `contrib/dsh/browser/capabilities|commands`
