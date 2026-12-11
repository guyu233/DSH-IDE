# R3 收束 · Wave-4（主智能体自压）

**时点：** 2026-12-11 14:1x
**轮次定义：** R3 = 「`C-BASELINE` 可离线部分」这一原子改动。
**闭环：** 改动（T1 探针自足化 + T2 产物重建）→ 改动验收（主智能体独立复跑 4 条）→ 巡检（`W4-INSPECT-R3` 6 条）→ 裁决（I1–I2、J1–J3）→ 登记册更新 → **本轮结束**。

## 1 改动

| 文件 | 动作 | 量 |
|---|---|---|
| `dsh-ide-plugin/scripts/probe-import-timing.test.mjs` | 改 | +41 / −1（64 行） |
| `dsh-ide-plugin/dist/dsh-ide-1.0.0-dev.2.tgz` + `SHA256SUMS.txt` | 重建（gitignored） | 106 701 → **106 258 B** |

**探针自足化实现**（亲读确认）：自建 `profiles/desktop/node_modules/@deepseek-ai/schemastery`（`package.json` + ESM `index.js` stub）→ 设 `process.env.DSH_PROFILE_DIR` → `delete process.env.DSH_PROBE_REAL_HOME` → `finally rmSync`。解析链走 `shared/host-package.mjs:42`（`push(env.DSH_PROFILE_DIR)`）+ `:50-54`（`isProfileRoot` 判定），**不是**写死 hack。

## 2 改动验收（主智能体独立复跑）

| 命令 | exit | 关键 |
|---|---|---|
| `$env:DSH_HOME=<全新空临时目录>; node scripts/dsh-probe-plugin.mjs` | **0** | **`87 offline probes passed`** ← **双轨消除** |
| `Get-ChildItem dist/*.tgz` | — | **106 258 B**, mtime 13:44:40 |
| `Get-FileHash -Algorithm SHA256` | — | `fc9754d6…` = `SHA256SUMS.txt` |
| `tar -tzf` | 0 | **60 entries / 0 dirs** |

## 3 巡检裁决（W4-INSPECT-R3 · 6 条）

| 条 | 判定 | 关键数字 |
|---|---|---|
| 1 fixture 不泄漏 | **有条件通过** | `BEFORE=2 AFTER=2 ADDED=0`（既有 2 枚创建于 09:54/09:55，早于 R3）→ **WI-033** |
| 2 只在子进程生效 | 通过 | 父进程哨兵逐字不变；下游 freshness 探针仍读到注入值 |
| 3 stub 失效必须红 | 通过 | baseline exit 0 / `throw` 变异 exit 1 / object-shape 变异 exit 1（`AssertionError: index.js must re-export Config`） |
| 4 tgz ↔ `files[]` 双向 | 通过 | `ONLY_TGZ=0` / `ONLY_REQUIRED=0`（各 60） |
| 5 禁含内容 | 通过 | `node_modules=0` / `scripts/probe-=0` / `dist/=0` |
| 6 区域指纹 | **改判通过** | `files[]` 漂移经核对为 **W4-T0 以来的历史工作树漂移**（59 个受控文件最新 mtime 全部 ≤13:04，R3 13:37 起一个没碰） |

## 4 登记册状态（R3 后）

| 状态 | 数量 |
|---|---:|
| 待解决 | **16** |
| 已根治 | **7**（+WI-006、+WI-025） |
| 未决 | 2 |
| 不修 | **8**（+WI-032） |
| **合计** | **33**（WI-001..WI-033） |

**根因簇**：`C-INBOX-BLOCK` 部分根治（5/9 关）；`C-BASELINE` **2/9 关**（WI-006、WI-025），余 7 条：001/007/012 阻塞于 **commit 授权**、021 只能缓解、013/014/015 为环境/方法学、033 待清理；`C-DOC-DRIFT` 5 条待 R4。

**关系边**：27 条。

## 5 未决与阻塞

| ID | 阻塞原因 | 下一步 |
|---|---|---|
| WI-001 / WI-007 / WI-012 | 需用户 commit 授权（`git add` + commit） | 用户授权后一次性提交；`git archive HEAD` 复验 |
| WI-021 | 并行写入者，无法从代码层根治 | 每轮取证前记录 mtime 锚点、取证后复核；已在 R1–R3 实践 |
| WI-008 / WI-016 | 人手真机 / 需重启 Host | 用户执行 |
| WI-028 | 产品二选一（改文档 or 立项 A 案） | R4 先按「改文档」处理（不改代码） |

## 6 下一动作

**R4 = `C-DOC-DRIFT` 簇根治**，任务书 [`tasks/W4-DOCS.md`](./tasks/W4-DOCS.md) 已下发：
- T1 `README.md` 三处统一（WI-010/017/018）
- T2 `M2-M6-PROGRESS.md` 加「已被取代」头 + 就地标注（WI-004）
- T3 `W3-FINAL-JUDGMENT.md` 两处更正（WI-005）
- T4 `编辑器耦合.md:154` 如实描述 + 标注未决（WI-028）

**门禁约束**：改文档后 `87/87` 必须仍绿（部分探针读 README 文本）。

## 7 成本控制

- 空 home 与真实 home 门禁各跑 1 次（数字一致，此后只跑 1 种）。
- 巡检只 3 个探针（fixture 卫生 / artifact / 指纹），未重扫未变区。
- 未重复探 WI-025/006 的探测。
