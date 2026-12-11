# Wave-3 第一轮回执裁决（主智能体 · 2026-12-10）

## 裁决总表

| 回执 | 子智能体结论 | 主裁决 | 理由（只引用回执中的验收输出） |
|---|---|
| W3-VERIFY | 阻塞 | **部分放行** | V3-01/02/06/07/14 通过；V3-03 改判通过（`./locale/*.json` 是 Node exports 通配键，`existsSync` 字面测试方法错误）；V3-04/05 **失败成立**（archive 缺 probe 且 config.mjs/package.json 未提交）；V3-13 **失败**（pack=100618 B ≠ Wave-2 的 97887 B，且无 import 计时） |
| W3-REV | 失败 | **放行（证据有效）** | 双实例 exit=1 是命令级证据；`lifecycle.mjs:119/165-174` 根因定位成立；client 5 变量未复位成立 |
| W3-DEAD | 通过 | **放行** | 生产闭包未引用=3（均非死代码）；仅测试导出=21；空壳 74+29 行服务 0 工具成立；createEditorPeer 差异 23 行 |
| W3-CONTRACT | 失败 | **放行（证据有效）** | `inject` 语义 10/10 正确；exports 4/4；files 13/13；文档矛盾 2 条成立；workaround 33 命中（3 补丁/24 注释/6 非补丁） |
| W3-REF | 通过 | **部分采纳** | 采纳「工厂 + 闭包」；否决「ctx.effect 包裹=可逆」；workspacePath 有条件保留 |

## 关键裁决（逐条）

### A1. V3-03 `exports['./locale/*.json']`
**改判通过。** Node `exports` 的子路径模式用 `*` 通配，`existsSync('locale/*.json')` 不是合法验证方式。验收命令应改为「展开目标目录并逐文件匹配」。写入 checklist 修正。

### A2. V3-13 体积漂移
**失败。** 当次 `build-plugin` 输出 `100618 bytes`，Wave-2 台账/判决书写 `97887`。差 **2731 B**。这不是「同量级」，是**台账数字过期**。根因：Wave-2 之后工作树仍有未提交改动（`git status` 104 项），而台账把一次性构建数字当稳态。动作：
1. 台账改为「以当次 build 为准」并记录当次值 + 日期；
2. `dsh-size-audit.mjs` 增加精确字节输出（见 W3-FIX-4）。

### A3. V3-13 import 计时 exit 1
**改判不适用（环境限制）。** 失败原因是 `schemastery` shim 指向 `app.asar` 内 `lib/index.mjs`；普通 Node 无 Electron asar 补丁，无法读取 asar 内文件。该 shim 的设计前提是「运行在 Electron Host 内」。验收命令改为：在 Host 进程内由 `probe-config-cold-start`（已在 Electron 语义下模拟）覆盖；普通 Node import 不作为判据。**但**记一条风险：ESM loader 对 asar 路径的支持是 Electron 版本相关行为，需在 `probe-host-peers` 增加断言（见 W3-FIX-4）。

### A4. 空壳工具链（DEV-W3-04）
**裁决：删除。** 理由：
1. `registerIdeTools` 注册 0 工具（W3-DEAD Q3），`attach.mjs` 74 行机制零功能收益；
2. 该链是 `probe-l4-inject-crash` 所测「lazy import + async gap」崩溃类的**唯一来源**——删链即结构性消灭这一类缺陷，而不是继续用探针守着它；
3. §2 未落地前，产品契约只要求「零注册」，不要求「保留挂载路径」。LAYERS 中「lazy tool extension point is pinned by probes」是自证循环。
4. 落地 §2 时按真实工具重建，成本低于长期维护空壳。
**连带**：删除 `agent/tools.js`；`attach.mjs` 只保留 `installIdeAutoContext`；更新 5 个探针；更新 LAYERS/README/能力文档一句。

### A5. `dsh.client.inject` 字段
**裁决：不改代码，补文档。** 官方 `types.d.ts:85` 明示 `inject` = informational package-name dependencies，10/10 项均为真实 client 包名。真正缺口是文档未解释「inject 名来自源码包名，不要求在 pnpm-lock/node_modules 出现」。写入 `dsh-ide-plugin/README.md` 契约段。

### A6. `dsh/client` 分叉
**裁决：登记，不回退。** 理由：`createEditorPeer` 是 IDE 侧 `connection` 的调用契约（`peer/bridge.js:44`），asar 无原生实现；回退 in-tree 分叉只会让 IDE 构建失败而不减少运行期风险。动作：
1. `dsh/client/README.md` 增「已登记分叉」小节（列 `editor-peer.ts` + 5 文件 + `e8fab210`）；
2. `dsh/client/SOURCE.md` 增「本地偏离」段；
3. `probe-contract-tear-gate` 的「in-tree native」断言改为「in-tree **fork** 提供 native 形状；上游 tag 不含此文件」，tear 判据仍以 **asar** 为准（asar 才是运行期真相）。

### A7. lifecycle 模块级状态（DEV-W3-03）
**裁决：根治。** 采纳 W3-REF「工厂 + 闭包」：
- `launch/lifecycle.mjs` → `export function createLifecycle()`，返回 `{ getIdePid, trackIde, isProcessAlive, killIdeTree, installHostExitHooks }`；模块级 4 状态全部进闭包。
- `launch/controller.mjs` 持有 `const lifecycle = createLifecycle()`；`launch.mjs` 与 CLI 改为接收/创建实例。
- 双实例脚本入库为 `dsh-ide-plugin/scripts/probe-lifecycle-double-instance.test.mjs`。

### A8. client 模块级状态（DEV-W3-03 第二处）
**裁决：部分根治。**
- `launchBusy / launchRevision / launchListeners / pendingControllers` → 移入 `installBridge()` 闭包；
- `workspacePath` → **保留模块级单例**（G16 早绑定契约要求，`client.js:1505-1507` 已注明）；新增 `resetWorkspacePath()` 并只在「插件彻底卸载且非 Cordis remount」时调用（当前无此信号，保留为导出函数供测试）；
- `probe-client-lifecycle` 增加断言：unload 后 `launchBusy=false`、`launchListeners.size=0`、`pendingControllers.size=0`。

### A9. `workspacePath` 例外
**允许**，但必须在 LAYERS.md「Unload contract」写明「G16 窗口身份单例是唯一允许跨 dispose 保留的模块状态」，防止未来再长出第二个例外。

### A10. 21 个仅测试引用导出
**裁决：保留。** 它们是 CLI/探针消费的接口（`host-peers` 9 个为安装期诊断），删了要连带删测试，收益为负。写入台账「非死代码」。

## 本轮写操作授权（串行分批，每批后回归）

| 批次 | 范围 | 前置 | 回归命令 |
|---|---|
| W3-FIX-1 | lifecycle 工厂化（4 文件 + 2 探针） | A7；双实例脚本已存在 | `dsh:probe-plugin` + `dsh:quality` |
| W3-FIX-2 | client 闭包化（1 文件 + 1 探针） | A8；client-lifecycle 已覆盖 | 同上 |
| W3-FIX-3 | 删空壳工具链（2 文件 + 5 探针 + 3 文档） | A4；`probe-l4-inject-crash` 已覆盖崩溃类 | 同上 |
| W3-FIX-4 | 入库 + 体积精确化 + 文档/台账（9 文件） | A2/A5/A6 | 同上 + `git archive` 复测 |

## 外部参考采纳记录（ADR 预记）

| 问题 | 参考 | 出处 | 裁决 | 适配论证 |
|---|---|---|
| 插件可变状态放哪 | Cordis 官方 effects + Koishi bind/hmr | `cordiverse/cordis` docs/guide/essentials/effects.md L7/L11（sha `eccf3aa…`）；`koishijs/koishi` plugins/hmr/src/index.ts:40-131（sha `513c6f…`） | **采纳**（工厂+闭包） | 9 槽位移动不增依赖；dispose 后归零；不升 Service（无跨插件消费） |
| ctx.effect 是否等于实例隔离 | 同上 + HMR 教程 | `deepseek-harness` docs/cordis-tutorial/06 L25/L59（sha `286e0fb…`） | **否决**「包裹即隔离」 | effect 只保证 disposer 调用，不清模块顶层变量；双实例实测 exit 1 |

来源类型：**文档缺口 + 外部参考 + 适配论证**（文档未规定状态归属，故派调研）。
