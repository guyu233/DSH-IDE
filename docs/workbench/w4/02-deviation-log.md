# ② 偏差表 · Wave-4

**规则：** 每条偏差必须有期望（引文档条款）+ 实际（引实测输出）+ 最小复现命令。语义描述不计。

| ID | 偏差 | 期望（出处） | 实际（证据） | 来源 | 归属簇 | 登记册 |
|---|---|---|---|---|---|---|
| DEV-W4-01 | 工作树 ≠ 诚实基线 | `docs/README.md` §5.5 + Wave-3 §9 | `git status --porcelain` 863 项（20 D / 306 M / 537 ??）；插件内 5 `??` 被 import | W4-BASE | C-BASELINE | WI-001 |
| DEV-W4-02 | Desktop 回合被 IDE inbox 阻塞 | 契约 §0.0 | `agent/auto-context.mjs:141` pre-execute await 20 s；post-execute 20 s+15 s+20 s | W4-DEF34 | C-INBOX-BLOCK | WI-002 |
| DEV-W4-03 | 能力台账 §2 挂载语义漂移 | `docs/DSH-IDE-给DSH补充能力.md` §2 | `agent/attach.mjs:113-130` presence 布尔全量挂/卸 | W4-CONTRACT | C-INBOX-BLOCK | WI-003 |
| DEV-W4-04 | `M2-M6-PROGRESS.md` 描述已删死选择器 | 文档应描述当前实现 | `docs/workbench/w3/M2-M6-PROGRESS.md:71` 仍写 `[data-dsh-search-view]` | W4-CONTRACT | C-DOC-DRIFT | WI-004 |
| DEV-W4-05 | peerDeps 账不符 | `W3-FINAL-JUDGMENT.md:82` 记 3→2 | `package.json` 仍 3 项 | W4-CONTRACT | C-DOC-DRIFT | WI-005 |
| DEV-W4-06 | 构建产物入树 | `.gitignore` 应覆盖 `dist/` | `dsh-ide-plugin/dist/dsh-ide-1.0.0-dev.2.tgz` 106701 B 存在且未跟踪 | W4-BASE | C-BASELINE | WI-006 |
| DEV-W4-07 | 20 项删除未提交 | 引用路径应存在 | `git status --porcelain` 20 行 `D`，含 `.agents/skills/launch/**`、`docs/DSH-IDE-重构基线.md` | W4-BASE | C-BASELINE | WI-007 |
| DEV-W4-08 | 插件从工作树 symlink 加载 + profile 手写 `appDir` | profile 安装不可变产物 | symlink→`D:\DSH-IDE\dsh-ide-plugin`；`profiles/desktop/cordis.patch.yml:696-701` | W4-CONTRACT | C-BASELINE | WI-012 |
| DEV-W4-09 | README 三种口径并存（未注册 / 未实现 / 七项 `deferLoading`） | 一份文档内部一致 | `README.md:3,5,13` vs `:125,296,318` | W4-CONTRACT + 主智能体复核 | C-DOC-DRIFT | WI-010、WI-017 |
| DEV-W4-10 | README live probe 路径失效（4 条） | 示例可直接执行 | `scripts/probe-{bridge,apps,launch-focus,ide-cdp-blank}` 均 MISSING；实为 `dsh-ide-plugin/scripts/` | W4-CONTRACT | C-DOC-DRIFT | WI-018 |
| DEV-W4-11 | **门禁红**：`1/86 offline probes failed`（`probe-spill`） | 86/86 全绿 | `node scripts/dsh-probe-plugin.mjs` → exit 1；`probe-spill.test.mjs:119` `0 !== 1` | W4-BASE→主智能体复跑 | C-INBOX-BLOCK | **WI-019** |
| DEV-W4-12 | `auto-context.mjs` 四函数 + 一常量零调用 | 无零调用导出 | `git grep appendToolNotice\|formatDiagnosticsBlock\|maybeSpillDiagnostics\|safeFilePart\|DIAG_SPILL_CHARS` → 仅自身定义 | 主智能体 | C-INBOX-BLOCK | WI-019、WI-020 |
| DEV-W4-13 | `SHARED_TOOLS` / `isSharedIdeTool` 仅探针消费 | 常量有运行期消费者 | `tools.js:47,220-222` 无运行期调用方 | W4-CONTRACT | C-INBOX-BLOCK | WI-011 |
| DEV-W4-14 | `inbox.ask` 放行 `NaN`/`Infinity` timeout → Node clamp 1 ms + 失真文案 | 非有限值应显式拒绝或如实钳制 | `agent/inbox.mjs:127` `typeof NaN === 'number'`；实测 `within NaNms` 0.405 ms | W4-INSPECT-A | C-INBOX-BLOCK | WI-026 |
| DEV-W4-15 | `inbox` 队列无背压（200 ask → pending 200） | 有上限或配额 | `agent/inbox.mjs:179-184`；实测 heap +0.84 MiB | W4-DEF34 | C-INBOX-BLOCK | WI-022 |
| DEV-W4-16 | 并行写入者在取证窗口内改 7 个文件 | 取证窗口源码稳定 | mtime 表 12:12–12:20 | 主智能体 | C-BASELINE | WI-021 |
| DEV-W4-17 | `probe-import-timing` 依赖真实 profile | 探针自足 | `scripts/dsh-probe-plugin.mjs` 注入 `DSH_PROBE_REAL_HOME` | W4-INSPECT-B | C-BASELINE | WI-025 |
| DEV-W4-18 | `pnpm.ps1`/`npx.ps1` exit 不可信 | exit code 反映结果 | `pnpm.ps1` exit `-1` vs `pnpm.exe` exit 0 | W4-BASE | C-BASELINE | WI-013 |
| ~~DEV-W4-06~~ | ~~构建产物入树~~ | ~~`.gitignore` 应覆盖~~ | **误判并更正**：`git check-ignore -v dsh-ide-plugin/dist/*.tgz` → `.gitignore:45:dist`，**已被忽略** | 主智能体复核 | C-BASELINE | WI-006（改判为「产物新鲜度」，P3） |

（后续轮次追加行；每行落定前先由子智能体回执提出，主智能体裁决）
