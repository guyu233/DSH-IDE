# W2-REV 回执（主智能体例外执行）

| 字段 | 内容 |
|---|---|
| 任务 ID | W2-REV |
| 产出物 | 本文件；证据来自 `W2-VERIFY-probe-plugin.log` |
| 结论 | **通过** |

## 验收

| ID | 命令/来源 | exit | 判据 |
|---|---|---|---|
| V-08 | `probe-plugin-lifecycle` | 0 | apply 9 routes；**unload left no residue**；re-apply idempotent |
| V-08 | `probe-client-lifecycle` | 0 | unload leaves **eager workspace face only**（G16 设计残留，非泄漏） |
| V-09 | `probe-lifecycle-regressions` | 0 | flap keeps launch；launch serialized；auto-context event-driven；inbox clamp |

## 静态扫描摘要（生产路径 · 非 scripts）

| 位置 | 模式 | 裁决 |
|---|---|---|
| `catalog/client.js` | setTimeout abort / queueAttach setInterval | 有探针钉；unload 无残留 → **非裸泄漏** |
| `agent/inbox.mjs` | 多处 setTimeout | NP-4 + `probe-inbox` / regressions → **保留且可逆** |
| `launch/controller.mjs` | setInterval 存活轮询 | C7；teardown 停表 + lifecycle 绿 |
| `launch/lifecycle.mjs` / `launch.mjs` | setTimeout | 退出钩子路径；lifecycle 绿 |
| `scripts/**` | setTimeout | **测试夹具**，不计产品裸注册 |

**裸注册候选（产品未证明泄漏）= 0**（探针证明 dispose 干净；静态命中均为有主计时器）。

## 建议

- ① V-08/V-09 → **通过**；关闭 **DEV-REV-01**
- 可逆性账本：目标裸注册=0；当次 **探针证明干净=是**

## 需主裁决

- 无。不进入包裹写操作。
