# Wave-4 判决书（主智能体 · 两页）

**范围：** 全项目；锚点 `dsh-ide-plugin/`（Cordis `apply(ctx, config)` 插件）+ `cordis.patch.yml` + `package.json` `dsh` 契约 + IDE↔Host 边界。
**基线：** 起于 `HEAD=92b3a991`（863 项未提交）；止于 `HEAD=c004ddd0`。插件版本 `1.0.0-dev.2`。
**轮次：** R1 基线+首扫 → R2 `C-INBOX-BLOCK` → R3 `C-BASELINE` 可离线部分 → R4 `C-DOC-DRIFT` → R5 提交 → R6 R8 能力三分 → R7 可用性与开销 → R9 巡检遗留 → R10 inject-flap。每轮走完「改动→验收→全项目巡检→裁决→登记册」。

**验收命令原文与当次输出**：见附录 [`W4-ACCEPTANCE-OUTPUT.md`](./W4-ACCEPTANCE-OUTPUT.md)（17 条命令，全部 exit 0）。

---

## 1 验证清单结论

| 结果 | 项 |
|---|---|
| **通过** | 离线门禁 `90 offline probes passed` exit 0（含 `probe-host-isolation` / `probe-plugin-coexistence` / `probe-desktop-ide-coexistence`）· `probe-plugin-lifecycle`（apply→unload→apply→unload 无残留）· `probe-inject-flap`（inject 域重入对称）· `probe-scm-status`（XY 26/26 + cwd 校验）· `probe-auto-context-budget`（1600 上限可达）· `probe-spill-removed`（反向断言）· `probe-inbox-backpressure`（300 ask→256/≥44 拒）· `probe-borrow`（fixture 隔离）· `w4-r7-xy-matrix`（**121/121** oracle）· `dsh:build-plugin`（108 233 B / 60 files）· `dsh:size`（字节一致） |
| **部分（代码已落·验收未关）** | WI-002 DEF-34 真机（**余 DSH Computer Use**）· WI-003 session-scoped mount（**HOST-EXTEND 未立项**）· WI-042 安装可移植（**阻塞于 WI-052**） |
| **失败（已登记）** | R1 时点门禁 `1/86`（并行写入者 + `probe-spill` 断言旧行为）→ R2 根治 |

## 2 问题登记册摘要（`docs/known-issues.md` · 51 个编号）

| 状态 | 数量 | ID |
|---|---:|---|
| 已根治 | **30** | WI-001/004/005/006/007/010/011/015/017/018/019/020/022/025/026/028/033/036/037/038/039/040/043/044/045/046/047/048/050/051 |
| 部分 | 3 | WI-002 · WI-003 · WI-042 |
| 待解决 | **7** | WI-012 · 013 · 014 · 021 · 034 · 049 · **052** |
| 未决 | 2 | WI-008 · WI-016 |
| 不修 | 9 | WI-009/023/024/027/029/030/031/032/041（各附实测反证或影响评估） |

**关系图**：**29 条边**（因果触发 11 / 同源 10 / 共享根因 5 / 相互依赖 3）。**根因簇 3 个**：`C-INBOX-BLOCK`（9 成员 · 7 关）· `C-BASELINE`（11 成员 · 5 关）· `C-DOC-DRIFT`（8 成员 · 6 关）。

## 3 偏差 – 根因 – 根治（节选）

| 偏差 | 根因 | 根治 | 验收 | 关闭 |
|---|---|---|---|---|
| Desktop 回合被 IDE inbox 阻塞（**实测 20 015 ms**） | `RC-CONTRACT` | fire-and-forget + 不共享挂载 | T1 **0.12 ms** | 代码是·余 CU |
| 门禁 `1/86` 红 | `RC-DEAD` | 删 4 函数+1 常量；`probe-spill`→`probe-spill-removed` | `90/90` | **是** |
| `inbox` 无背压 / 非有限 timeout clamp 1 ms | `RC-CONTRACT` | `maxPending=256` + 有限正 timeout 闸 | 300 ask→256/≥44 拒；10/10 落 120 ms | **是** |
| context 极端 **88 448 字符** | `RC-CONTRACT` | 双重上限（200/120/8/4/**1600**） | 最宽合法 1927→截断可达 | **是** |
| `groupCounts` 吞 porcelain XY 语义 | `RC-CONTRACT` | 按两列 XY 分类 | **121/121** 全组合 | **是** |
| inject 域重入无守卫（**trace 实证 7 次/55 s**） | `RC-DEAD`（覆盖缺口） | 新增 `probe-inject-flap` | 3 flap→恒 1 注册 | **是** |
| 产物不可独立安装 | `RC-CONTRACT` | 方案 C 六候选发现链（已落） | 本机四类路径全不存在 | **否**（WI-052） |

## 4 外部参考采纳/否决

**本轮未派发外部调研。** 理由：契约 §0.0 已明确规定共存、安装可移植、能力通道三分，缺的是**实现**而非**模式选择**。按纪律「能靠文档解决的必须靠文档」，未消耗外部调研配额。

## 5 补丁处置表

| 层 | 条目 | 处置 | 证据 |
|---|---|---|---|
| 配置 | 插件内 `insert dsh-ide` | **保留** | `probe-config-schema` |
| 配置 | profile 手写 `appDir` + 工作树软链 | **待撕**（WI-012，依赖 052） | 无探针 → 禁撕 |
| 代码 | C9 阻塞式 pre/post-execute · C10 presence 布尔挂载 · C11 `SHARED_TOOLS`+`askShared` · C14 四个 spill 函数 · C15 attach 200→76 行 | **已撕（R2/R6/R7）** | `probe-desktop-ide-coexistence` / `probe-spill-removed` / `probe-ide-tools-contract` / 全仓 grep 0 |
| 代码 | C3 `--disable-extension` · C5 单文件 client · C6 跨卷 · C7 2s 轮询 · C8 host-package 回退 · NP-1..4 | **保留**（附理由与探针） | 各自探针 |
| **合计** | **19 项** | **已撕 9** / 保留 8 / 待撕 2 | 明细见 [`04-patch-ledger.md`](./04-patch-ledger.md) |

## 6 可逆性账本（全部实测）

| 项 | 结果 |
|---|---|
| 无主 timer | dispose 后 `pending/waiters/pollers` 全 0，子进程 **53 ms** 自然退出 |
| load→dispose ×2 | routes/policies/contexts/tools/timers/signal **全 0**；endpoint/credential 已清除 |
| inject 域重入 ×3 | `registered` **恒为 1**（disposer 对称，无泄漏） |
| 异步未完成时 dispose | **0 注册**（`disposed` 标志）；无 unhandledRejection |
| 双实例 | A 的 job 不被 B 取走 |
| 全局副作用 | `process.env` 差集空；process 监听 0→1→0；`scrub-env` 不改 `process.env` |
| 模块级可变状态 | 仅 2 项不可变常量（`MUTATING_TOOLS`、`OWNER_PRINCIPAL`） |

## 7 死代码与体积账本

| 项 | R1 起点 | 终态 | 变化 |
|---|---:|---:|---|
| 死符号（生产） | 6 | **0** | −6（探针负向断言豁免，见 WI-029） |
| IDE-CAP 误注册 | 6 项 | **0** | `git grep "name: 'ide_"` 0 命中 |
| `agent/attach.mjs` | 200 行 | **76 行** | −62% |
| `agent/tools.js` | 7963 B | **5199 B** | −35% |
| `agent/auto-context.mjs` | 12 300 B | 11 021 B | −10% |
| packed tgz | 106 701 B | **108 233 B** | +1 532 B（+1.4%，新探针与文档） |
| files | 60 | 60 | 0 |
| 探针 | 86（跑） | **90**（跑）/ 94（文件） | +4（删 1 增 5；4 条 live 探针按设计跳过） |
| 冷导入 | 不可测 | **38.6 ms** 首跑 / ~1 ms 缓存 | 首次可测 |
| `apply` | 未测 | **7.9 ms** / heap **+660 KB** | 基线建立 |

## 8 文档更新记录

`docs/known-issues.md`（新建，51 条 + 3 簇 + 29 边）· `docs/README.md`（权威表加第 11 行 + 状态唯一权威段）· `dsh-ide-plugin/README.md`（tool 语义三处统一 + `:137` 过期行修正）· `docs/DSH-IDE-给DSH补充能力.md`（R8 三分 + 2 处过期行）· `docs/DSH-IDE-编辑器耦合.md`（§4.3 写后诊断定案）· `docs/workbench/w3/{M2-M6-PROGRESS,W3-FINAL-JUDGMENT}.md`（过期头 + 账目更正）· `docs/workbench/**`（六表 + 10 任务书 + 13 回执 + 30 探针）。

## 9 架构决策记录

| 决策 | 理由 | 引用 |
|---|---|---|
| 不 presence-mount `ide_*`；延期给 HOST-EXTEND session-scoped | 共用一个 Host Agent；共享挂载把 IDE-only schema 塞进 Desktop 请求面 → 上游 0 字节 | trace 实证 + 契约 §0.0 |
| auto-context pre/post 改 fire-and-forget | 任一会话的任一 tool 调用不得 await IDE inbox（最坏 115 s） | T0 20 015 ms 实测 |
| 删同回合 diagnostics 回贴（B 案），不立项 A 案 | A 案是产品功能新增；B 案一次清零「零调用 + 门禁红」 | 用户定案 §4.3 |
| `SHARED_TOOLS` 转运行期闸而非删除 | 它就是「Shared 无 live IDE 即时降级」的判定依据 | 台账 §2 |
| `CONTEXT_TOTAL_LIMIT` 2000→**1600** | 精确算出最宽合法快照 **1927** ⇒ 2000 数学上永不可达 | 41 文件抽样 + 穷举 |
| 回滚 `!!→Ignored` | 契约无此组名 + `git status` 不带 `--ignored` 永不输出 `!!` + 推翻 121/121 oracle | R7 oracle |
| 探针自建 fixture 而非依赖真实 profile | 门禁读数必须单一；双轨会让「全绿」永远可被解释 | R2 裁决 H1 |

## 10 未决项与风险

| ID | 阻塞 | 下一步 |
|---|---|---|
| **WI-052（P0）** | **仓库无打包流水线**：`build/gulpfile.ts` 只有 compile/transpile/watch；无 `node_modules.asar` 产出 | 建 `package` 任务 + 只收运行期依赖 + `out/vs` 压缩（实测粗压缩比 0.395 ⇒ 112.6→约 44.5 MB） |
| **WI-042** | 依赖 052；`out/vs` **不可借用**（Harness `app.asar.unpacked` 无 `vs/` 树） | 052 落地后切 profile 到 tgz（WI-012 已授权） |
| **WI-049（P1）** | DSH CUA 桥 Windows 枚举崩（`listApps` 缺 `identity`；`getApp` 按 exe 路径挂起 120 s） | 重启/升级宿主；**修桥前 WI-002/WI-008 不关，不伪造** |
| WI-021 | 并行写入者污染取证（已致登记册丢行 1 次，已重插校验） | 每轮取证前后 mtime 锚定 |
| WI-008 / WI-016 | 真机验收 / 需重启 Host | DSH Computer Use（受 WI-049 阻塞） |
| WI-013 / 014 / 034 | PowerShell exit 不可信 / timer 观测方法学 / peer 观察项 | 已各附降低影响的约定 |

**风险**：①`out/` 112.6 MB 为**未压缩 dev 编译**（平均 111 字符/行、含许可头），真实发布体积需打包流水线才能测；②`node_modules` 982 MB 顶层多为开发期工具（innosetup/playwright-core/sinon/eslint/oxlint/mocha），打包必须只收运行期依赖；③WI-021 意味着任何「全绿」都只对某个 mtime 快照成立。

**结论：Wave-4 十轮闭环完成 —— 门禁从 `1/86 红` 到 `90/90`；登记册 51 条（已根治 30 / 部分 3 / 待解决 7 / 未决 2 / 不修 9）；根因簇 3 个（7+5+6 关闭）；死符号生产侧清零；`attach.mjs` −65%；冷导入 38.6 ms、apply 7.9 ms 首次可测；可逆性 7 项全部实测通过。剩余 7 条待解决中 3 条需宿主/产品决策（WI-052 打包流水线、WI-049 CUA 桥、WI-042 分发），2 条为环境事实，1 条为并发写入者，1 条为观察项。**
