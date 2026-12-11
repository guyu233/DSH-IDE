# 任务书 W4-CAPSPLIT — R6：按 R8 能力通道三分，收敛 `agent/tools.js`

## 背景（主智能体 intake 判断）

用户已在会话外完成三项**产品定案**（见 `docs/known-issues.md` 变更日志 15:0x 三条 + `docs/DSH-IDE-给DSH补充能力.md` §2 R8 / §3.1 / §3.2 / §3.3 + `docs/DSH-IDE-编辑器耦合.md` §4.3）：

1. **WI-028 关闭**：禁写工具同回合回贴 Problems（对齐 VS Code `get_errors` / Cursor lint）。
2. **取消 Host tool 过滤**：无 presence 挂卸、无「仅 IDE 会话可见」。
3. **能力三分**：`HOST-TOOL`（双方可用，注册进 DSH）/ `IDE-CAP`（需 IDE，走 inbox，**不**进 `tools.register`）/ `DROP`（不收）。

台账 §3.3 给出了**旧七项的逐项裁决**：

| 旧 Host tool | 新通道 |
|---|---|
| `ide_diagnostics` / `ide_buffers` / `ide_open_diff` / `ide_test_failures` / `ide_search_view` | **IDE-CAP only → 从 `tools.js` 删除** |
| `ide_terminal_tail` | **改 IDE-CAP（人终端）→ 从 `tools.js` 删除** |
| `ide_scm_status` | **HOST-TOOL**（若实现不依赖 IDE UI） |

## 任务（三件，按序）

### T1 — 核实 `ide_scm_status` 的真实依赖，决定它的归属（**主智能体要你给证据，不要你猜**）

命令级步骤：
1. `Select-String -Path src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilityHandlers.ts -Pattern 'scmStatus' -Context 0,40`
2. 判定它读的是**编辑器 UI 状态**（`ISCMService` 的 repository 状态 = workspace 内的 git，可由 Host `git` 复现）还是**只能从 UI 拿的东西**。
3. 给出结论 + 证据行号，二选一：
   - **A**：确认「纯 git 语义」→ 保留 `ide_scm_status` 为 HOST-TOOL（但**重命名**为中性名，台账 §3.1 建议：`ide_scm_status` → `scm_status`；重命名会影响 `probe-ide-tools-registration` 的 `APPROVED` 集，需同步）。
   - **B**：确认「依赖 IDE SCM 服务/需要 IDE 窗口在」→ 改判 IDE-CAP，从 `tools.js` 删除，并在回执写明理由。

**裁决权在主智能体**，你只需给证据 + 你的建议 + 影响面（哪些探针会红）。

### T2 — 删除 IDE-CAP 误注册（依赖 T1 结论）

`agent/tools.js` 的 `registerIdeTools` 里，**删除**所有裁定为 IDE-CAP 的定义（至少 5 项：`ide_diagnostics` / `ide_buffers` / `ide_open_diff` / `ide_test_failures` / `ide_search_view` / `ide_terminal_tail` —— 共 6 项，除非 T1 判 B 再加 scm）。

保留的必须是「按 R8 真能在 Desktop 上用或即时失败」的东西。

### T3 — 同步探针与文档，门禁必须回绿

1. `scripts/probe-ide-tools-registration.test.mjs`：`APPROVED` 集改为**新集合**（按 T1 结论），并删掉只对已删 tool 成立的断言。
2. `scripts/probe-ide-tools-contract.test.mjs`：第 16 行断言 `agent/tools.js must exist (§2 M4)` —— 若 `tools.js` 仍存在且仍导出东西，改为断言**新集合**；若你判定 `tools.js` 应整体删除，则同步改这条。
3. **`README.md:74` 是过期行**：写「`agent/tools.js` no longer exists; capability §2 is not implemented」——**这是错的**（文件存在）。请改成与 §296/§318 一致的新语义。
4. 跑 `node scripts/dsh-probe-plugin.mjs`，必须 **exit 0 且失败数 0**（当前基线 87）。

## 允许写入（白名单，越界即打回）
1. `dsh-ide-plugin/agent/tools.js`
2. `dsh-ide-plugin/agent/attach.mjs`（**只允许**删掉对 `registerIdeTools` 的 import/引用；不得重新引入 presence 挂载）
3. `dsh-ide-plugin/scripts/probe-ide-tools-registration.test.mjs`
4. `dsh-ide-plugin/scripts/probe-ide-tools-contract.test.mjs`
5. `dsh-ide-plugin/scripts/probe-l4-inject-crash.test.mjs`（若它引用了被删符号）
6. `dsh-ide-plugin/scripts/probe-catalog-boundary.test.mjs`（同上）
7. `dsh-ide-plugin/README.md`（**只改** `:74` 与 `:296`/`:318` 三处与 tool 集合有关的内容）
8. `docs/workbench/w4/receipts/W4-CAPSPLIT.md`

## 严禁
- 改 `dsh/**`、`src/**`、`docs/known-issues.md`（主智能体独占）、`docs/DSH-IDE-给DSH补充能力.md`、`LAYERS.md`
- 重新引入 presence 挂载 / tool 过滤（R8 明令禁止）
- 启动 Desktop / IDE / Computer Use；任何 git 写操作
- 用「skip 探针」冒充修复

## 删除演练（T2 前必做）
```
git grep -n 'ide_diagnostics\|ide_buffers\|ide_open_diff\|ide_test_failures\|ide_search_view\|ide_terminal_tail\|ide_scm_status' -- dsh-ide-plugin
```
把命中清单写进回执，逐个判定「生产代码 / 探针 / 文档」，**只有判定为「应随 tool 一起消失」的才删**。

## 验收命令（全部必须给 exit + 关键输出）
```
node scripts/dsh-probe-plugin.mjs                                     # 期望 exit 0，失败 0
node dsh-ide-plugin/scripts/probe-ide-tools-registration.test.mjs     # 期望 exit 0
node dsh-ide-plugin/scripts/probe-ide-tools-contract.test.mjs         # 期望 exit 0
node dsh-ide-plugin/scripts/probe-desktop-ide-coexistence.test.mjs    # 期望 exit 0（R8 后仍须成立）
git grep -n 'tools.register' -- dsh-ide-plugin/agent                   # 期望只剩 HOST-TOOL 注册点或 0
```

## 回执格式
`docs/workbench/w4/receipts/W4-CAPSPLIT.md`：
```
任务 ID: W4-CAPSPLIT
T1 结论: A / B + 证据行号 + 影响面
T2 删除演练: <git grep 命中清单> / <删后命中>
T2 diff: <文件 + 增删行数>
T3 验收: <5 条命令原文 + exit + 关键输出>
结论: 通过 / 失败 / 阻塞
对工作台建议变更: <可关/需改的 WI + 证据>
需裁决问题:
```

## 禁止项
- 不得把「代码整洁/功能正常」写进结论
- 不得在 T1 没拿到证据前动手删（先证后删）
- 不得为了绿而改探针断言去迁就错误实现（探针要钉**产品定案**，不是钉现状）
