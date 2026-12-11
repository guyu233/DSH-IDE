# ④ 补丁台账 · Wave-3（终态）

## 4.1 配置层（`cordis.patch.yml`）

| ID | 位置 | 治什么病 | 关联 | dsh 原生修复？ | 撕下条件 | 回归兜底 | 处置 |
|---|---|
| CFG-1 | `insert: [{ id: dsh-ide, name: dsh-ide, config: {} }]` | 合法挂载 | `e1490fd6` | N/A | 插件退役 | `probe-config-schema` / `probe-plugin-coexistence` | **保留** |

**配置层扫描结论**：无 `remove`/`disable`/重复 id；profile 侧 `dsh-ide` 行 `disabled:false` 且带 `appDir: D:\DSH-IDE`（checkout 安装态，非废弃行）。**配置层欠债 = 0。**

## 4.2 代码层（插件内 workaround / polyfill / 分叉）

| ID | 位置 | 治什么病 | 关联 | Host 原生？ | 撕下条件 | 回归兜底 | 处置 |
|---|---|
| C1 | `peer/install-editor-peer-contract.mjs` installed 分支 | asar 无 `createEditorPeer` | `e8fab210`/`33d087dc`；asar 实测 0 次 | 上游只有 `createPeer`（asar `createEditorPeer=0`） | 不需要（官方 `createPeer` + `authentication.register`） | `probe-editor-session` / `probe-plugin-lifecycle` | **已撕（Wave-3 FIX-6：无 Host mutation，polyfill 删除）** |
| C1b | `dsh/client/connection/{src,lib}/editor-peer.ts` + rpc/rpc-host/index/client 5 文件 | IDE 侧调用 `connection.createEditorPeer` | 本仓 `e8fab210`；上游 tag 无 | **本仓分叉（已登记）** | 上游发布 `editor-peer` 且重新 sync | `probe-contract-tear-gate`（已改 FORK message） | **已删（Wave-3 FIX-8）**：in-tree `editor-peer` 分叉移除，恢复 upstream alpha.4 |
| C2 | 同 C1 native 分支 auth/fetch wrap | 外来 provider 提 raw editor Peer | 同 C1 | 不可达（asar 无 native） | 不需要（官方 effect registration） | `probe-editor-session` / `probe-plugin-lifecycle` | **已撕（Wave-3 FIX-6：无 Host mutation，polyfill 删除）** |
| C3 | `launch/launch.mjs` 5× `--disable-extension` | 冷启不加载测试扩展 | `33d087dc` | 未证 | 产物不带 5 扩展且去 flag 后探针绿 | `probe-launch-reuse` / `probe-scrub-env` | **保留** |
| C4 | `config.mjs` `autoLaunch` | 旧双决策 → target=ide | `33d087dc` | N/A | major≥0.3 且无 profile 依赖 | `probe-startup-window` | **已删（Wave-3）** |
| C5 | `catalog/client.js` 单文件 1633 行 | ModuleLoader 单文件工厂 | `e8fab210`/`5951396d`/`33d087dc` | 未修复（官方 `DshClientModuleManifest` 已支持 `deps`/`chunk`/`provides`；见 W3-REF 补注） | ModuleLoader 多文件契约落地 | `probe-client-runtime` / `probe-client-lib-manifest` | **保留**；内部函数可按域拆（不违反单文件） |
| C6 | `launch/host-peers.mjs` + `launch/borrow/fs.mjs` `linkOrCopy` | ESM 读 asar + EXDEV 跨卷 | `33d087dc` | 否 | Host 官方 peer 解析覆盖 asar+跨卷 | `probe-borrow-cross-volume` / `probe-host-peers` | **保留**（双位点） |
| C7 | `launch/controller.mjs` 2s 存活轮询 | Windows 无子进程句柄 | `e8fab210` | 否 | 可靠 exit API | `probe-plugin-lifecycle` | **保留**；`teardown` 已停表 |
| C8 | `shared/host-package.mjs` | Host 先 import config 再 apply | 无 commit（文件头） | 否 | Host 导入序保证 peer 解析 | `probe-config-cold-start` | **保留 + 已入库** |
| NP-1 | `launch/spawn-windows.mjs` | 嵌套 Electron 无 code.lock；禁 WMI | `33d087dc` | 否 | 嵌套 spawn 契约修好 | `probe-launch-reuse` / `probe-launch-hygiene` | **保留** |
| NP-2 | `launch/lifecycle.mjs` | taskkill 树杀 + 退出钩子 | `33d087dc` | 否 | 平台可靠进程树回收 | `probe-plugin-lifecycle` / `probe-host-exit-hooks` | **保留**；已工厂化 |
| NP-3 | `launch/scrub-env.mjs` | 剥 ELECTRON/VSCODE_* | `33d087dc` | 否 | Host env 隔离 | `probe-scrub-env` | **保留** |
| NP-4 | `agent/inbox.mjs` presence/ask 分离 | 长轮询致工具扩展反复挂载 | `33d087dc` | 否 | inbox 不再抖动 | `probe-inbox` | **保留** |

## 4.3 本轮处置（Wave-3 写操作）

| ID | 位置 | 原意图 | 处置 | 回归证据 |
|---|---|---|
| W3-P1 | `agent/tools.js` + `agent/attach.mjs` inject/懒加载/presence 链 | 预留 §2 工具挂载点 | **已删**（tools.js 110 行 + attach 66 行 → 31 行） | `probe-ide-tools-contract` / `probe-agent-boundary` / `probe-layers-wire` / `probe-host-peers` / `probe-host-isolation` / `probe-l4-inject-crash` 全 exit 0 |
| W3-P2 | `launch/lifecycle.mjs` 模块级 4 状态 | 单例便利 | **已工厂化** `createLifecycle()` | `probe-lifecycle-double-instance` exit 0 |
| W3-P3 | `catalog/client.js` `launchBusy/launchRevision/launchListeners/pendingControllers` | 模块级共享 | **已复位** `resetBridgeState()` | `probe-client-lifecycle` remount 断言 exit 0 |
| W3-P4 | `peer/install-editor-peer-contract.mjs` vs in-tree `createEditorPeer` | 双路径 | **已撕（Wave-3 FIX-6/8）**：改用官方 `createPeer` + `authentication.register`；in-tree 分叉已删 | `probe-editor-session` / `probe-plugin-lifecycle` exit 0 |
| W3-P5 | `package.json` peer `@deepseek-ai/dsh-tools` | 空壳工具链依赖 | **已删**（生产 PRODCOUNT 0） | `probe-host-peers` exit 0；packed 58→57 files |

## 4.4 本轮新增入账（W3-CONTRACT V3-16 的 3 条补丁）

| ID | 位置 | 治什么 | 处置 |
|---|---|
| W3-C1 | `launch/controller.mjs:41` `migrateLegacyAutoLaunch` | 旧 profile `autoLaunch:true` 迁移到 `target:ide` | **已删（W3-FIX-5）**；`1.0.0-dev.1` 无实际用户依赖，profile 仅默认值 `false` | `probe-startup-window` |
| W3-C2 | `launch/startup-window.mjs:173` `input.autoLaunch === true` 分支 | 同上（resolve 侧兜底） | **已删（W3-FIX-5）**；启动策略仅由 `startup-window.json` 决定 | `probe-startup-window` |
| W3-C3 | `peer/session.mjs:97` `admitsLaunch` owner/editor 双主体 | L1 catalog cookie 与 IDE credential 共用 launch | 保留（C2 同源） |

其余 24 条为注释、6 条为非补丁（`rg` 命中词本身），已在 `_raw/W3-CONTRACT.md` 备查。

## 4.5 stock 层

| ID | 位置 | 状态 |
|---|---|---|
| ST-R1 | `viewPaneContainer` forceOrientation/hidePaneHeaders | 已删（2026-12-10），磁盘无符号 |
| ST-* | HOOK/ROOM/PEEL | 活；见 stock 清单 |

## 4.6 已撕摘要（勿重做）

Door body 预算 / hello 外泄行配置 / `ide.openFile` 缺 endLine / TEMP compose / create 降级车道 / `launch/borrow/index.mjs` barrel — 对应 `probe-*` 钉住。

## 4.7 补丁处置汇总

| 层 | 总数 | 保留 | 已撕/已删 | 可撕待条件 |
|---|---:|---:|---:|---:|
| 配置层 | 1 | 1 | 0 | 0 |
| 代码层（C1–C8 + NP-1..4） | 13 | 13 | 0 | 0 |
| 代码层（W3 新增处置） | 5 | 2（P4/P5 保留裁决） | 2（P1/P2+P3 已改） | 0 |
| 分叉（C1b） | 1 | 0（FIX-8 已删除） | 0 | 0 |
| **合计** | **20** | **17** | **3** | **0** |
