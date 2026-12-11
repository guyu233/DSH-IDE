# Wave-3 Intake（主智能体 · 独立复核 · 2026-12-10）

> 立场：**不采信 Wave-2「全绿/可撕=0/可删=∅」自述**，以本轮独立命令与源码为准。
> 范围：`dsh-ide-plugin/`（含 `cordis.patch.yml`、`package.json` dsh 契约字段）。
> 产品 M2–M6 / IDE-DEF 仍不在本波写操作范围。

## 一页判断（相对 Wave-2 的增量）

| 维度 | Wave-2 自述 | 本轮独立观察 | 裁决 |
|---|---|
| **门禁真值** | 82 passed；quality 绿；pack 97887 B/58 files | `_raw` 日志可复核（82 passed、quality passed、pack 58）；`dsh:size` 的 PowerShell stderr 是 `NativeCommandError` 噪声，非失败 | 门禁**数字可信**，但覆盖面存疑（见下） |
| **补丁分布** | CFG-1 + C1–C8 + NP-1..4，全部保留，可撕=0 | 台账未覆盖**仓库自造的上游分叉**：`dsh/client/connection` 的 `editor-peer.ts` 由本仓 `e8fab210` 新增；上游 `dsh-v0.2.3-alpha.4` **无此文件**（`gh api` 目录列表 + 404）。tear-gate 用「本仓 in-tree 有 → 称 native」自证 | **新增 RC-CONTRACT**：C1 的「Host 原生」前提被夸大；不是「上游已修」 |
| **裸注册/可逆** | 裸注册=0；dispose 无残留 | 探针只覆盖单实例单代。`launch/lifecycle.mjs` 用**模块级可变状态**（`idePid/hooksInstalled/activeExitHandler/installedListeners`）跨实例共享；`catalog/client.js` 的 `launchBusy/launchRevision/launchListeners/pendingControllers/workspacePath` 在 `apply` 外，unload 只清 controller 与 `__DSH_IDE__` | **新增 DEV-REV-W3-01/02**：`ctx.effect` 包裹≠实例隔离 |
| **死代码** | 未引用导出 0；孤儿 0；建议删=∅ | `agent/tools.js` 是**空实现**，`attach.mjs` 的 `ctx.inject(['tools'])` + 懒加载 + presence 切换整套机制只为挂载 0 个工具；`probe-ide-tools-contract` 反向锁定该空壳 | **新增 DEV-DEAD-W3-01**：空壳机制应删或落地 §2，不能长期保留 |
| **工程真值** | 仅 C8 一个文件 staged | `git ls-files --others` 显示 **6 个运行期模块 + 45 个探针**未跟踪；`git archive HEAD` 无法重建可加载插件；tgz 因 `files/**` 通配把未跟踪文件打进包 | **DEV-C8-01 扩大**：仓库不是唯一事实源，冷 checkout 不可重建 |
| **体积热点** | packed 97887 B | `catalog/client.js` 60848 B（62%）、`README.md` 21359 B、`icon.svg` 14284 B；`catalog/client.js` 1633 行单文件 | 先测后删；`client.js` 受 ModuleLoader 单文件约束（C5），但内部可按域拆分函数 |
| **外部调研** | 未派 | 触发条件已出现：①官方 `dsh.client` 契约字段语义（`inject`=informational，`external`=module table）与插件声明不匹配；②Cordis 官方对「模块级单例状态 vs ctx.effect」的规范写法 | **派 1 个调研**（W3-REF），仅此一项 |

## 本轮目标（可关闭）

1. **契约真值**：`dsh` 字段（bundle/client/manifestVersion/engines/peerDependencies）、`exports`、`files`、locale/icon/detail 全量对齐官方 schema；产出可判读偏差。
2. **可逆性实证**：对模块级状态与 client store 做「load → dispose → 残留」实测；给出裸注册 file:line 台账与修复方案。
3. **死代码分级**：空壳 tool 机制、重复实现、未跟踪运行期模块、可删导出；Top-N 字节 + 删除前置条件。
4. **补丁台账重写**：C1 区分「上游原生 / 本仓分叉 / asar 缺失」；新增代码层 workaround 扫描（TODO/HACK/legacy/compat/fallback）。
5. **诚实基线**：`git archive` 导出 + 冷启动导入实测，证明仓库可重建性缺口。
6. 根因裁决 → 串行写操作 → 回归守卫 → 两页判决书。

## 禁止（本波 intake 阶段）

- 未出 characterization/probe 前改任何运行期代码
- 把「本仓 patch 后 in-tree 有」写成「Host 原生已修复」
- 用 `files/**` 打包成功替代「仓库可重建」证据
- 把 M2/G14 产品项写成插件根治
