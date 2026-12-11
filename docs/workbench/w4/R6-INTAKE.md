# R6 Intake · Wave-4（2026-12-11 15:1x）

## 一页判断

**会话外发生了产品定案（不是我做的，是用户做的）**，共三项，已落文档、**未落代码**：

| # | 定案 | 文档位置 | 代码现状 | 差距 |
|---|---|---|---|---|
| 1 | **WI-028 关闭**：禁写工具同回合回贴 Problems，改按需读 | `编辑器耦合 §4.3`（新写） | ✅ 代码已是 fire-and-forget，不回贴 | **零差距**（R2 的 B 案正好对上了） |
| 2 | **R8 取消 Host tool 过滤**；三分 `HOST-TOOL` / `IDE-CAP` / `DROP` | `能力台账 §2 表 R8 行 / §3.0–§3.3`（新写） | ❌ `agent/tools.js` 仍注册 7 个旧 `ide_*`（含 6 个已被判 IDE-CAP） | **需删 6 项** |
| 3 | `ide_scm_status` 若纯 git → HOST-TOOL（建议改中性名）；`ide_terminal_tail` → IDE-CAP | `能力台账 §3.1/§3.3` | ❓ 未核实实现依赖 | **待 T1 取证** |

## 关键发现（主智能体实测）

**`agent/tools.js` 目前是运行期死代码**：
```
git grep -n 'registerIdeTools' -- dsh-ide-plugin
  agent/attach.mjs:29  import { IDE_TOOL_NAMES, registerIdeTools } from './tools.js'
  agent/attach.mjs:61  if (typeof registerIdeTools !== 'function') {   // 只做类型检查
  agent/tools.js:60    export function registerIdeTools(...)           // 定义
  ← 无任何调用点
```
即：R2 之后 `attach.mjs` 已不调用它，`tools.js` 的 7 个 `defineTool` + `SHARED_TOOLS` + `askShared` **全部只有探针在测**。这正是 R8 定案要求删除的「IDE-CAP 误注册」的**物理载体**。

**结论：R6 不是「再加功能」，而是「把 R8 定案落到代码 + 清掉随之失效的死代码」** —— 属于撕补丁 + 删死代码，与本轮目标一致。

## 另发现 1 处文档硬错

`dsh-ide-plugin/README.md:74` 写着：
> `agent/tools.js` no longer exists; capability §2 is not implemented and no empty tool mount path is kept.

**与事实相反**（文件存在，且 `:3`/`:5`/`:13`/`:296`/`:318` 都在引用它）。这不是「过期」，是**早期 Wave-3 删空壳时的遗留句**，此后 M4 又重建了 `tools.js`。→ 必须随 T3 一起改。

## 派发裁决

**只派 1 路**（`W4-CAPSPLIT`），不并行其他改动任务。理由：
- R8 三分是**契约级**改动，`tools.js` / `attach.mjs` / 3 个探针 / README 三处**互相耦合**，拆给多个子智能体会产生写冲突。
- 且 T1（`ide_scm_status` 归属）**未定就不能删**，必须单线先证后删。

**不派外部调研**：R8 定案本身已引用 VS Code Copilot Chat 的 `ToolName` 与 `get_errors` 语义（台账 §3.1 来源行），属「文档已解决」，按纪律不消耗外部调研配额。

## 巡检范围裁决（R6 末，预置）

| 区域 | 是否重扫 | 依据 |
|---|---|---|
| `agent/` | **扫**（指纹将变） | `tools.js` / `attach.mjs` 改 |
| `scripts/` | **扫**（指纹将变） | 3 个探针改 |
| `root-files`（含 README） | **扫**（指纹将变） | README 三处改 |
| `catalog/` `launch/` `peer/` `shared/` | **跳过重复扫描**，仅验邻区契约 | 自 W4-T0 指纹未变；与 `tools.js` 无 import 关系（`git grep` 已确认 L4 ↛ L3/L2） |
| 新增探测类 | 死代码粘连（必须做**动态引用演练**：字符串键 / 配置驱动 / 被探针依赖的导出） | R8 删 6 项后，`SHARED_TOOLS` 只剩 1 项（或 0），`askShared` 的 `isLive` 闸是否还有意义要重新评估 |

## 完成判据

`W4-CAPSPLIT` 回执 + 主智能体独立复跑 5 条验收 + 巡检（死代码粘连 / 契约漂移 / 依赖交互）+ 登记册更新（新增「R8 未落代码」类问题或关闭对应项）+ 自压。
