# 36 · 上游常青与 Overlay 架构重构记录（35 号方案 Phase 0–5）

> **状态：进行中（Phase 0/1 完成；Phase 2 瘦身与 Phase 4 DSH client overlay 工具推进中，逐批事实以本文 §3/§5b 与 git 为准）**。方案真源：[`35-上游常青与Overlay架构重构方案.md`](./35-上游常青与Overlay架构重构方案.md)；决策真源：[`../笔记/重写决策台账.md`](../笔记/重写决策台账.md) §15 **AO-18（全项目 Overlay 化修订）**；施工入口：[`开工提示词-上游常青与Overlay架构重构.md`](./开工提示词-上游常青与Overlay架构重构.md)。
> **本文件由 2026-12-22 文档整理轮按 git 事实补建**（换轨已施工三个批次而记录文件缺失）：以下进度为**核对仓库得到的事实快照**，施工会话继续在此追加逐批「前值 → 后值 → 差 → 证据路径 → 门禁 → 提交号」。提交说明中声称的门禁结果按原话记账，**本整理轮未复跑门禁、不代签真机验收**（真机 = 用户手动）。
> 会话全过程与通俗解释见 [`../笔记/2026-12-22-会话纪要-整体架构优化与上游常青换轨.md`](../笔记/2026-12-22-会话纪要-整体架构优化与上游常青换轨.md)。

---

## 1. Phase 0 · 冻结与保护（已完成）

- 分支：`overlay-migration`（当前施工分支）；tag：`pre-overlay-migration`（换轨前现状）、`pre-vscode-1.151.1`（升级前现状，AO-18 原步骤）。
- 换轨前既有改动已入库：AO-14 登录适配 + 阶段 1 整套口径采样 `3d2f846f`；AO-15 主题宿主单一契约 + 阶段 1 测量 + 三方升级工具 `5999d83f`；35 号方案拍板入档 `f385f034`。

## 2. Phase 1 · Overlay 工具链与等效验证（已完成，base 1.148.0）

| 提交 | 内容 |
|---|---|
| `8856482e` | feat(overlay): Phase 1 overlay toolchain + full-equivalence seed（materialize/verify/sync/doctor）。新增 `scripts/dsh-upstream-materialize.mjs` / `dsh-upstream-verify.mjs` / `dsh-upstream-sync.mjs` / `dsh-upstream-doctor.mjs`、`dsh/upstream.lock.json`、`dsh/workbench-overlays/**` 全量等效种子（1425 文件，+227,666 行）；`.gitignore` 更新 |
| `2c27d3a1` | refactor(overlay): `packages/workbench` becomes materialize-generated tree（Phase 1 switch）。workbench 树退出 git 跟踪（11,267 文件、−3,549,041 行），改由 materialize 生成；`package.json` 新增 `dsh:upstream:materialize` / `dsh:upstream:verify` / `dsh:upstream:doctor` / `dsh:upstream:sync` |

**当前 lock（核对 `dsh/upstream.lock.json`）**：workbench `microsoft/vscode` tag **1.148.0**、distro `9dc951d85c195663bfa3e0d631079d0fee839077`、cache `.build/vscode-upstream/1.148.0`、electronTarget **44.11.5**（借用 DSH Desktop）；dshClient `dsh-v0.3.0-rc.4` = `22a53e17ba5e384a45801db95e0f0b9d59a1429a`；overlay 根 `dsh/workbench-overlays`；materializeRoots `packages/workbench`。

**工具语义（核对脚本）**：`sync --to <tag> --dry-run` 分类上游变更（fast-forward / pruned / patch-apply / patch-conflict / new-file-collision），`--apply` 仅在报告干净后拨 lock；materialize 用 `git apply --whitespace=nowarn` 重放 patches（**当前无三方合并回退**——外部对照建议见 35 §11 GitLab Web IDE fork 行，属施工建议待验证）。

## 3. Phase 2 · Workbench 瘦身（进行中）

| 批次 | 提交 | 前值 → 后值 |
|---|---|---|
| 批次 1 | `a06138a4` | prune 205 个测试文件；**patches 866 → 661**（207 文件变更，−40,503 行） |
| 批次 2 | `a34a4a12` | prune 收敛为 **142 个目录 glob + 1104 个文件 glob**（prune.globs −9,426 行）；materialize/verify 脚本随之微调；提交说明称 **verify+tsc green**（未复跑） |
| 批次 3 | `b3a67ec6` | prune `src/vs\/**\/test\/**` 全部测试目录（4,998 个上游测试文件；实际从工作树移除 2,045 个仍在盘上的测试 + 恢复 keep 集）；新增 `dsh/workbench-overlays/keep.globs`（30 个白名单文件：`base/test/common/utils.ts`、update/telemetry 观测目录测试及 11 个 import 闭包 helper）；`dsh-upstream-materialize` 支持 dir glob prune + keep.globs；verify 对新文件碰撞改为以上游缓存为准、产品根文件 `package.json`/`product.json` 放行。**patched upstream files 661（不变），chat 300（不变）**。verify 比对文件 11,138→9,124（−2,014）；typecheck exit 0；`probe-workbench-boundary` exit 0；**`dsh:quality` exit 0（DSH quality gate passed）** |
| 批次 3b | `e278586e` | `dsh-upstream-materialize` 应用 patch 前把 CRLF patch 文本规范为 LF 临时副本再 `git apply`（Windows `core.autocrlf=true` 检出会使 patch 文件变 CRLF 致 apply 失败）；verify 通过 9,124 文件 |

**当前 overlay 账（核对 manifest，批次 4 后）**：patches **618**（chat 300，其它 318）、forks **8**、new-files **543**（含 2 个 DSH 产品根文件 `package.json`/`product.json`）、`lastVerifiedTag` **1.148.0**；`prune.globs` **1,508 行**（glob + 精确文件）；`keep.globs` **30** 行。batch 4 实测：verify compared **9,081**；tsc exit 0；`dsh:quality` exit 0；`dsh-opt-gates ov-batch4` **19/19**。

**已测门禁（施工会话本轮实测）**：`node scripts/dsh-upstream-verify.mjs` → `ok:true`, compared 9124, patches 661, patchFailures 0；客户端 tsc `--noEmit` exit 0；`probe-workbench-boundary.test.mjs` exit 0；`node scripts/dsh-quality.mjs` exit 0（`DSH quality gate passed`，`.build/ov-quality4.log`）。

**Phase 3 预演（尚未切换，**不是**Phase 3 验收）**：`node scripts/dsh-upstream-materialize.mjs --tag 1.151.1 --out .build/overlay-mat-1511b` → applied 497 / **failures 164** / newFiles 543 / forks 8 / upstream 9,048 / pruned 12,903；失败集中在 `contrib/chat`（114）等；对这 164 个做 `git merge-file --diff3` 评诂：13 可自动合、**150 冲突**（chat 95）；其中 1 个（`test/unit/node/index.js`）上游已删。结论：必须先完成 Phase 2 瘦身（尤其 chat 直接 patch 300 → 0）再做 Phase 3。

**批次 4（续工）**：`aa137c33` — prune `test/**` 与 `build/azure-pipelines/**` 的 43 个 patch（**patches 661 → 618，chat 300 不变**）；`dsh-upstream-materialize` 文本文件统一写 LF（上游缓存 CRLF、git index 为 LF；修复 `probe-compliance` 的 `resources/linux/rpm/code.xpm` sha256：21b8f712… 一致），patched 输出 apply 后再归一 LF。实测：`dsh-upstream-verify` ok:true（compared 9,081），`tsc` exit 0，`dsh:quality` exit 0（`.build/ov-quality8.log`），`dsh-opt-gates ov-batch4` **19/19**。

**批次 4 附**：`6d8e37d4` 文档整理轮（Q59 产品形态铁律入台账/AGENTS/README 等 16 文件）。

**出口目标（35 §6 Phase 2，尚未达成）**：patched upstream files ≤ ~40（以清单为准）、chat 目录直接上游 patch = 0、prune/transforms/new-files 五桶等效验证 + 全量门禁绿。661 → ≤40 仍需后续批次把机械改写转 transforms/alias、把产品代码归 new-files、恢复上游原样。

## 4. 观察项（非验收证据）

- `.build/overlay-mat-1511/` 已存在完整树（build/extensions/resources/src/test/package.json/product.json）——说明已有人对 **1.151.1** 做过 materialize 试装；`.build/overlay-mat-test/` 为测试输出。**均不作为 Phase 3 验收证据**，Phase 3 须按 35 §6 走 sync dry-run → 冲突处理 → 全量门禁。
- `.build/vscode-upstream/` 缓存含 1.148.0 与 1.151.1；`.build/dsh-upstream/` 为 DSH pristine 上游缓存。
- AO-18 原三方升级脚本 `scripts/dsh-workbench-upgrade.mjs` 与报告 `.build/dsh-workbench-upgrade-report.json`（190 冲突）保留作背景数据；换轨后由 `dsh-upstream-sync` 取代其职责。

## 5. 待办（施工会话续写）

1. **Phase 2 续**：批次 3+ 直至出口目标；每批「前值 → 后值 → 证据 → 门禁 → 提交号」追加到 §3。
2. **Phase 3**：`dsh-upstream-sync --to 1.151.1 --dry-run` → 修 seam 冲突 → apply → 语言包按 AO-16 取 1.151.1（7 非英文 + en，tgz 增量单列称重记账）→ 全量门禁（typecheck / `dsh:quality` / 边界扫描 / `dsh-opt-gates` 18/18 / gulp+stage+build-plugin / CDP 审计）→ `03-补丁台账.md` 基线表 + `gen-ledgers`。
3. **Phase 3.5（Rust 轨道，可并行/后置）**：B 级逐项测量与升降表（R-C1–R-C6），达标才立项（35 §10）。
4. **Phase 4**：DSH client OV-1–OV-5 工具落地（29 号方案规格；`dsh-overlay-sync` / materialize 防丢 / 登记表生成 / `dsh-client-upgrade` / `dsh-client-patch`）；DSH 基线入 lock；收口后 29 方案归档 `docs/archive/overlay-optimization/`（提示词已先归档）。
5. **Phase 5**：文档/CI 固化（AGENTS / architecture 01/03 / 台账 / 索引 / `docs/上游Overlay登记.md` 生成、`verify --check` + `patch budget` 门禁、bootstrap/README）；全量收口 + 长期基线（如涉及）；合并回主线；真机手动验收（用户）。

## 5b. Phase 4 · DSH client overlay 统一（进行中，2026-12-22 续工）

| 提交 | 内容 |
|---|---|
| `266f945b` | OV-1/2/4/5：新增 `scripts/dsh-overlay-sync.mjs`（gen→sync 单入口；`--check` 级联 gen/sync/delta）、`scripts/dsh-client-upgrade.mjs`（OV-4 三方分类：patch OK/CONFLICT/REVIEW、fork OK/CONFLICT、delete OK/INFO/REVIEW；只读+报告 `.build/dsh-client-upgrade-report.json`）、`scripts/dsh-client-patch.mjs`（OV-5 unified diff，`--pkg`/`--write`）；`scripts/materialize-dsh-client.mjs` 增 OV-2 防丢 guard（写入前 gen/sync `--check`，不通过则拒绝并提示 `dsh:overlay:sync`；`--force` 才覆盖）；package.json 增 `dsh:overlay:sync` / `dsh:overlay:check` / `dsh:client:rebuild` / `dsh:client:upgrade` / `dsh:client:patch`；新增 `scripts/probe-overlay-tooling.test.mjs`（temp fixture，覆盖 OV-1/3/4/5）；`scripts/dsh-opt-gates.mjs` 加 `overlay-tooling` 门（18→19）。当前基线实测：OV-4 `counts {OK:78}`、`addedUpstreamFiles 1594`（仅 INFO）；OV-2 guard 临时未登记编辑→拒绝、`--force` 未测（按代码可推断）→ 恢复后 `materialize --check` up to date。 |
| `366a2698` | OV-3：`gen-client-overlays.mjs` 增受控标记块（`<!-- BEGIN overlay-registry ... -->` / `<!-- END overlay-registry -->`）的统计+表格生成（人工说明段保留）；`--check` 现在既校验 registry 也校验 `docs/前端分叉登记.md`；补全 17 个占位 reason（ui-deliverables 1 / ui-layout 6 / ui-open-in-app 1 / ui-sidebar 5 / ui-sidebar-* 4 / ui-skill 1，共 18 文件写入 FILE_REASONS）；修正 FILE_REASONS key 为 `pkg/client/...` 查表格式；`gen` 重生成 registry（`dsh/ide-overlays/client-overlays.json`，23 包 78 文件，67 patch+7 fork+4 delete 不变）与 doc block。验收：`pnpm run dsh:overlay:check` exit 0（gen/sync/delta 三相）；`node scripts/verify-client-overlays.mjs` OK；`probe-overlay-tooling.test.mjs` OK；`gen-ledgers --check` OK（10 ledgers）；`dsh:quality` exit 0（`.build/ov-quality6.log`）。 |

- 待补：OV-6 单源化不做（可选后续）；29 号方案归档已完成（提示词归档、方案本体仍留 `docs/方案/29-...` 作为 FROZEN spec）；DSH 基线已写 `dsh/upstream.lock.json.dshClient`（tag `dsh-v0.3.0-rc.4` commit `22a53e17…`）。
- **门禁实测（2026-12-22 续工）**：`node scripts/dsh-opt-gates.mjs ov-tooling1` → **19/19 gates green**（原 18 + 新增 `overlay-tooling`）；逐门日志 `.build/opt/gates/ov-tooling1/`。`pnpm run dsh:overlay:check` exit 0；`node scripts/probe-overlay-tooling.test.mjs` exit 0；`node scripts/dsh-upstream-verify.mjs` ok:true（compared 9124）；`node scripts/gen-ledgers.mjs --check` OK 10/10。

## 6. 证据与复核命令

- 进度事实：`git log --oneline`（`f385f034` → `8856482e` → `2c27d3a1` → `a06138a4` → `a34a4a12`）、`git status`、`git tag --list`。
- 等效/一致性：`pnpm run dsh:upstream:verify`（或 `node scripts/dsh-upstream-verify.mjs --check`）、`node scripts/dsh-upstream-doctor.mjs`、`node scripts/gen-ledgers.mjs --check`。
- 重建：`pnpm run dsh:upstream:materialize`；升级演练：`node scripts/dsh-upstream-sync.mjs --to 1.151.1 --dry-run`。
- 门禁口径与预算：35 §5/§9；31 §2（整套 DSH-IDE 口径）；33（S1–S6，AO-17 相关）。
