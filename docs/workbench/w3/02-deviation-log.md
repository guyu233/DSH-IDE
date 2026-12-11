# ② 偏差表 · Wave-3（终态）

状态：`开放` | `已链根因` | `已根治待回归` | `关闭` | `误报撤销` | `不适用`

| ID | 偏差摘要 | 复现命令 | 期望 | 实际 | 影响 | 状态 | 关联 |
|---|---|
| DEV-W3-01 | 仓库不完整：6 个运行期模块 + 45 个探针未跟踪 | `git ls-files --others --exclude-standard dsh-ide-plugin` | 运行期全部 tracked | 6 运行期 + 45 探针 `??` | 冷 checkout 不可重建 | **已根治待回归**（工作树/索引 0 未跟踪；HEAD 需 commit） | V3-04/V3-05；RC-W3-01 |
| DEV-W3-02 | tear-gate 自证：断言「in-tree connection 有 createEditorPeer」，但该文件是本仓 `e8fab210` 新增，上游 tag 无 | `gh api .../packages/client/connection/src?ref=dsh-v0.2.3-alpha.4`；`git log --diff-filter=A` | 上游有该文件 | 上游 14 项无 `editor-peer.ts`；本仓新增 | 「Host 原生」叙事失真 | **已根治待回归**（README §已登记分叉 + tear-gate message 改为 FORK） | V3-08；RC-W3-02 |
| DEV-W3-03 | 模块级可变状态跨实例共享：`lifecycle.mjs` 4 状态、`client.js` 5 状态 | 双实例探针 + 静态 | 状态由实例/闭包持有 | 模块顶层持有；双实例 exit 1 | 双实例/HMR 互写、unload 残留 | **已根治待回归**（`createLifecycle()` + `resetBridgeState()`；双实例 exit 0） | V3-10/V3-11；RC-W3-04 |
| DEV-W3-04 | 空壳机制：`tools.js` 注册 0 工具，`attach.mjs` 74 行机制 | `probe-ide-tools-contract`；阅读 attach | 无实现不常驻 | 空壳成立 | 无收益复杂度 + Host-fatal 类风险来源 | **已根治待回归**（删 tools.js + 74 行；6 探针同步） | V3-12；RC-W3-05 |
| DEV-W3-05 | 双实现：插件 installed `createEditorPeer` vs in-tree lib 同名方法 | 归一化 diff | 单一实现 | 差异 23 行（同构、语义差） | 修复需双改 | **已裁决（保留 shim）**：asar 无原生，shim 是运行期唯一路径；in-tree fork 归 IDE 侧；两者职责分离，非重复 | RC-W3-03 |
| DEV-W3-06 | `dsh:size` 的 PowerShell `NativeCommandError` 噪声 | `pnpm run dsh:size` | 无红色噪声 | stderr 包装信息 | 误判风险 | **已根治待回归**（`dsh-size-audit.mjs` 输出精确字节 `(NNNN B)`；README 改为「以当次输出为准」） | V3-13；RC-W3-06 |
| DEV-W3-07 | 文档矛盾：`dsh/client/README.md`「勿手改上游」 vs `e8fab210` 15 文件本地改 | 对比 README 与 `git show` | 无未登记分叉 | 15 文件被本地改/加 | 升级覆盖、语义漂移 | **已根治待回归**（README §已登记分叉 + SOURCE.md Local divergence） | V3-15；RC-W3-07 |
| DEV-W3-08 | 索引树与工作树不一致：FIX-1/2/3 改完未 staged | `git write-tree` → archive | 索引可重建 | 38 未暂存；archive 探针失败 | 索引态不可发布 | **已根治待回归**（`git add -A -- dsh-ide-plugin`；索引 archive 146 files，两探针绿） | V3-05；RC-W3-08 |

| DEV-W3-09 | 插件版本 `0.2.3-alpha.5` 与 DSH 版本同形，且从未进任何 commit | `git log --all -S'0.2.3-alpha.5' -- dsh-ide-plugin/package.json`（空）；`gh api .../tags` 最高 `dsh-v0.2.3-alpha.4` | 插件版本独立、可辨 | 工作树 `0.2.3-alpha.5`，HEAD `0.2.3-alpha.4` | 误以为 DSH 出了 alpha.5 | **已根治**：改 `1.0.0-dev.1` + README Versioning 段 | W3-FIX-5 |
| DEV-W3-10 | C4 `autoLaunch` legacy 字段长期滞留 | `git grep autoLaunch -- dsh-ide-plugin/launch dsh-ide-plugin/config.mjs` | 无 legacy 字段 | 存在迁移分支 + 3 个探针用例 | 配置面多一个无用户字段 | **已根治**：字段/迁移/探针全删；profile 默认值清理 | W3-FIX-5 |
| DEV-W3-11 | V3-13 import 计时在普通 Node 不可测（asar shim） | `node -e "import('./dsh-ide-plugin/index.js')"` | 可测 | `ERR_MODULE_NOT_FOUND` 指向 asar 内 `lib/index.mjs` | 无法给 apply 成本数字 | **已根治**：`host-package` 加 profile 回退 + `probe-import-timing`（23.1 ms） | W3-FIX-7 |
| DEV-W3-12 | EditorPeer polyfill 依赖本仓自造 `createEditorPeer` 分叉，9151 B + 双分支 + 两处 Host mutation | 阅读 `peer/install-editor-peer-contract.mjs`；`gh api` 上游 `rpc.ts` | 用官方 API | installed/native 双分支 + `presentAsOwnerSurface` + auth elevation + fetch wrap | Host 面被改写，卸载需手工 restore | **已根治**：换官方 `createPeer`+`authentication.register`（`peer/editor-session.mjs`），polyfill 删除 | W3-FIX-6 |

## 非偏差（本轮确认）

| 项 | 说明 |
|---|---|
| `dsh:size` exit 0 | stderr 噪声不等于失败；以 exit code + `packed` 行为准 |
| `compose-shell-resize` SKIP | 环境缺 react 解析；slot 契约已由另一探针覆盖 |
| `app.asar` 无 `createEditorPeer` | 与 asar 0.2.3-alpha.4 实际字节一致（31216 B，sha256 `afb7e16a…`）——**C1 保留的真实理由** |
| `./locale/*.json` 字面 existsSync 失败 | Node exports 通配键，机械测试方法错误；已改判 V3-03 通过 |
| import 计时 exit 1 | 普通 Node 无 Electron asar 补丁；`schemastery` shim 设计前提是 Electron Host；改判 V3-13 部分通过 |
