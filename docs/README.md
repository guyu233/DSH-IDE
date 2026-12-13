# DSH-IDE 文档索引

产品 = [`packages/host/`](../packages/host/) + Code-OSS 壳。非上游 VS Code 合入目标。

**原则：** 一文一事 · 单一权威源 · 术语可验证 · 无隐喻/口语歧义。

---

## 0. 文件夹地图
# 仓库顶部（R-06/R-07 后）
packages/
├── host/                              ← Host 插件（原 dsh-ide-plugin/，R-06 迁入）
└── ide/                               ← IDE 模块薄壳（package.json only，R-07；引擎仍在根 src/）
src/  build/  extensions/  resources/   ← IDE 引擎（R-07 未迁，仍在根）


```
docs/
├── README.md                          ← 本索引（产品文档入口）
├── known-issues.md                    ← WI 问题登记册（状态唯一权威）
├── 阻塞状态.md                        ← 恢复指针（**不是**事实源；BLOCK/AL 事实只在 known-issues.md）
├── DSH-IDE-控制面契约.md               ← §0.* 硬约束 / 产品底线
├── DSH-IDE-形态重构-Cursor对齐.md       ← M0–M6 程序
├── DSH-IDE-给DSH补充能力.md            ← 能力 SSOT（HOST-TOOL / IDE-CAP / DROP）
├── DSH-IDE-编辑器耦合.md               ← 桥 + 唯一 G 表 §8
├── DSH-IDE-架构分层.md                 ← 磁盘房间 + CanvasHost + **语言边界 §7**
├── DSH-IDE-质量纲领.md                 ← 绿线 / 真机验收（DSH Computer Use）
├── DSH-IDE-缺陷根因清单.md             ← IDE-DEF-*
├── DSH-快捷键恢复与重叠清单.md
├── DSH-IDE-stock补丁清单.md            ← rebase HOOK/ROOM/PEEL
├── DSH-IDE-重构台账.md                 ← 插件工程债 C*/NP*（非产品 M/G）
├── 判决书.md                            ← 验收判决（含全部验收命令输出）
├── 补丁处置表.md                        ← stock HOOK/ROOM/PEEL 处置 + 删除演练记录
├── 可逆性账本.md                        ← 4 轮 load→dispose 残留曲线
├── 体积与启动账本.md                    ← 体积 / 启动 / dispose 数值与复跑命令
├── adr/                                ← 架构决策记录（ADR-001 仓库边界 …）
├── architecture/                       ← 架构唯一权威源
└── workbench/                         ← Wave 运行态（非产品 SSOT）
    ├── README.md                      ← Wave 入口
    ├── w3/ · w4/                      ← 各波次六表 / 任务 / 回执 / 探针
    ├── tasks/ · receipts/             ← 更早 Wave 遗留
    └── …
```

插件包说明：[`packages/host/README.md`](../packages/host/README.md) · [`LAYERS.md`](../packages/host/LAYERS.md)。  
代理入口：[`AGENTS.md`](../AGENTS.md)。

---

## 1. 权威顺序（冲突时以此表为准）

| # | 文档 | 职责 | 编号域 |
|---|---|---|---|
| 1 | [`DSH-IDE-控制面契约.md`](./DSH-IDE-控制面契约.md) | 产品硬约束、所有权、单链路、**§0.0 产品底线** | §0.* |
| 2 | [`DSH-IDE-形态重构-Cursor对齐.md`](./DSH-IDE-形态重构-Cursor对齐.md) | 重构程序：目标形态、§0.1a–c、**M0–M6** | **M** |
| 3 | [`DSH-IDE-给DSH补充能力.md`](./DSH-IDE-给DSH补充能力.md) | 能力并集、**R8 取消 tool 过滤**、HOST-TOOL / IDE-CAP / DROP、VS Code 对照裁决 | §2–§3 |
| 4 | [`DSH-IDE-编辑器耦合.md`](./DSH-IDE-编辑器耦合.md) | `__DSH_IDE__` 桥；写后诊断定案 §4.3；**唯一 G 表** §8 | **G** |
| 5 | [`DSH-IDE-架构分层.md`](./DSH-IDE-架构分层.md) | 磁盘房间 + CanvasHost/Runtime + **语言边界 §7**（§0.1c 摘记） | — |
| 6 | [`DSH-IDE-质量纲领.md`](./DSH-IDE-质量纲领.md) | 绿线、真机验收（**DSH Computer Use**）、落盘 | — |
| 7 | [`DSH-IDE-缺陷根因清单.md`](./DSH-IDE-缺陷根因清单.md) | Runtime/壳/浮层根因 | **IDE-DEF** |
| 8 | [`DSH-快捷键恢复与重叠清单.md`](./DSH-快捷键恢复与重叠清单.md) | 键位所有权 | — |
| 9 | [`DSH-IDE-stock补丁清单.md`](./DSH-IDE-stock补丁清单.md) | rebase HOOK/ROOM/PEEL | — |
| 10 | [`DSH-IDE-重构台账.md`](./DSH-IDE-重构台账.md) | Host 插件工程债（非产品 M/G/DEF） | C*/NP* |
| 11 | [`known-issues.md`](./known-issues.md) | **问题登记册**（待解决/根治中/已根治/未决/不修）+ 根因簇 + 关系图 | **WI** |
| 12 | [`architecture/DSH-IDE-架构文档.md`](./architecture/DSH-IDE-架构文档.md) | **架构目标态唯一源**：两进程边界、改动层、协议齿、不变量 | §1–§12 |
| 13 | [`DSH-IDE-重构方案.md`](./DSH-IDE-重构方案.md) | **执行序**：S0–S4 波次、波次准入/门禁、R-* 施工项与不变量 I1–I9 | **S / R** |

**问题状态唯一权威：** [`known-issues.md`](./known-issues.md)（`WI-*`）。`IDE-DEF-*` / `C*/NP*` / 工作台 `DEV-*` 的**开关状态**以登记册为准；专项文档只写症状与根因，不各自维护「已修/未修」平行账。

**权威链（自上而下，下游不得覆盖上游）：** 本表 §1 → [`architecture/DSH-IDE-架构文档.md`](./architecture/DSH-IDE-架构文档.md)（**架构目标态唯一源**）→ [`DSH-IDE-重构方案.md`](./DSH-IDE-重构方案.md)（**执行序**：S0–S4 波次）→ [`known-issues.md`](./known-issues.md)（**状态唯一权威**）。条款对齐台账见登记册「条款对齐（AL）」段，编号 `AL-*`；**禁止另立编号域或新建平行台账**。

**禁止**把 [`workbench/`](./workbench/README.md) 当作产品 SSOT（见 §4）。

---

## 2. 里程碑与现状

| 波次 | 状态 | 内容 |
|---|---|---|
| M0 | 完成 | 程序与文档基线 |
| M1 | **已关闭（2026-12-10）** | 工作区身份同步 **G16** |
| M2 | 审计脚本已绿 · **CU 真机待关** | 宿主盒 **G14** |
| M3 | 代码大部已落 · **Chip/路径桥 + CU 待关** | **G17→G2/G3→G12→G4**；DEF-22/23/24/25… |
| M4 | 代码大部已落 · **通道定案已落文档 · CU 待关** | 自动上下文 + G6；**能力通道 R8**（HOST-TOOL / IDE-CAP / DROP）；DEF-34 共存代码已落 |
| M5 | 代码已落 · **CU 真机待关** | Accounts **G15** |
| M6 | 远期 | Browser/Checkpoint · 部分 HOST-EXTEND |

**旁路：** 编辑器 AI 两槽 — 代码已落；DEF-27/30 未关；见 [`编辑器耦合` §4](./DSH-IDE-编辑器耦合.md)。

**开放主线（摘要）：** DEF-34 余 CU · DEF-25/31 路径桥 · M3 Chip · DEF-26/27/29/30 · M2/M4/M5 CU · **WI-042/052 包内携带+打包流水线** · **WI-012** · **WI-049** CUA。详表 → [`缺陷根因清单`](./DSH-IDE-缺陷根因清单.md) · [`known-issues`](./known-issues.md)。  
**交织宣称：** M1 ∧ M2 ∧ M3 + 真机验收。  
**验收定案：** 真机执行方 = **DSH Computer Use**（质量纲领 §3.2；原人手项改 CU）。  
探针：以 `pnpm run dsh:probe-plugin` / `dsh:quality` 当次输出为准。

---

## 3. 2026-12-11 产品定案速查（已写入权威文）

| 定案 | 权威落点 | 一句话 |
|---|---|---|
| **§0.0 产品底线** | 契约 §0.0 | Desktop + 第三方插件 + IDE 内 DSH **同时可用**（同一 Host） |
| **§0.0 安装可移植** | 契约 §0.0（P1–P4） | 不耦合本机开发环境；干净机：Harness + **含 IDE app** 的 tgz 即可用（对照 WI-012 / WI-042） |
| **WI-042 包内携带** | 契约 §0.0「安装可移植 · 产品定案」 | 干净机：只装 Harness + 本插件 tgz 即开箱可用；**Harness 借用优先**（含 Electron，不限 Electron）；持续压体积 |
| **WI-012 跟进** | 契约 §0.0 · known-issues | 授权：切 tgz、去工作树软链与手写 `appDir`（实现在包内 app 打包落地之后） |
| **§0.0 产品秉持** | 契约 §0.0 · 质量纲领 §1 | 无伤 · 高性能 · 低占用 · **体积小（含包内 app）** · 操作舒适 · **token/上下文占用小** |
| **语言边界** | 架构分层 **§7** · 契约 §6 | TS/JS 主体 + 可选 native/wasm 边车；禁整仓多语言 / 弃 Electron；§0.1c 背书 VS Code / Cursor / napi-rs（Zed 反例） |
| **真机验收执行方** | 质量纲领 **§3.2** | **DSH Computer Use** 代行原「人手」项（同人类标准；通道见 WI-049） |
| **写后诊断** | 耦合 §4.3 · WI-028 | 对齐 VS Code/Cursor：**按需**读 Problems；**禁**写工具同回合回贴 |
| **取消 tool 过滤（R8）** | 能力台账 §2–§3 | 双方可用 → **HOST-TOOL**；需 IDE → **IDE-CAP**；编排/确认/子 Agent → **DROP** |
| **HOST-TOOL 须 DSH 写法** | 能力台账 **§2.1** | 给 DSH 的 tool 用 `defineTool`+`tools.register`；禁 VS Code tool 原样注册；IDE-CAP 不适用 |
| **DEF-34 共存** | 缺陷清单 · WI-002 | 共享注册表不挂 IDE-CAP schema；工具钩不 await inbox；余 CU |

---

## 4. 术语表（强制）

| 术语 | 定义（唯一含义） |
|---|---|
| **container-native integration** | 布局根 = Part / ViewPane / EditorPane；非 Desktop 整页假设 |
| **interweave / 交织** | Cursor IDE **机制**对齐；非 Cursor Chat 视觉/IA |
| **surface continuity** | 既有 CanvasHost 挂载连续；≠ 视觉冻结 |
| **HOST-TOOL** | 给 DSH 的 Host `tools.register`；Desktop+IDE 共用；**无** IDE-only 过滤；写法见台账 **§2.1** |
| **IDE-CAP** | DSH-IDE 能力（inbox / `dsh.ide.*`）；**不**进 Host tools |
| **DROP** | 明确不收（编排 / 确认 / 子 Agent 等） |
| **HOST-EXTEND** | 改 harness 本体更合适时抬升 |
| **伪适配** | layout root ≠ 宿主盒却以 overflow/加宽伪称已适配 |
| **验收关闭** | 代码+文档同轨 + `dsh:quality` + **DSH Computer Use** 真机 + §0.1c 对照摘记 |
| **宿主兼容 / 产品底线（§0.0）** | 装插件后 Desktop、第三方插件、IDE 内 DSH 同时可用 |
| **安装可移植（§0.0 P1–P4）** | 开箱：Harness + **含 IDE app** 的 tgz；不依赖本仓 / 开发机路径 / 工作树软链 |
| **WI-042 包内携带** | tgz 内含 IDE app；**Harness 借用优先**（含 Electron，不限）；持续压 tgz/安装后体积 |
| **产品秉持（§0.0）** | 无伤 · 高性能 · 低占用 · 体积小 · 操作舒适 · token/上下文占用小（与底线同级） |

禁止：隐喻、口号、不可判定口语。

---

## 5. 编排工作台（非产品权威）

[`workbench/`](./workbench/README.md) = 多代理 Wave **运行态**（验证 / 偏差 / 根因 / 补丁 / 回执 / 探针）。

| 允许 | 禁止 |
|---|---|
| 登记当次探针、偏差、任务回执 | 改写或覆盖 §1 产品结论 |
| 从重构台账 / stock / DEF **镜像**核对 | 另立平行 M/G/DEF 编号 |
| 主智能体裁决「保留/撕/入库」 | 无门禁回执即撕补丁 |

当前波次：**Wave-4**（见 [`workbench/w4/W4-FINAL-JUDGMENT.md`](./workbench/w4/W4-FINAL-JUDGMENT.md)）。  
工作台与产品文档冲突 → **改工作台或开偏差**；改权威结论须同步改 §1 正文。

---

## 6. 纪律

1. **M** → 形态重构；**G** → 耦合 §8；**能力** → 台账 §2–§3；**IDE-DEF** → 缺陷清单；**WI** → known-issues；插件 C*/NP* → 重构台账。  
2. 禁止多文档重复展开长段目标形态；交叉引用即可。  
3. Runtime 加载 `dsh/client/*/lib`（改 `src` 须重建）。  
4. 已吸收删除：`能力并集与补强方案`、`前端-Chat容器-原生Shell分层`、`插件验证交付报告`。仓库根 **`cli/`**（Rust `code-cli`）已 PEEL 删除（见 stock 清单 §4.1）；保留 `src/cli.ts` / `out/cli.js`。  
5. 未经用户明确要求，不执行 git commit/push。  
6. 外部源码对照强制（形态 §0.1c）；Host 面须含 **DSH 官方**对照。  
7. 宿主兼容 / 产品底线 + **安装可移植（P1–P4）** + 产品秉持（契约 §0.0）；`dsh:probe-plugin` 含共存与隔离探针（含 `probe-desktop-ide-coexistence`）；上下文只短事实、诊断按需。  
8. **改能力先改台账再改代码**；禁止复活 Host tool 的 IDE-only / presence 过滤。  
9. **HOST-TOOL 须符合 DSH tool 写法**（台账 §2.1）；VS Code/Copilot 对照项只取语义，注册前改写成 `defineTool`。
