# W1-PATCH 回执 · 补丁溯源

| 字段 | 内容 |
|---|---|
| 日期 | 2026-12-10 |
| 范围 | CFG-1, C1–C8, NP-1..NP-4 |
| 禁止遵守 | 未撕补丁；未改代码；未臆造 commit；「可能」未写成已原生修复 |
| 对照 | `docs/workbench/04-patch-ledger.md` · `docs/DSH-IDE-重构台账.md` §1 |

## 验收命令结果

### `cordis.patch.yml`（CFG-1）

```
- insert:
    - id: dsh-ide
      name: 'dsh-ide'
      config: {}
```

无 `remove` / `disable` / 重复 `id`。

### tear-gate（exit 0）

```
OK contract tear-gate: GAP OPEN asar=C:\Users\xiaow\AppData\Local\Programs\DeepSeek Harness\resources\app.asar createEditorPeer=0 → polyfill required
tear-gate exit: 0
```

语义：Desktop asar **缺** `createEditorPeer` → 断言 **GAP OPEN** → 安装态 polyfill **必须保留**（非应撕）。

### 文件存在性

| 路径 | Test-Path |
|---|---|
| `dsh-ide-plugin/peer/install-editor-peer-contract.mjs` | True |
| `dsh-ide-plugin/launch/launch.mjs` | True |
| `dsh-ide-plugin/config.mjs` | True |
| `dsh-ide-plugin/catalog/client.js` | True |
| `dsh-ide-plugin/launch/host-peers.mjs` | True |
| `dsh-ide-plugin/launch/controller.mjs` | True |
| `dsh-ide-plugin/shared/host-package.mjs` | True（**git untracked**） |
| `dsh-ide-plugin/launch/spawn-windows.mjs` | True |
| `dsh-ide-plugin/launch/lifecycle.mjs` | True |
| `dsh-ide-plugin/launch/scrub-env.mjs` | True |
| `dsh-ide-plugin/agent/inbox.mjs` | True |

---

## 配置层

### CFG-1 · `cordis.patch.yml` `insert: [{ id: dsh-ide }]`

| 项 | 内容 |
|---|---|
| 原意图 | 唯一合法 Cordis 挂载行，使 Host 加载 `dsh-ide` 插件 |
| 关联 | `e1490fd6`（feat 固定 in-tree compose 单轨；文件出现于该历史） |
| Host 原生？ | N/A（产品挂载，非 workaround） |
| 是否仍必要 | **是** |
| 撕下条件 | `false` 永久，除非插件退役（布尔：插件 id 从产品目录移除） |
| 回归探针 | `probe-config-schema` / `probe-plugin-coexistence` |
| 建议处置 | **保留** |

---

## 代码层

### C1 · `peer/install-editor-peer-contract.mjs` · 装 `createEditorPeer`

| 项 | 内容 |
|---|---|
| 原意图 | Desktop `connection` 无 Scheme D `createEditorPeer` 时，在 live 实例安装同等契约（editor principal + DshEditor admit）；见文件头 L3–19 |
| 关联 | `e8fab210`（EditorPeer 取代 Door）；`33d087dc`（harden）；tear-gate 探针钉住 |
| Host 原生？ | **否**。in-tree `dsh/client/connection/lib` 已有原生；**本机 asar `createEditorPeer=0`**（tear-gate GAP OPEN） |
| 是否仍必要 | **是** |
| 撕下条件 | `(asar 含 createEditorPeer>0) ∧ (asar 含 admitsExactFetchPrincipal>0) ∧ tear-gate 进入 GAP CLOSED 分支变红（要求删 `__dshIdeInstalled` / stale-lib 路径）` |
| 回归探针 | `probe-contract-tear-gate`（及 `probe-contract-*` / `probe-plugin-lifecycle`） |
| 建议处置 | **保留** |

### C2 · 同文件 · native 分支 auth/fetch wrap

| 项 | 内容 |
|---|---|
| 原意图 | 原生契约下外来 auth provider 可能交回 raw editor Peer；`authentication.register` 抬升 + `createSharedFetchHandler` wrap；**仅 native 分支安装**（installed 模式自带 `presentAsOwnerSurface`，装 wrap 只会扩大 unload 面） |
| 关联 | 同 C1（`e8fab210` / `33d087dc`） |
| Host 原生？ | 原生契约尚无（asar GAP OPEN）→ **native 分支当前不可达**；非「Host 已等价修复」 |
| 是否仍必要 | **是**（C1 GAP 关闭后仍可能需 elevation；不可与 C1 polyfill 一并误删） |
| 撕下条件 | `原生 createEditorPeer 已装 ∧ Host 契约保证外来 provider 永不交 raw editor Peer（或 exact-route admit 不依赖 owner 伪装）` — 今日无证据 |
| 回归探针 | `probe-shared-fetch-editor` |
| 建议处置 | **保留** |

### C3 · `launch/launch.mjs` · 5× `--disable-extension`

| 项 | 内容 |
|---|---|
| 原意图 | 冷启不加载测试/未构建扩展；注释：scanner 已过滤 VSCODE_DEV，CLI disable 仍帮复用旧 `out/` |
| 关联 | 五条 flag：`33d087dc` blame；周边 argv：`e8fab210` |
| Host 原生？ | 未声明；packaged/旧 out 仍可能带测试扩展 |
| 是否仍必要 | **是** |
| 撕下条件 | `上游/打包产物不再携带这 5 个扩展 id ∧ 冷启探针在去掉 CLI flag 后仍绿` |
| 回归探针 | `probe-launch-reuse` / `probe-scrub-env` |
| 建议处置 | **保留** |

### C4 · `config.mjs` · `autoLaunch`

| 项 | 内容 |
|---|---|
| 原意图 | 旧双决策字段；`true` 一次性迁移到 startup `target: ide`；schema 标注 Legacy |
| 关联 | `33d087dc`；描述行本地未提交改写（blame `Not Committed Yet`） |
| Host 原生？ | N/A（插件配置遗留） |
| 是否仍必要 | **过渡必要**（兼容旧 profile）；产品决策已迁 Settings |
| 撕下条件 | `插件 major ≥ 0.3 ∧ 无遗留 profile 依赖 autoLaunch（probe-startup-window / probe-hello-startup 仍绿）` |
| 回归探针 | `probe-startup-window`（辅：`probe-config-exec` / `probe-hello-startup`） |
| 建议处置 | **legacy**（非今日可删；现行 `package.json` version=`0.2.3-alpha.5`） |

### C5 · `catalog/client.js` · 内联 `sessionDirectory`

| 项 | 内容 |
|---|---|
| 原意图 | ModuleLoader 单文件工厂契约下，在 `client.js` 内联读 session `workingDirectory`（L148–152；`window.__ModuleLoader__.load` @ L1252），避免拆模块 |
| 关联 | `e8fab210` / `5951396d` / `33d087dc` |
| Host 原生？ | ModuleLoader 多文件官方契约 **未**见修复声明 |
| 是否仍必要 | **是** |
| 撕下条件 | `ModuleLoader 允许多文件工厂（或官方允许 catalog 拆包）∧ 会话目录可读 API 外置仍满足单入口` |
| 回归探针 | `probe-client-runtime` |
| 建议处置 | **保留** |

### C6 · `launch/host-peers.mjs`（+ borrow EXDEV 同伴）

| 项 | 内容 |
|---|---|
| 原意图 | Host peer 接到 plugin `node_modules`：真实目录 symlink→junction→copy；asar 不可 junction → ESM re-export shim（L167–216）；跨盘相对 path 用 `file://`（L219–239）。EXDEV hardlink→copy 实现在 `launch/borrow/fs.mjs` `linkOrCopy`（台账位置写 host-peers，机制跨 borrow） |
| 关联 | `33d087dc`（host-peers 引入） |
| Host 原生？ | **否**（无「Host 官方 peer 解析覆盖」证据） |
| 是否仍必要 | **是** |
| 撕下条件 | `Host 官方 peer 解析覆盖 asar+跨卷 ∧ ensureHostPeers/borrow 可删且 probe-borrow-cross-volume 与冷启仍绿` |
| 回归探针 | `probe-borrow-cross-volume`（辅冷启/peer 相关） |
| 建议处置 | **保留** |

### C7 · `launch/controller.mjs` · 2s 存活轮询

| 项 | 内容 |
|---|---|
| 原意图 | `IDE_EXIT_POLL_MS = 2000`：`process.kill(pid,0)` 轮询 IDE 退出，写入 `last` startup surface；Windows 无可靠子进程 exit 句柄 |
| 关联 | `e8fab210` |
| Host 原生？ | **否** |
| 是否仍必要 | **是**；`teardown` 已 `stopIdeExitWatch()`（L127） |
| 撕下条件 | `存在可靠 IDE 子进程 exit/handle API（或 Host 回调）∧ 去掉 setInterval 后 last-surface 仍正确` |
| 回归探针 | `probe-plugin-lifecycle` |
| 建议处置 | **保留** |

### C8 · `shared/host-package.mjs` · Host 包回退导入

| 项 | 内容 |
|---|---|
| 原意图 | Host 先 import `config.mjs` 再 `apply`/ensureHostPeers；冷 profile 无 plugin-local `node_modules` → bare `@deepseek-ai/schemastery` 失败；与 `dsh-update-checker` 同类 Desktop fallback（文件头 L1–10） |
| 关联 | **无 git commit**：`git status` → **Untracked**；`git log -- <path>` 空。被 `config.mjs` 引用；`probe-config-cold-start` 复制该文件 |
| Host 原生？ | **否**（导入序问题未由 Host 保证 peer 已解析） |
| 是否仍必要 | **是**（机制）；文件在磁盘且探针依赖 |
| 撕下条件 | `Host 保证 config 导入前 peer 已解析（或 schemastery 随插件打包可裸解析）∧ probe-config-cold-start 在删 fallback 后仍绿` |
| 回归探针 | `probe-config-cold-start` |
| 建议处置 | **保留** · **需裁决：未入 git 的机制文件**（见下） |

### NP-1 · `launch/spawn-windows.mjs`

| 项 | 内容 |
|---|---|
| 原意图 | Host 内 `child_process.spawn` 嵌套 Electron → 无 `code.lock`；改 PowerShell `Start-Process`；禁 WMI/`Win32_Process.Create`（不继承 Process 作用域 env） |
| 关联 | 文件落盘于 `33d087dc`（台账种子 commit）；意图注释在文件头 |
| Host 原生？ | **否** |
| 是否仍必要 | **是**（win32） |
| 撕下条件 | `Host/Electron 嵌套 spawn 能写出 code.lock 且 env 完整继承 ∧ 去掉 Start-Process 路径后 probe-launch-* 绿` |
| 回归探针 | `probe-launch-reuse` / `probe-launch-hygiene` |
| 建议处置 | **保留** |

### NP-2 · `launch/lifecycle.mjs`

| 项 | 内容 |
|---|---|
| 原意图 | 根治 detached IDE 不回收；`taskkill /T /F` 树杀 + exit/SIGINT/SIGTERM 钩子；IDE 侧另看 `DSH_PARENT_PID` |
| 关联 | 生命周期骨架 `e8fab210`；台账链 `33d087dc`（harden 轮） |
| Host 原生？ | **否** |
| 是否仍必要 | **是** |
| 撕下条件 | `平台可靠进程树回收（Host 官方 API）∧ 去掉 taskkill/钩子后无孤儿 IDE / 锁残留` |
| 回归探针 | `probe-plugin-lifecycle` / `probe-host-exit-hooks` |
| 建议处置 | **保留** |

### NP-3 · `launch/scrub-env.mjs`

| 项 | 内容 |
|---|---|
| 原意图 | 剥 `ELECTRON_*` / 全部 `VSCODE_*` / crashpad；再 stamp `DSH_PARENT_PID`（+ checkout `VSCODE_DEV`）；依赖 Host `scrubbedParentEnv` |
| 关联 | `e8fab210` / `33d087dc` |
| Host 原生？ | **否**（注释：官方 open-in-app 仍漏 `ELECTRON_RUN_AS_NODE`） |
| 是否仍必要 | **是** |
| 撕下条件 | `启动环境隔离由 Host 保证（子进程无父 Electron/VSCODE 身份泄漏）∧ probe-scrub-env 在删插件侧 drop 后仍绿` |
| 回归探针 | `probe-scrub-env` |
| 建议处置 | **保留** |

### NP-4 · `agent/inbox.mjs` · presence / ask 分离

| 项 | 内容 |
|---|---|
| 原意图 | 长轮询 25s 再武装使 poller 计数不稳；`PRESENCE_GRACE_MS=35s` 保 presence；ask 用短 `NO_TAKER_STALE_MS=5s` 快失败，避免工具扩展反复挂载 / 空等 ~20s |
| 关联 | `33d087dc`（「Gate ide.context on inbox presence」）；更早骨架 `e8fab210` / `5951396d` |
| Host 原生？ | **否** |
| 是否仍必要 | **是** |
| 撕下条件 | `上游 inbox/tool 挂载语义不再因 long-poll 间隙抖动 ∧ 去掉双 grace 后 probe-inbox fast-fail 仍绿` |
| 回归探针 | `probe-inbox` |
| 建议处置 | **保留** |

---

## 处置建议表（汇总）

| ID | 建议处置 | 仍必要 | 可判定撕下条件（摘要） | 回归探针 |
|---|---|---|---|---|
| CFG-1 | 保留 | 是 | 仅插件退役 | `probe-config-schema` / `probe-plugin-coexistence` |
| C1 | 保留 | 是 | asar 有 `createEditorPeer`+admit 且 tear-gate GAP CLOSED | `probe-contract-tear-gate` |
| C2 | 保留 | 是 | 原生契约 + 无 raw-editor 外来 provider 风险 | `probe-shared-fetch-editor` |
| C3 | 保留 | 是 | 产物不再带 5 测试扩展 | `probe-launch-reuse` / `probe-scrub-env` |
| C4 | legacy | 过渡 | major≥0.3 且无 profile 依赖 | `probe-startup-window` |
| C5 | 保留 | 是 | ModuleLoader 多文件/官方契约变 | `probe-client-runtime` |
| C6 | 保留 | 是 | Host 官方 peer 覆盖 asar+跨卷 | `probe-borrow-cross-volume` |
| C7 | 保留 | 是 | 可靠子进程句柄/回调 | `probe-plugin-lifecycle` |
| C8 | 保留 | 是 | Host 导入序保证 peer 已解析 | `probe-config-cold-start` |
| NP-1 | 保留 | 是 | 嵌套 Electron spawn 契约修好 | `probe-launch-reuse` / `probe-launch-hygiene` |
| NP-2 | 保留 | 是 | 平台可靠进程树回收 | `probe-plugin-lifecycle` / `probe-host-exit-hooks` |
| NP-3 | 保留 | 是 | Host 保证启动 env 隔离 | `probe-scrub-env` |
| NP-4 | 保留 | 是 | inbox/tool 挂载不再抖动 | `probe-inbox` |

**本轮「可撕待测」「已可删」：无。** 无 Host 原生已修复的可证证据；唯一 legacy 为 C4（major 门槛未到）。

---

## 已撕摘要抽检（1–2 项 · 未复活）

| 项 | 证据 |
|---|---|
| ST-R1 `forceOrientation` / `hidePaneHeaders` | `src/vs/workbench/browser/parts/views/viewPaneContainer.ts`：**无匹配**；`viewPaneContainer.test.ts` 仍有 `default (no private options)` 用例（仅注释提及旧选项名） |
| `launch/borrow/index.mjs` barrel | `Test-Path` → **False**；`probe-boundary-closure.test.mjs` 断言 `existsSync(...index.mjs) === false` |

---

## 需裁决

1. **C8 `shared/host-package.mjs` 未入库（Untracked）**：机制注释与 `probe-config-cold-start` 均依赖它；处置建议仍为「保留」，但需主智能体/工程裁决是否 commit 入树（**非**「可撕」）。
2. **C1 Host 原生**：in-tree connection **可能**已具备原生工厂，但 **Desktop asar 实测 createEditorPeer=0** → 不得写「已原生修复」；撕下以 tear-gate GAP CLOSED 为准。
3. **C6 位置精度**：台账写 `host-peers.mjs` asar/跨盘；EXDEV `linkOrCopy` 实在 `launch/borrow/fs.mjs`。建议台账注明双位点，**非**撕除候选。
4. **无「可撕」候选附证据**：本轮全部 **保留** 或 **legacy(C4)**；凡「可能 Host 修好」均标 **需裁决 / 证据不足**，禁止撕。
