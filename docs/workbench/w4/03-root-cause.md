# ③ 根因表 · Wave-4

**规则：** 主智能体裁决分类；分类完成前不得进入根治写操作。分类枚举固定：`RC-DOC` `RC-CONTRACT` `RC-LIFECYCLE` `RC-PATCH` `RC-DEAD` `RC-ARCH` `RC-PERF` `RC-ENV` `RC-UNKNOWN`。

| RC ID | 关联偏差 | 分类 | 根因一句话 | 证据位置 | 簇 | 已根治 |
|---|---|---|---|---|---|---|
| RC-W4-01 | DEV-W4-01、06、07 | `RC-ENV` | 无提交纪律 + `.gitignore` 未覆盖产物 + 未跟踪运行期模块被提前 import | `git status --porcelain`；`dsh-ide-plugin/package.json:files[]`；`peer/session.mjs:15` | C-BASELINE | 否 |
| RC-W4-02 | DEV-W4-02 | `RC-CONTRACT` | inbox 是**全局单队列**，没有「调用者会话面」概念；`auto-context` 在任何 tool 前都可能 await，IDE-only 无快失败 | `agent/inbox.mjs:8,118-208`；`agent/auto-context.mjs:141-150,151-207`；`agent/tools.js:145,162,179-184,200-205` | C-INBOX-BLOCK | 否 |
| RC-W4-03 | DEV-W4-03 | `RC-CONTRACT` | 能力台账 §2 定义了「Shared / IDE-only」二元挂载语义，实现退化为单一 presence 布尔 | `agent/attach.mjs:113-130`；`agent/tools.js:47` `SHARED_TOOLS` **未被使用** | C-INBOX-BLOCK | 否 |
| RC-W4-04 | DEV-W4-04、05 | `RC-DOC` | 收尾只回写了「判决书」，未回写「进度账」，也无探针断言文档句子 | `docs/workbench/w3/M2-M6-PROGRESS.md:71`；`W3-FINAL-JUDGMENT.md:82` | C-DOC-DRIFT | 否 |
| RC-W4-05 | DEV-W4-11、12、13、14、15 | `RC-DEAD` + `RC-CONTRACT` | **DEF-34 的修复是「一次性绕过」而非「按簇根治」**：把 `await inbox` 改成 `void hostSafePromise(...)` 后，原有 spill/notice 机制整体失去调用点（留下 4 函数 + 1 常量），`probe-spill` 仍断言旧行为 → 门禁红；同时 `SHARED_TOOLS` 与 `inbox` 类型闸/背压两个实质缺口原封未动 | `agent/auto-context.mjs:220,280,298,324,33`；`scripts/probe-spill.test.mjs:119`；`agent/tools.js:47`；`agent/inbox.mjs:127,179-184` | C-INBOX-BLOCK | 否 |
| RC-W4-06 | DEV-W4-16、17、18 | `RC-ENV` | 取证环境无隔离：并行写入者无锁、探针可依赖本机真实 profile、PowerShell 包装层污染 exit code | mtime 表；`scripts/dsh-probe-plugin.mjs`；`W4-BASE` 回执 §需裁决 4 | C-BASELINE | 否 |

## 分类说明（主智能体裁决）

1. **RC-W4-02 是 `RC-CONTRACT` 不是 `RC-PERF`**：慢只是表症；根因是**没有「这是哪个会话面在问」的契约**，导致无法在 Desktop 面上做分流。按 `RC-PERF` 修只会调小超时（用新补丁掩盖旧补丁）。
2. **RC-W4-03 与 RC-W4-02 同簇**：两者都是 `attach/inbox` 边界缺失的两个面（代码面 / 文档面）。按簇根治时一并处理，不逐条孤立修。
3. **RC-W4-01 属 `RC-ENV`（工程债）**：不是代码缺陷。它的根治需要用户授权 commit，故整簇 `C-BASELINE` 阻塞在授权上，标 `待解决` 而非 `未决`（授权是可获得的，不是不可根治）。
4. **RC-W4-04 属 `RC-DOC`**：根治手段是「文档回写 + 探针钉句子」，不是改代码。

## RC-UNKNOWN 待查（不得猜根因后根治）

| 候选 | 需要什么证据才能分类 |
|---|---|
| `ide.searchView` 是否真的改为 `searchViewModelService.searchModel`（WI-004 的前提） | IDE 侧 `src/vs/workbench/**` 的实际实现 + 是否存在该服务注入 |
| `peer/session.mjs` 是否持有需要 dispose 的 http/socket | W4-REV 的 `createServer|listen|setInterval` 清单 |

## 已查清的 RC-UNKNOWN（不得再当未知处理）

| 候选 | 结论 | 证据 |
|---|---|---|
| schemastery 双副本 → `instanceof` 失效是否阻断 `config.mjs` | **不阻断** | `Schema.from` 走 `Symbol.for('schemastery')` duck-typing；实测 `Schema.from recognizes cross-copy: yes`（WI-023） |
| `globalThis.__schemastery_*` 是否本插件写入 | **不是**，上游行为 | 上游 `schemastery/lib/index.mjs` 明文 `globalThis.__schemastery_index__??=0`（WI-024） |
| `config.appDir` 宽松校验是否致空路径启动 | **不会**，下游安全回退 | 实测 `configuredEmpty/NUL/10k => D:\DSH-IDE`（WI-027） |
