# 任务书 W4-INSPECT-B — 全项目巡检：全局副作用 + 依赖交互 + 性能

## 任务
按巡检探测清单，对**全插件**实测三类：全局副作用、依赖交互、性能。不许只读代码推断。

## 归属表
- ⑥ 登记册 → 只提交拟登记行

## 输入（只读）
`dsh-ide-plugin/**`。重点：
- `index.js`（apply 内的全局写）、`shared/host-safe.mjs`、`shared/trace.mjs`、`shared/host-package.mjs`、`launch/host-peers.mjs`、`launch/scrub-env.mjs`、`launch/borrow/*`
- `peer/endpoint.mjs`（写 `~/.dsh/dsh-ide-endpoint.json` / credential）
- `package.json`（`peerDependencies` / `engines` / `dsh.client.inject`）

## 必须实测的项
### 1. 全局副作用
- `apply()` 前后对比：`process.env` 键集合差异（是否有 key 泄漏 / 未还原）；`process` 事件监听器数（`exit`/`SIGINT`/`SIGTERM`/`uncaughtException`）；`globalThis` 键集合差异。
- `scrub-env.mjs` 是否只作用于**子进程 env**而不是 `process.env`（实测：调用后 `process.env` 无变化）。
- `trace.mjs` 的 sink 路径是否随 `DSH_HOME` 走（隔离写，不碰真实 `~/.dsh`）。
- 运行结束后 `~/.dsh/dsh-ide-endpoint.json` 是否被正确清除（dispose 路径）。

### 2. 依赖交互
- 版本矩阵：`dsh-ide-plugin/node_modules/@deepseek-ai/*` 三个 peer 的实际版本 vs `package.json` 声明 vs 运行 Host `0.2.3-alpha.4`。
- **重复依赖实例**：`@deepseek-ai/schemastery` 是否存在 ≥2 个物理副本（插件 `node_modules` 与 Desktop `app.asar` 内），若存在 → `instanceof`/原型身份风险。
- `dsh.client.inject` 的 10 个包名是否在 profile 里真实存在（或本就是 informational）。
- `autoInstallPeers: false` + `nodeLinker: hoisted` 组合下 peer 的解析路径。

### 3. 性能
- **冷启动**：`node -e "import('./dsh-ide-plugin/index.js')"` 计时（隔离 `DSH_HOME`，至少 3 次取中位）。
- **apply 路径**：合成 ctx 下 `apply()` 的耗时与内存增量（`process.memoryUsage()`）。
- **产物体积**：`dist/*.tgz` 精确字节 + `tar -tzf` 前 10 大文件（按 uncompressed size）。
- **热路径**：`inbox.take` / `inbox.ask` 的单次开销（1 万次循环计时）。
- **内存趋势**：连续 1000 次 ask+complete 后 `heapUsed` 增量；是否有单调增长。

## 可执行验收命令及期望输出
- 探针写 `docs/workbench/w4/_probe/`，命名 `w4-ib-<case>.mjs`
- 所有计时必须实测（`performance.now()`），不得推算后冒充实测
- 依赖交互必须给出**实际解析到的物理路径**

## 回执格式
`docs/workbench/w4/receipts/W4-INSPECT-B.md`：任务 ID / 产出物 / 命令+输出 / 结论 / 拟登记（全字段）/ 需裁决。

## 禁止项
- 不改 `dsh-ide-plugin/**`、`dsh/**`、`src/**`
- 不 commit、不启动 Desktop、不跑 Computer Use
- 不写真实 `~/.dsh`（一律隔离 `DSH_HOME`）
