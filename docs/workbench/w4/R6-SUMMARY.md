# R6 收束 · Wave-4（主智能体自压）

**时点：** 2026-12-11 16:0x
**轮次定义：** R6 = 「按用户 R8 产品定案把能力通道三分落到代码」。
**触发：** 会话外用户已完成三项定案（`WI-028` 关闭 / 取消 tool 过滤 / `HOST-TOOL`·`IDE-CAP`·`DROP` 三分），文档已写、代码未落。

---

## 1 改动（R8 落地）

| 文件 | 变化 | 说明 |
|---|---|---|
| `agent/tools.js` | **7963 → 4036 B**（+55/−169） | 删 6 项 IDE-CAP 误注册（`ide_diagnostics`/`ide_buffers`/`ide_open_diff`/`ide_test_failures`/`ide_search_view`/`ide_terminal_tail`）+ `SHARED_TOOLS` + `askShared`；旧 `ide_scm_status` → **`scm_status`**（Host `git`，无 inbox/无 presence） |
| `agent/attach.mjs` | **200 → 40 行**（+17/−95） | 删 `tools.js` import、删 `ctx.inject(['tools'])`、删 `registerIdeTools` 引用；只留 `installIdeAutoContext` |
| `scripts/probe-ide-tools-registration.test.mjs` | +36/−51 | `APPROVED = ['scm_status']`；6 个 IDE-CAP 名作**负向集合**断言不存在 |
| `scripts/probe-ide-tools-contract.test.mjs` | +17/−9 | 同步 |
| `scripts/probe-desktop-ide-coexistence.test.mjs` | 加强 | 静态禁 `registerIdeTools`/`tools.register`/presence；运行时允许 1 个 auto-context inject 并断言 `registered === 0`；**pre/post 半段一字未动** |
| `scripts/probe-inbox-backpressure.test.mjs` | 删 Shared fallback 段 | 只留 背压 / dispose / timeout |
| `README.md` | +30/−15 | `:3`/`:5`/`:13`/`:76`/`:296`/`:318` → 「1 HOST-TOOL + 6 IDE-CAP 不进注册表」 |
| `docs/DSH-IDE-给DSH补充能力.md` | 2 行 | `:101`/`:139` 的「宜改中性名」「若实现不依赖 IDE UI」→ 已落为 `scm_status` + 归属判定证据 |

## 2 改动验收（主智能体独立复跑）

| 命令 | exit | 关键 |
|---|---|---|
| `node scripts/dsh-probe-plugin.mjs` | **0** | **`87 offline probes passed`**（复跑 3 次一致） |
| 旧 tool 名（生产，排除 scripts） | 1 | **0 命中** |
| `registerIdeTools(` （生产） | 0 | 仅定义，**零调用** |
| `tools.register` （agent/） | 0 | 仅 `tools.js` + `attach.mjs:11` 注释禁止语 |
| **`scm_status` 行为**（自建仓） | — | 干净仓 `{repositoryCount:1, groups:[]}` **93.9 ms**；脏仓 `[{Untracked,1}]`；非仓 `{available:false, reason:'…not a git repository'}` |

## 3 R6 巡检裁决（8 条：通过 4 / 不通过 4）

| 条 | 判定 | 关键数字 |
|---|---|---|
| 1 HOST-TOOL 可达性 | **不通过** | 生产 `registered=0`；补 4 行 inject → `registered=1`，三态 execute **102/121/50 ms** → **只差一个挂载点** → **WI-036** |
| 2 死代码粘连 | 通过 | `isLive` 仅 inbox 自用；`snapshot` 调用 0；`IDE_TOOL_NAMES` 仅探针；字符串/配置引用 0 |
| 3 契约漂移 | **不通过** | 台账 3 处过期 → **WI-040**（已当场修正 2 处） |
| 4 **token/上下文占用** | **不通过** | 极端 context **88 448 字符**；删 6 tool 后模型请求 **少 3836 字符**；`scm_status` 模型面 **324 字符** → **WI-038** |
| 5 依赖交互 | 通过 | `tools.js` 有 `child_process`；**L4 无「禁 spawn 进程」硬边界**（`LAYERS.md:28-31` 只禁 peer/launch/Electron）→ **不算破界** |
| 6 错误路径 | 通过 | missing/file/no-git 全 fail fast **3.4/1.3/1.4 ms**；150 变更 **111 ms** |
| 7 边界值 | **不通过** | `DD`→Deletion、`R `→Addition、`UU`→Other、`AA`→Addition → **WI-037** |
| 8 区域指纹 | 通过 | `agent 64a0c120`(4)、`scripts 7a0612fd`(94)、`root-files 400a8448`(7) |

## 4 登记册（R6 后）

| 状态 | 数量 |
|---|---:|
| 待解决 | **15** |
| 已根治 | **14** |
| 未决 | 2 |
| 不修 | **9** |
| 已并入 | 1（WI-035 → WI-036） |
| **合计** | **41**（WI-001..WI-041） |

**新增**：WI-036（R8 只落半边，P1）· WI-037（porcelain 归类错，P1）· WI-038（context 无上限，P1）· WI-039（cwd 错误误报，P2）· WI-040（台账过期，P1，**已当场修正**）· WI-041（`isLive`/`snapshot`，判不修）。

**误操作与修复记录（诚实留痕）**：我在追加 WI-036..041 时**两次写坏了登记册**（PowerShell 数组切片把行插到了文件头、产生了重复标题块）。已：①备份到 `%TEMP%\ki-backup-*.md`；②用 node 脚本按锚点重插；③`check-ki.cjs` 校验 **malformed rows: 0**、`ki-sec.cjs` 校验 **MISSING: none**。这是**主智能体自己的操作缺陷**，不是子智能体的问题。

## 5 关键架构事实（本轮确立）

1. **R8 三分已落到代码**，但 **HOST-TOOL 挂载点缺失**（WI-036）：删对了、没接上。两个选项待裁决——插件补 4 行，或 Host 平台自挂。
2. **L4 可合法用 `child_process`**：`LAYERS.md:28-31` 的禁止面是「↛ launch/peer/catalog」与「不得 spawn Electron/窗口」，不含通用进程。`scm_status` 用 `git` 不破界。
3. **`token/上下文占用` 是新增的产品秉持**（契约 §0.0），本轮首次度量：删 6 tool 省 **3836 字符/请求**（收益），但 context 无上限 **88 KB**（风险）。

## 6 下一动作（R7 候选，按收益）

| # | 动作 | 阻塞 |
|---|---|---|
| 1 | **WI-036** 补挂载点（4 行）或裁决 Host 自挂 | 需主智能体裁决 |
| 2 | **WI-038** context 总长/字段上限（`folders` 截断 + 总长 cap） | 无 |
| 3 | **WI-037** porcelain XY 语义修正 | 无 |
| 4 | **WI-039** cwd 校验 + 文案区分 | 无 |
| 5 | WI-001/007/012 commit 基线 | **需用户授权** |

**仍禁止**：commit / push（未授权）；重启 Desktop。
