# W3-REF 回执

## 1. 可迁移做法

- **Cordis 官方机制（硬标准①官方文档②可读源码）**：非 Cordis 管理的状态/资源在 `ctx.effect()` 内创建并在返回值中复位；fiber 是“一个已加载插件实例”的句柄。运行版 `0.2.3-alpha.4` 实测 `@deepseek-ai/cordis@4.2.0-alpha.3`：`src/fiber.ts:507-517` 定义 effect，`packages/core/src/fiber.ts`（GitHub `a2b594e…`）同语义；[生命周期教程](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/cordis-tutorial/02-lifecycle-and-effects.md#L5-L9) L5/L9：`Registrations ... are effects ...; resources managed outside those APIs must be wrapped in ctx.effect()`；[Effects 指南](https://github.com/cordiverse/cordis/blob/main/docs/guide/essentials/effects.md#L7-L11) L7/L11（sha `eccf3aa…`）。
- **本项目应采用工厂闭包 / 实例状态，不是模块级单例**：DEV-W3-03 的 `lifecycle.mjs`/`client.js` 顶层 `let/const` 是模块作用域，HMR 重跑 `apply` 时旧 disposer 只清订阅、不清全局；[HMR 教程](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/cordis-tutorial/06-composition-and-hmr.md#L25-L59) L25/L59（sha `286e0fb…`）明确 HMR = unload+load、`apply` 再跑，因此状态必须随 fiber/闭包消亡。
- **Koishi 同生态落地（硬标准③）**：`koishijs/koishi`（6.4k stars）`plugins/common/bind/src/index.ts:16,24,32` 把 `tokens` 放在 `apply(ctx, config)` 内，定时器用 `ctx.setTimeout`；`plugins/hmr/src/index.ts:40,75-80,91,130-131` 把 watcher/externals 放进 Service 实例并用 `ctx.on('dispose', ...)` 关闭。源码：[bind](https://github.com/koishijs/koishi/blob/master/plugins/common/bind/src/index.ts#L16-L32) sha `6f42ae…`，[hmr](https://github.com/koishijs/koishi/blob/master/plugins/hmr/src/index.ts#L40-L131) sha `513c6f…`。
- **Service 不是本轮默认解**：官方 [Services 教程](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/cordis-tutorial/03-services.md#L39-L76) L39/L76（sha `ebfc400…`）说明 Service 适用于跨插件共享能力（注册本身是 effect，provider 卸载会移除），而 `idePid/launchBusy` 只服务本插件，升为 Service 会引入全局命名与 inject 成本。`cordiverse/cordis` 10.2k stars 提供 upstream 源头 [effects.md](https://github.com/cordiverse/cordis/blob/main/docs/guide/essentials/effects.md)（sha `eccf3aa…`）。
- **状态归属结论**：`createLifecycle()` 由 controller 持有（RC-W3-04 已有动作）符合实例隔离；`installBridge()` 闭包持有 `launchBusy/launchRevision/launchListeners/pendingControllers`；`workspacePath` 若必须供 G16 在 Cordis apply 前读写，应保留为模块级但有界单例，并提供显式 reset，不能当作“ctx.effect 已隔离”。

## 2. 不适用理由

- Koishi `bind` 的 token 是会话级短缓存，且用 `ctx.setTimeout` 托管删除；本项目的 `idePid` 与 host exit hook 是进程级资源，重复卸载/双实例下监听必须幂等且完全复位（`lifecycle.mjs:21-26,118-175`）。
- Koishi HMR 的 `Watcher` 通过 `ctx.provide('watcher', this)` 暴露服务；本项目 `dsh-ide-plugin` 未被其他插件消费，改 Service 只会扩大 surface。DSH 官方 Service 指南要求 flat namespace、命名去重（[service.md](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/framework/service.md#L34-L63) sha `1bcfe2e…`）。
- Client 侧 `catalog/client.js` 位于浏览器 ModuleLoader 脚本域，不在 Cordis Host `ctx.effect` 生命周期内；`installBridge()` 里的 `lastAttachError/queuedAttach/queuedAttachTimer`（`client.js:1227-1358`）可闭包隔离，但 `workspacePath`（`:917`）的早绑定需求使纯 ctx 方案不可直接照搬。
- 官方 `ctx.effect` 只保证 disposer 被调用；不保证模块顶层变量清零。DEV-W3-03 原文“双实例/HMR 下互相覆盖，unload 后残留”与 RC-W3-04 原文“ctx.effect 只保证单实例 dispose 调用，不保证模块状态归零”直接否定“ctx.effect 包裹 = 可逆”的 Wave-2 解读。
- 未引用观点帖；`deepseek-ai/cordis` 已 404，实际官方源为 `deepseek-ai/deepseek-harness` 与 upstream `cordiverse/cordis`。检索依据为 GitHub API SHA + 运行版 inspect，仓库 `master` 文档可能与 `0.2.3-alpha.4` 安装包文字细节不同，已用运行版源码交叉验证核心语义。

## 3. 对本项目的适配论证

- **体积**：DEV-W3-03 的 9 个顶层可变槽位改为工厂字段/闭包变量，不新增依赖；`installBridge()` 局部状态已有，改动是移动作用域，预计打包体积近零增长（仅新增 `createLifecycle()`/`reset()` 少量代码）。若改 Service 会新增声明、`inject`、类型/文档，体积收益为负。
- **启动耗时**：官方 effect 在 load 阶段同步 `setup`（[effects.md](https://github.com/cordiverse/cordis/blob/main/docs/guide/essentials/effects.md#L11) L11；运行版 `src/fiber.ts:517-530`），闭包创建仅是一次性赋值；`launchBusy` 从模块读取改为 controller 读取，无额外 I/O。G16 的 `workspacePath` 早绑定若保留，则不增加启动等待。
- **dispose 行为**：当前 `installHostExitHooks` 的 `removeProcessHooks()` 虽复位 `hooksInstalled/lastExitHandler`（`lifecycle.mjs:165-175`），但 `idePid` 与 disposer 队列仍模块共享；实例隔离后每个 `apply` 只清自己的 handler/listener/PID，fiber unload 与 HMR 后状态归零，消除 DEV-W3-03 的残留，匹配 RC-W3-04 的根因分类 RC-LIFECYCLE。
- **工具 execute 语义**：RC-W3-05 的 `agent/tools.js` 注册 0 工具但 `attach.mjs` 仍 inject+presence 切换。状态隔离本身不改变 `tools/execute` 语义；但把 `idePid/launchBusy` 从模块级改为实例字段后，工具 execute 看到的 IDE 窗口/忙状态随插件实例一致，不会读到另一个 HMR 实例的残留 PID 或 busy 标志。不要把状态修复与 RC-W3-05 的空壳删除混为一谈。
- **裁决建议（部分采纳）**：采纳 RC-W3-04 的“lifecycle 工厂 + client 闭包复位”；否决“仅用 ctx.effect 包裹即可逆”的 Wave-2 论断；对 `workspacePath` 采用有条件保留（早绑定契约所需）+ 显式 reset，不提升为 Service。
