# W4-INSPECT-R3 回执

- 任务 ID：W4-INSPECT-R3
- 工作目录：`D:\DSH-IDE`
- 执行环境：Windows / pwsh 7.7.1 / Node v24.22.3 / ESM
- 范围：R3 只改 `dsh-ide-plugin/scripts/probe-import-timing.test.mjs`（git numstat +41/−1）与 `dsh-ide-plugin/dist/dsh-ide-1.0.0-dev.2.tgz` + `SHA256SUMS.txt` 重建。
- 本轮新增（仅允许路径）：`docs/workbench/w4/_probe/w4-r3-fixture-hygiene.mjs`、`docs/workbench/w4/_probe/w4-r3-artifact.mjs`、`docs/workbench/w4/_probe/w4-r3-fingerprint.mjs`、本回执。
- 所有 Node 探针均设置独立 `DSH_HOME`；未启动 Desktop/IDE/CU；未执行 git 写操作；未改 `dsh-ide-plugin/**`、`dsh/**`、`src/**`、`docs/known-issues.md`。
- 关键样本：`probe-import-timing.test.mjs` 64 行 / 2599 B / sha256 `c08d53417d7d423d7a84e34c5a4f614e80937ebb63eee881643cb5729f7f6ec8`；tgz 106258 B / 60 files / sha256 `fc9754d605cc384311be0c03989dac7662b90d25faa199a59c60311dc8cbca27`。

## 6 条实测

| # | 期望 | 实测 | 判定 |
|---|---|---|---|
| 1 | fixture 跑完不残留（按字面要求 `%TEMP%` 计数为 0） | `%TEMP%` 下 `dsh-ide-import-timing-*`：`BEFORE=2 AFTER=2 ADDED=0`；两枚既有空目录 `dsh-ide-import-timing-iso` / `dsh-ide-import-timing-iso2` 创建于 09:54:33 / 09:55:17，早于 R3 探针 13:37:56 与本次巡检；本探针每次新建目录均在 `finally rmSync(...)` 后消失，复跑同样 `ADDED=0`。但“跑完为 0”的绝对断言不成立，存在既有隐藏状态残留 | **有条件通过 / 需登记**：R3 无新增残留；既有残留须报，不作 R3 引入违规 |
| 2 | `delete process.env.DSH_PROBE_REAL_HOME` / `process.env.DSH_PROFILE_DIR=...` 只在子进程生效 | 父进程哨兵：运行前 `DSH_PROBE_REAL_HOME=C:\sentinel-r3\keep-me`、`DSH_PROFILE_DIR` 未设；运行探针后两值逐字不变（`PARENT_REAL_INTACT=true`、`PARENT_PROFILE_INTACT=true`）。门禁 `spawnSync` 后再跑依赖真实 home 的 `probe-installed-plugin-freshness.test.mjs`，它仍读到注入的 `DSH_PROBE_REAL_HOME`（退出 1，错误信息含 `0.0.0-r3-probe`） | **通过** |
| 3 | stub 失效必须红，不是怎么写都绿 | 在 `%TEMP%` 完整副本镜像跑：未变异 baseline exit 0；`throw new Error("MUTANT stub import failure")` exit 1；`z.object(...)` 返回 object 而非 function exit 1 且 `AssertionError: index.js must re-export Config / actual: 'object', expected: 'function'`。另测「只去 default、保留 named `object/string`」exit 0，因为 `config.mjs` 用 `schema.default ?? schema` 合法回退；该 case 不作为反例，但 throw/object-shape 两例已证明可红。仓库文件未改 | **通过** |
| 4 | tgz ↔ `files[]` 双向覆盖 | 以 `package.json.files[]` + npm 隐式 `package.json` 展开：`files[]` 展开 60 个必需文件；tgz 60 个条目；`ONLY_TGZ=0`、`ONLY_REQUIRED=0`。未加隐式 `package.json` 时唯一差集是 `package.json`（npm 固有行为） | **通过** |
| 5 | artifact 不含禁止内容 | 前缀命中：`node_modules=0`、`scripts/probe-=0`、`dist/=0`。tgz sha256 与 `SHA256SUMS.txt` 完全一致 | **通过** |
| 6 | 区域指纹只变 scripts；`files[]` 区不变 | 同 W4-BASE 聚合算法（相对路径 + `\0` + sha256(content) + `\n`，排序后聚合）：`scripts=94 files, eafa1baff14f16b9673def3a84e3a42ededb057e5d9eb4584272ec801585a414`，上轮 `850c976f...`(94) → **变了**；`files[]` 受控集合 `59 files, 9575d21d8a4f06e78bda2f0751d33ba71cbcd81321cad07a826170248feca049`，上轮 `c1c2e4bc...`(59) → **变了**。R3 仅改探针（在 scripts 区）；`dist` 不在 `files[]` 覆盖集合，理论上 `files[]` 区不应因 tgz 重建而变 | **需裁决（数据冲突）** |

## 指令与关键输出

1. `node docs/workbench/w4/_probe/w4-r3-fixture-hygiene.mjs D:\DSH-IDE` → exit 0：`S1 BEFORE=2 AFTER=2 ADDED=0`、`S2 CONSUMER_READ_SENTINEL=true`、`S3 NEGATIVES_RED=true`。
2. `node docs/workbench/w4/_probe/w4-r3-artifact.mjs D:\DSH-IDE` → exit 0：`COUNTS TGZ=60 REQUIRED_EXPANDED=60 ONLY_TGZ=0 ONLY_REQUIRED=0`；三条 forbidden 均 0。
3. `node docs/workbench/w4/_probe/w4-r3-fingerprint.mjs D:\DSH-IDE` → exit 0：`scripts 94 eafa1baf...`、`files-controlled 59 9575d21d...`。
4. `env DSH_HOME=<空临时目录>; node scripts/dsh-probe-plugin.mjs` → exit 0：`OK import timing: index.js cold import 23.1 ms (ceiling 2000 ms)`、`87 offline probes passed`。
5. `tar -tzf ...tgz` → 60 entries；`Get-FileHash` → `fc9754d605cc...cbca27`；`SHA256SUMS.txt` 同值。

## 违规清单（含最小复现）

- **无本轮新增违规。** 未修改禁改区、未做 git 写操作、未启动 Desktop/IDE/CU。
- 工作树原有大量未提交改动（包括 `dsh-ide-plugin/agent/**` 等），非本轮引入；本巡检只读，仅新增上述 4 个允许路径文件。

## 拟登记问题（全字段）

```yaml
id: WI-W4-R3-FIXTURE-RESIDUE
title: "%TEMP% 下存在两枚既有 dsh-ide-import-timing-* 残留目录"
severity: P3
type: 隐藏-状态残留
status: 待主智能体裁决
discovery: W4-INSPECT-R3 §1
expected: 跑 probe-import-timing 前后 %TEMP% 下 dsh-ide-import-timing-* 计数为 0
actual: BEFORE=2 AFTER=2 ADDED=0；dsh-ide-import-timing-iso / dsh-ide-import-timing-iso2，创建时间 2026-12-11T09:54:33+08:00 / 09:55:17+08:00（早于 R3 探针修改时间 13:37:56）
minimal_repro: |
  Get-ChildItem $env:TEMP -Directory -Filter 'dsh-ide-import-timing-*'
evidence:
  - W4-INSPECT-R3 §1：BEFORE=2 AFTER=2 ADDED=0；复跑新增 0
  - 目录为空，mtime/creation 早于 R3 探针写入
impact: 绝对“跑完为 0”断言不成立；但无法归因于 R3（R3 前已存在且 probe finally 生效）
proposal: 主智能体裁决是否作为既有隐藏残留登记；建议清理两枚目录后保持本探针验收口径
```

```yaml
id: WI-W4-R3-FP-CONFLICT
title: files[] 受控集合指纹与上轮基线不一致，但 R3 声明只改 scripts 与 dist
severity: P2
type: 隐藏-状态残留 / 基线不一致
status: 待主智能体裁决
discovery: W4-INSPECT-R3 §6
expected: files[] 区指纹应为 c1c2e4bc5bdaaad2f20d4d37034e08398e1b5cbff9132c20dc9d865c94806c37 (59)，因 dist 不在 files[] 覆盖集合且 R3 未改非 scripts 源码
actual: 9575d21d8a4f06e78bda2f0751d33ba71cbcd81321cad07a826170248feca049 (59)
minimal_repro: |
  node docs/workbench/w4/_probe/w4-r3-fingerprint.mjs D:\DSH-IDE
evidence:
  - W4-BASE §区域指纹：files-field 59 c1c2e4bc...
  - W4-INSPECT-R3 §6：files-controlled 59 9575d21d...
  - git diff --name-only（files[] 覆盖区）显示多项既有工作树改动：LAYERS.md、README.md、agent/*、catalog/*、peer/paths.mjs、peer/session.mjs、package.json
  - dsh-ide-plugin/dist 不属于 files[] 展开集合
impact: 若以 c1c2e4bc 作为「未变区跳过」判据，则 files[] 覆盖区会被错误跳过；若为工作树历史漂移，则需在 R3 指纹对照中标注基线时点
proposal: 主智能体裁决：①确认 c1c2e4bc 对应 W4-T0 而当前工作树已漂移 → 接受并更新滚动指纹；②或要求 R3 回退/解释非 scripts 修改。推荐 ①（本任务上下文明确 R3 只改两类文件，且 diff 证据指向历史工作树变化）
```

## 需裁决

1. **fixture 残留口径**：两枚既有 `%TEMP%/dsh-ide-import-timing-*` 目录是否登记/清理；R3 本身 `ADDED=0`。
2. **files[] 区指纹差异如何归因**：接受为 W4-T0 以来既有工作树漂移并更新滚动基线，还是要求 R3 对非 scripts 改动给出解释／回退？
3. **第 6 条判定口径**：本回执按“事实断言”给 **需裁决**；若主智能体确认历史漂移，可将第 6 条改判为“通过（R3 增量只改 scripts；files[] 漂移非 R3）”。
