# ④ 补丁台账

来源种子：[`docs/DSH-IDE-重构台账.md`](../DSH-IDE-重构台账.md) §1 · [`docs/DSH-IDE-stock补丁清单.md`](../DSH-IDE-stock补丁清单.md)  
Wave-1 溯源任务须复核「撕下条件 / Host 原生修复 / 回归探针名」，不得盲信种子。

## 4.1 配置层（`cordis.patch.yml`）

| ID | 位置 | 治什么病 | 关联 issue/commit | dsh 原生修复？ | 撕下条件 | 回归兜底 | 处置裁决 |
|---|---|---|---|---|---|---|---|
| CFG-1 | `insert: [{ id: dsh-ide }]` | 合法挂载插件行 | `e1490fd6` | N/A（产品挂载） | **永不撕**（除非插件退役） | `probe-config-schema` / `probe-plugin-coexistence` | **裁决保留**（W1-PATCH 放行：无 remove/disable/重复 id） |

## 4.2 代码层（插件内 workaround / polyfill）

| ID | 位置 | 治什么病 | 关联 | Host 原生？ | 撕下条件 | 回归兜底 | 处置裁决 |
|---|---|---|---|---|---|---|---|
| C1 | `peer/install-editor-peer-contract.mjs` | 装 `createEditorPeer` | `e8fab210`/`33d087dc` | **否**（asar `createEditorPeer=0`，tear-gate GAP OPEN） | asar 有工厂+admit 且 tear-gate GAP CLOSED | `probe-contract-*` | **裁决保留** · 禁写「已原生」 |
| C2 | 同上 native auth/fetch wrap | 外来 provider 提权 | 同 C1 | native 分支当前不可达 | 原生契约 + 无 raw-editor 外来风险 | `probe-shared-fetch-editor` | **裁决保留**（勿与 C1 误同撕） |
| C3 | `launch/launch.mjs` 5× `--disable-extension` | 冷启不加载测试扩展 | `33d087dc` | 未证 | 产物无 5 测试扩展且去 flag 后探针绿 | `probe-launch-reuse` / `probe-scrub-env` | **裁决保留** |
| C4 | `config.mjs` `autoLaunch` | 旧双决策 → `target: ide` | `33d087dc` | N/A | major≥0.3 且无 profile 依赖 | `probe-startup-window` | **裁决 legacy**（ver 仍 0.2.3-alpha.5） |
| C5 | `catalog/client.js` 内联 sessionDirectory | ModuleLoader 单文件契约 | `e8fab210` 等 | 未修复 | ModuleLoader 多文件/官方契约变 | `probe-client-runtime` | **裁决保留** |
| C6 | `host-peers.mjs` + `borrow/fs.mjs` EXDEV | ESM asar + 跨卷 copy | `33d087dc` | 否 | Host 官方 peer 覆盖 asar+跨卷 | `probe-borrow-cross-volume` 等 | **裁决保留** · 位点记双文件 |
| C7 | `launch/controller.mjs` 2s 存活轮询 | Win 无子进程句柄 | `e8fab210` | 否 | 可靠 exit/handle API；teardown 已停表 | `probe-plugin-lifecycle` | **裁决保留** |
| C8 | `shared/host-package.mjs` | Host 先导入 config 再 apply | **已 staged**（DEV-C8-01；commit 待用户） | 否 | Host 导入序保证 peer 已解析 | `probe-config-cold-start`（W2 绿） | **裁决保留** · 非可撕 |
| NP-1 | `launch/spawn-windows.mjs` | 嵌套 Electron 无 code.lock；禁 WMI | `33d087dc` | 否 | 嵌套 spawn 契约修好 | `probe-launch-reuse` / `probe-launch-hygiene` | **裁决保留** |
| NP-2 | `launch/lifecycle.mjs` | taskkill 树杀 + 退出钩子 | `33d087dc` | 否 | 平台可靠进程树回收 | `probe-plugin-lifecycle` / `probe-host-exit-hooks` | **裁决保留** |
| NP-3 | `launch/scrub-env.mjs` | 剥 ELECTRON/VSCODE_*；stamp parent pid | `33d087dc` | 否 | Host 保证启动 env 隔离 | `probe-scrub-env` | **裁决保留** |
| NP-4 | `agent/inbox.mjs` presence/ask 分离 | 长轮询导致工具扩展反复挂载 | `33d087dc` | 否 | inbox/tool 挂载不再抖动 | `probe-inbox` | **裁决保留** |

## 4.3 stock 层（非 cordis；对照）

| ID | 位置 | 治什么 | 状态种子 | 撕下/收口条件 | 回归 | 处置裁决 |
|---|---|---|---|---|---|---|
| ST-R1 | `viewPaneContainer` forceOrientation/hidePaneHeaders | 历史双 pane | **已删 2026-12-10** | 已撕 | `viewPaneContainer.test.ts` default | **关闭**（W1-DOC：磁盘无符号） |
| ST-* | 见 stock 清单 HOOK/ROOM/PEEL | DI/入口/CSS | 活 | 房间 API 或产品退役 | 各 HOOK 注释 + 单测 | Wave-1 文档核对登记漂移 |

## 4.4 已撕摘要（勿重做）

Door body 预算 / hello 外泄行配置 / `ide.openFile` 缺 endLine / TEMP compose / create 降级车道 / `launch/borrow/index.mjs` barrel — 由对应 `probe-*` 钉住。
