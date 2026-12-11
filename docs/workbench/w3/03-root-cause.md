# ③ 根因表 · Wave-3（终态）

规则：主智能体裁决分类；分类完成前不得根治写操作。

| ID | 关联偏差 | 根因分类 | 证据 | 已根治 | 根治动作 | 来源 |
|---|---|---|
| RC-W3-01 | DEV-W3-01 | RC-ENV / 工程债 | `git ls-files --others` 6 运行期 + 45 探针；`git archive HEAD` 95 files | **是（索引）** | `git add -A -- dsh-ide-plugin`；索引 archive 146 files，`probe-config-schema`/`probe-plugin-lifecycle` exit 0；HEAD 待 commit | 工作台 |
| RC-W3-02 | DEV-W3-02 | RC-CONTRACT | 上游 tag `dsh-v0.2.3-alpha.4` 无 `editor-peer.ts`；本仓 `e8fab210` 新增 69 行 + 改 5 文件 | **是** | `dsh/client/README.md` §已登记分叉；`SOURCE.md` Local divergence；tear-gate message 改 FORK，判据仍以 asar 为准 | 外部对照 |
| RC-W3-03 | DEV-W3-05 | RC-DEAD（重复实现） | 两处 `createEditorPeer` 差异 23 行（同构、语义差） | **裁决保留** | installed shim 是运行期唯一路径（asar 无原生）；in-tree fork 属 IDE 侧；职责分离，登记不删 | 工作台 |
| RC-W3-04 | DEV-W3-03 | RC-LIFECYCLE | 双实例 exit 1；`lifecycle.mjs:21-26/119/165-174`；`client.js` 5 变量未复位 | **是** | `createLifecycle()` 工厂（7 文件）+ `resetBridgeState()` + 双实例探针入库；83 probes 绿 | 工作台 + 外部参考 |
| RC-W3-05 | DEV-W3-04 | RC-DEAD / RC-CONTRACT | `tools.js` 0 工具；`attach.mjs` 74 行机制 | **是** | 删 `tools.js` + attach 精简 31 行；6 探针同步；peer `dsh-tools` 移除 | 工作台 |
| RC-W3-06 | DEV-W3-06 | RC-ENV | pnpm.ps1 包装把 node stderr 提升为 NativeCommandError | **是** | `dsh-size-audit.mjs` 输出精确字节；README 改「以当次输出为准」 | 工作台 |
| RC-W3-07 | DEV-W3-07 | RC-DOC | README 原则 vs 实际分叉 | **是** | README §已登记分叉 + SOURCE.md Local divergence | 文档 |
| RC-W3-08 | DEV-W3-08 | RC-ENV（操作顺序） | 索引只含 FIX-4 的 53 A + 53 M；`git write-tree` archive 探针失败 | **是** | 主智能体 `git add -A -- dsh-ide-plugin`；复测 146 files 绿 | 工作台 |
| RC-W3-09 | （无偏差）asar 无 `createEditorPeer` | RC-CONTRACT（Host 版本） | asar 31216 B sha256 `afb7e16a…`；0 次 | 不适用 | C1 保留的正确理由；不属插件可根治 | 外部对照 |
| RC-W3-10 | （无偏差）`compose-shell-resize` SKIP | RC-ENV | react 未解析 | 不适用 | 保持 SKIP；slot 契约另测 | 工作台 |

| RC-W3-11 | DEV-W3-09 | RC-DOC | 插件版本沿用 DSH 序列且 bump 未提交 | **是** | `1.0.0-dev.1` + README Versioning 段 | 工作台 |
| RC-W3-12 | DEV-W3-11 | RC-ENV | asar shim 需 Electron fs patch；profile 有真实包但 `installRoots()` 不查 | **是** | `host-package.mjs` 加 profile 回退（源序不变）+ `probe-import-timing` | 工作台 |
| RC-W3-13 | DEV-W3-10 | RC-PATCH | C4 迁移期已结束（major 到 1、profile 仅默认值） | **是** | 删字段/迁移/探针；profile 清理 | 工作台 |
| RC-W3-14 | DEV-W3-12 | RC-CONTRACT | asar 有 `createPeer`+`authentication.register`，插件却自造 `createEditorPeer` 并改写 Host 工厂 | **是** | `peer/editor-session.mjs`（官方 API，零 mutation）；polyfill 与 5 探针删除 | 上游源码 + asar 字节 |
| RC-W3-15 | DEV-W3-02（终） | RC-CONTRACT | in-tree `editor-peer` 分叉在 FIX-6 后已无消费者 | **是** | FIX-8 删 6 文件 + lib/src 相关行；lib hash = asar upstream `afb7e16a…` | 外部对照 |

## 分类枚举

`RC-DOC` `RC-CONTRACT` `RC-LIFECYCLE` `RC-PATCH` `RC-DEAD` `RC-ARCH` `RC-PERF` `RC-ENV` `RC-UNKNOWN`

## 主智能体裁决说明

1. **RC-W3-02 是 Wave-2 最大漏判**：把 tear-gate 的「in-tree 有」当成「Host 原生」，实际本仓为 IDE 侧调用点自造了 `editor-peer.ts`。不改变「C1 必须保留」（asar 确实无），但改变叙事与升级策略。
2. **RC-W3-04 是真正的可逆性缺口**：`ctx.effect` 只保证「单实例 dispose 调用」，不保证「模块状态归零」。Wave-2 的「裸注册=0」结论在单实例下成立、双实例下不成立。
3. **RC-W3-05 是真正的死代码**：不是「未引用导出」，而是「有调用链但零功能」的空壳；删链即结构性消灭 `probe-l4-inject-crash` 所测的 Host-fatal 类。
4. **RC-W3-03 保留而非删除**：shim 与 in-tree fork 服务于不同进程（Host 插件 vs IDE 渲染器），不是重复实现；删任一侧都会破坏一条运行路径。
