# Wave-3 第二轮回执裁决（W3-FIX-1..3）

## W3-FIX-1 · lifecycle 工厂化 + client 复位

| 判据 | 回执 | 主裁决 |
|---|---|---|
| 9 文件 diff 范围 | 9 files changed, 2204 insertions(+), 526 deletions(-) | **放行** |
| 双实例探针 | exit 0 `OK lifecycle double-instance: isolated` | **放行** |
| 单实例 3 探针 | 全 exit 0 | **放行** |
| probe 总数 | 82 → **83** | **放行**（新增探针入库） |
| quality | exit 0 | **放行** |
| 首跑失败 | `probe-client-lifecycle` exit 1，TypeError `retryMenu.resolve` | **判定为探针实现缺陷，非代码缺陷**；已改为重新 `plugin.apply(ctx)` 后通过。记录在案，不追责 |

**结构核验（主智能体读码）**：
- `lifecycle.mjs` 只剩 `export isProcessAlive` + `export createLifecycle`，模块级 5 状态已消失 → **RC-W3-04 第一处根治成立**；
- `controller.mjs:37 const lifecycle = createLifecycle()`，11 处调用全部 `lifecycle.*`；
- `launch.mjs:188` 有 `if (!lifecycle) throw` fail-closed；
- `client.js:27 resetBridgeState()` + `:1511` disposer 调用 + `:929` G16 例外注释 → **RC-W3-04 第二处根治成立**。

## W3-FIX-2 · client 复位补齐

**裁决：通过（0 重复改动）。** 子智能体如实报告「FIX-1 已完成 resetBridgeState 与 remount 断言」，本批只补注释与 LAYERS 文案。4 条验收 exit 0，探针 83 保持。
**效率记录**：任务书下发时未先核对 FIX-1 已覆盖面，产生一次近乎空跑的派发。后续任务书必须先读现状再列改动（写入本轮教训）。

## W3-FIX-3 · 删空壳工具链

| 判据 | 回执 | 主裁决 |
|---|---|---|
| `agent/tools.js` | 删除（git status `D`） | **放行** |
| `attach.mjs` | 只剩 `installIdeAutoContext` effect；无 `inject(['tools']` | **放行** |
| peer 去留 | `PRODCOUNT 0` → 删 `@deepseek-ai/dsh-tools` + 删本地 stub | **放行** |
| 6 个探针 | 全 exit 0；broken/fixed 抽象用例保留 | **放行** |
| probe 总数 | 83 保持 | **放行** |
| 额外改动 | `probe-host-isolation.test.mjs`（原断言要求已删机制，改为断言 auto-context）+ `index.js` 过期注释 | **放行**（属必要连带，未放宽宿主隔离规则） |

**结构核验（主智能体读码）**：
- `attach.mjs` 全文 31 行，仅 `installIdeAutoContext`；文件头写明「不要复活空挂载路径」→ **RC-W3-05 根治成立**；
- `package.json` peerDependencies 只剩 `dsh-subprocess` + `schemastery`，与生产 import 一致 → **冗余依赖 -1**。

## 待 W3-FIX-4

入库 + 体积精确化 + 分叉登记 + 文档补写。完成后进入最终回归与判决书。

## 阶段自压（防漂移）

| 已确认结论 | 未决问题 | 下一动作 |
|---|---|---|
| ① V3-01/02/03/06/07/14 通过；V3-04/05/13/15 失败；V3-10/11 失败；V3-12 无删除项 | V3-13 的 import 计时在普通 Node 不可测（asar shim），已在 W3-FIX-4 之外单独说明 | 等 FIX-4 回执 |
| ② DEV-W3-01/02/03/04/05/06/07 全部有命令级证据 | 无 | — |
| ③ RC-W3-01..07 已分类；RC-W3-04/05 已根治；RC-W3-01/02/03/06/07 待 FIX-4 | RC-W3-02 的最终叙事待 FIX-4 C 段 | — |
| ④ C1/C1b/C2..C8/NP-1..4 台账已重写；W3-P1 已删；W3-P2/P3 已修；W3-P4 待统一 | 无 | — |
| 门禁基线 83 probes / quality 绿 / build 当次 100618 B（FIX-4 后会变） | 体积变化待 FIX-4 复测 | — |
