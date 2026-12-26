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

**工具语义（核对脚本，2026-12-22 晚重写 sync）**：

- `sync --to <tag> --dry-run`：按 35 §5.2 做**真实重放**——把 overlay（prune → new-files/fork → transforms → patches）对**新上游缓存**materialize 到临时目录，报告 `upstream{files,changed,added,deleted}`、`prunedIgnored`、`changedLive/addedLive/deletedLive`、`patchTouches`、`newFileCollisions`、`deletedTracked`、`transformTargetsMissing/Pruned`、`replay{ok,error,patches,transforms,newFiles,forks,patchFailures[id,target,error]}`；报告落 `.build/dsh-upstream-sync-report.json`，非干净即 exit 1。
- `--apply` 仅在报告全干净（无碰撞/无被删跟踪目标/无缺失 transform 目标/重放 0 失败）时更新 `dsh/upstream.lock.json` 的 tag/cache/generatedAt。
- 自一致性实测：`--to 1.148.0`（当前锁定 tag）→ `ok:true, replay.ok:true, patches 493, failures 0`。
- **1.151.1 实测（2026-12-22，patches 493 时点）**：`ok:false`；上游 changed 4561 / added 1165 / deleted 251，prune 忽略 4026；重放 **364 成功 / 129 失败**（chat 79）；**new-files 碰撞 0、被删跟踪目标 0、transform 目标缺失 0**。失败集中在 `src/vs`（108）、`build/lib`（4）、`build/darwin`（2）、`extensions/*`（4）等。
- **三方合并回退已落地（`0f34e8f1`，35 §11 建议验证通过）**：materialize 对每个补丁先普通 `git apply`，失败时在临时 git 目录（`os.tmpdir()`，不污染生成树）中 `hash-object -w` 播种补丁 index 行的 preimage blob（基线取 `lock.workbench.cache` 对应文件、LF 归一）并 `git add --force` 把目标文件放进临时 index（`git apply -3` 拒绝「不存在于 index」的文件——这是首版失败的真实原因），再 `git apply -3`；成功计入 `stats.applied3way`，冲突则回滚文件并记失败。
- **1.151.1 实测（patches 493 + 三方回退）**：`ok:false`；重放 **375 成功（其中 11 个由 `-3` 自动合并）/ 118 失败**（chat 72），较无三方回退的 129 失败 **减少 11**。剩余失败是真冲突（需人工/transform 处理）。
- 自一致性实测：`--to current` → `ok:true, patches 493, failures 0, applied3way 0`；已固化为第 **20** 道门 `upstream-sync-selfcheck`（`dsh-opt-gates` 20/20 绿）。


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

**批次 5（续工，`dadd0e1d`）· transforms 机制 + 首个变换**：`dsh-upstream-materialize.mjs` 增加 `transforms` 阶段（`manifest.transforms[]` 声明 → 动态 import `transforms/<file>` 的 `apply(rel, text)` → 写回，`stats.transforms` 计数；`materialize` 改 async，verify 调用改 `await`）；`dsh-upstream-verify.mjs` 增互斥检查（transform 目标不得同时 prune/patch/fork、重复目标、transform 文件缺失、metadata 必填）；`dsh-upstream-doctor.mjs` 报 `transforms`；`probe-overlay-tooling.test.mjs` 增 transform 机制断言（deterministic/idempotent/互斥）。首个 transform `transforms/chatcontracts-agenthost-path.mjs`：把相对模块说明符里的 `/agentHost/` 段改写为 `/chatContracts/`（DSH 自有 platform/chatContracts 269 new-files 取代上游 platform/agentHost），取代 **18 个**纯路径别名补丁（232/292/321/329/353/463/469/529/540/570/732/733/778/779/780/801/811/839，其中 9 个在 chat）。**patches 618 → 600（chat 300 → 291），transforms 目标 18 处改写了 18 个文件**。实测：materialize `transforms:18`、verify ok:true（compared 9000、patchFailures 0）、客户端 tsc exit 0（0 errors）、`dsh:quality` exit 0、`dsh-opt-gates ov-xform1` 19/19、`gen-ledgers --check` OK。

**chat 归零试验结论（未提交，已回退基线）**：① 仅去掉 300 个 chat 补丁（chat 回上游 1.148 原样）→ tsc **613** 条错误（123 文件，TS2307 469 条：193 条指向 platform/agentHost、其余为 chat 相对 import 断链）；② `contrib/chat/**` 整目录 prune + 去掉 chat 补丁与 chat new-files → tsc 仍 **369** 条错误（75 文件，TS2307 193、TS7006 119），其中运行时可达文件 170 条（`api/common/extHost.protocol.ts`、`extHostTypeConverters.ts`、`contrib/debug`、`scm`、`search`、`notebook`、`terminal` 等仍 import chat 类型）。结论：chat 与 API 宿主/多 contrib 深度纠缠，不能单靠 prune 归零；需先把 chat 消费者解耦（类型搬入 chatContracts/或同步 prune 消费者）再整目录 prune。

**批次 6（`caea835a`）· chat 叶子 prune**：对 `contrib/chat` 计算可达/入度（去注释后的静态 import 图，非注释字符串名引用另行核对），取「入度 0 且无非注释名字引用」的 chat 叶子文件 28 个写入 `prune.globs`，删除对应 13 个 patch。**patches 600 → 587（chat 291 → 278），transforms 18**；`dsh-upstream-materialize` 无失败、verify ok:true（compared 8975）、tsc 0 errors、`dsh:quality` exit 0。

**批次 7（`961116e7`）· chat 叶子闭包 prune**：在批次 6 后的树上重算 chat 静态 import 图的叶子闭包（去注释；迭代剥离入度 0 的 chat 文件）得 **116 个** chat 文件，写入 `prune.globs`；删除其上的 **56 个** patch；同时把 transform `chatcontracts-agenthost-path` 的目标里被 prune 的 3 个移除（18 → 15 个目标，transform 仍在）。**patches 587 → 531（chat 278 → 222），transforms 18 → 15 targets**。实测：materialize 无失败、verify ok:true（compared 8868、patchFailures 0）、tsc 0 errors、`gen-ledgers` 重生后 `dsh:quality` exit 0、`dsh-opt-gates ov-batch7` 19/19。

**批次 8（`3ba31091`）· build-repo-root-depth transform**：第二个确定性 transform `transforms/build-repo-root-depth.mjs`（workbench 迁入 `packages/workbench/` 后，`build/**` 中由 `import.meta.dirname` 推导 repo root 的表达式需加深 2 层：单遍扩展 `path.dirname(...)` 链 + `path.join/resolve(import.meta.dirname, '..', '..')`→四层），精确复现并取代 **13 个** build 层补丁（030/037/038/042/051/057/058/059/060/085/088/101/105）。**patches 531 → 518，transforms 目标 15 → 28（2 个 transform）**。实测：materialize 无失败、verify ok:true（compared 8868、patchFailures 0）、tsc 0 errors、`dsh:quality` exit 0、`dsh-opt-gates ov-batch8` 19/19、`gen-ledgers --check` OK。

**批次 9（`c5f7f143`）· inlinechat-import-alias transform**：第三个 transform `transforms/inlinechat-import-alias.mjs` — 把 10 个文件中 `inlineChat/{browser/inlineChatController.js,browser/inlineChatSessionService.js,common/inlineChat.js}` 的相对 import 改指向 DSH 存根 `contrib/dsh/browser/stubs/dshInlineChatContract.js`（按各文件目录动态计算相对路径；纯确定性、幂等）。精确复现并取代 **10 个** 补丁（749/750/758/759/760/763/764/765/766/773）。**patches 518 → 508，transforms 目标 28 → 38（3 个 transform）**。实测：materialize `transforms:38`、verify ok:true（compared 8868、patchFailures 0）、tsc 0 errors、`dsh:quality` exit 0、`dsh-opt-gates ov-batch9` 19/19、`gen-ledgers --check` OK。

**批次 10（`add9003a`）**：`policyExport.contribution.ts`（patch 768）的 `/agentHost/`→`/chatContracts/` 别名并入 `chatcontracts-agenthost-path` transform（目标 15→16；**patches 508→507**）。

**批次 11（`3571b84b`）· 品牌与 eslint 指令 transform**：新增 `transforms/product-brand-string.mjs`（6 文件：`VS Code`→`DSH-IDE` 纯字符串改名，只作用于 manifest targets，不做全仓改名）与 `transforms/eslint-directive-rename.mjs`（3 文件：`eslint-js/no-restricted-syntax`→`no-restricted-syntax`）；精确复现并取代 **9 个** 补丁（188/189/251/252/744/792 + 389/411/439）。**patches 507 → 498，chat 222 → 219，transforms 5 个 / 48 个目标**。实测：materialize `transforms:48`、verify ok:true（compared 8868、patchFailures 0）、tsc 0 errors、`dsh:quality` exit 0、`dsh-opt-gates ov-batch11` 19/19、`gen-ledgers --check` OK。

**批次 12（`443967d8`）· chat 闭包外 prune**：按「从全部 electron 入口静态可达 → 非 chat 可达消费者 → chat 传递闭包」重算（当前树：可达 4105 文件；可达非 chat 直接 import chat 的文件 42 个、直接 chat 目标 38 个；闭包 347/384 chat 文件）。对闭包外 24 个 chat 文件写入 `prune.globs` 并删除其上 5 个补丁（transform 目标同步剔除 1 个 → 47）。**patches 498 → 493，chat 219 → 214**。实测：materialize 无失败、verify ok:true（compared 8853、patchFailures 0）、tsc 0 errors、`gen-ledgers` 重生后 `dsh:quality` exit 0、`dsh-opt-gates ov-batch12` 19/19。

**chat 归零路径的实测结论（2026-12-22 晚，均已回退）**：
- 试验 A（去 219 chat 补丁 + 把 `agentHost→chatContracts` 别名 transform 扩到全部引用 `/agentHost/` 的 chat 文件）：tsc **368 条错误 / 84 文件**（TS2307 290、TS7006 46），根因是 fat-fork 期 prune 掉的 chat 文件仍被上游原样 chat 代码 import（如 `customizationsLocation.ts`、`chatViewHost.ts`、`aiCustomizationManagement.ts`、`languageModelStats.ts`），以及 `extHostChatAgents2`/`extHostTypeConverters` 的 `ChatResponseHookPart` 类型漂移。
- 试验 B（恢复 chat 为上游原样：解除 951 条 chat prune 行 + 去 219 补丁 + 别名 transform 扩到 528 目标）：tsc **1257 条错误**——被 prune 的 chat 文件多为本地删掉的 stock 功能，上游原样代码引用它们；恢复全部只会把缺口放大。
- 结论：chat 219 个补丁承载的是**真语义适配**（stock AI 功能剥离/门控、本地 API 适配），不是机械改写；归零需要产品级取舍：要么把 chat 及其 42 个可达消费者整体按「stock AI 全部剥离」重做 peel（改 stock 入口 + 各 contrib 的 chat 钩子），要么把 chat 对外类型契约抽成 DSH 自有 shim 后整目录 prune（184 个符号 / 43 个模块）。本轮未做该大改。

**Phase 3 准备 · repatch 工具（`6f7ef2ce` / `0641dfb8`）**：新增 `scripts/dsh-upstream-repatch.mjs`（`dsh:upstream:repatch`）——对每个 patch 做三方合并（base = `lock.workbench.cache` 基线、ours = 当前生成树、theirs = 新 tag 缓存），**三方输入统一 LF 归一**（上游缓存是 CRLF，不归一会把每行判成变更、产生假冲突），干净合并结果落 `.build/patches-<tag>/` 并用 `git apply --check` **自证**（本轮 375/375 通过）；冲突按 marker 数报出。**不写 lock、不动源码**，1.148 锁定态不受影响。

- **1.151.1 实测（patches 493）**：**375 合并成功（全部可应用）/ 118 冲突**（chat 72、非 chat 46），与 sync 重放结果（375 成功 / 118 失败）**完全一致**（两种独立方法交叉验证）。非 chat 冲突多为 1 处标记（build/资源/package.json 与 platform/workbench 语义文件）。
- **过时补丁检测**：118 个冲突中「我方新增行已在上游存在」的 **0 个**——没有可以直接丢弃的过时补丁，都是真冲突。
- **auto-removal 实验（判定为不安全，已标 EXPERIMENTAL）**：对「冲突区我方为空」的区域保留删除，可让 493 个补丁全部应用；但据此构建的 1.151.1 树 typecheck **失败**（先 2 处语法错——`chatInlineAnchorWidget.ts` 上游重构了 handleActivate 结构，被误删注册代码；手工修好该文件后仍有 **651** 条类型错，集中在 `sharedProcessMain.ts` 被误删的上游新增 import/服务名）。结论：**「我方为空」不等于删除意图**，118 个冲突必须逐文件人工判定。

**Phase 3 攻坚（并发子智能体，2026-12-22 晚）**：

- **hunk 级三元拆分**（`dsh-upstream:repatch --hunks`）：118 个冲突文件共 **1,658 个 hunk**，其中 **1,276 个可干净应用**（生成 `.build/patches-1.151.1-partial`），**382 个待判**（清单 `.build/repatch-hunk-review.md` + `.build/dsh-upstream-repatch-hunks.json`）。这把手工作业从「118 个整文件」缩小为「382 个 hunk」。
- **并发解决**：5 个子智能体按不相交文件集（A 非 src 构建/资源、B platform/code/base、C workbench 非 chat、D+E chat 各半）把 118 个冲突文件全部解决进草稿树 `.build/phase3c`（基于 1.151.1 结构重落本地意图，agentHost→chatContracts、inlineChat→DSH 存根、stock AI 剥离；无法判定处保守保留上游并标 NEEDS-DECISION）。
- **新工具 `scripts/dsh-upstream-regen.mjs`（`87d6d238`）**：从草稿树按 `diff(theirs, resolved)` 重新生成目标 tag 的补丁集（`--tag/--tree/--out`，报告 written/empty/empty-needs-check/gone-upstream/missing-resolved）。实测从该草稿树生成 **493 个补丁（0 空、0 缺失）**。
- **类型收敛（并发修复轮 1）**：4 个子智能体按错误文件四等分（213/191/180/168）修复，全部完成后权威 tsc（无并发编辑）**752 → 149 条 / 31 个文件**。热点：`chatWorkPresentationPart.ts` 26、`agentHostModelRouterRegistrar.ts` 19、`agentHostModelSourceRegistrar.ts` 17、`agentHostCustomizationHarness.ts` 12、`chatWidget.ts` 11。已再分 3 组（59/50/40）继续收敛。
- 教训：并行编辑期间任一文件出现语法错误会**屏蔽项目级语义诊断**，智能体的 tsc 自检会出现假清零；测量必须由 Lead 在无人编辑时统一跑。
- **当时（首轮并发解决后）typecheck**：修复 1 处因上游重构被误删注册代码的语法错后，剩余 **752 条类型错误 / 126 个文件**（TS2339 168、TS2307 144、TS2304 137、TS7006 80、TS6133 56…；热点 `chatWidget.ts` 54、`agentHostCustomizationHarness.ts` 36、`modelPickerTabbedWidget.ts` 34、`chatQuestionCarouselPart.ts` 31、`chatWorkPresentationPart.ts` 29）。错误队列已落 `.build/ov-tsc-errors-agents4.json`，是下一轮的直接修复清单。

## 3b. Phase 3 · 升级 1.148.0 → 1.151.1（2026-12-22 晚，已完成）

| 提交 | 内容 |
|---|---|
| `77f79273` | **基座切换**：用 5 个并发子智能体解决 118 个冲突文件 + 4 轮类型收敛（752→149→27→8→0），`dsh-upstream-regen` 重新生成 493 补丁，再把智能体在 1.151.1 上为原本无补丁文件（API 变化）所做的 62 处修改登记为新补丁（`896`/`902`… 误登记已清除；`localModelRouterStubs.ts` 进 new-files；`workspaceTrust.ts` 移出 transform 改为 patch 079）；`prune.globs` 新增 69 个 1.151.1 新 test 目录；恢复 keep 为原 30 行并按需重加；`q52-trim` 探针改为行号无关；`w4-immutable-contract.baseline.json` 按 1.151.1 源码重生（4 类计数不变：23/34/15/7，仅行号哈希变）。**patches 547**、newFiles 544、forks 8、transforms 46 targets。`dsh:upstream:verify` ok:true（compared 9390/9402）、客户端 tsc **0 errors**、`dsh:quality` exit 0、`dsh-opt-gates ov-1511-a` **20/20** |
| `cb8e587a` | **版本点**：root `package.json` version `1.151.1`、distro `12a6f19e3171a5cc47967c67f3dd07ab0c70523b`、packageManager `pnpm@12.26.0`、44 个依赖 pins 对齐上游（未引入 14 个 stock/Agent 专用新依赖）；`new-files/product.json` version `1.151.1`；`patches/229.patch` product.ts `1.151.1-dev`。verify ok（compared 9390）、tsc 0、`dsh:quality` exit 0、`dsh-opt-gates ov-1511-b` **20/20** |

**1.151.1 期间判定记录**：
- 上游改动 4561 / 新增 1165 / 删除 251（prune 忽略 4026）；`new-files` 碰撞 0、被删跟踪 0。
- 冲突解决方式：`git merge-file` 真冲突 118 个 → hunk 三元拆分 1658 → 1276 干净 hunk 自动应用 + 382 待判 hunk 由 5 个子智能体按文件人工解决。
- 构建脚本/包依赖类补丁（build/、extensions/、resources/、平台）由 Agent A 解决（20 文件）。
- **打包验证已过（`b8516b52`）**：gulp `vscode-win32-x64-min` exit 0（4.08 min；需把 Windows SDK x64 加入 PATH 才能找到 signtool.exe，并先在 `packages/workbench/build` 安装 build 依赖才能找到 @vscode/vsce）；stage 到 `packages/host/app` exit 0（staged slim app 143.9 MB，saved 19.5 MB，packaged DSH surface ok）；`dsh:quality` exit 0；`dsh-opt-gates ov-1511-d` **20/20**；`pnpm run dsh:build-plugin` 成功 → `dsh-ide-1.0.0-dev.2.tgz` **43,636,111 B / 2750 文件**（AO 预算上限 31,739,511 B，**未达**——1.151.1 上游扩展/依赖增加，需后续 AO 阶段 4 瘦身）。

**本轮打包中修的问题**：① `build/next/index.ts` 的 1.151.1 合并残留 2 行语法错 → 修复并重生 patch 090；② 1.151.1 新增 `welcomeSignInCard.ts`（stock AI 欢迎卡）引用已 prune 的 CSS → 加 prune 并改写 `gettingStartedService.ts` 去掉 import/调用（patch 899 重生，1.151.1 的 patch 数变 **547**）；③ `pnpm-workspace.yaml` 仍是 1.148 布局 → 对齐上游 1.151.1（含 pdf-preview 等，去除 copilot 及被 prune 的包，去掉 foundry-local-sdk patchedDependencies）；④ stage 脚本对 Windows 文件锁（EBUSY 的 node_modules.asar）容错：原地覆盖 asar，并放开对 1.151.1 已移除的 node-pty 原生 unpack 断言；⑤ DEF26 打包补丁正则接受 1.151.1 改名的 minifier helper（d→u）。

**CDP 审计已过（2026-12-22 23:56–23:59，隔离 Host+IDE，staged 1.151.1 app）**：`ELECTRON_RUN_AS_NODE=1 <Desktop> scripts/dsh-opt-cdp-audits.mjs` → `ok:true, errors:0`，七项审计全 exit 0：**adaptive**（6 surface/width + 2 height clean）、**rightbar**（guide/compaction-summary @860/600 clean）、**startdoors**（罗盘重开 guide、三入口、无空 editor tab）、**settings**（Agent presets / Remote connection @1400 / 860 / 600 clean）、**browser**（openToSide、关页清 guest DOM、bridge、window.open 新 tab）、**docpreview**（html 默认仍 text、sandbox iframe、blob、docx 经 officeKit 渲染 PDF）、**perf-resize**（cpuprofile 落 `.build/dsh-perf-resize.cpuprofile`）；报告 `.build/opt/cdp/report.json`（run-2026-12-22T15-56-28-867Z），IDE closed=true、host closed=true。

**尚未做**：语言包 1.151.1（AO-16）、真实 Desktop 真机手动验收（用户）、Phase 2 出口（patches 仍 547 远超 40，chat 257 未清零——属 35 Phase 2 遗留，不阻塞 1.151.1 已落地）。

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

## 7. AO-16 界面语言统一（DSH locale.preference 为权威；2026-12-23 施工，代码+门禁绿）

- **上游事实**：`vscode-loc` GitHub `main`（`08d3d9b`）与 Marketplace 最新只发布到 **1.148.0**（7 包 package.json version `1.148.0`），**没有 1.151.1 语言包**。
- **兼容策略（fail-closed 默认 + 显式声明）**：语言包原样保留源版本 `1.148.0`（不改写伪装）；stage 把裁剪后的包写入 `<appDir>/extensions/vscode-language-pack-*`，并在每包 `langpack-compat.json` 声明 `{sourceVersion, targetVsCodeVersion:'1.151.1', targetProductVersion:'1.0.0-dev.2', coverage:0.9718, missingKeys:437, originalKeys:15509}`。Host `seedLanguagePacks` 只接受版本 major.minor 与 **VS Code 基线**（staged `dsh-ide.packaged.json.vsCodeVersion`，由 stage 从 `dsh/upstream.lock.json` `workbench.tag` 读取写入）一致的包，或带 `targetVsCodeVersion` 精确相等的兼容声明；否则 rejected（回退英文）。staged `product.json.version` 是 DSH 产品版本 `1.0.0-dev.2`，不用于语言包版本判断。
- **覆盖率**：1.148 包对 1.151.1 `out-vscode-min/nls.keys.json`（1269 模块 / 15509 去重 keys）直接覆盖 95.5%；stage 做 1.151.1 重命名别名 `vs/platform/agentHost/* → vs/platform/chatContracts/*`（265 条）后 **97.18%（15072/15509，缺 437 条=新 key + DSH fork key，逐条回退英文）**。7 包合计 **10,815,158 B（~10.82 MB）**：zh-hans 1,195,231 / ja 1,649,808 / es 1,454,445 / fr 1,521,129 / de 1,469,960 / ru 2,109,204 / pt-BR 1,415,381。
- **Host 侧（`packages/host/src`）**：新增 `adapters/runtime/locale-mirror.ts`（`DSH_TO_VSCODE_LOCALE` 8 映射、`resolveIdeLocale(pref, osLanguages)` 按 DSH detectBrowserLocale 同序探测、`seedLanguagePacks({appDir,userDataDir})` 生成 `languagepacks.json`：hash=md5(extensionId+version)、translations 绝对路径、只文件存在才收、内容不变不重写、临时文件+rename 原子写）；`install-prepare.ts` 在 borrow 后播种（失败仅 trace）；`launch.ts` 支持 `locale`→ `--locale=<id>`（`ports.ts`/`runtime-adapter.ts` 透传）；`index.ts` 用 `ctx.get('settings').describe()` 读 `locale.preference`、`ctx.on('settings/document-updated', ns==='locale')` 变更时刷新播种并调 `kernel.restartForLocale('locale-change')`；`kernel/lifecycle/controller.ts` 新增 `restartForLocale(reason)`：killIdeTree→waitForExit(有界)→残留 forceKillTree→`start(reason,{restoreWindows:'all'})`，仅在未 disposed 且 pid 存活时重启。
- **stage 侧**：新增 `scripts/dsh-langpack-stage.mjs`（`stageLanguagePacks`，仅 node:fs/path/url；缺 sourceDir 或 nls.keys fail closed；写精简 package.json（保留 name/publisher/version/engines + 单 translations vscode 项）/ `translations/main.i18n.json`（按 nls.keys 过滤+别名）/ `langpack-compat.json`）；`dsh-stage-slim-app.mjs` 在 `pruneExtensions` 后调用并 fail closed 打印摘要，`dsh-ide.packaged.json` 增 `vsCodeVersion`、`langPackBytes`。
- **探针**：`packages/host/scripts/probe-locale-mirror.test.mjs` → OK（8 映射、OS 探测顺序、版本一致包接受、错位无声明 rejected、错位+匹配声明 seeded、hash 32hex、绝对路径、重复调用不重写、writeFile 重放一致）；`scripts/probe-langpack-stage.test.mjs` → OK（版本保留 1.148.0、单 translations、languageId zh-cn、过滤、别名命中、langpack-compat 覆盖率/targetVsCodeVersion/targetProductVersion、缺源/缺 nls.keys 抛错）。`probe-groups --check` OK（157 文件，新探针自动归 host-offline）。
- **实测**：Host tsc 0；`build-host` 70 ESM；真实 staged app 播种 → seeded `de,es,fr,ja,pt-br,ru,zh-cn`、compat 全 7、rejected 0、zh-cn hash `e649cc492607effe9cc1f9684a4174d6` 指向 app 内绝对路径；重新 stage → `language packs: staged 7 packs, 10.82 MB (vscode 1.151.1; product 1.0.0-dev.2)`，staged slim app 154.7 MB；**`dsh:quality` exit 0**；**`dsh-opt-gates ov-ao16-a` 20/20 gates green**；`dsh:build-plugin --no-probes` → tgz **46,104,854 B / 2772 files** sha256 `c80787033da5…`（1.151.1 基线 43,636,111 B 之上 **+2,468,743 B ≈ 2.47 MB 为 AO-16 语言包增量，单列豁免**）；desktop profile 用 Desktop 自带 pnpm 重装（删 `node_modules/dsh-ide` → `install --force --no-frozen-lockfile`，exit 0），`probe-installed-plugin-freshness` OK；`gen-ledgers` 重新生成。
- **尚未做/未代签**：`html[lang]` 双写收口（DSH 写 `zh-CN`/Workbench 写 `zh-Hans` 互相覆盖，§14.5 待议①）；`workbench.action.configureLocale` 的 gate/重定向（IDE shell 第二开关）；DSH 语言切换的真实运行期重启与窗口恢复 **CDP 实测**；DSH 侧自动探测（未设 preference 时 Host 按 OS 语言给 IDE 同值）实机核对；第三方 DSH 语言插件规则；真机手动验收（用户）。
- **提交**：`1e4db5c5`（feat(ao16)），已 push `origin/overlay-migration`。
### 7.1 实机验证补记（2026-12-23 08:0x，`a5245665` / `17e1d4be`）
- **发现**：CDP 七审计脚本 `dsh-opt-cdp-audits.mjs` 第 68–70 行直接 import `launch.ts` 的 `launch()` 启动 IDE，绕过了 runtime-adapter 的 locale 包装，故审计 trace 中无 `--locale`（审计脚本的捷径，非产品路径）。
- **真实生产路径验证（隔离 Host peer + HTTP `POST /dsh-ide/launch` + `DshEditor` 凭据）**：
  - CDP profile `locale.preference: en` → trace `openIde decide reason=web kind=cold` → `launch locale resolve="en" fromInput=false` → `launchWindowsGui ... "--locale=en"`（launch POST 200）。
  - profile 改为 `preference: zh` → `launch locale resolve="zh-cn"` → `launchWindowsGui` 参数含 `--locale=zh-cn`；CDP 读 `globalThis._VSCODE_NLS_LANGUAGE === "zh-cn"`、`_VSCODE_NLS_MESSAGES.length === 15540`、样例中文消息「更多操作...」、`document.documentElement.lang === "zh-CN"`、title `DSHIDE [管理员]`，windowReady true。**证明带 7 个裁剪语言包 + `--locale` 注入的真实路径让 Workbench 界面显示中文（97.18% 覆盖，余下 437 条回退英文）。**
- **诊断 trace**：`runtime-adapter.ts` 的 `launch` 包装增 `trace(\`launch locale resolve=... fromInput=...\`)`（`a5245665`）；`17e1d4be` 重生成 ledgers（tgz 46,104,872 B sha `8cca324a…`）。重建 host → `build-plugin --no-probes` → desktop profile 重装 → `probe-installed-plugin-freshness` OK → `dsh-opt-gates ov-ao16-b` **20/20 gates green**。
- **仍待做**：`html[lang]` 双写收口（当前 DSH 写 `zh-CN`、Workbench 写 `zh-Hans`，CDP 实测 `zh-CN` 由后写者 DSH 保留；需定单一写者）；`workbench.action.configureLocale` gate；DSH 设置切换语言时 `settings/document-updated` → `restartForLocale` 的运行期实机验证（隔离 Host 上用 HTTP 改 settings 触发）；真实 Desktop 手动验收。
- **重启逻辑探针（`cc3bcbb0`）**：`packages/host/scripts/probe-locale-restart.test.mjs`（fake RuntimePort 驱动 `createKernel`）：无 live IDE → `restartForLocale` 跳过（0 kill/0 launch）；有 live IDE → `forceKillTree(pid,'locale-change')` → `waitForExit(pid)` → cold `start(reason,{restoreWindows:'all'})`（extraArgs 含 `--dsh-restore-windows=all`）→ 新 pid 被 kernel 跟踪。OK。probe-groups 158 文件四组 OK。
- **AO-16 仍待做**：①`html[lang]` 单写（隔离 CDP 实测最终 `document.documentElement.lang === 'zh-CN'`，DSH `syncDocumentLanguage` 后写；Workbench `setupNLS` 先写 `zh-Hans`；需选单一写者，可能新增 workbench overlay 补丁）；②`workbench.action.configureLocale` 在 IDE 壳 gate/重定向；③`settings/document-updated` → `restartForLocale` 的运行期实机验证（隔离 Host 通过 DSH 设置 API 改 `locale.preference`）；④第三方 DSH 语言插件规则；⑤真机手动验收。
### 7.2 切换接线探针（2026-12-23，`bceccd9c`）
- **`packages/host/scripts/probe-locale-switch.test.mjs`**（真实 `index.ts apply()` + 支持事件分发的 stub Cordis ctx + 最小 fixture app（含 1 个带 `langpack-compat.json` 的 zh-hans 语言包）+ stub `settings.describe()` 返回可变 `locale.preference`）：
  - apply 后 installPrepare 播种出 `languagepacks.json`（zh-cn 条目）；`settings/document-updated` 监听已注册。
  - `preference` 设为 `zh` 并 emit `settings/document-updated('locale', 2)` → trace 出现 `locale preference changed to zh ide=zh-cn` 与 `locale mirror refresh ok=true seeded=…`。
  - emit 其他 namespace（`other-namespace`）或同值不触发刷新；卸载后监听器移除（emit 不再触发）。→ OK。
  - `dsh:quality` 再跑 → **exit 0（114 offline probes passed）**；probe-groups --check OK（159 文件）。
- **`html[lang]` 实测结论（未改代码，属 §14.5 待议①）**：隔离 CDP 实测最终 `document.documentElement.lang === 'zh-CN'`（Workbench `setupNLS` 先写 `zh-Hans`，DSH `syncDocumentLanguage` 后写 `zh-CN` 覆盖，最终值 = DSH 权威值）；是否把 `setupNLS` 改为不写/同值待用户拍板（若改需新增 workbench.ts overlay patch，现未加入目录以保证 patch 预算）。
- **AO-16 剩余**：`workbench.action.configureLocale` 的 IDE 壳 gate/重定向（需新 workbench overlay patch）；第三方 DSH 语言插件规则；真实 Desktop 真机手动验收（用户）。
## 8. AO 阶段 4 第一批（2026-12-23，`de871aac`，按 31 §7.5 已批清单①）

- **动作**：`prune.globs` 加 `build/azure-pipelines/**`、`build/darwin/**`、`build/linux/**`，以及 `resources/{darwin,linux,server}` 下 58 个非 fork 文件（逐文件，因 prune 不支持否定 glob、fork 图标必须保留）。同时删 10 个 seed 补丁（021–024 `build/darwin/*`、087 `build/linux/debian/install-sysroot.ts`、143–146/148 `resources/linux/{debian,rpm,snap}`）；**保留 147**（`resources/linux/rpm/code.xpm` 的 DSH 鲸鱼图标补丁，sha `21b8f712…`，probe-compliance 的 `NEW_ICON_SHA256` 强制要求）。
- **踩坑**：(1) 先对 `resources/{darwin,linux,server}` 用整目录 glob → verify 报 5 个 fork 图标碰撞（`resources/darwin/code.icns` 等）→ 改逐文件；(2) 删了 `code.xpm` 的 147 补丁后 probe-compliance 报 `resources/linux/rpm/code.xpm still uses the upstream VS Code icon hash` → 恢复 147 + 从 prune 去掉 code.xpm。
- **结果**：materialize `upstream 8616 / pruned 13335 / patches 537（−10）/ newFiles 544 / forks 8 / transforms 46`；`dsh-upstream-verify ok:true`（compared 9159、patchFailures 0）；客户端 tsc 0；`dsh:quality` exit 0；`dsh-opt-gates ov-s4-a` **20/20 gates green**。
- **体积口径**：移除源码约 11.8 MB（`build/azure-pipelines` 1.19 + `build/darwin` 9.29 + `build/linux` 0.04 + `resources/darwin` 1.35 + `resources/server` 少量；`resources/linux` 保留 `rpm/code.xpm`(1.1 MB) + `code.png` fork）。**这些目录只在源码面，不在 tgz 的 `app/` 内** → tgz 不变（46,104,872 B，仍超 AO 预算 31,739,511 B，缺口 14.37 MB）。
- **阶段 4 tgz 归因（已测，未动代码）**：解包 154.7 MB / 2772 成员。最大项：`out/vs/workbench/workbench.desktop.main.js` 15.08 MB、`node_modules.asar` 13.04 MB、`extensions/node_modules/typescript/lib/typescript.js` 9.14 MB、**`dsh/client/ui-sidebar-documentpreview/lib/client.pdf.js` 6.85 MB（gzip 2.99 MB）与 `client.excel.js` 5.61 MB（gzip 1.35 MB）**、`out/docpreview/runtime/excel.js` 6.17 MB、`node_modules.asar.unpacked/@vscode/ripgrep-universal/bin/win32-x64/rg.exe` 5.43 MB、`microsoft-authentication/dist/msalruntime.dll` 3.14 MB、`out/docpreview/runtime/{pdf.worker.min.mjs 1.27, pdf.js 0.66, html.js 0.26, office.js 0.66}`、语言包 7 个 ~10.8 MB（AO-16 豁免单列）。
- **阶段 4 下一步候选（未做，需评估/拍板）**：① `ui-sidebar-documentpreview` 的 `client.pdf.js` / `client.excel.js` / `client.source-preview.js` 在 IDE 壳（`isDshIdeShell()`）下不可达（`if (!ide)` 分支才注册文本/PDF/Office 预览；融合为 Workbench 原生 docpreview 编辑器），若 stage 裁剪可省约 4.3 MB gzip —— 但该包也被独立 DSH Desktop 使用，需判断是否 stage 仅裁 IDE 壳副本与「编译产物完整性」；② `out/docpreview/runtime`（12.5 MB）与 `dsh/client/ui-sidebar-documentpreview/lib`（14.5 MB）同时含 xlsx/pdfjs —— IDE 壳只用 `out/docpreview/runtime`，存在双份；③ `typescript.js` 9.14 MB 是否可按 `tsserver` 外置/裁剪；④ `msalruntime.dll`、额外 `.d.ts`（`lib.dom.d.ts` 2.35 MB）；⑤ 语言包 437 条缺 key 的补充翻译；⑥ `dsh-orphan-audit.mjs` 纳入门禁与零引用清单复测。
## 9. AO 阶段 4 第二批：tgz 瘦身 `-4.82 MB`（2026-12-23，`d089dfc2`）

- **依据**：AO-16 期间测出 `ui-sidebar-documentpreview/lib` 的 4 个 `react.lazy(require.async)` chunk 仅在 `!isDshIdeShell()` 时被 `registerPdf/registerOffice/registerExcel/registerSource/registerFrontmatter` 引用；在 IDE 壳（`isDshIdeShell()` 由 `__DSH_IDE_THEME__` 桥判定）这些注册整个在 `if (!ide)` 块内被跳过（文档预览已融合为 Workbench 原生 docpreview 编辑器），chunk 永不被请求。
- **动作**：`scripts/dsh-stage-slim-app.mjs` 在 `dsh-stage-client-runtime.mjs` 之后新增 `IDE_UNREACHABLE_DOCPREVIEW_CHUNKS` 裁剪：删除 `app/dsh/client/ui-sidebar-documentpreview/lib/{client.pdf.js, client.excel.js, client.source-preview.js, client.frontmatter-fields.js}`（若存在），打印 `removed 4 IDE-shell-unreachable docpreview chunk(s) (~14.04 MB)`。仅影响 staged app，不动 `dsh/client` 源与独立 DSH Desktop。
- **实测**：stage `staged slim app 140.7 MB（saved 22.8 MB）`（此前 154.7 MB）；`build-plugin --no-probes` → **tgz 41,286,762 B / 2768 files** sha `f3e5792e…`（此前 46,104,872 / 2772，**−4.82 MB**；距 31,739,511 B 预算仍差 **9.55 MB**）。desktop profile 重装 exit 0；`gen-ledgers` OK；`dsh:quality` exit 0；`dsh-opt-gates ov-s4-b` **20/20 gates green**；**CDP 七审计 ok=true errors=0**（adaptive/rightbar/startdoors/settings/browser/docpreview/perf-resize 全绿，含 docpreview 四项断言 —— 裁 chunk 后文档预览功能无损，`.build/opt/cdp/` 新运行）。
- **仍待做（阶段 4 后续，未做）**：① `out/docpreview/runtime`（12.5 MB）与 `dsh/client/ui-sidebar-documentpreview/lib` 已只剩 `client.js`+`index.js`；`out/docpreview/runtime` 含 `excel.js` 6.17 MB、`pdf.worker.min.mjs` 1.27 MB、`pdf.js` 0.66 MB、`office.js` 0.66 MB、`html.js` 0.26 MB 与 `pdfjs/cmaps` 数百小文件 —— 可评估按需拆包/裁剪；② `extensions/node_modules/typescript/lib/typescript.js` 9.14 MB + `lib.dom.d.ts` 2.35 MB；③ `microsoft-authentication/dist/msalruntime.dll` 3.14 MB；④ `node_modules.asar.unpacked/@vscode/ripgrep-universal/bin/win32-x64/rg.exe` 5.43 MB（可能复用 DSH 自带 ripgrep）；⑤ `dsh-orphan-audit.mjs` 纳入常规门禁、§7.5 清单②③（`dshIdeNls.ts`、`contrib/chat`/`contrib/mcp` 评估）；⑥ tgz 距预算仍差 9.55 MB —— 若要达标需上述某项或多项。
## 10. AO 阶段 4 第三批：prune 57 个未打包内置扩展（`fe299f16` / `83dd8a7f`，2026-12-23）

- **依据**：31 §7.5 已批清单①「56 个未打包扩展」；核对生成树 `packages/workbench/extensions` 有 97 个目录，`EXTENSION_ALLOWLIST`（42 项，含 `node_modules` 占位）之外 **57 个未打包扩展**（共 30.7 MB：`bat, clojure, coffeescript, cpp, csharp, dart, fsharp, go, groovy, grunt, gulp, handlebars, hlsl, ipynb, jake, java, julia, latex, less, lua, make, markdown-math, mermaid-markdown-features, notebook-renderers, objective-c, pdf-preview, perl, php, php-language-features, powershell, pug, python, r, razor, restructuredtext, ruby, rust, scss, shaderlab, sql, swift, terminal-suggest, theme-abyss, theme-kimbie-dark, theme-monokai, theme-monokai-dimmed, theme-quietlight, theme-red, theme-solarized-dark, theme-solarized-light, theme-tomorrow-night-blue, types, vb, vscode-api-tests, vscode-colorize-perf-tests, vscode-colorize-tests, vscode-test-resolver`）。
- **动作**：`prune.globs` 为 57 个目录加 `extensions/<name>/**`（并移除该目录下 3 条冗余单文件条目）；删 10 个 seed 补丁（126 notebook-renderers、131/133–140 八个主题的 package.json）；`pnpm-workspace.yaml` 清掉 19 个已不存在目录的条目；**根 `package.json` devDependencies 增 `jsdom: ^28.1.0`** —— 原仅由 `notebook-renderers` 声明，删后 `probe-workbench-runtime-regressions` / `probe-workbench-wave3-migration` 报 `jsdom not found`（jsdom@28.1.0 仍在 pnpm store）。
- **结果**：materialize `upstream 7496 / pruned 14455 / patches 527（−10）/ newFiles 544 / forks 8 / transforms 46`；`dsh-upstream-verify ok:true`（compared 8039、patchFailures 0）；客户端 tsc 0；`dsh:quality` exit 0；`dsh-opt-gates ov-s4-c` **20/20 gates green**；重新 stage 140.7 MB、`build-plugin --no-probes` tgz **41,286,762 B / 2768 files** sha `e75db954…`（**与上一批持平**：这 57 个扩展原本就在 stage 的 `pruneExtensions` 中移除，不进 staged app；本批减的是生成树源码面 30.7 MB + 仓库 lock/workspace 条目）；desktop profile 重装 exit 0；`probe-installed-plugin-freshness` OK；`gen-ledgers` 更新。
- **距 AO 预算 31,739,511 B 仍差 9.55 MB**；剩余候选均为**在用的产品功能**，需拍板而非自动裁：`out/docpreview/runtime`（12.55 MB：`excel.js` 6.17 + `pdfjs/` 3.53 + `pdf.worker.min.mjs` 1.27 + `pdf.js` 0.66 + `office.js` 0.66 + `html.js` 0.26）为 Workbench 原生 PDF/Office/Excel/HTML 预览运行时（CDP docpreview 审计覆盖，未批删）；`extensions/node_modules/typescript` 13.58 MB（`typescript.js` 9.14 + `.d.ts` 3.78，JS/TS 语言服务必需）；`msalruntime.dll` 3.14 MB（microsoft-authentication 扩展）；`@vscode/ripgrep-universal/bin/win32-x64/rg.exe` 5.43 MB（搜索必需）；`out/vs/workbench/workbench.desktop.main.js` 15.08 MB。
## 11. AO 阶段 4 第四批：orphan-audit 适配 overlay 树并纳入 `dsh:quality`（`4afb443f`，2026-12-23）

- **问题**：`scripts/dsh-orphan-audit.mjs` 只用 `git ls-files`，overlay 换轨后 `packages/workbench` 成为物化生成树（未跟踪），审计把 workbench 源码/扩展/平台资产全统计为 0（`ownSrc=70`，全部 `[B]`/`[C]` 为 0）。
- **动作**：脚本增 `walkGeneratedWorkbench()`：存在 `packages/workbench` 时把未被 git 跟踪的生成文件并入 `tracked` 清单（排除 `node_modules`）；`dsh-quality.mjs` 在 `probe-groups` 后新增 `orphan-audit` 步骤（`node scripts/dsh-orphan-audit.mjs --out .build/orphan-audit.json`，只读报告、仅扫描失败非零）。
- **当前审计数字（物化树，2026-12-23）**：`tracked=15672 ownSrc=197`；`[A] 自有零引用死码 0`；**`[A] 仅探针/脚本引用 1`：`packages/workbench/src/vs/dsh/surfaces/settings/browser/dshIdeNls.ts`（5825 B，仅 3 个探针文件按路径读取做 i18n 镜像断言，无任何运行时 import）**；`[B]` 未打包扩展 **0/39**（allowlist 41 项里 `ms-vscode.js-debug`/`ms-vscode.js-debug-companion` 为打包后目录不在源码树）；`[B] dsh/icons` fork 23 包 49.10 MB / 非 fork 46 包 21.54 MB；平台资产 `build/{azure-pipelines,darwin,linux}` 0、`resources/{darwin,linux,server}` 仅余 fork 图标与 DSH 鲸鱼 `code.xpm`；**`[C]` stock Chat 672 files（476 .ts）7.58 MB，外部引用 33 文件/101 条 import**；`inlineCompletions` 3 files（外部引用 10）；`mcp` 11 files（外部引用 0）；R-22 stub 4570 B；`[D]` Workbench 测试 225 files 1.12 MB、构建脚本 332 files 3.15 MB、内置扩展 1611 files 9.06 MB。
- **验证**：`node scripts/dsh-quality.mjs` exit 0（日志含 `══ orphan-audit ══ tracked=15672 ownSrc=197`，`.build/orphan-audit.json` 写出）；`dsh-opt-gates ov-s4-d` **20/20 gates green**。
- **§7.5 清单状态**：① 未打包扩展/平台目录 **已做**（本轮批次 1、3）；② `dshIdeNls.ts`「改 2 个探针后删」**未做**（仅 5.8 KB，2 个探针仍读它；删除须同步改 `probe-workbench-wave3-migration.test.mjs` 与 `probe-wave4-ai-convergence.test.mjs`，后者在 `new-files/test/dsh-probes` 需重物化）；③ `contrib/chat`+`contrib/mcp` 评估**未做**（[C] stock Chat 672 files 7.58 MB 为仅列清单，未批删）。
## 12. AO 阶段 4 第五批：§7.5 ② `dshIdeNls.ts` 删除（`b4afdb03`）+ §7.5 ③ 评估结论（2026-12-23）

- **§7.5 ② 完成（`b4afdb03`）**：删除 Workbench 镜像 `dsh/workbench-overlays/new-files/src/vs/dsh/surfaces/settings/browser/dshIdeNls.ts`（5825 B；全仓运行时零 import，仅被 2 个探针按路径字符串读取）；同步改两个探针：`scripts/probe-workbench-wave3-migration.test.mjs` 去掉 mirror/key-identity 断言（保留 Host `catalog/src/10-i18n.ts` 的 `hostKeys.length > 20` 基本校验），`dsh/workbench-overlays/new-files/test/dsh-probes/probe-wave4-ai-convergence.test.mjs` 只对 `hostI18n` 断言（中文/英文标签与 key）。重物化：`upstream 7496 / pruned 14455 / patches 527 / newFiles 543（−1）/ forks 8 / transforms 46`；`verify ok`（compared 8038）；客户端 tsc 0；重新生成 ledgers（`stock-changes 166`、`workbench-boundary 7`）；`dsh:quality` exit 0；`dsh-opt-gates ov-s4-e` **20/20 gates green**；staged app 与已装 profile 中无 `dshIdeNls` 残留，`probe-installed-plugin-freshness` OK。
- **§7.5 ③ 评估（只测未删；未获删除批准）**：
  - `contrib/mcp`：11 个文件（8 个 .ts）0.1 MB；生成树里 **0 个外部文件引用**（`grep -rl contrib/mcp packages/workbench/src --include=*.ts`=0）；构建后 `out/vs/workbench/workbench.desktop.main.js` **不含** `mcpServerRequestHandler/mcpRegistryTypes/mcpTypesUtils/modelContextProtocol` 等符号（已被 SHARED 常量 tree-shake 掉，不在 tgz 影响面）；有 4 个 seed 补丁 `753/754/755/897`（`mcpRegistryTypes.ts / mcpServerRequestHandler.ts / mcpTypes.ts / mcpTelemetry.ts`，均为 seed 期删 import / 删类型校验类小改，对象只有它自己）。→ 结论：**可安全 prune（源码面 −0.1 MB、补丁 −4）；属 §7.5 ③「需评估」未批删条目，本轮只列不删**。
  - `contrib/chat`：672 个文件（476 个 .ts）8.0 MB；生成树里 **28 个外部文件引用**（`platform/chatContracts/common/agentHostStarter.config.contribution.ts`、`workbench/api/browser/mainThreadChat*.ts` 等 api 层）；→ 不可直接 prune，若要剥离须先处理这 28 处引用（§7.5 ③ 预估的「41 文件 / 136 条 import」在换轨后已收敛为 28 文件）。
- **阶段 4 预算态**：tgz 41,286,762 B（自 46,104,872 降 4.82 MB），30 余步门禁全绿；距 31,739,511 B 仍差 9.55 MB；其余可减项均为在用功能（docpreview runtime 12.55 MB、typescript 13.58 MB、rg.exe 5.43 MB、msalruntime.dll 3.14 MB、workbench.desktop.main.js 15.08 MB；gzip 实测贡献：workbench main 3.91、node_modules.asar 3.30、rg.exe 2.11、typescript.js 1.64、excel.js 1.32、msalruntime.dll 1.35 MB）——**需用户拍板，不擅自动**。
## 13. AO-17 P0 第一批：窗口注册表内核 + C1 窗口路由（`b771998d`，2026-12-23）

按 33 号方案 §5.1/§5.2 的「先落窗口注册表与 per-window presence（无行为破坏）」：

- **内核（纯，无 I/O）**：`packages/host/src/kernel/capability/window-registry.ts` — `createWindowRegistry()`：`apply(WindowEvent)`（`opened|ready|focus|blur|workspace-changed|closing|closed`；`windowId` 必填；重复 opened / 未知 id / closed 后事件 / 未知 type 均 `{ok:false,error}`，不抛）；窗口记录 `{windowId, workspace(归一化), focused, state, rendererPid, seq}`；focus 互斥（置一清余）；`normaliseWorkspacePath`（反斜杠→/、去尾斜杠、盘符小写、整串小写）；`route(target, {readOnlySafe})` 按 §5.2 优先级：**显式 windowId → 同 workspace 的 ready → 聚焦窗口 → （仅 readOnlySafe）任一 ready 窗口 → null**；给了 workspace 而无匹配 ready 时非只读调用必须 null（不静默跨窗）；未知显式 windowId 也不回退。
- **C1 路由**：`dshProtocol.DSH_SESSION` 增 `windowEvent: /dsh-ide/ide/window`、`windowList: /dsh-ide/ide/windows`（改名避开 `probe-session-paths` 对已退役 `ws:` 前缀的正则，原先叫 window/windows 会被 `ws:` 误伤）；`scripts/gen-peer-paths.mjs` 重生成 `packages/host/src/adapters/dsh-channel/paths.ts`（15 routes）；`probe-session-paths`/`probe-protocol-single-source` 通过。
- **Host adapter**：新增 `packages/host/src/adapters/dsh-channel/window-routes.ts`（`createWindowRouteHandlers({admitsLaunch, registry})`：POST windowEvent / GET windowList；鉴权同 admitsLaunch；body 走共享 `readJsonText` 网关（415/413/400）；`sendJson` 返回 200/400；无 registry 503）；`session.ts` 注册两条路由并用 `catchAsync` 包装。`kernel/create.ts` 暴露 `windows`；`attach.ts` 把 `launch.windows` 作为 `windowRegistry` 传给 `createSession`。
- **探针**：新增 `packages/host/scripts/probe-window-registry.test.mjs`（内核 lifecycle/focus/workspace 归一化/路由优先级 + HTTP 路由 200/400/405）；`probe-behavior-baseline.test.mjs` 的 `SESSION_PATHS` 冻结 key 集加 `windowEvent`/`windowList`（C1 契约表 additive 扩展，注释更新）。
- **门禁修复**：`probe-reversibility-ledger.test.mjs` 的 `heapMb` 从精确相等改为 ±2 MB 容差（Q53 自述 heapUsed ±1–2 MB 噪声；基线 7→稳定 8，非泄漏）。`probe-reversibility-audit` 通过（window-routes 无裸 listener；改走 readJsonText）。
- **验证**：materialize ok（newFiles 543、patches 527、upstream 7496 / pruned 14455）；`dsh-upstream-verify ok`；host tsc 0；`dsh:quality` exit 0；`dsh-opt-gates ov-p0-a` **20/20 gates green**；`build-plugin --no-probes` → tgz **41,289,614 B / 2770 files** sha `912967db…`（+2,852 B，新增内核/路由/探针）；desktop profile 重装 OK；gen-ledgers 重新生成（protocol-truth 31）。
- **P0 仍未做（后续）**：① **集中式派发器**（把 inbox 长轮询从每个 renderer 上移到 IDE main 唯一消费者，带 `target{windowId,workspace}`、`required:'ui'|'headless'|'any'`、`correlationId`＋超时、workerId 校验）；② **IDE main 侧窗口注册表上报**（BrowserWindow 创建/ready/focus/blur/workspace-changed/closing/closed 时 POST C1 windowEvent；`windowId` mint）；③ per-window presence / auto-context 按 workspace 匹配、`ide.context.dirty` 带 windowId；④ `/launch` 支持 `{workspace,newWindow?,background?,focus?}` → 返回 windowId；同 folder 二次 openIde 聚焦已有窗、`--new-window` 强制新窗；⑤ 多窗探针（交叉调用不串窗等）与 S2/S3 基线。
## 14. AO-17 P0 第二批：IDE main 窗口上报 + 阶段 4 裁剪后的 gulp 打包修复（`7c61de3e` / `164da883`，2026-12-23）

### 14.1 IDE main → Host 窗口注册表上报（`7c61de3e`）
- `dsh/workbench-overlays/new-files/src/vs/platform/dsh/electron-main/dshLink.ts`：新增 `reportWindowEvent(event)`（POST `DSH_SESSION.windowEvent` = `/dsh-ide/ide/window`，JSON header；401 失效缓存并抛错；!ok 抛错）。
- `.../electron-main/dshMainService.ts`：构造器在 `dsh-parent-pid` 分支调用 `watchWindows(windowsMainService)`：订阅 `onDidOpenWindow`（→`opened`，`focused:win.isFocused()`）、`onDidSignalReadyWindow`（→`ready`，`rendererPid:webContents.getOSProcessId()`；给 `win` 挂 `focus`/`blur` 监听 → `focus`/`blur` 事件）、`onDidDestroyWindow`（→`closed`）。`reportWindow(window,type,extra)` 以 `windowId: win:<window.id>` 上报，workspace 取 `openedWorkspace` 的 `uri.fsPath`（单文件夹）或 `configPath.fsPath`（多根）；所有上报 `.catch` 仅 trace，不抛不阻塞窗口。
- 探针：`dsh/workbench-overlays/new-files/test/dsh-probes/probe-dsh-window-reporting.test.mjs`（源码门：订阅/上报/协议路径各断言）。
- 验证：materialize/verify ok；客户端 tsc 0；`dsh:quality` exit 0；`dsh-opt-gates ov-p0-b` 20/20。

### 14.2 阶段 4 裁剪后的 gulp 打包修复（`164da883`，由 AO-17 改动进入真实产物需重打包暴露）
- **问题 1**：`gulpfile.ts` 用 `glob.sync('gulpfile.*.ts')` 加载所有 gulpfile；`build/gulpfile.vscode.linux.ts`（patch 032）模块加载即 import `./linux/dependencies-generator.ts` 与 `./linux/{debian,rpm}/dep-lists.ts`，而阶段 4 第一批把 `build/linux/**` prune 了 → `ERR_MODULE_NOT_FOUND`。**修复**：把 `build/linux/**` 从 `prune.globs` 移回（9 文件 0.04 MB，上游 `build-repo-root-depth` 转换与 087 补丁语义仍需它）。
- **问题 2**：`build/gulpfile.extensions.ts`（patch 028）硬编码 42 个扩展 tsconfig，含已 prune 扩展 → `Cannot read …/extensions/grunt/tsconfig.json`。**修复**：生成树 `compilations` 数组末尾追加 `.filter((tsconfigFile) => fs.existsSync(path.join(root, tsconfigFile)))`，并重生成 patch 028。
- **问题 3**：`build/lib/extensions.ts`（patch 049）`esbuildMediaScripts` 列了 `ipynb/markdown-math/notebook-renderers/pdf-preview` 等已 prune 扩展的 esbuild 脚本 → `compile-extension-media-build` 报 `esbuild.webview.mts` MODULE_NOT_FOUND。**修复**：数组末尾追加 `.filter(({ script }) => fs.existsSync(path.join(extensionsPath, script)))`，并重生成 patch 049。
- **结果**：materialize `upstream 7496 / pruned 14446（+9）/ patches 527 / newFiles 544 / forks 8 / transforms 46`；`verify ok`；重装依赖后 `pnpm run gulp vscode-win32-x64-min` **exit 0（2.12 min）**；`dsh-stage-slim-app` → staged **140.7 MB**；`build-plugin --no-probes` → **tgz 41,288,937 B / 2770 files** sha `df9476c0…`；desktop profile 重装 exit 0；`dsh:quality` exit 0；`dsh-opt-gates ov-p0-c` **20/20 gates green**。
- **产物确认**：新 gulp 的 `packages/host/app/out/mainImpl.js`（mtime 01:45Z）含 `watchWindows` / `reportWindowEvent` / `windowEvent` / `/ide/window` / `onDidOpenWindow` / `onDidSignalReadyWindow`；`workbench.desktop.main.js` 含 `windowEvent`。

### 14.3 AO-17 P0 待做（后续）
集中派发器（inbox 长轮询上移到 IDE main 单消费者，job `target{windowId,workspace}` / `required:'ui'|'headless'|'any'` / `correlationId`+超时 / `workerId` 校验）；IDE main 侧多窗 `newWindow` 参数与 `windowId` mint（现用 `win:<id>`）；per-window presence/auto-context 按 workspace 匹配、`ide.context.dirty` 带 windowId；`/launch` 多窗参数；多窗探针与 S2/S3 基线。
## 15. AO-17 P0 第三批：集中式派发器内核 + inbox target/required/workerId（`43fb91eb`，2026-12-23）

### 内核派发裁定器（纯）`packages/host/src/kernel/capability/dispatcher.ts`
- `decideDispatch(job, windows) → {kind:'window', workerId:'win:<windowId>', window, reason} | {kind:'headless', workerId:'headless:<kind>', reason} | {kind:'error', code, error}`；分类表 `READ_ONLY_SAFE_CAPABILITIES`（diagnostics/buffers/context/testFailures/searchView/scmStatus/terminalTail）与 `UI_CAPABILITIES`（showDiff/bus/format/openFile）；`workerIdForWindow`/`headlessWorkerId`。
- **裁定顺序（按 33 §5.2/§5.3）**：`required:'headless'` 硬要求最先（绝不送窗口；UI-only 能力 + headless → `target-unavailable`）→ 显式 `target.windowId`（未 ready/未知 → `target-unavailable`，不回退）→ `target.workspace` 同 workspace ready（聚焦者优先，否则 seq 最小；无匹配 → `target-unavailable`，不静默跨窗）→ 无 target 取聚焦 ready → 只读安全能力回退任一 ready（seq 最小）→ 余下：UI 能力无窗口 → `no-window`；其它 → `no-window-for-capability`。
### inbox 扩展 `packages/host/src/kernel/capability/inbox.ts`
- job 增 `target?: {windowId?, workspace?}`、`required?: 'ui'|'headless'|'any'`（ask 的 exec 参数传入，归一化后进 `toJobView`/HTTP wire；非法值丢弃）。
- `take(timeoutMs, {workerId?})`：把 `workerId` 记到 job；`complete({id, ok, value, error, workerId?})` 校验：`workerId` 不匹配 → `{ok:false,error:'workerId mismatch…'}`，不结算；未记 workerId 时首次 complete 补记。
- `session.ts` inbox GET 路由：`workerId` query 透传 `take`；wire 带 `target`/`required`（有则带）。
- 探针 `packages/host/scripts/probe-window-dispatcher.test.mjs`：裁定矩阵全分支 + inbox target/required 往返 + 错 worker 拒结算 + 归一化 + 与 window-registry `list()` 协作。
- 验证：host tsc **0**；3 个 inbox 既有探针（inbox / state-machine / backpressure）全 ok；`build-host` ok；`dsh:quality` exit 0（重装 profile 后）；`dsh-opt-gates ov-p0-d` **20/20 gates green**；tgz **41,291,459 B / 2771 files**

### AO-17 P0 仍未做（需继续）
- IDE main 侧真正成为唯一消费者：main 调 inbox 并用 `decideDispatch` 把 job 经 IPC 派给目标 renderer（带 `correlationId` + 超时），结果回 main 统一 `reportCapabilityResult`（workerId）；renderer 侧 `DshCapabilitiesContribution` 改为 IPC 收活；`required:'headless'` 的 headless 执行器（P1 模型 B 挂钩）；per-window presence / `ide.context.dirty` 带 `windowId`；`/launch` 多窗参数 `{workspace,newWindow?,background?,focus?}`→`windowId`；多窗端到端探针（交叉调用不串窗、关 A 窗 B 正常、focus 切换 auto-context 对应窗口）。
## 16. AO-17 P0 第四批：IDE main 成为 inbox 唯一消费者（中央派发接线，`a4c7b4fe`，2026-12-23）

按 33 号方案 §5.3 把 inbox 长轮询从 renderer 上移到 IDE main：

- **协议** `dshProtocol.ts`：新增 `DSH_CAPABILITY_DISPATCH_CHANNEL='dsh-ide:capability-dispatch'`、`DSH_CAPABILITY_RESULT_CHANNEL='dsh-ide:capability-result'`、`DSH_CAPABILITY_WORKER_READY_CHANNEL='dsh-ide:capability-worker-ready'`；`IDshIdeCapabilityJob` 加 `target?`/`required?`；`IDshMainService` 加 `noteWorkerReady(workerId)` / `acceptCapabilityResult(workerId, payload)`。
- **main 派发器纯模块** `dsh/workbench-overlays/new-files/src/vs/platform/dsh/electron-main/dshCapabilityDispatcher.ts`：`decideDshDispatch(job, windows)`（顺序同 Host 内核：headless 优先 → 显式 windowId → 同 workspace → 聚焦 → 只读安全回退 → typed 错误）；`createDshCapabilityDispatcher({windows, send, report, log?, timeoutMs?})`：`dispatch(job)`（去重、错误直接上报、`headless` 在 P1 执行器落地前显式报错、发送带 `correlationId`、20 s 超时兜底上报）、`acceptResult(workerId, payload)`（workerId 不匹配/未知或过期 job 拒绝）、`snapshot()`。
- **`DshMainService`**：构造器 `dsh-parent-pid` 时 `startCapabilityDispatch(windowsMainService)`——创建 dispatcher（`windows: readyDispatchWindows` = `win.isReady && window.win` 的 `{windowId:'win:<id>', workspace, focused}`；`send: target.send(DSH_CAPABILITY_DISPATCH_CHANNEL, job)`；`report: dshLink.reportCapabilityResult`）；单循环仅当 `workerReady.size > 0` 才 `pollCapability(25_000)` 并 `dispatcher.dispatch(job)`；`noteWorkerReady(workerId)`；`acceptCapabilityResult(workerId, payload)`；`onDidDestroyWindow` 清除 `workerReady`。
- **`app.ts`**（patch 174）：`initChannels` 里 `validatedIpcMain.on(DSH_CAPABILITY_WORKER_READY_CHANNEL / DSH_CAPABILITY_RESULT_CHANNEL)` → `windowsMainService.getWindowByWebContents(event.sender)` 得窗 → `dshMainService.noteWorkerReady('win:<id>')` / `acceptCapabilityResult('win:<id>', payload)`。
- **`ipcMain.ts`**（patch 167）：`validateEvent` 通道白名单加入三条新 channel（否则 `validatedIpcMain` 拒绝）。
- **renderer** `dshCapabilities.contribution.ts`：删除自轮询 `startLoop()`（不再调 `pollCapability`/`reportCapabilityResult`），改为 `startDispatchListener()`：`ipcRenderer.on(DSH_CAPABILITY_DISPATCH_CHANNEL, …)` 执行 `this.handlers.execute(capability, args)` 后 `ipcRenderer.send(DSH_CAPABILITY_RESULT_CHANNEL, {id, ok, value|error})`；构造时 `ipcRenderer.send(DSH_CAPABILITY_WORKER_READY_CHANNEL)`；移除 `loopGeneration`/`sleep`/`dispose`。
- **探针** `packages/workbench/test/dsh-probes/probe-dsh-capability-dispatcher.test.mjs`：纯逻辑（决策顺序、发送、错 worker 拒绝、超时上报、headless 显式报错、错误传播）+ 源码接线门（main/app/contribution/protocol/ipcMain）。
- **验证**：物化 verify ok（patches 527 / newFiles 546）；客户端 tsc **0**；`dsh:quality` exit 0；`dsh-opt-gates ov-p0-e` 与重打包后 `ov-p0-f` **20/20 gates green**；gulp `vscode-win32-x64-min` exit 0（1.38 min）；stage 后 `build-plugin --no-probes` → tgz **41,293,504 B / 2771 files** sha `e7cc69ad…`；desktop profile 重装 OK；**产物确认**：`workbench.desktop.main.js` 与 `out/mainImpl.js` 都含三条 channel，`mainImpl.js` 含 `pollCapability`/`decideDshDispatch`。
- **踩坑**：`dshMainService.ts` 初版留了未读的 `windowsMainService` 字段（TS6133），删掉后 tsc 0；`app.ts` 修改被重物化冲掉（它是 patch 174 目标）→ 重新应用并重生成 patch 174；`ipcMain.ts` 白名单由 patch 167 维护，重生成。

### AO-17 P0 剩余（后续）
- headless 执行器（P1 模型 B 挂钩）、per-window presence / auto-context 按 workspace、`ide.context.dirty` 带 windowId、`/launch` 多窗参数、多窗端到端探针与 S2/S3 基线；以及真机手动验收（用户）。
## 17. AO-17 P0 第五批：`/launch` 多窗口参数（`d272fde5`，2026-12-23）

按 33 号方案 §5.4 `/launch` 参数扩为 `{ workspace, newWindow?, background?, focus? }` → `{ windowId?, pid, reused }`：

- **协议面**：`parseOpenBody`（`open-path.ts`）接受可选 `newWindow:true` / `background:true`（严格 boolean）；**旧 body 返回形状逐字节不变**（`{app,path,focus,openSettings}`），只有出现新字段时才附带。
- **路由** `open-routes.ts`：把 `newWindow`/`background` 透传给 `start('web', {...})`；成功响应在 `outcome.windowId` 存在时附带 `windowId`（响应其它字段不变）。
- **`controller.ts` `start()`**：`startOptions` 加 `newWindow?: boolean, background?: boolean`；`newWindow` 为真时在 `extraArgs` 追加 `--new-window`（IDE CLI 既有的 `args['new-window'] → forceNewWindow` 语义，可对同一 folder 开第二窗）；`background` 追加 `--dsh-background`；**`newWindow` 绕过 `isEnsureOnlyFocus` 短路**（`!openSettings && !newWindow && isEnsureOnlyFocus(...)`），使 live 状态下 `{path, newWindow:true}` 真正会 spawn CLI 打开新窗而不是被 ensure-only 吞掉。
- **argv**：`platform/environment/common/argv.ts`（patch 192）与 `platform/environment/node/argv.ts`（patch 193）声明 `dsh-background` 布尔标志；两个 patch 从物化树 diff 重生成（仅多 2 行新增，其余 hunk 不变）。
- **探针**：`packages/host/scripts/probe-launch-multiwindow.test.mjs`（parseOpenBody 新旧形状、转发字段、controller 的 `--new-window`/`--dsh-background`/短路条件、argv 声明）；`probe-launch-reuse.test.mjs` 原断言 `/!openSettings && isEnsureOnlyFocus/` 更新为 `/!openSettings && !newWindow && isEnsureOnlyFocus/`（跨文件契约变化）。
- **验证**：物化 verify ok（patches 527 / newFiles 546）；host tsc **0**、client tsc **0**；`dsh:quality` exit 0；`dsh-opt-gates ov-p0-g` **20/20**；重新 gulp `vscode-win32-x64-min` exit 0（1.35 min）→ stage → tgz **41,293,812 B / 2771 files** sha `2e4ff0d7…`；desktop profile 重装 OK；重打包后 `dsh:quality` exit 0、`ov-p0-h` **20/20**。产物 `out/mainImpl.js` 含 `dsh-background` 与 `newWindow`。

### 说明 / 未完成
- `background:true` 目前只**传到 IDE 窗口层**（argv 标志已声明、main 已 `--dsh-background`），**窗口“不抢焦点”的消费尚未实装**（窗口层 `window.focus()` 有 10 处条件聚焦调用，需独立改窗口创建/聚焦路径）；`focus:false` 在 open-routes 里仍是 `forceFocus = parsed.focus === true` 即缺省 false 的既有语义。
- 仍未做：同 folder 二次 openIde **聚焦已有窗**（现在 open-folder 在 live 时走 CLI —— 已有窗的聚焦由 IDE 的 `windowsMainService.open` 决定）；`--new-window` 的端到端多窗实测；`windowId` 目前仅 Host 端透传（`start()` 尚无返回值带 windowId 的来源，需从窗口注册表回填）；per-window presence / auto-context 按 workspace；多窗端到端探针；S2/S3 基线；真机手动验收（用户）。
## 18. AO-17 P0 第六批：per-window auto-context 路由（`64a2f387`，2026-12-23）

按 33 §5.2「auto-context / ide.context：按 DSH 会话 workspace 匹配窗口；`ide.context.dirty` 带 windowId」：

- **renderer** `dshEditorContextBridge.ts`：发 `ide.context.dirty` 时带 `windowId: getActiveWindow().vscodeWindowId`（已证实 `windowsMainService: configuration.windowId = window.id`，即主进程 BrowserWindow id）与首个 workspace folder 的 `fsPath`。
- **协议** `IDshIdeNotifyEvent` 增可选 `windowId?: number` / `workspace?: string`；`inbox.notify(body)` 透传（`Number.isInteger(windowId)` 才收、非空 `workspace` 才收，否则事件保持最小 `{kind}`）；`subscribeNotify` 的 listener 类型同步。
- **auto-context**：记住最近一次 dirty 的 `windowId` / `workspace`；`refresh()` 的 `inbox.ask('ide.context', args, exec)` 在已知 windowId 时带 `target: { windowId: 'win:<n>', workspace }` —— main 派发器（§16）据此把 `ide.context` 只发给该窗口；未知时不变（走 focused-window 回退）。
- **探针** `packages/host/scripts/probe-auto-context-window-target.test.mjs`：inbox.notify 透传与最小化、auto-context 两次 dirty（win:7 + workspace → win:9 保留 workspace）。注意 dirty 门有 400 ms（`CONTEXT_DIRTY_MIN_MS`），探针需等过该门。
- **验证**：host tsc 0、client tsc 0；6 个既有 auto-context/inbox 探针全过；`dsh:quality` exit 0；`dsh-opt-gates ov-p0-i`（host 改动）与重打包后 `ov-p0-j`、host dist 重建后 `ov-p0-k` 均 **20/20 gates green**；gulp `vscode-win32-x64-min` exit 0（1.33 min）→ stage → tgz **41,294,036 B / 2771 files** sha `38c4da95…`；desktop profile 重装 OK；产物 `workbench.desktop.main.js` 含 windowId dirty 通知、`dist/adapters/dsh-channel/auto-context.js` 含 `win:`/`lastDirtyWindowId`（host dist 曾遗漏 → `build-host` 重建后补齐、freshness 重装 OK）。

### 未完成（AO-17 P0 剩余）
- per-window **presence**（inbox presence 仍是单布尔/presenceListeners 兼容层）+ `headlessReady`；同 folder 二次 openIde 聚焦已有窗；`--new-window` 端到端多窗实测；`windowId` 从 `start()` 回填响应；`background` 不抢焦点窗口层消费；`ide.context` 结果带 windowId 回显；多窗端到端探针与 S2/S3 基线；真机手动验收（用户）。
## 19. AO-17 P0 第七批：per-window presence（`d09fa942`，2026-12-23）

按 33 §5.3「presence：由单布尔改为 per-window + `headlessReady: boolean`；`presenceListeners` 兼容层保留到切换完成」：

- **inbox 内核** `inbox.ts`：新增 `windowPresence: Map<workerId, lastTakerAt>`；`take(timeoutMs, {workerId})` 记录该 worker 的 presence；新 API `presenceSnapshot()` → `{live, windows:[{workerId, live}], headlessReady:false}`、`subscribeWindowPresence(listener)`、`snapshot()` 附带 `windows` 与 `headlessReady:false`；`dispose()` 清空 per-window 表。**旧 `subscribePresence(live:boolean)` / `isLive()` 语义不变**（兼容层保留）。
- **诊断** `/dsh-ide/ide/windows`（window-routes.ts）：响应带 `presence`（收 `inbox.presenceSnapshot()`；无 inbox 时省略）；session.ts 传 `presence` provider。
- **探针** `packages/host/scripts/probe-inbox-window-presence.test.mjs`：新鲜 inbox 空存在；`take(workerId)` 两个窗口独立追踪；匿名 take 不造窗口；旧 boolean 订阅不变；dispose 清空。
- **验证**：host tsc 0；既有 inbox/window 探针 5 个全过；`dsh:quality` exit 0（重打 tgz+重装 profile 后）；`dsh-opt-gates ov-p0-l` **20/20 gates green**；tgz **41,294,653 B / 2771 files** sha `ec27fb2a…`（+617 B）。

### AO-17 P0 剩余（如实）
- 同 folder 二次 openIde 聚焦已有窗、`--new-window` 端到端实测、`windowId` 从 `start()` 回填、`background` 不抢焦点窗口层消费、`ide.context` 结果带 windowId 回显、多窗端到端探针与 S2/S3 基线、`headlessReady` 真实来源（P1）、真机手动验收（用户）。
## 20. AO-17 P0 第八批：`/launch` 响应回填 `windowId`（`e2b1e9b1`，2026-12-23）

- `createOpenRouteHandlers(deps)` 增可选 `windowRegistry`（`session.ts` 传 `options.windowRegistry`）；`/launch` 成功且 `outcome.windowId` 缺失时，用 `windowRegistry.route(path ? {workspace:path} : {}, {readOnlySafe:false})` 解析同 workspace / 聚焦的 ready 窗并回填响应 `windowId`（try/catch 静默，纯诊断字段）。
- `probe-launch-multiwindow.test.mjs` 断言更新（`...(windowId ? { windowId } : {})`、`windowRegistry.route(path ? { workspace: path } : {}`）。
- 验证：host tsc 0；quality exit 0；`ov-p0-m` 与重打包后 `ov-p0-n` **20/20 gates green**；tgz **41,294,797 B / 2771 files** sha `a8e04971…`；profile 重装 OK。
- 仍未做：同 folder 二次 openIde 聚焦已有窗、`--new-window` 端到端、`background` 焦点消费、`ide.context` 结果回显 windowId、多窗端到端探针、S2/S3 基线、P1 headless（真机验收归用户）。
## 21. AO-17 P0 第九批：离线多窗派发端到端探针（`a371600a`，2026-12-23）

- 新增 `packages/host/scripts/probe-multiwindow-dispatch-e2e.test.mjs`：把**真实** Host `createInbox` + `createWindowRegistry` + IDE main 的 `decideDshDispatch`（导入 materialized workbench 的 `dshCapabilityDispatcher.ts`）接到两个模拟 renderer 窗口（win:1=C:/Work/A 未聚焦、win:2=C:/Work/B 聚焦）。
- 断言：① `target.workspace` C:/Work/A → 只到 win:1（win:2 未收到）；② 无 target → 聚焦的 win:2；③ 显式 windowId win:1 胜过聚焦；④ 无聚焦窗口时只读能力回退任一 ready（reason=read-only-fallback）；⑤ `closing` win:1 后 workspace A 的 ui 作业 → typed `target-unavailable`，**绝不静默落到 win:2**。结果通过 `inbox.complete` 回到 Host ask 等待者。
- 验证：`dsh:quality` exit 0；`dsh-opt-gates ov-p0-o` **20/20 gates green**。
- 仍未做：真机多窗端到端（需用户手动）。
## 22. AO 阶段 2（BC-1）与 `--dsh-background` 焦点消费：入口勘察（未改代码，2026-12-23）

下一批施工前的只读事实，不改变任何代码：

### 22.1 BC-1（overlay 分叉 `dsh/client/modules`）入口事实
- `dsh/client/modules`：`src/` 16 个 ts（合计 181,186 B），`src/index.ts` 1348 行（`/plugins` 路由、combo 组合、chunk/asset 服务、`compose()` 构建 `WebBootGraph`、`buildBatch(phase, records, sourceMapOf)`、`PARSER_PRELOAD_IDS` bootstrap、`application` 其余）；`src/client/manifest.ts` 580 行（`WebBootBatchPhase = 'bootstrap' | 'application'`、`WebBootBatch{phase,url,rev,entries}`、`WebBootEntry.immediately`）；`src/client/system.ts` 36977 B（`prefetch`/`import`/`loadCache`/`bootstrapIds`）。
- **当前不在 overlay 分叉集**：`dsh/ide-overlays/client-overlays.json` 的 23 个包无 `modules`；`client-baseline.json`（82 包）**有** modules 基线（`.build/dsh-upstream` 与 `.build/dsh-source` 都在）。
- overlay 工具链可直接支持新增包：`gen-client-overlays.mjs` 从 `dsh-client-delta` 的 delta 自动发现改动包并写 registry（需加 `PACKAGE_REASONS.modules` / `FILE_REASONS` 文案）；`sync-client-overlays.mjs` 把 live `dsh/client/**` 复制到 `dsh/ide-overlays/client/**`（只列 registry 行）；`build-dsh-client.mjs` 用 `--only a,b` 可只重建指定包 lib；`lib-manifest.json` 的 `sources` 按 registry 分 in-tree/host。
- **待改点（BC-1 方向）**：`compose()` 里 `application` 批次把所有非 bootstrap 非 script-isolated 的插件都塞进 application phase（`partitionComboRecords` 后 `buildBatch('application',…)`）——「非首屏插件延迟 / 预加载」要在 `compose()` 或 `buildBatch` 层面加 phase/调度策略，同时 `WebBootBatchPhase` 类型与 manifest/bootstrap HTML 的消费方需同步（`client/web` 的 `boot.ts` / `boot-client.ts` 是渲染端读取处）。
- 预期收益仍按 31 §5：`dshUsable` −0.4–1.2 s（92 个请求并发累计 6.4 s、最大 444 ms，两个非首屏推荐插件各 ~440 ms）；施工后须 3 轮复测 + CDP 六审计 + 真机。**本轮未动。**

### 22.2 `--dsh-background`（不抢焦点）窗口层消费的落点勘察
- `--dsh-background` 已由 patch 192/193 声明、`controller.start(...background)` 已传 `--dsh-background`；**窗口层尚未消费**。
- `windowsMainService.ts`（patch 241，1895 行）里的 `focus()` 调用点：297（openExistingWindow）、403/416/433/441（多窗聚焦选择）、517（chat request window）、758（doFocus…）、764、1455（扩展宿主 reload）、1566（`if (!options.forceNewWindow && !options.forceNewTabbedWindow)` 时 `window.focus()`）；共 10 处。
- `windowImpl.ts`（patch 239）的 `focus(options?: {mode:FocusMode})`（`Transfer` → `doFocusWindow`；`Force` macOS `app.focus({steal:true})`）与 `isHiddenWindowMode(environmentMainService)` 早退可作拦截点（读 `environmentMainService.args['dsh-background']` → 跳过 focus）。
- 建议最小实现：在 `windowImpl.focus()` 入口（或 `doFocusWindow`）检测 `args['dsh-background']` 为 true 时直接 return（不 steal），新窗口创建路径（`openFirstWindow` 的 `windowsMainService.open` 后）也要避免 `show()` 抢焦点——这需要确认 `windowImpl` 的 `_win.show()` 路径（377/1414 等）是否可改 `showInactive`。**本轮未动。**
## 23. AO-17 P0 第十批：`--dsh-background` 窗口层消费（`14f222db`，2026-12-23）

补上第 17 批（§17 说明未完成）的「不抢焦点」消费：

- **`windowImpl.ts`（patch 239 重生成，+3 hunk，原 hunk 保留）**：
  - `focus(options)` 入口：`if (this.environmentMainService.args['dsh-background'] === true) return;`（在 `isHiddenWindowMode` 早退之后）——不为后台启动的窗口抢焦点（覆盖 `windowsMainService` 的 10 处 `window.focus()` 调用）。
  - 构造函数：`const dshBackground = args['dsh-background'] === true; if (dshBackground) options.show = false;`——创建时不显示（不抢焦点）。
  - `setReady()`：`if (args['dsh-background']===true && this._win && !this._win.isVisible()) this._win.showInactive();`——就绪后以 `showInactive` 显示窗口（不激活）。
- **探针** `packages/host/scripts/probe-dsh-background-window.test.mjs`：focus 早退、show=false 构造、showInactive 就绪、argv/controller 已接线。
- **验证**：client tsc 0；materialize verify ok（patches 527 / newFiles 546）；`dsh:quality` exit 0；`ov-p0-p` 与重打包后 `ov-p0-q` **20/20 gates green**；gulp `vscode-win32-x64-min` exit 0（1.35 min）→ stage → tgz **41,295,082 B / 2771 files** sha `73d4d25e…`；desktop profile 重装 OK；产物 `out/mainImpl.js` 含 `showInactive` 与 `dsh-background`。

### 仍未做
- 真机多窗 + 后台启动手动确认（`--dsh-background` 实际不抢焦点，用户）；同 folder 二次 openIde 聚焦已有窗；多窗 `screen` 端到端。AO-17 P1/P2、AO 阶段 2/3/5、AO-16 余项、§7.5 ③ `contrib/mcp` 待拍板、tgz 差 ~9.55 MB、35 Phase 2 出口。
## 24. AO 阶段 2（BC-1）落点勘察续：IDE 侧 shell 与 `dshNativeShell` 的真实消费点（2026-12-23，未改代码）

续 §22.1，第 2 轮只读勘察补齐 BC-1 的「IDE 侧」链路：

- **`dshBootHtml.ts`（overlay new-file）**：`extractDshShellBoot(html, baseUrl, manifest)` 从 `__DSH_BOOT__` 取 `scriptUrl`（`/assets/index-*.js`）、`styleUrl`、`injections`，并用 `findBootstrapUrl(manifest, baseUrl)` 取 **第一个 `phase === 'bootstrap'` 的 batch 的 `url`** 作为 `bootstrapUrl`（`@deepseek-ai/dsh-client-modules` 包，用 `__ModuleLoader__` 工厂注册）。`filterDshBootHtml` 只改 `entries` 与 `batches[].entries`（剔除 DSH_BOOT_MODULES_TO_REMOVE），**batch url 保持字节一致**（Host 按精确 URL 供 combo）。
- **`dshOrigin.boot()`**（IDE main，覆盖 `POST /dsh-ide/...` 之前的 peer）：`render` → `filterDshBootHtml` → `extractDshBootManifest` → `extractDshShellBoot` → `IDshShellBoot{manifest, injections, bootstrapUrl, scriptUrl, styleUrl}` → 随 `IDshBootPayload.shell` 下发。
- **IDE 渲染侧 `dshNativeShell.ts`**（overlay new-file，641 行）：`loadBundle(url)` 对 combo（`multiModuleComboEntries`）做「干净批直载 Host 精确 combo → 含 in-tree 包的混合批**按 entry 拆开**逐条加载（本地 in-tree lib 优先）」，**不重写 combo 串**。启动序列：`loadScript(bootstrapUrl)` → `loadScript(scriptUrl, true)`（Host 官方 shell `/assets/index-*.js`）→ 等待 `__DSH_BOOT_READY__`。
- **Host 官方 shell `dsh/client/web/src/boot.ts`（dsh-v0.3.0-rc.4）**：`AppWebEntry.run()` → `prefetchImmediateTier(modules)` = `manifest.plugins.filter(row => row.immediately).map(row => modules.prefetch(row.id))`（只预取 `immediately` 行）→ `bootClient(...)` → `mountClient(...)`；`dispose()` 收口。
- **结论（BC-1 的可落地切口，按此前的「允许 overlay 分叉 `dsh/client/modules`」）**：
  1. `dsh/client/modules/src/index.ts` 的 `compose()` 目前把所有非 bootstrap、非 script-isolated 插件压进 `application` 批（`partitionComboRecords`→`buildBatch('application',…)`）；「非首屏插件延迟」需在 `compose()`/`buildBatch` 增加 tier（如 `deferred`）或**不并入 application 批**，同时 `WebBootBatchPhase`（`manifest.ts` 类型）与 Host shell `boot.ts` 的 `prefetchImmediateTier`/`bootClient` 需允许 deferred 行（或依赖 `modules.prefetch` 的新 tier）。
  2. IDE 侧的 `dshNativeShell.loadBundle` 与 `dshBootManifest` 目前假定 batch url 精确不变；若新增 phase，需同步 `findBootstrapUrl`（只认 bootstrap）与 `dshNativeShell` 的拆分/加载逻辑（混合批拆开加载已存在，可复用）。
  3. 施工顺序建议：先在 `dsh/client/modules` 源码（overlay 新分叉包，需 `gen-client-overlays` 加 `modules` → 24 包）加 deferred tier + Host shell 消费 + 重建 `lib`（`build-dsh-client --only modules`）；再 3 轮复测 `dshUsable` + CDP 六审计 + 真机。
- **风险**：改 `compose()` 的批划分会改变 `batches[].url` 内容（Host 服务按 `this.responses` 的 exact artifact URL），需服务端同时按新 artifact 生成；`boot.ts` 是 Host 包（不是本仓 fork），改它等于新增 **`dsh/client/web`** 分叉包（不在 23 包）→ 需评估是否改为只改 `modules` 侧并由 IDE 的 `dshNativeShell` 延迟加载 `deferred` 行（不改 Host `boot.ts`）。**本轮未动代码，仅登记。**

### 长期基线刷新（阶段 5）本轮评估
- `scripts/dsh-opt-baseline.recorded.json`（label `closeout-p01c`，recordedAt 2026-12-21T02:55Z，tgz 31,739,511 B / inTreePackages 14）未刷新；`--record` 需 `.build/opt/connected/report.json`（**现为 2026-12-20 14:52Z 旧文件**）+ `.build/opt/cdp/report.json`（2026-12-23 00:39Z，CDP 七审计 ok）+ gates 目录。由于 connected 需真实 Desktop 长时采样（用户 Desktop 同时运行会污染口径，之前已记录），**本轮未运行 `--record`**，留待用户空闲时段或约定口径后刷新。
## 25. AO-16 剩余项：`workbench.action.configureLocale` 的 IDE 壳 gate（patch 902，2026-12-23）

- **新增 overlay patch `902`**（`manifest.json` 注册，patches 527→**528**）：`src/vs/workbench/contrib/localization/common/localizationsActions.ts` 的 `ConfigureDisplayLanguageAction.run()` 开头加 gate：`if (getDshThemeBridge() !== undefined) { notificationService.info(localize('dshConfigureLocale', "界面语言由 DSH 设置统一管理：请在 DeepSeek Harness 设置 → 通用 → 语言 中切换，IDE 会随语言包重启并恢复窗口。")); return; }`，在 `languagePackService.getInstalledLanguages()` 之前 —— **IDE 壳下不再弹 VS Code 语言包选择器（第二开关），而是指向 DSH 设置**；非 IDE 壳（独立 VS Code 行为/测试）不变。
  - `getDshThemeBridge()` 读 `__DSH_IDE_THEME__`（IDE 壳的既有标记，AO-15 主题桥）；import 从 `../../../services/dshShell/common/dshThemeBridge.js` 取。
- **探针** `packages/host/scripts/probe-configure-locale-gate.test.mjs`：断言 import、`getDshThemeBridge() !== undefined` gate、`dshConfigureLocale` 提示、gate 在 `getInstalledLanguages()` 之前。
- **踩坑**：先写成 `'../../../dshShell/...'`（TS2307）→ 改 `'../../../../services/...'` 仍错 → 正确为 `'../../../services/dshShell/common/dshThemeBridge.js'`；去掉未用 `Severity` import（TS6133）；`localizationsActions.ts` 非 new-file 目标（new-files 与上游同路径会被 verify 报 collision），故走 overlay patch。
- **验证（截至本记录）**：materialize ok（upstream 7505 / pruned 14446 / **patches 528** / newFiles 546 / transforms 46）；`dsh-upstream-verify ok:true`（compared 8112）；client tsc **0**；`dsh:quality` exit 0；`dsh-opt-gates ov-ao16-a` **20/20 gates green**；重装依赖后再物化 gate 存活、tsc 0；探针通过。
- **待收盘**：探针入树后 `ov-ao16-b` 在 600 s 工具超时处被中断（当时 13 项 OK 全绿）；已改为后台作业重跑 `ov-ao16-c`（等待中）。真机/实机确认 `configureLocale` 在 IDE 壳内不再出现 VS Code 语言包选择器（归用户手动验收）。
### 25.1 重打包与最终验证（2026-12-23）
- gulp `vscode-win32-x64-min` exit 0（2.72 min）→ stage → `build-plugin --no-probes` → **tgz 41,295,365 B / 2771 files** sha `f944a549…`；desktop profile 重装 OK，`probe-installed-plugin-freshness` OK。
- **产物确认**：`out/vs/workbench/workbench.desktop.main.js` 中 `ConfigureDisplayLanguageAction.run` 开头为 `if(Y0t()!==void 0){i.get(Oe).info(u(9226,null));return}`（`Y0t`=压缩后的 `getDshThemeBridge`，消息 key 9226 在 `nls.messages.json` 含 `dshConfigureLocale`），位于 `getInstalledLanguages()` 之前；nls key 对应的文案随语言包下发。
- 重装后首次 `ov-ao16-d` 18/20：`gen-ledgers-check`/`dsh-quality` 因 **`build-snapshot` 漂移**（tgz sha 变化）失败 → `gen-ledgers.mjs` 重生（`build-snapshot`、`protocol-truth 34`、`stock-changes 167` 等）→ 提交 `ee95d30b` → 复跑 **`ov-ao16-e` 20/20 gates green**。
- 提交：`0c827b30`（patch 902 + manifest + probe）→ `ee95d30b`（ledger 刷新）。
- **AO-16 仍余**：`html[lang]` 单写（DSH 写 `zh-CN`、Workbench 写 `zh-Hans`，需定单一写者）、第三方 DSH 语言插件规则、真机手动验收（用户）；`configureLocale` 的 gate 已落入代码与产物（真机确认归用户）。
## 26. AO-17 P0 第十一批：同 folder 二次打开聚焦已有窗；`--new-window` 强制第二窗（`01492182`，2026-12-23）

- **发现**：上游 1.151.1 `windowsMainService.doOpen` 的「Check for existing instances」块（`windowsOnWorkspace`、`windowsOnFolderPath`）**未看 `openConfig.forceNewWindow`**：即使 IDE 以 `--new-window` 启动（`launchMainService` 已把 `args['new-window']` → `forceNewWindow`），同一 folder 的第二次 `openIde` 仍会被 `findWindowOnWorkspaceOrFolder` 命中并 `doOpenFilesInExistingWindow` 复用 → `--new-window` 被吞；无 `--new-window` 时默认复用并 `focusMainOrChildWindow` 聚焦已有窗（33 §5.4 期望的默认行为 ✓）。
- **改动（patch 241 重生成，`windowsMainService.ts`，+2 处守卫）**：`const windowsOnWorkspace = openConfig.forceNewWindow === true ? [] : coalesce(...)`；`const windowsOnFolderPath = openConfig.forceNewWindow === true ? [] : coalesce(...)`（各带 AO-17 P0 注释）。`forceNewWindow=true` → 不复用 → 进入「Open remaining ones」循环（其跳过条件 `windowsOnFolderPath.some(...)` 对 `[]` 恒 false）→ `doOpenFolderOrWorkspace` → 新窗口。默认（无 flag）行为不变：复用 + 聚焦已有窗。
- **探针** `packages/host/scripts/probe-same-folder-window-reuse.test.mjs`：两处守卫存在、默认复用路径 + `focusMainOrChildWindow` 仍在。
- **验证**：materialize ok（patches 528 / compared 8112 / verify ok）；client tsc 0；`dsh:quality` exit 0；`ov-ao17-r` 与重打包后 `ov-ao17-s` 均 **20/20 gates green**；gulp `vscode-win32-x64-min` exit 0（3.07 min）→ stage → **tgz 41,295,401 B / 2771 files** sha `ac771506…`；desktop profile 重装 OK、freshness OK；ledger 刷新 `f93f3649`；产物 `out/mainImpl.js` 含 `forceNewWindow` 守卫逻辑。
- **未做**：真实双窗端到端（关 A 窗 B 正常、focus 切换 auto-context 对应窗口、同会话双开单写者）需真机手动验收（用户）；`--new-window` 真机实测同。
## 27. AO 阶段 2（BC-1）实现约束再确认：批次组成在 Host 侧，客户端 fork 只覆盖 renderer 半边（2026-12-23，未改代码）

继续勘察后确认的约束（决定 BC-1 只能走「IDE 壳侧 + 客户端 modules」路线）：

- **批次（bootstrap/application）由 Host 的 `@deepseek-ai/dsh-client-modules` 服务端半边 `src/index.ts` 计算**：`compose()`（859–916 行）把 `PARSER_PRELOAD_IDS=[CLIENT_MODULES_ID]` 之外的插件按 `partitionComboRecords` 切块 `buildBatch('bootstrap'|'application', …)`；`/plugins/??` 由 Host 进程提供（`dshNativeShell` 的 `baseUrl` 即 Host loopback）。该 Host 半边运行在 DSH Host 进程（官方包，不读 IDE 的 in-tree lib），**所以仅 fork `dsh/client/modules` 不会改变 Host 生成的 `batches` 成员**。
- **renderer 侧可动的是 `src/client/*`**：`manifest.ts` 的 `WebBootBatchPhase = 'bootstrap' | 'application'` 仅接受两种 phase；`parseBootManifest` 把 `initialUrls`（batch url）写入每行 `initialUrl`，`row.url` 为单包 combo 兜底（Host 对每包提供单资源 URL，system.ts 注释「fallback … a one-resource URL … the Host serves for every package」）。
- **`entries.start(loader, manifest)`（`entries.ts` 134–146 行）对 `manifest.plugins` 全部行 `Promise.all(create)`**，`loader.create` → `import(id)` → `arriveScript` → 优先 `row.initialUrl`（application 批 URL）→ 首个 import 即拉整批。**要延迟某插件，必须①让它不在启动批（initialUrl 改单包 URL，或在我们的 `entries.ts` 里延迟创建该行）且②延迟它的 `create`/import**。
- **审计语义**：`web/boot.ts bootClient` 在 `entries.start()` + `loader.await()` 后调用 `assertEntriesActive`；未创建的 deferred 行会被报为 `import failed (see console)`，因非 required 只产生一条 console warning（不中断挂载）。该警告属**预期噪声**，要么接受，要么在 `entries.ts` 里让 deferred 行在 start 返回前处于「延迟态」而被审计跳过（需改 `modules` 客户端对审计的暴露面，风险更高）。
- **最小可行落点（下一步施工）**：fork `dsh/client/modules` 入 overlay（第 24 个 in-tree 包，`gen-client-overlays.mjs` 增加 `PACKAGE_REASONS.modules`/`FILE_REASONS` 文案；`build-dsh-client.mjs --only modules` 可只重建；staged app `dsh/client/lib-manifest.json` 将变 24 in-tree）。在客户端 `entries.ts`/`manifest.ts` 增加**壳侧启用的 deferred 名单**（由 IDE `dshNativeShell` 注入 `__DSH_IDE_DEFER_PLUGINS__` 或等价全局，默认空=Host/独立行为零变化），`entries.start()` 对名单内行不立即 `create`，待首帧/`requestIdleCallback` 后（或首次访问插件页时）再 `create`。名单首批候选：`ui-plugin-recommendations`、`ui-plugin-market`（非首屏推荐/市场，各 ~440 ms，L-5）。**不改变 Host 下发的 batch/manifest 字节**，规避了 Host 侧 compose 不可改的问题。
- **验证要求**（施工批）：`gen-client-overlays --check`、`sync-client-overlays --check`、`verify-client-overlays`、`build-dsh-client --only modules`（lib 重建并写入 `lib-stamp.json`）、`dsh-stage-slim-app` 后 `probe-installed-plugin-freshness`、`dsh-opt-gates` 20/20；真机需确认启动无 `web boot: warning … did not activate`（若采用 warning 方案）或改为无噪声实现；`dshUsable` 3 轮对照与 CDP 六审计由用户/后续轮补。
- **本轮未改代码**（仅记录该约束与落点）。
## 28. AO 阶段 2 / BC-1 首批落地：`dsh/client/modules` 入 overlay（第 24 个 in-tree fork）+ 非首屏插件延迟创建（`0f2169c0`，2026-12-23）

- **分叉入册**：`dsh/client/modules/src/client/entries.ts` 改动经 `gen-client-overlays` 自动发现 → `client-overlays.json` **24 packages / 79 files**（+modules 1 patch），`docs/前端分叉登记.md` 重生成；`scripts/gen-client-overlays.mjs` 增加 `PACKAGE_REASONS.modules` 文案；`dsh/ide-overlays/client/modules/src/client/entries.ts` 为 overlay 副本（与 live 一致，`sync-client-overlays --check` OK）。
- **延迟创建（renderer 侧）**：`entries.ts` 新增 `DEFER_PLUGINS_GLOBAL='__DSH_IDE_DEFER_PLUGINS__'` + `deferredPluginIds()`；`start()` 中 `eager = manifest.plugins.filter(row => !this.managed.has(row.id) && !deferred.has(row.id))`（未设全局时与原逻辑逐项等价）；在 `loader.await()` 之后对 `lazyRows` 用 `requestIdleCallback(…, {timeout:2500})`（无则 `setTimeout 900ms`，且优先 `requestAnimationFrame` 后调度）调用新方法 `createDeferred(rows)` 逐个 `this.create(loader, id)`，每次检查 `this.release.matches`/`this.stopped`/`managed.has`，失败只 `ctx.logger.error`。**manifest 与 batches 字节不变**（Host 侧 compose 不动）。
- **IDE 壳注入（`dshNativeShell.ts`，overlay new-file）**：常量 `DSH_DEFER_PLUGINS_GLOBAL` 与 `DSH_IDE_DEFERRED_PLUGINS = ['@deepseek-ai/dsh-client-ui-plugin-recommendations','@deepseek-ai/dsh-client-ui-plugin-market']`；在加载 bootstrap 之前写入全局；**bootstrap 改为本地优先**：`tryLocalUrlCandidates(payload.shell.bootstrapUrl)` 有候选则 `loadFirstCandidate(…)`（加载 in-tree `modules/lib/client.js`，使延迟逻辑真正生效），否则回退 `loadScript(bootstrapUrl)`；`dispose`/`restoreGlobal` 还原全局。
- **构建产物**：`build-dsh-client --only modules` exit 0（`lib/client.js` 41,852 B 含 `__DSH_IDE_DEFER_PLUGINS__`；`lib-stamp.json` modules 已写）；`lib-manifest.json` 手工对齐（tab 缩进，`packages` +modules，`sources.modules: in-tree`，`hostPackages` −modules）→ **24 in-tree / 34 host**；gulp exit 0（1.8 min）→ stage → **tgz 41,363,814 B / 2789 files** sha `ab29e0a3…`（+68,413 B、+18 files vs 之前 41,295,401 B/2771）；staged `app/dsh/client/modules/lib/client.js` 41,852 B 存在、manifest 24 包；`out/vs/workbench/workbench.desktop.main.js` 含 `__DSH_IDE_DEFER_PLUGINS__`；desktop profile 重装 OK、freshness OK。
- **探针** `packages/host/scripts/probe-bc1-deferred-plugins.test.mjs`（overlay/live 一致、registry 列 modules、lib 含延迟、manifest in-tree、shell 注入全局/名单/本地 bootstrap/dispose 还原）。
- **门禁**：`dsh-client-delta OK`、`gen-client-overlays --check` OK（24 包 / 79 文件）、`sync-client-overlays --check` OK、`verify-client-overlays` OK；client tsc **0**；`dsh:quality` exit 0；`dsh-opt-gates ov-bc1-a` **20/20 gates green**。
- **已知限制（如实）**：①本批只延迟**激活**（entry create/apply）不改变 Host 下发批次；若这两个插件与首屏插件同属一个 `/plugins/??…` application 批，批脚本仍被首屏加载（其 `__ModuleLoader__.load` 注册 factory），延迟只省 `create/apply` 时间 → 收益低于 L-5 预估的 440ms×2，需真机 trace 实测；若它们单独成批（application 分块 >3KB 的后续 chunk），则 `create` 时才拉取该批 → 省下载。②**未做真实运行验证**：未起隔离 Desktop 看 console 是否仍出现 `web boot: warning … did not activate`（理论不会，因 deferred 行未创建 → 不在 `loader.entries()`），插件页（Plugins 的推荐卡片 / Discover 标签）在延迟创建后能否正常渲染未实测。③`requestIdleCallback` 有 2500ms 兜底超时，可能落在首屏交互期间，需观测。
- **回退**：删除 `DSH_IDE_DEFERRED_PLUGINS` 常量（保留全局设置但空数组）/ 删 `DSH_DEFER_PLUGINS_GLOBAL` 注入即可恢复（`deferredPluginIds()` 拿不到数组 → 空集 → 走 eager）。
## 29. BC-1 首批的回测证据：真实 Host `__DSH_BOOT__` 的批次归属与单测（2026-12-23）

- **真实 Host 采证**（隔离 Host peer，`scripts/dsh-opt-env.mjs` 的 `startHostPeer`/`waitForHostEndpoint`，`.build/ov-bc1-hostboot.mjs`；GET `/dsh-ide/render` → 57,744 B HTML → 解析 `globalThis["__DSH_BOOT__"]`）：**100 entries / 3 batches**：`bootstrap` n=1（modules）；`application` **n=57**（3,415 字节 URL，**含 `ui-plugin-recommendations`**，同批有 ui-layout/ui-renderer/ui-sidebar 等首屏插件）；`application` **n=42**（2,017 字节 URL，无 rec）。**`ui-plugin-market` 不在 entries 里**（该 Host 未启用/未安装该插件，延迟名单中的它当前无的放矢，保留无害）。
- **依赖边**：无任何 entry 的 `inject` 指向 `ui-plugin-recommendations`（列出 injecting REC: [] / MKT: []）→ 延迟它不会阻塞其他插件；rec 自身的 inject：`dsh-api-remotes`、`dsh-client-locale`、`ui-plugin-manager`、`ui-action-cards`（均首屏 eager）。
- **IDE 壳单包加载**：Host HTML 的 `<link rel="preload" as="script" href="plugins/??…(57)">` 只在 **Host web shell**（`dsh/client/web`，非本仓分叉）中使用；IDE 壳 `dshOrigin.boot()` 只解析 `filterDshBootHtml` 后的 HTML（不把 HTML 交给渲染器）；`dshNativeShell.loadBundle` 对包含 in-tree 包的混合批**逐 entry 拆开，用各 entry 的 `url` 单包 URL 加载**（entry.url 形如 `plugins/??@deepseek-ai/dsh-client-ui-plugin-recommendations/client.js&rev=fbfa1477dae9`）。→ 延迟该行后，首屏不会请求它的单包 URL；真省下载。
- **单测**（`dsh/client/modules/tests/entries.client.spec.ts` 追加 2 例，`af2feeba`）：①设置 `__DSH_IDE_DEFER_PLUGINS__=[rec]`：`entries.start()` 返回后 `loader.entries()` **不含** rec、含 eager 行；`await setTimeout(1200)` 后 rec 出现（走 `setTimeout 900ms` 兜底分支，jsdom 无 `requestIdleCallback`）；②无全局时 eager 行为不变。**vitest：54/54 passed**（`.build/dsh-source` vitest 4.1.11，`packages/client/modules/tests/entries.client.spec.ts`）。
- **修正首批记录（§28 的“已知限制”部分过时）**：当时认为“可能同批仍被首屏下载”；实测确认 IDE 壳按单包加载，首屏不会拉 rec 的单包。**残余不确定**：①真实启动时插件页推荐卡片要在延迟 create 后渲染 —— 未真机实测；②`requestIdleCallback` 在 IDE 渲染器（Chromium）存在 → 走 idle 而非 900ms 兜底，时机取决于空闲；③若某 Host 版本 rec 被别的 entry inject（依赖）→ 延迟会拖住它，需在升级时复查（当前无）。
## 30. BC-1 第二批：`entries.sync()/retry()` 不再抢先创建 deferred 行（`560d2d39`，2026-12-23）

- **发现**：`entries.ts` 的 `reconcile(generation)`（由 `sync()` 或 `retry()` 触发）对 `manifest.modules` 里所有 `this.managed` 中不存在的行做 `modules.prefetch(row.id)` → `modules.import(id,'',{})` → `this.create(loader, id)`。即首次 `start()` 用了延迟，但**用户点插件页“重试客户端”（`ui-plugin-manager` 的 `retryClient: () => ctx.modules.entries.retry()`）或任何 `sync()` 调用都会把 deferred 行立刻创建**（并 prefetch/import 它们的 script）。
- **改动**：`reconcile` 循环内对**尚未创建**（`entry === undefined`）且 id 在 `deferredPluginIds()` 的行 `continue`（注释 `BC-1: idle-created deferred rows stay deferred across sync/retry`）；已创建的行（含 deferred 已建）仍走原 replacement/retry 路径。`start()` 之外的 `sync()/retry()` 不会取消已调度的 idle 创建（它在首次 start 的 `requestIdleCallback/setTimeout` 里）。
- **单测**：`entries.client.spec.ts` 新增第 3 例 `keeps deferred rows deferred across retry() (reconcile does not eagerly create them)`：设置全局→`start()` 后 rec 不在 → `await entries.retry()` 后 rec 仍不在 → 1200 ms 后出现。**vitest 55/55 passed**。
- **产物**：overlay registry 重生成（`gen-client-overlays`，24 包 / 79 文件），`sync-client-overlays` 同步 overlay `entries.ts`；`build-dsh-client --only modules` exit 0（lib **41,930 B**）；stage + `build-plugin --no-probes` → **tgz 41,363,816 B / 2789 files** sha `7a47dbdb0806430ee24fad4e605a3d48cf3593d99f190111128309accf27ea69`；desktop profile 重装、freshness OK。
- **验证**：client tsc 0；`gen-ledgers` 重生；`dsh:quality` exit 0；`dsh-opt-gates ov-bc1-b` **20/20 gates green**。
- **注**：`entries.sync()` 在 dsh/client 中无调用方（`ui-plugin-manager` 只调 `retry()`），故主要影响是“插件页重试”不再提前激活推荐插件；如后续有 Host graph 推送走 `sync()`，本守卫同样生效。
- **仍未做**：真机验证（延迟后插件页推荐卡/Discover 正常渲染；`dshUsable` 3 轮复测；`requestIdleCallback` 在 Chromium 的 idling 时机）。
## 31. 阶段 5：长期基线刷新（`ov-bc1-b`，2026-12-23 06:04Z，`--record`）

- **做法**：新的 connected 采样（真实隔离 Host peer + IDE，3 runs，idle 5 s / settle 8 s / drift 120 s + multi-window）→ `node scripts/dsh-opt-baseline.mjs --label ov-bc1-b --record`（读取 `.build/opt/connected/report.json`、`.build/opt/cdp/report.json`（七审计 ok，2026-12-23 00:39Z）、`.build/opt/gates/ov-bc1-b/gates-summary.json`（20/20））。`.build/opt/baseline/closeout-p01c.recorded.json` 备份了旧基线。
- **踩坑**：PowerShell 直接 `& 'DeepSeek Harness.exe' script` 立即返回（GUI 子系统 exe 不被等待），导致第一次后台采样只走到 run 1 host peer 就停；改用 node `spawn` 包装（`.build/ov-bc1-run-connected.mjs`）后正常；第一次 wrapper 运行 run 1 报 `host peer not alive`（残留干扰），清理后重跑 **3/3 runs，errors []，ok=true**。
- **新基线 vs 旧（closeout-p01c，2026-12-21）**：
  - tgz **41,363,816 B / 2789 files** ← 31,739,511 B / 1970（+9.62 MB；AO 阶段 4 曾把 46.10→41.29 MB 但预算 31.74 MB 仍差 ~9.62 MB）；staged app 140,965,625 B ← 110,916,127 B；in-tree 包 **24** ← 14；inTreeLib 37,035,975 B ← 13,950,405 B（BC-1 fork modules 等）。
  - **windowReadyMs 376 ← 707**；**dshUsableMs 2557 ← 3476**（−919 ms；含 BC-1 延迟与阶段 4 精简之后的首次实测，非严格 A/B：同时变了 1.151.1 上游/语言包/24 包等）。
  - IDE WS 1,139,961,856 B ← 1,192,734,720 B（−52.8 MB）；Host WS 621,420,544 ← 648,605,696（−27.2 MB）；IDE 进程 7 = 7、Host 进程 4 = 4；IDE handles 3555 ← 3611；IDE idle CPU 0.28% ← 0.57%、Host 0.57% ← 0.29%。
  - quality **20/20**（← 18/18，门禁增加）；offline probes **124**（← 111）、workbench **27**（← 25）；CDP 七审计 ok（新增 startdoors/browser/docpreview 3 项 vs 旧 4 项）；drift（125.3 s）：IDE WS −54,079,488 B、handles −65、进程 0 变化；Host WS −1,167,360 B。
  - build：gulp 72,756 ms / stage 8,801 ms / build-plugin 25,558 ms / dsh:quality 29,755 ms。
- **污染声明（如实）**：`groups.resource.whole` 的 desktopApp 数值（`desktopAppWorkingSetBytes 5,399,465,984`、`desktopAppIdleCpuPercentOfOneCore 656.47`、`wholeIdleCpuPercentOfOneCore 657.88`、`wholeWorkingSetBytes 7,160,848,384`）来自**用户真实正在运行的 Desktop（root pid 5608）**，含并行构建负载 → 与 AO 阶段 1 结论一致，**不作验收基线**；仅 IDE/Host 的隔离进程指标（上列）可比较。
- **记录**：`scripts/dsh-opt-baseline.recorded.json` 更新（label `ov-bc1-b`，`repo.head 1ae16161`，dirty false）；`.build/opt/connected/prev-2026-12-20/` 保留了旧 connected 报告；旧 recorded 备份 `.build/opt/baseline/closeout-p01c.recorded.json`。
## 32. AO 阶段 3（BC-2）先测：隔离 IDE 进程树与 utility 归属（2026-12-23，`.build/bc2-util-*`，未改代码）

- **方法**：Electron-as-Node 跑 `.build/ov-bc2-utils.mjs`（真实隔离 Host peer + `launch()` 冷启 IDE，settle 15 s），用 `Win32_Process` 枚举整棵 IDE 树（pid/parent/CommandLine/WorkingSetSize），再用 Host `dsh-ide-trace.log` 的 `process register id=… kind=utility:<name> pid=…`（W2 D1 进程登记，IDE main `reportDshProcessSpawn` → `POST /dsh-ide/ide/process`）做 pid→角色映射。
- **实测（1 次，空载稳定态，总 IDE 树 7 进程 / 1,164.8 MB）**：

| PID | 类型（登记 kind / `--type`） | WS | 说明 |
|---|---|---:|---|
| 9636 | main（`--type=main`） | 166 MB | IDE 主进程 |
| 50184 | renderer | 401 MB | workbench renderer |
| 45164 | gpu-process | 137 MB | |
| 31956 | **utility:fileWatcher** | **111 MB** | trace `proc-1 kind=utility:fileWatcher` |
| 1812 | **utility:extensionHost** | **146 MB** | trace `proc-2`；exthost.log 「Extension host with pid 1812 started」；命令行带 `--inspect-port=0 --experimental-network-inspection` |
| 14364 | **utility:shared-process** | **149 MB** | trace `proc-3` |
| 6940 | utility:network.mojom.NetworkService | 56 MB | |

- 汇总（MB）：main 166 + renderer 401 + gpu 137 + **NodeService 406（fileWatcher 111 / extensionHost 146 / shared-process 149）** + network 56 = **1,165 MB**；与 connected 采样 IDE WS 1.14 GB 一致。**与 31 §4 表一致**：fileWatcher 约 109–111 MB、network 约 54–56 MB 属实；此前只报了这两项，实际 **shared-process（149 MB）与 extensionHost（146 MB）更大**。
- **对 BC-2 的含义（下一步决策输入，不是实施）**：
  - `fileWatcher`（111 MB）：先测后做——是否可按需启动/并入别的 utility 需再测“没人开工作区时是否仍起”等（本轮启动即起：trace 06:06:23 在 window 起来时注册）；改动会碰 `utilityProcessWorkerWorkbenchService` / `watcherClient`（stock 机制）→ 边界变更 BC-2 已批，但收益仅 ~111 MB 中的一部分。
  - `shared-process`（149 MB）：stock 启动必起（extensions management / telemetry 等宿主链）——要延迟/合并会更大范围触碰 stock，本轮**不**动。
  - `extensionHost`（146 MB）：stock 必需（扩展宿主）不做按需。
  - 结论（本轮）：**先测已得结论；下一步实施优先级：fileWatcher 按需 > shared-process（不建议）**；本轮**未改代码**，`dsh-opt-connected` 的 multiWindow 也显示第二个窗口时 IDE 进程 7→10（+3，含一个 renderer + gpu 等），可按同法跟踪。
- **复现**：`.build/ov-bc2-utils.mjs`（isolated: prepareProfile/installPrepare/startHostPeer/launch → Get-CimInstance Win32_Process → 树遍历 → report.json）。注意：**非 Electron-as-Node 运行会报 `@deepseek-ai/dsh-subprocess` 找不到**（scrub-env 的原生解析），须用 `.build/ov-electron-run.mjs` 以 Desktop exe `ELECTRON_RUN_AS_NODE=1` 运行。
## 33. AO 阶段 3（BC-2）先测补充：无 folder 启动同样起 fileWatcher（2026-12-23，`.build/bc2-nofolder-*`，未改代码）

- **方法**：同 §32 的隔离 harness，但 `launch({ text: ... })` 的 `extraArgs: []`（不打开任何 folder），settle 15 s，读 Host trace 的 `process register`。
- **实测**：`idePid 23912`，ready true；trace 三条：`utility:fileWatcher pid=3800`（WS 114 MB）、`utility:extensionHost pid=43332`、`utility:shared-process pid=26844`。**即不打开 folder 时 fileWatcher utility 依然在启动后被拉起** → 它并不是“只有资源管理器 watch 工作区时才起”。
- **含义**：说明 fileWatcher 的 111 MB 不能靠“等用户打开 folder 再起”来省；要省需要看启动时**谁先发出 watch 请求**（stock `diskFileSystemProvider.doRefreshUniversalWatchers` 在第一个 `watch()` 请求后 `createUniversalWatcher`，`AbstractWatcherClient.init()` 随后 `createWatcher` → `utilityProcessWorkerWorkbenchService.createWorker` → fork）。本轮未定位到具体首个 watch 请求方（候选：user settings / logs / extension 安装目录 / workspaceStorage 的 watch），**未实施**。
- **下一步（若继续 BC-2 实施）**：在 `watcherClient.createWatcher` 处加日志或临时改 `doRefreshUniversalWatchers` 打印 `universalWatchRequests`（request.path）以找第一个发起者；若来自非必要路径（如日志目录）则可以 `forceUniversal:false`/排除掉；若是 stock 语义必需（例如 settings 变更监听）则不做，如实记账。
- **注**：本轮为纯测量，无代码改动；复现入口 `.build/ov-bc2-nofolder.mjs`（经 `.build/ov-electron-run.mjs` 跑）。
## 34. BC-2 先测结论（2026-12-23）：fileWatcher 为 stock 启动必需（settings watch），不做「按需/合并」实施；记录测量 + 决策依据（未改代码）

- **代码级依据**（stock，未改）：`platform/configuration/common/configurationModels.ts:585-587` 的 `UserSettings` 构造函数（每次启动都会构造，用于读用户 settings）里无条件 `this._register(this.fileService.watch(extUri.dirname(this.userSettingsResource)))` 与 `this._register(this.fileService.watch(this.userSettingsResource))`；同样 `workbench/services/configuration/browser/configuration.ts:310-312,544`（workbench 配置）、`platform/extensionManagement/node/extensionManagementService.ts:456`、`extensionsWatcher.ts:68-70`、`platform/policy/...` 等也在启动期 `fileService.watch(...)` → 第一条 `watch()` 经 `diskFileSystemProvider.doRefreshUniversalWatchers()` → `createUniversalWatcher` → `AbstractWatcherClient.init()` → `createWatcher` → `utilityProcessWorkerWorkbenchService.createWorker({ moduleId:'vs/platform/files/node/watcher/watcherMain', type:'fileWatcher' })` → fork（实测 trace `utility:fileWatcher` 在 06:06:23.408 登记）。
- **无 folder 启动也起**（§33，114 MB）→ 不是“等打开 folder 才有”。
- **判断**：fileWatcher（111–114 MB）承载 stock 的 settings/配置/扩展/策略 watch，延迟/按需会改变设置热加载等 stock 语义或需重写多个 stock 监听；收益仅 ~111 MB（占 IDE 树 ~10%），**不做实施**；BC-2 结论 = 「先测已得、按测量不实施（保留测量与回退路径：将来如 stock 提供懒加载/合并 hook 再评估）」。这是基于测量的范围判断，**不是代码变更**。
- **要再省内存的已测可行动项**（不在本轮范围）：renderer 401 MB（DSH surfaces 常驻，依赖 DSH 上报 U-4）、gpu 137 MB、main 166 MB、shared-process 149 MB、extensionHost 146 MB（均 stock 必需）。
- 提交：`bd78061c` 报告37 → `b4a95454` §33 → （本轮）§34。
## 35. BC-1 动态自证：deferred 插件资源在 ready 之后 2.55 s 才请求（CDP `performance` 实测，2026-12-23）

- **方法**：隔离 harness（Host peer + `launch()` 带 folder）启动后，用 `env.cdpEval(cdpPort, expr)` 每 ~100 ms 轮询 `performance.getEntriesByType('resource').map(e=>e.name).filter(n=>n.includes('ui-plugin-recommendations'))` 与 `document.readyState`（`.build/ov-bc1-defer-verify.mjs`，Electron-as-Node）。
- **实测（idePid 38392）**：t0 → `readyState complete` at **957 ms**（该时刻 resources 中无 rec）；rec 的资源（`…/dsh-client-ui-plugin-recommendations/client.js&rev=e720a503511f`）首次出现 at **3508 ms** → **ready + 2,551 ms**（走 `requestIdleCallback` 的 idle 时机）；出现前资源计数 0→2→89→95。
- **副作用检查**：该 run 的 12 个日志文件里 grep `web boot|did not activate|plugin-recommendations|[warning]` → 仅 main.log 一条 jumpList warning（既有，无关）；**无 `web boot: warning … did not activate`**；无 rec 相关 error。
- **含义**：延迟创建在真实渲染器中生效（非 jsdom）：推荐的 script 不在首屏关键路径的 89–95 个资源里，而是 idle 后才加载 → 首屏不需要下载它的单包 URL（与 §29 的 Host manifest 实测一致：IDE 壳按单包 URL 逐 entry 加载）。
- **收益陈述（谨慎）**：`ov-bc1-b` connected 中位 `dshUsableMs 2557` vs 旧 `closeout-p01c` 3476（−919 ms）与 `windowReadyMs 376` vs 707 是**整体**对比（同期还有 1.151.1 上游、7 语言包、24 in-tree 包等），不是纯 BC-1 A/B；本次只证明**行为**（延迟生效、无告警）。
- **未做**：打开 Plugins 页确认推荐卡片/Discover 渲染（需要 UI 交互，归真机验收）；`dshUsable` 3 轮纯 A/B。
## 36. 收口门禁复跑（`ov-final-a`，2026-12-23T06:17Z，HEAD 之后工作树干净）

- `node scripts/dsh-opt-gates.mjs ov-final-a` → **20/20 gates green**；`.build/opt/gates/ov-final-a/gates-summary.json`（recordedAt 06:17:17Z，results 20 / exit0 20）。
- 文档把旧数字统一到最终状态：tgz **41,363,816 B / 2789 files**（旧 41,295,401/2771 为 BC-1 前）、最近门禁 **ov-final-a**（旧 `ov-ao17-s`）、预算差 **~9.62 MB**；同步了 `docs/README.md`、`docs/方案/README.md`、`docs/方案/37-AO-交付报告.md`、`AGENTS.md`、台账 §15 的对应表述（12 处替换）。
- 注：本轮纯文档替换 + 门禁复跑，**未改产品代码**；基线 `ov-bc1-b` 仍对应 `dsh:quality` 的 20/20 + probes 124/27（与 ov-final-a 一致）。
## 37. AO-17 P1（无窗口核心，模型 B）首批：headless 能力执行器 + 调度器 headless 分支（`7b1f4141`，2026-12-23）

- **新模块** `dsh/workbench-overlays/new-files/src/vs/platform/dsh/electron-main/dshHeadlessCore.ts`（纯逻辑，I/O 全部经注入端口）：`createDshHeadlessExecutor({runGit})` → `execute(job)`：
  - `ide.scmStatus`：`git -C <workspace> status --porcelain=v1` → `groupPorcelainCounts`（与 Host `scm_status` 相同的分组标签：Conflict/Untracked/Renamed/Copied/Deletion/Addition/Modification/Other）→ `{repositoryCount:1,repositories:[{label:'git',root:'.',groups}],source:'headless'}`；无 workspace → 错误 `needs a workspace in target.workspace`；git 非零/抛错 → 带文本的错误（无 git 调用时也不崩）。
  - `ide.buffers`：无窗口无模型存储 → `{count:0,buffers:[],stale:true,source:'headless'}`（plan 33 §6.3「空则空列表、标 stale」）。
  - `ide.searchView`：无窗口无打开的搜索视图 → `{open:false,query:null,count:0,matches:[],source:'headless'}`。
  - 其他能力 → 错误 `headless executor does not implement <capability> yet`。
- **调度器** `dshCapabilityDispatcher.ts`：`DshCapabilityDispatcherDeps` 增 `headless?: (job) => Promise<{ok,value?,error?}>`；`decision.kind === 'headless'` 分支改为**异步执行**（pending 登记 + `timeoutMs` 兜底 + 结果 `report`；未注入时仍返回旧的 `headless executor is not available yet` 文本以兼容旧探针）。
- **main 接线** `dshMainService.ts`：用 `execFile('git', args, {timeout:8000, windowsHide:true, maxBuffer:4MB})` 建真实 `runGit` 端口并 `headless: (job) => headlessExecutor.execute(...)`；**轮询门禁改动**：去掉 `if (this.workerReady.size === 0) { wait 250; continue }` → 没有 renderer worker 也轮询（headless 任务可执行；需窗口的任务由调度器返回 typed error）。
- **探针** `packages/host/scripts/probe-dsh-headless-core.test.mjs`：porcelain 分组/空输入/冲突；scmStatus 正常路径（断言 git 参数 `['-C', ws, 'status', '--porcelain=v1']`）；无 workspace / git 非零 / git 抛错；buffers、searchView 形状；未知能力错误；dispatcher `required:'headless'` → 注入 executor → report ok；UI 能力 + required:headless 仍拒；未注入 executor 时旧错误。
- **验证**：materialize + verify ok（新增文件出现在 `packages/workbench/src/vs/platform/dsh/electron-main/dshHeadlessCore.ts`）；client tsc 0；`dsh:quality` exit 0；`dsh-opt-gates ov-p1-a` **20/20 green**；gulp 1.75 min → stage → **tgz 41,364,096 B / 2789 files** sha `cb7027bb…`；desktop profile 重装 OK + freshness OK；产物 `out/mainImpl.js` 含 `headless ide.scmStatus`/`git unavailable`/`porcelain=v1` 等（确认新代码进包）。
- **未做（P1 其余）**：`window-all-closed` 不退出状态机、显式退出、空闲回收、按需唤起、崩溃恢复、in-flight、父进程看管（`dshParentLifecycle` 已有 Part）、`ide.searchView` 真 ripgrep 搜索、`ide.buffers` 真实快照、`statPath`、`ide.context`→no-window 行为等。本轮只是 P1 的「headless 执行器」最小批（required:headless 任务此前必然报错，现在可被 IDE main 在无 renderer 参与下执行）。
## 38. AO-17 P1 第二批：无就绪窗口时已实现的 headless 能力回退到 `headless:host`（`1be807e4`，2026-12-23）

- **背景**：第一批只让 `required:'headless'` 的任务走 headless 执行器；`required:'any'`（默认）的 `ide.scmStatus` 等在没有就绪窗口时仍返 `no-window-for-capability`，与计划 33 §6.3（无窗口时 searchView/scmStatus/buffers 可服务）不符。
- **改动**：
  - IDE 镜像 `dshCapabilityDispatcher.ts`：导出 `DSH_HEADLESS_CAPABILITIES = new Set(['ide.scmStatus','ide.buffers','ide.searchView'])`；在“read-only safe 回退到任一就绪窗口”之后、错误分支之前插入：`if (ready.length === 0 && DSH_HEADLESS_CAPABILITIES.has(job.capability)) return { kind:'headless', workerId:'headless:host', reason:'headless-fallback' }`。
  - 内核 `packages/host/src/kernel/capability/dispatcher.ts`：同样导出 `HEADLESS_CAPABILITIES` 并在镜像同一位置返回 `{kind:'headless', workerId:headlessWorkerId(), reason:'headless-fallback'}`（内核与镜像语义一致）。
  - 优先级不变：有就绪窗口 → 窗口；`required:'headless'` 仍优先（reason `headless-required`）；未实现的无头能力（`ide.diagnostics`）仍 `no-window-for-capability`；UI 能力仍 `no-window`。
- **探针**（`probe-dsh-headless-core.test.mjs` 追加）：三个能力无窗口 → `headless`/`headless-fallback`；有窗口仍走 window；`ide.diagnostics` 保持错误；UI 能力保持 no-window；内核 `decideDispatch` 同样三能力 → headless-fallback；`probe-window-dispatcher`、`probe-multiwindow-dispatch-e2e` 仍绿。
- **验证**：materialize+verify ok；client tsc 0；`dsh:quality` exit 0；gulp 1.8 min → stage → **tgz 41,364,078 B / 2789 files** sha `f4740702…`；profile 重装 fresh；`ov-p1-b` **20/20 gates green**；`out/mainImpl.js` 含 `headless-fallback`。
- **仍余**：P1 状态机（window-all-closed 不退出/显式退出/空闲回收/按需唤起/崩溃恢复/in-flight）；`ide.searchView` 真 ripgrep；`ide.buffers` 真实快照；`statPath`。
## 39. AO-17 P1 第三批：无窗口后台生命周期（`70a63ef2`，2026-12-23）——`window-all-closed` 保活 + 空闲回收状态机

- **新增 overlay patch 903**（`dsh/workbench-overlays/patches/903.patch`，manifest patches **528→529**）：`src/vs/platform/lifecycle/electron-main/lifecycleMainService.ts` 的 `windowAllClosedListener` 开头加：`if (!this._quitRequested && (globalThis as { __DSH_IDE_KEEP_BACKGROUND__?: boolean }).__DSH_IDE_KEEP_BACKGROUND__ === true) { this.trace(...); return; }` —— 最后一个窗口关闭时不再立即 `app.quit()`；显式退出（`_quitRequested`）仍走原路径。
- **新纯模块** `dsh/workbench-overlays/new-files/src/vs/platform/dsh/electron-main/dshBackgroundLifecycle.ts`（注入 `quit`/`setKeepAlive`/`idleMs`/`now`）：状态 `ready → windowless → reaping → stopped`。
  - `windowClosed(remaining)`：仅当 remaining === 0 → `windowless` + `setKeepAlive(true)` + 武装 idle 定时器（默认 **30 min**，plan 33 §6.2；`idleMs:0` = 关窗即回收）；有窗口时忽略。
  - `windowOpened()`：回 `ready` 并取消定时器 + 关 keepalive。
  - `activity()`：windowless 下重新武装定时器（headless 任务到达时调用）。
  - 空闲到期：`reaping` → keepalive false → `quit()`；`explicitQuit()`：清 timer、`stopped`、keepalive false、`quit()`，之后 `windowClosed` 不再复活。`dispose()` 清 keepalive 不 quit。
  - Node timer `unref()` 用 `unknown` 过渡类型调用（DOM typings 无 unref；修 TS2352）。
- **main 接线** `dshMainService.ts`：`dsh-parent-pid` 分支内 `createDshBackgroundLifecycle({quit: () => app.quit(), setKeepAlive: (on) => { (globalThis as {...}).__DSH_IDE_KEEP_BACKGROUND__ = on; }})`；`windowsMainService.onDidChangeWindowsCount(event => newCount>0 ? windowOpened() : windowClosed(0))`；dispatcher `headless:` 包装先 `this.backgroundLifecycle?.activity()` 再 execute。
- **探针** `packages/host/scripts/probe-dsh-background-lifecycle.test.mjs`（离线，短超时轮询）：正常窗口生命周期（有剩余窗口忽略、最后窗口 keepalive）；idle reap（短 idleMs 达 reaping、keepalive false、quit 1 次）；activity 重置 timer（50ms 后 activity →  postpone reap）；explicitQuit 后 stopped 且不复生；idleMs 0 立即 reap；dispose 不 quit。**全绿**。
- **验证**：materialize ok（patches 529 / newFiles 548 / compared 8114 / verify ok）；client tsc 0（先修 TS2352）；`dsh:quality` exit 0；gulp → stage → **tgz 41,364,829 B / 2789 files** sha `33acc46c…`；profile 重装 fresh；`ov-p1-c` **20/20 gates green**；`out/mainImpl.js` 含 `__DSH_IDE_KEEP_BACKGROUND__` 与 backgroundLifecycle 逻辑。
- **未做 / 限制**：Node 侧 `app.quit()` 的实际效果、真实关窗后 Host 的 `ideSurfaceClosed` 语义（Host 可能认为 IDE 不可用 → 需 Host 侧状态拆分，未做）；`window-all-closed` 保活只有 dsh-parent-pid 启动（`install` 在 constructor 的 `if (args['dsh-parent-pid'])` 分支）；macOS 语义未测；崩溃恢复/in-flight/按需唤起未做；真机未验证。
## 40. AO-17 P1 第三批的动态自证：关最后一个窗口后 IDE main 仍存活（隔离 E2E，`.build/p1-windowless-*`，2026-12-23）

- **方法**：`.build/ov-p1-windowless-e2e.mjs`（经 `.build/ov-electron-run.mjs`、Electron-as-Node）：隔离 Host peer → `launch()`（folder=repo）→ 等 `readyState=complete` + `USABLE_EXPR` usable → 等 3 s → CDP 在 renderer 里 `window.close()` → 等 6 s → 查 `idePid` 存活 + `cdpTargets(cdpPort)` 的 page 数。
- **结果（idePid 25916）**：ready true、usable true → 关窗后 **`ideAliveAfterClose: true`、`cdpPages: 0`**（没有窗口、IDE main 仍存活）→ `ok: true`。Host trace 另记 `ide surface closed; lastSurface=desktop ok=true`、`launchWindowsGui kind=cold … --dsh-parent-pid=47004`。
- **含义**：patch 903 的 `window-all-closed` 保活在真实运行中生效（stock Windows 在此路径会 `app.quit()`）。运行日志未出现 keepalive trace 行（main.log 是 info 级，trace 不落盘）；`ideSurfaceClosed` 已由既有 `onDidChangeWindowsCount(0) → notifyIde(SURFACE_CLOSED)` 发出。
- **未证明**：关窗后 Host 的 `ide.*` 能力 ask 是否被 main 的轮询接走并返回成功（需要 Host 侧 ask API；本轮只验证 main 存活 + 无窗口）。按代码：Host inbox `/dsh-ide/ide/inbox` 无 surfaceClosed 门禁（只有 command-bus 的 `ide.bus` 用 `getIdeSurfaceClosed`）→ headless 路径不受 `ideSurfaceClosed` 影响；且 P1 batch 2 的 zero-window fallback 会把三能力路由到 `headless:host`。
- **未做**：完整「关窗 → Host ask ide.scmStatus → 成功」端到端（需 Host 侧触发通道）；真机。
## 41. 收口门禁复跑二（`ov-final-b`，2026-12-23T07:02Z，P1 三批之后）

- `node scripts/dsh-opt-gates.mjs ov-final-b` → **20/20 gates green**；`.build/opt/gates/ov-final-b/gates-summary.json`（results 20 / exit0 20，recordedAt 07:02:59Z）；门禁集合同 ov-final-a（typecheck-client、dsh-quality、boundary-scan、client-delta、lib-freshness、audit-borrow、surface-validate、gen-ledgers-check、probe-groups-check、gen-client-overlays-check、sync-client-overlays-check、verify-client-overlays、overlay-tooling、upstream-sync-selfcheck、materialize-check、gen-sync-package-list-check、scan-packaged-artifacts、gen-peer-paths-check、catalog-client-check、coexistence-probes）。
- 自 ov-final-a 后变更：P1 三批（dshHeadlessCore、headless fallback、patch 903 + dshBackgroundLifecycle）与文档；overlay `patches 529 / newFiles 548 / compared 8114`；tgz **41,364,829 B / 2789 files** sha `33acc46c…`；长期基线仍 `ov-bc1-b`（其 `quality.label` 是 ov-bc1-b；新数字按需要再 `--record`，本轮未重复）。
## 42. AO-17 P1 第四批：窗口销毁时 in-flight 任务立即结算 `window-closing`（`48414db3`，2026-12-23）

- **问题**（plan 33 §6.2「关窗瞬间 in-flight job」）：`dshCapabilityDispatcher` 把任务发给窗口后，如果窗口在其回答前被销毁，要等 20 s `timeoutMs` 才 report 失败。
- **改动**：
  - `dshCapabilityDispatcher.ts` 增加 `windowClosed(windowId): number`：对 `pending` 中 `workerId === win:<id>`（或等于传入的 windowId 原值）的任务立即 `clear` 并 `reportResult({ ok:false, error: 'window-closing: window <id> closed before answering <cap>' })`，返回失败数；其他窗口的 pending 不动。id 兼容 `win:<id>` 与裸 `<id>`。
  - `dshMainService.ts` 的 `onDidDestroyWindow` 钩子增加 `this.capabilityDispatcher?.windowClosed(String(window.id))`。
  - 探针 `probe-dsh-headless-core.test.mjs` 追加：pending=1 → windowClosed('1') 返回 1 → report 到 `window-closing` 且 pending=0；两个窗口时只清对应窗口。
- **验证**：materialize+verify ok；client tsc 0；`dsh:quality` exit 0；gulp → stage → **tgz 41,365,066 B / 2789 files** sha `b67368f2…`；profile fresh；`ov-p1-d` **20/20 gates green**；`out/mainImpl.js` 含 `window-closing`。
  - 探针 bug 小结：windowClosed 起初把入参直接拼成 `win:<id>`，而 probe 的 windowId 用了 `w1`（非 `win:` 约定），断言失败 → 改为兼容两种并让 probe 用 `win:1` 的 windowId 调用裸 `'1'`。
- **未做**：按需唤起、崩溃恢复、ripgrep 真搜索、真实 buffers 快照、statPath。
## 43. AO-17 P1 第五批：无窗口 `ide.searchView` 真 ripgrep 搜索（`c762f8af`，2026-12-23）

- **契约观察**：renderer 的 `ide.searchView` 读取当前打开的搜索视图（忽略 args 除 `limit`），Host 无 `ide.searchView` 主动 caller；协议没有 `statPath` 能力名（`dsh.ide.statPath` 是命令总线本地命令）。为了无窗口可搜索，本批启用 `args.query`：
- **改动**：
  - `dshHeadlessCore.ts`：`DshHeadlessPorts` 增可选 `runRg?`；`ide.searchView` 改为 `searchView(job)`：无 `args.query` → 原关闭形状 `{open:false,query:null,count:0,matches:[]}`；有 query → `runRg(['--json','--color','never','-e',query,'.'], workspace)`（缺端口 → 错误 `needs a ripgrep port`；缺 workspace → `needs a workspace`；rg 退出非 0/1 → 错误）；解析 rg JSON 行：`type:'match'` 的 `data.path.text`（去 `./`，`\`→`/`）、`line_number`、`lines.text`、首个 `submatches[0]` 取命中文本 preview → `{open:true, query, count: 总匹配, fileCount: 去重文件, matches:[{label:'path:line',path,line,preview}]（limit 1..200，默认 30）}`。
  - `dshMainService.ts`：真实 `runRg` 端口——懒加载动态 `import('@vscode/ripgrep-universal')` 取 `rgPath`，把 `node_modules.asar` 替换为 `node_modules.asar.unpacked`（与 workbench 同法；已核实 dev staged 与安装布局都有 unpacked `ripgrep-universal`），`execFile(rgPath, args, {cwd, timeout:10_000, windowsHide:true, maxBuffer:8MB})`；模块路径缓存在 service 实例上。
  - 探针 `probe-dsh-headless-core.test.mjs` 追加：两行匹配的 JSON → `count=2/fileCount=2/matches[0]={label:'src/a.ts:3',path:'src/a.ts',line:3,preview:'foo'}`；`rg` 参数 `['--json','--color','never','-e','foo','.']` + cwd；无 query 不调 rg 且返回关闭形状；无端口/无 workspace/rg exit 2 三种错误。
- **踩坑**：插入 runRg 时锚点吞掉了 runGit 回调的闭合 `}),` → tsc TS1109/TS1005（157 行）；补回闭合后 tsc 0（脚本锚点 indentation 要对准 `\t\t\t\t});`）。
- **验证**：materialize+verify ok；client tsc **0**；`dsh:quality` exit 0；gulp → stage → **tgz 41,365,653 B / 2789 files** sha `e5a8a139…`；profile fresh；`dsh-opt-gates ov-p1-e` **20/20 gates green**；bundle 含 `runRg`、`ripgrep-universal`、`--json`。
- **未做**：真机验证 rg 实际执行；`ide.buffers` 真实快照；按需唤起、崩溃恢复。
## 44. AO-17 P1 第六批：`before-quit` 钩子让显式退出永不被保活否决（`41790ca6`，2026-12-23）

- **问题**：patch 903 的保活条件只看 `!this._quitRequested && __DSH_IDE_KEEP_BACKGROUND__`。显式退出走 `app.quit()` → `before-quit` 设 `_quitRequested` 后才 `window-all-closed`；但当最后一个窗口已关（windowless，keepalive=true）后用户从托盘/菜单退出时，需要保证 keepalive 标记及时清掉、idle timer 不再触发二次 quit。
- **改动**：`dshBackgroundLifecycle.ts` 增 `onQuitRequested()`（清 idle timer → `stopped` → `setKeepAlive(false)`，**不调用 quit**，幂等）；`explicitQuit()` 改为 `this.onQuitRequested(); ports.quit();`；`dshMainService.ts` 在 `dsh-parent-pid` 分支注册 `app.on('before-quit', () => { this.backgroundLifecycle?.onQuitRequested(); })`。
- **探针** `probe-dsh-background-lifecycle.test.mjs` 追加：windowless 下 `onQuitRequested()` → stopped、keepalive false、`quits===0`（不重入 quit）；随后 `windowClosed(0)` 不再复活、再调 `onQuitRequested()` 仍不 quit。
- **验证**：materialize+verify ok；client tsc 0；`dsh:quality` 0；gulp → stage → **tgz 41,365,774 B / 2789 files** sha `0c31dbcf…`；profile fresh；`ov-p1-f` **20/20 gates green**；bundle 含 `onQuitRequested` 与 `before-quit`。
- **未做**：真实的托盘/菜单退出路径未跑 E2E（仅纯逻辑探针）；按需唤起、崩溃恢复、真实 buffers 快照。
## 45. AO-17 P2 LSH 首批：LSP 帧层 + stdio 语言服务会话（真实 JSON language server 探针）（`ebbb3fe2`，2026-12-23）

- **新模块 1** `packages/host/src/kernel/lsh/lspFrames.ts`（纯）：`encodeLspMessage`（`Content-Length: n\r\n\r\n` + UTF-8 JSON）；`createLspFrameParser(onMessage)` 增量解析器（任意 chunk 切分、多帧、忽略坏 body，`pendingBytes()`）。
- **新模块 2** `packages/host/src/adapters/runtime/lshSession.ts`（因 kernel 禁 `child_process`，放 adapters/runtime）：`createDshLshSession({command,args,workspace,languageId,cwd?,env?})` → `spawn`（stdio pipe，windowsHide）→ LSP `initialize`/`initialized` → `diagnostics(uri,text,timeoutMs)`（`didOpen` → 等 `publishDiagnostics` → `[{severity,message,line,column}]`）；`format(uri,text,timeoutMs)`（`textDocument/formatting` → 应用 TextEdit → 返回新文本或 null）；`dispose()`（`shutdown` → `exit` → 500ms 后 kill 兜底）；`alive` getter。
- **新探针** `packages/host/scripts/probe-dsh-lsh.test.mjs`：帧层 round-trip/分片/多帧；用 staged app 的 **真实 JSON language server**（`packages/host/app/extensions/json-language-features/server/dist/node/jsonServerMain.js`，`node <entry> --stdio`）：invalid JSON → `diagnostics count: 1 [severity 1 "Colon expected" line 0 column 12]`；format `{"a":1,"b":[1,2]}` → 2 空格缩进多行结果；dispose 后 `alive=false`。
- **踩坑与门禁**：
  - 首版放 `kernel/lsh/lshSession.ts` 触发 kernel boundary（`kernel banned API token: child_process`）→ 移到 `adapters/runtime/`（同层已有 `launch.ts`/`process-control.ts` 用 child_process），`lspFrames.ts` 留 kernel（纯）。
  - `verify-typed-errors` 3 处裸 `new Error`：plain-error 注释须**紧邻 new Error 站点前**（放在 `new Error(` 参数内不算；规则 `/^\/\* plain-error:\s+\S[^\r\n]*\*\/$/`）→ 调整位置后 gate OK。
  - `probe-reversibility-audit` 5 处 BARE（3 `.on(` + 2 `setTimeout`）→ 存 handler 引用并在 `release()` 里 `child.stdout.off('data',…)`、`child.stderr.off`、`child.off('exit')`、`clearTimeout`；重跑 **wrapped 30 / allowed 4 / BARE 0**。
  - 探针 server 路径不能用 `process.cwd()`（dsh-quality 以别的 cwd 跑）→ 用 `new URL('../app/extensions/.../jsonServerMain.js', import.meta.url)`。
  - 门禁初次 19/20：`probe-installed-plugin-freshness` 失败（tgz 新 dist 未重装 profile）→ 重装 desktop profile + freshness OK → 复跑 `ov-p2-a` **20/20**。
- **验证**：`dsh-quality` exit 0（含新探针 127 项）；`build-host` 成功（dist/lsh）；`build-plugin --no-probes` → **tgz 41,370,437 B / 2791 files**（+2 js）sha `0abb706e…`；`ov-p2-a` **20/20 gates green**；`gen-ledgers` OK。
- **范围外 / 未做（P2 其余）**：LSH Host 侧池（`lsh.maxServers` LRU、idleMinutes 回收、startupTimeout、退避重启）、Host 无窗口路由（`ide.diagnostics`/`ide.format` → LSH）、web/extension host 窗口路径优先与「窗口开着时 LSH 不重复起」、CSS/HTML/TS-JS 适配、workspace 边界/`.dshignore`/`no-language-service` typed 错误、进程登记、S5 预算实测、设置项 `lsh.*`。当前只是可用的底层会话与真实 server 自证。
## 46. AO-17 P2 LSH 第二批：语言服务池策略（纯）——LRU 上限 / 空闲回收 / 重启退避（`3446b26f`，2026-12-23）

- **新模块** `packages/host/src/kernel/lsh/lshPool.ts`（纯，无 I/O）：
  - `createDshLshPool({maxServers, idleMs, now})` → `get`（命中即刷新 `lastUsedAt`）、`put`（超出 `maxServers` 时逐出最久未用的条目并返回 evicted）、`delete`、`reap(nowMs)`（`now - lastUsedAt >= idleMs` 的条目移出并返回）、`keys`、`size`；默认 `maxServers 2`、`idleMs 10min`（计划 33 `lsh.maxServers=2` / `lsh.idleMinutes=10`）。
  - `lshRestartBackoffMs(attempt)`：0→0，1→1s、2→2s、3→4s… 上限 30s（崩溃/启动失败退避重启的纯计算）。
- **探针**（`probe-dsh-lsh.test.mjs` 追加）：2 个 server 上限下插第三个 → 逐出 css（被 touch 过的 json 留下）；推进时钟并 touch html 后 `reap` 只回收 json；`delete` 后 size 0；退避 0/1s/2s/4s/30s 断言。
- **踩坑**：探针起初 json 与 html 在同一时刻被 touch 导致 reap 回收 2 个（`2 !== 1`）→ 改为先 touch html 再推进时钟，只让 json 过期。
- **验证**：`dsh-quality` exit 0；`build-host`、`build-plugin --no-probes` OK → **tgz 41,371,454 B / 2792 files** sha `18cd0250…`（+lshPool.js）；profile 重装 fresh；`ov-p2-b` **20/20 gates green**；`gen-ledgers` OK。
- **未做**：池尚未接入运行时（无 Host 侧「按语言/workspace 取会话、启动失败计入退避、定时 reap、dispose 时全部关闭」的接线）；Host 无窗口路由 `ide.diagnostics`/`ide.format` → LSH 未做；CSS/HTML/TS 适配未做；`lsh.*` 设置未加；S5 预算未测。
## 47. AO-17 P2 LSH 第三批：无窗口 `ide.diagnostics`/`ide.format` 路由到 LSH（`0771e3f8`，2026-12-23）

- **dispatcher（内核 `packages/host/src/kernel/capability/dispatcher.ts` + IDE 镜像 `dshCapabilityDispatcher.ts`）**：
  - `HEADLESS_CAPABILITIES` / `DSH_HEADLESS_CAPABILITIES` 增加 `ide.diagnostics`、`ide.format`；新增 `LSH_CAPABILITIES` / `DSH_LSH_CAPABILITIES = {'ide.diagnostics','ide.format'}`。
  - `required:'headless'` 分支：先判 headless 集合再判 UI 集合（否则 `ide.format` 会因在 `UI_CAPABILITIES` 里被拒）；其余不变。
  - 无就绪窗口时：`required:'any'` 且能力在 headless 集合 → `headless:host`，reason 对 LSH 能力为 **`lsh-fallback`**（其它仍 `headless-fallback`）；**带 `target.workspace` 的请求**在没有同 workspace 窗口且 `ready.length===0` 时也回退 `lsh-fallback`（不再 `target-unavailable`）；有窗口（focused / 同 workspace / read-only fallback）仍走窗口优先。
- **headless 执行器 `dshHeadlessCore.ts`**：
  - `DshHeadlessPorts` 增可选 `lsh?: { diagnostics(workspace,path,text,timeoutMs); format(...) }` 与 `files?: { read(abs); write(abs,text) }`。
  - `ide.diagnostics` → `lshDiagnostics`：需 `target.workspace`；path 必须在 workspace 内（拒绝 `..` 与越界）；读文件（`files.read`）；调 `lsh.diagnostics` → 只保留 `error`/`warning` 项，`count`、`truncated`（>50）、`items` 前 50、`{path,count,truncated,items,source:'lsh'}`。缺 LSH/文件端口 → error `no-language-service: …`。
  - `ide.format` → `lshFormat`：同上路径守卫 + 读文件 → `lsh.format` → 无编辑 `{path,formatted:false,reason:'no edits',source:'lsh'}`；有编辑则 `files.write` 落盘 → `{path,formatted:true,source:'lsh'}`。
- **探针**（`probe-dsh-headless-core.test.mjs` 追加 + 旧断言更新；`probe-window-dispatcher.test.mjs`、workbench `probe-dsh-capability-dispatcher.test.mjs` 更新）：镜像/内核 `ide.diagnostics`/`ide.format` 无窗口 → headless reason `lsh-fallback`；有窗口 → window；`ide.openFile` + headless 仍 `target-unavailable`；执行器用假 LSH 端口：diagnostics 仅 error/warning（info 被滤）、path 越界拒绝、format 写回 `files.write`、无编辑形状、无端口 → `no-language-service`。旧断言里 `ide.diagnostics` 的 `no-window-for-capability` 改用 `ide.context` 代表；r7 旧「does not implement ide.diagnostics」改为 `no-language-service`。
- **踩坑**：`DshHeadlessPorts` 接口在插入 lsh/files 端口时漏了闭合 `}` → 物化后 TS 解析错误（`Expected '{', got 'interface'`）→ 补 `}`。workbench 探针真源在 `dsh/workbench-overlays/new-files/test/dsh-probes/`（物化树是 gitignored 生成物）→ 改真源再物化。
- **验证**：materialize+verify ok；client tsc **0**；`dsh:quality` exit 0（含 workbench probes）；build-host/build-plugin → **tgz 41,371,554 B / 2792 files** sha `20e12753…`；profile 重装 fresh；`ov-p2-c` **20/20 gates green**。
- **未做（下一步）**：**main 尚未把真实 LSH 会话接入执行器**（`dshMainService` 的 `createDshHeadlessExecutor` 仍只有 runGit/runRg → 无窗口 `ide.diagnostics`/`ide.format` 目前会得到 typed `no-language-service`，不会假装成功）；LSH 池未接运行时（启动/复用/退避/reap）；CSS/HTML/TS 语言映射；`lsh.*` 设置；进程登记与 S5 预算；真机。
## 48. AO-17 P2 LSH 第四批：IDE main 的真实 LSH 客户端并接入 headless 执行器（`f740e1fa`，2026-12-23）

- **新 overlay 模块** `dsh/workbench-overlays/new-files/src/vs/platform/dsh/electron-main/dshLshClient.ts`：`createDshLshHost({resolveServer, env, idleMs})` → `{diagnostics(workspace,path,text,timeoutMs), format(...), dispose()}`：
  - 懒启动：`spawn(process.execPath, [server.script, ...args], {cwd: workspace, env: {...process.env, ELECTRON_RUN_AS_NODE:'1'}, windowsHide:true})` —— 用 Electron 可执行文件 + `ELECTRON_RUN_AS_NODE=1` 以普通 Node 方式跑 bundled JSON language server（`<appRoot>/extensions/json-language-features/server/dist/node/jsonServerMain.js`）。
  - LSP 帧：`Content-Length` 解析/编码（同 `lspFrames` 逻辑内联）；`initialize`/`initialized`；`didOpen` → `publishDiagnostics` → 规范化 items（severity error/warning/info，1-based line/column，source:'json'）；`textDocument/formatting` → 应用 TextEdit；空闲 `idleMs`（默认 10min）后 `dispose`（kill + 移除监听）。
  - **修 bug**：format 前必须再发 `didOpen`（带当前文本）——否则 server 用上一次诊断时的文本算编辑，结果错乱（探针发现 `{"a":1,"b" 2}` 的编辑被应用到新文本 → 花括号错位）。
- **接线** `dshMainService.ts`：`createDshHeadlessExecutor({... lsh: this.lshHost(), files: {read: fs.readFile, write: fs.writeFile}})`；`lshHost()` 懒建（`app.getAppPath()` → `resolveServer(path)`: 仅 `.json` → JSON server；其它 → undefined → 执行器 `no-language-service`）；`app.on('before-quit')` 先 `this.disposeLsh()` 再 `onQuitRequested()`。
- **新探针** `packages/host/scripts/probe-dsh-lsh-host.test.mjs`（经 `.ts` 直接 import 物化后的 dshLshClient）：真实 JSON language server：invalid JSON → `severity error, startLine 1, message /Colon expected/`；format `{"a":1,"b":[1,2]}` → 2 空格缩进；非 `.json` 路径 → `no-language-service`。**通过**。
- **验证**：materialize+verify ok；client tsc **0**（先修 Promise.race 联合类型缺 `result` → 显式标注）；`dsh:quality` exit 0（含新探针）；gulp → stage → **tgz 41,374,648 B / 2792 files** sha `15823f47…`（bundle 含 `jsonServerMain`/`textDocument/formatting`/`lshHost`）；profile 重装 fresh；`ov-p2-d` **20/20 gates green**。
- **仍未做**：真实无窗口 E2E（关窗 → Host ask `ide.diagnostics` → LSH 返回）；池接运行时（多语言/多 workspace LRU、退避重启）；CSS/HTML/TS 映射（目前仅 JSON）；`lsh.*` 设置；`.dshignore`；进程登记/S5 预算；真机。
## 49. AO-17 P2 LSH 第五批：多语言宿主池（JSON + CSS，LRU 2 / idle / 按语言会话）（`96a8b341`，2026-12-23）

- **`dshLshClient.ts` 重写为按语言会话池**：`sessions: Map<workspace|languageId, ActiveSession>`；`maxServers`（默认 2）→ `evictLru()`；每会话 `lastUsedAt`；`idleMs` 到期逐出所有过期会话并在尚有会话时重新武装定时器；`ensureSession(workspace, server)`：命中且 alive 复用并刷新 lastUsedAt；否则 start → initialize → initialized → evictLru → armIdle；`diagnostics`/`format` 都先 `ensureSession`（format 可自行启动会话）；`dispose()` 关闭所有会话。
- **`dshMainService.resolveServer`**：`.json` → jsonServerMain（json）；**`.css` → cssServerMain（css）**；HTML **故意不映射**（实测 htmlServerMain 不带 initializationOptions 时对 4 种畸形样例返回 0 条 diagnostics → 不能声称支持；记录 TODO）；`maxServers: 2`。
- **探针** `probe-dsh-lsh-host.test.mjs` 追加：真实 CSS server `a { color: ; }` → `severity error, /property value expected/, source css`；同一 host 内 JSON 诊断 + JSON format 仍正常；`.html` → `no-language-service`；`dispose` 关闭两个会话。通过。
- **踩坑**：首次把 CSS 映射直接改在物化树 `packages/workbench/.../dshMainService.ts` → 重新物化被覆盖（overlay 真源没改）；随后改 overlay 真源 `dsh/workbench-overlays/new-files/.../dshMainService.ts` 才持久。`maxServers` 同样只在 overlay 真源里加。
- **验证**：materialize+verify ok；client tsc 0；`dsh:quality` exit 0；gulp → stage → **tgz 41,375,018 B / 2792 files** sha `625a7c2a…`（bundle 含 `cssServerMain`、`maxServers`）；profile fresh；`ov-p2-e` **20/20 gates green**。
- **仍未做**：无窗口端到端 E2E（关窗 → Host ask → LSH 返回）；HTML 适配（需 initializationOptions）；TS/JS；`lsh.*` 设置；`.dshignore`；进程登记/S5 预算；真机。`lshPool.ts`（纯策略）与 `lshClient.ts` 内置池逻辑目前各自独立（client 未使用 lshPool）。
## 50. AO-17 P2 LSH 第六批：客户端应答 server→client 请求 + HTML 实测结论（`9a276cdf`，2026-12-23）

- **修复** `dshLshClient.ts`：`onData` 收到 `typeof msg.id === 'number' && typeof msg.method === 'string'`（server→client 请求，典型 `workspace/configuration`）时回 `{jsonrpc:'2.0', id, result:null}` → 服务器拉配置不会挂起。
- **HTML 实测（未启用，不声称支持）**：
  - 直接 `spawn(node, htmlServerMain.js --stdio)` + `initialize` + `initialized` + `workspace/didChangeConfiguration {settings:{html:{validate:{scripts:true,styles:true},format:{enable:true}}}}` + `didOpen('<div><span></div>')` → 4 s 后只有 1 条 `publishDiagnostics` 且 `diagnostics: []`。
  - 无配置时也试过 4 个畸形样例（未闭合 span/div、`<foo></bar>`、合法片段）→ 全部 0 条。
  - server 代码显示诊断需要 `workspace/configuration` 拉取（`ConfigurationRequest`）与 `didChangeConfiguration` 设置；客户端之前不应答该请求可能造成缺失，但补了通用应答后依然为 0 ⇒ **本轮把 HTML 留作未映射**（`resolveServer` 仅 `.json`/`.css`），在记录与报告写明「HTML 未适配」。
- **验证**：materialize ok；client tsc 0；`dsh:quality` exit 0；gulp → stage → **tgz 41,375,047 B / 2792 files** sha `c6ccb0e1…`；profile fresh；`ov-p2-f` **20/20 gates green**。
- **仍未做**：无窗口端到端 E2E；HTML 适配（需弄清 htmlServerMain 的诊断条件，可能需真正应答 `workspace/configuration` 的 html/css/javascript/js-ts 四段设置而非 null）；TS/JS；`lsh.*` 设置；`.dshignore`；进程登记/S5 预算；真机。
## 51. AO-17 P2 LSH 第七批：无窗口 diagnostics/format 端到端（离线 e2e 探针，`0b27c1dd`，2026-12-23）

- **新探针** `packages/host/scripts/probe-dsh-lsh-e2e.test.mjs`：**真实 Host inbox + IDE-main dispatcher（`windows: () => []`，零窗口）+ headless 执行器 + 真实 `dshLshClient`（spawn bundled JSON language server）+ 真实文件读写** 的离线端到端：
  1. `inbox.ask('ide.diagnostics', {path:'a.json'}, {target:{workspace: ws}})` → 收到 `{count:1, items:[{severity:'error', message:/Colon expected/, source:'json'}], source:'lsh', path:'a.json'}`；
  2. `inbox.ask('ide.format', {path:'b.json'}, …)` → `{formatted:true, path:'b.json', source:'lsh'}`，磁盘上 `b.json` 被写成 2 空格缩进；
  3. `a.html`（文件存在但未映射）→ inbox 错误信息含 `no-language-service: no language server for a.html`；
  4. `sends === 0`：无窗口被触达（路由全部 `lsh-fallback` → headless）。
- **踩坑**：最初没在临时 workspace 写 `a.html` → 得到 `file not readable: a.html`（执行器先读文件再问 LSH）；补文件后得到预期的 no-language-service。
- **路线说明**：本批未改产品代码（tgz 保持 41,375,047 B / 2792 files 不变），只新增探针。它与真实运行时差异：运行时 `dshMainService.lshHost()` 的 `resolveServer` 由 `app.getAppPath()` 构建（探针里由 `fileURLToPath` 直接给 script 路径）；dispatcher 的 `report` 在运行时是 `dshLink.reportCapabilityResult`（探针里是 `inbox.complete`）。
- **验证**：`dsh:quality` exit 0（含新探针）；`ov-p2-g` **20/20 gates green**；profile fresh。
- **仍未做**：真机/真实运行的关窗→Host ask→LSH 端到端；HTML/TS 适配；`lsh.*` 设置；`.dshignore`；进程登记/S5 预算。
## 52. 收口门禁复跑三：`ov-final-c` 20/20（2026-12-23T09:11Z，P1 六批 + P2 七批之后，干净 HEAD）

- `node scripts/dsh-opt-gates.mjs ov-final-c` → **20/20 gates green**；`.build/opt/gates/ov-final-c/gates-summary.json`（20 results, exit0 20, recordedAt 2026-12-23T09:11:28Z）。
- 当前数字：tgz **41,375,047 B / 2792 files**（sha `c6ccb0e1…`）；overlay patches 529 / newFiles 548 / compared 8114；长期基线仍 `ov-bc1-b`。
- 文档同步：report 37 与 README/AGENTS/台账的「最近门禁」标签 `ov-final-b` → `ov-final-c`；门禁日志目录改为 `.build/opt/gates/ov-final-c/`。
- 本轮还做了 HTML 语言服务的进一步实测（不改变代码）：①给 `workspace/configuration` 回真实 `html.validate{scripts:true,styles:true}` 设置；②先 `didOpen` 再 `didChange`（触发 500ms 校验路径）；③换非法属性样例 `<div class=></div><p><b></p>` → 均只收到 `publishDiagnostics diagnostics:[]`。**结论：HTML 保持未映射**（`resolveServer` 仅 json/css）。
## 53. AO-17 P2 LSH 第八批：窗口重开回收 LSH + didOpen version 递增（`c9f0370c`，2026-12-23）

- **`dshMainService.onDidChangeWindowsCount`**：`newCount > 0` 时先 `this.disposeLsh()` 再 `backgroundLifecycle.windowOpened()` —— 窗口重新打开后由 renderer 路径接管 diagnostics/format，无窗口 LSH 会话被回收（计划 33「窗口重开 LSH 回收」）。
- **`dshLshClient`**：`ActiveSession.docVersion` 字段；每次 `didOpen`（diagnostics 与 format 两处）用 `++session.docVersion`，同一 URI 重复 open 视为更新文档（此前固定 `version:1`/`2`）。
- **验证**：materialize+verify ok；client tsc 0；`dsh:quality` exit 0（含 `probe-dsh-lsh-host`、`probe-dsh-lsh-e2e` 仍绿）；gulp → stage → **tgz 41,375,040 B / 2792 files** sha `f14f102b…`（bundle 含 `docVersion`）；profile fresh；`ov-p2-h` **20/20 gates green**。
- **未做**：`lsh.*` 设置——查 `probe-config-exec`：`Config({})` 必须 `deepEqual {}`，向 Host Config 加带默认值的 `lsh` 键会破坏该断言，且 Host config 目前无线到 IDE main 的通路（只有 appDir）→ 本次没加；HTML/TS 适配、S5 预算、真机 E2E 仍未做。
## 54. AO-17 P2 LSH 第九批：失败退避（initialize 失败/异常退出 → 1s→2s→4s…30s 内不再每次重起）（`a662bc9a`，2026-12-23）

- **`dshLshClient.ts`**：新增 `failures: Map<key,{attempts,until}>` + `backoffMs(attempts)=min(30000, 1000*2^(attempts-1))`；`ensureSession` 在创建前检查 `Date.now() < until` → 返回 typed 错误 `language server for <lang> is backing off after N failure(s); retry in Xms`（不 respawn）；initialize 失败或**意外** server exit → `noteFailure(key)`；成功 initialize → `failures.delete(key)`；`dispose` 不记失败；`ActiveSession.failureNoted` 去重（server 立即 exit + initialize 失败只算 1 次）。
- **探针** `probe-dsh-lsh-host.test.mjs` 追加：不存在的 server 脚本 → 第一次 `diagnostics` 返回 `language server initialize failed`（typed）；紧接着第二次调用 → `/backing off after 1 failure/`（不重起）。
- **踩坑**：第一次退避探针失败——错误是 `backing off after 2 failure(s)`。原因：脚本不存在 → child exit 先触发 `onExit`（+1），随后 initialize 失败分支再 `noteFailure`（+1）。加 `failureNoted` 去重后为 1。
- **验证**：materialize+verify ok；client tsc 0；`dsh:quality` exit 0（`probe-dsh-lsh-host`、`probe-dsh-lsh-e2e` 仍绿）；gulp → stage → **tgz 41,375,173 B / 2792 files** sha `afa0c375…`（bundle 含 `failureNoted`、`backing off after`）；profile fresh；`ov-p2-i` **20/20 gates green**。
- **未做**：实际崩溃重启成功的路径（退避后到期的恢复）未做探针；HTML/TS；`lsh.*` 设置；S5 预算；真机 E2E。
## 55. AO-17 P2 LSH 第十批：退避到期恢复探针（`9ecf957e`，2026-12-23）

- **仅探针**（`probe-dsh-lsh-host.test.mjs` 追加）：可变 `target` 脚本路径——先指向不存在的脚本：首调 `initialize failed`，次调 `backing off after 1 failure`；等 1.1s（退避窗口 1s 到期）后把 target 换回真实 JSON server → `diagnostics` 成功（`ok:true` 且 items 非空），**成功清除失败记录**（再调一次仍 `ok:true`，不 backoff）。
- **验证**：`dsh:quality` exit 0；`dsh-upstream-verify` ok；host 探针 4 项 OK。未改产品代码（tgz 保持 41,375,173 B / 2792 files 不变）。
- **仍未做**：真机 E2E；HTML/TS；`lsh.*` 设置；S5 预算。
## 56. AO-17 P2 LSH 第十一批：S5（LSH 活跃态）实测记账探针（`d57db1d8`，2026-12-23）

- **新探针** `packages/host/scripts/probe-dsh-lsh-s5.mjs`：经 `dshLshClient` 起 bundled JSON 与 CSS language server，用 PowerShell `Win32_Process` 枚举本进程直接子进程（node/electron）的 WorkingSetSize 求和。
- **实测（本机，一次采样）**：before `0 proc / 0 B` → JSON 诊断后 `1 proc / 56.6 MB`（56,590,336 B）→ 再加 CSS `2 proc / 120.3 MB`（120,250,368 B）→ `dispose()` 后 `0 proc / 0 B`。诊断结果：JSON invalid `{oops}` → 2 items；CSS `a { color: ; }` → 1 item。
- **踩坑**：探针起初写了 `path.join(process.cwd(), '.build', ...)` → dsh-quality 的 cwd 是 `packages/host` → ENOENT 导致 quality 失败；改为写 `os.tmpdir()` 后 quality 通过（quality runner 会自动跑 `probe-dsh-lsh-*.mjs`）。
- **口径**：此为本机 `node` 子进程工作集（约 56.6 MB/服务），非 Electron Host 进程树口径，不含 Host 自身；S5 预算按计划属“实测记账”性质（S4 才独立小预算）。**未做**：反复采样/置信区间、在真实 Host 下的 S5 采样、S4（关窗后台空闲）。
- **验证**：`dsh:quality` exit 0（含新探针，自动运行）；未改产品代码（tgz 41,375,173 B 不变）。
## 57. 收口门禁复跑四：`ov-final-d` 20/20（2026-12-23T09:44Z，P1 六批 + P2 十一批之后，干净 HEAD）

- `node scripts/dsh-opt-gates.mjs ov-final-d` → **20/20 gates green**；`.build/opt/gates/ov-final-d/gates-summary.json`（20 results / exit0 20，recordedAt 2026-12-23T09:44:26Z）。
- 当前数字：tgz **41,375,173 B / 2792 files**（sha `afa0c375…`）；overlay patches 529 / newFiles 548 / compared 8114；长期基线仍 `ov-bc1-b`（windowReadyMs 376 / dshUsableMs 2557 / IDE WS 1.14 GB）。
- 文档同步：report 37 与 README/AGENTS/台账「最近门禁」标签 `ov-final-c` → **`ov-final-d`**；门禁日志目录 `.build/opt/gates/ov-final-d/`。
- 自 ov-final-c 后的变更：P2 第 8–11 批（窗口重开回收 LSH + didOpen docVersion、失败退避、退避到期恢复探针、S5 记账探针）+ 文档。
## 58. AO-17 P2 S5 记账补测：3 次重复采样（2026-12-23，文档；无代码改动）

- `probe-dsh-lsh-s5.mjs` 连续 3 次：
  - JSON 单服务：56,832,000 / 56,680,448 / 56,619,008 B → **~56.6–56.8 MB**（1 proc）
  - JSON+CSS 两服务：120,877,056 / 120,717,312 / 120,782,848 B → **~120.7–120.9 MB**（2 proc）
  - dispose 后 3 次均 0 proc / 0 B；JSON 诊断 items=2、CSS items=1 每次一致。
- **口径不变**：本机 node 子进程 WorkingSetSize 求和（PowerShell Win32_Process），不含 Host，非 Electron Host 树口径；仅 3 次、单机，不含置信区间。S4（关窗后台空闲）未测。
## 59. AO-17 P2 S4（关窗后台空闲）实测：头一批（`.build/ov-p2-s4-windowless.mjs`，2026-12-23）

- **脚本**（复用 p1 windowless e2e 口径）：隔离 host+IDE → `launch` folder=repo → usable → 等 3s → 采样 S2（窗口打开）→ CDP `window.close()` → 等 6s → 采样 S4（windowless）→ 验证 `ideAliveAfterClose`、`cdpPages`。进程树：由 `idePid` 与 `hostPid` 向下的 `Win32_Process` 子树（含 Host 侧），**加 PID 复用防护**（子进程 CreationDate 在近 10 分钟内）。
- **结果（4 次 run，其中 1 次 S2 采样污染被防）**：
  - S2（窗口打开，9 proc）：1,273,282,560 / 1,272,770,560 / 1,280,253,952 B → ~1.273–1.280 GB；**1 次被 PID 复用污染为 268 proc / 11.1 GB——该值作废**（已加 CreationDate 防护后消失）。
  - S4（关窗 6 秒，windowless，6 proc）：580,894,720 / 586,506,240 / 581,816,320 / 579,846,144 B → **~580–586 MB**，4 次均 6 proc。
  - 结构：S4 的 6 proc = DeepSeek Harness.exe ×4（Host 侧 + IDE main 等）+ `dsh-cua-windows.exe`（Host 的 CUA 辅助）+ conhost.exe。`ideAliveAfterClose:true`、`cdpPages:0`。
- **口径注意**：S2/S4 均为「idePid+hostPid 子树」的总工作集（含 Host 侧与 Host 的 CUA 辅助），不是纯 IDE 树；一次性窗口关闭后 6s 的快照，尚未到 LSH/后台回收时机（30min），也非稳定态。S4 是否满足「独立小预算（初拟 ≤100–150 MB）」未做结论——该口径包含 Host 侧 4 个 Harness 进程与 CUA，不是纯 IDE 后台核心值。
- **未改产品代码**，脚本在 `.build`（gitignored）。
## 60. AO-17 P2 S4 细分口径（`.build/ov-p2-s4b-windowless.mjs`，2 次 run，2026-12-23）

- **细分**（`tree([idePid])` / `tree([hostPid])` 分别采样，均带 CreationDate 近 10 分钟防 PID 复用）：
  - S2 窗口打开：Combined 9 proc 1,269,755,904 / 1,280,274,432 B；**IdeOnly 6 proc 1,050,701,824 / 1,058,885,632 B**；HostOnly 3 proc 219,402,240 / 219,557,888 B。
  - S4 关窗 6 秒后：Combined 6 proc 585,428,992 / 591,822,848 B；**IdeOnly 3 proc 365,793,280 / 372,105,216 B**；HostOnly 3 proc 219,656,192 / 219,746,304 B。
  - `ideAliveAfterClose:true`、`cdpPages:0`（两次）。
- **结构**（实测 items）：S4 IdeOnly = 3 × DeepSeek Harness.exe（153.9 + 57.9 + 160.3 MB）；S4 HostOnly = 1 × DeepSeek Harness.exe (170.2 MB) + dsh-cua-windows.exe (38.9 MB) + conhost.exe (10.6 MB)（conhost 是 dsh-cua-windows 的子进程）。
- **口径更正/注意**：前一节 §59 的 S4「6 proc ~580–586 MB」是 Combined（含 Host）；**纯 IDE 后台核心口径 = 3 proc ~366–372 MB**。计划 33 的 S4 初拟预算 ≤100–150 MB 未达（实测 ~366–372 MB）；本数据为关窗 6 s 快照，未含 30min 空闲回收后的值。
- **脚本**：`.build/ov-p2-s4b-windowless.mjs`（gitignored）；未改产品代码。

**更正（重要）**：`.build/ov-p2-s4b-windowless.mjs` 的 `tree([idePid])` 只遍历**子进程**，不含根进程本身；补测（`selfWs`，`Get-CimInstance Win32_Process -Filter ProcessId===` 取该进程 WorkingSetSize）后：
- S4（关窗 6s）idePid 本体 = **178,495,488 B (178.5 MB)**（另一 run 180,154,368 / 178.5 MB），children 3 proc 361,517,056 / 365,793,280 / 370,688,000 / 372,105,216 B（~361–372 MB，3 个 GPU/NetworkService/node.mojom.NodeService utility）。**纯 IDE 进程合计 = 540.0 MB**（178.5 + 361.5）。
- S2（窗口打开）idePid 本体 = 173,506,560 B（~173.5 MB）；children 6 proc 1,044,434,944 B → **纯 IDE 合计 ≈ 1.218 GB**（三 run 约 1.218–1.232 GB）。
- Host 侧：hostPid 本体 = 397,524,992 / 397,737,984 B（~397.5 MB）；hostPid children 3 proc ≈ 219.5–219.7 MB（1 Harness.exe + dsh-cua-windows + conhost）。**Host + Host 进程合计 ≈ 617 MB**。
- 因此 §60 的「ide-only 366–372 MB」= idePid children only（准确叫 IdeChildren）；**S4 真正 IDE 进程树合计 ≈ 540 MB**（4 proc：main + 3 utility），仍 **> 初拟 ≤100–150 MB 预算**。
- 采样取 `CommandLine` 确认：S4 剩下的 3 个 IDE 子进程 = `--type=gpu-process`（142–158 MB）、`--type=utility --utility-sub-type=network.mojom.NetworkService`（58–59 MB）、`--type=utility --utility-sub-type=node.mojom.NodeService`（158–160 MB；即 `utility:shared-process`? 命令行名 node.mojom.NodeService，对应 IDE main 保活的共享进程）。Host children: 1 Harness.exe（~170–173 MB）+ dsh-cua-windows.exe（~38.8 MB）+ conhost.exe（10.6 MB，cua 子进程）。


## 61. AO-17 P2 LSH 第十二批：HTML 适配（仅内嵌 `<style>`/`<script>` 诊断）——`workspace/configuration` 按 section 应答（`f8bdf3d2`，2026-12-23）

- **子代理调查结论**（`html-ls-probe`，证据 `.build/probe-html/`）：捆绑 `htmlServerMain.js` **没有** HTML 语法校验（`vscode-html-languageservice` 无 `doValidation`；全包 9 处 `doValidation` 只属 CSS/TS 与调度器）；非空 diagnostics 仅来自内嵌 `<style>`/`<script>` 的 CSS/JS 校验，且需要正确的 `workspace/configuration` 应答（请求 sections `css,html,javascript,js-ts`）。`textDocument/diagnostic` 返回 -32601。
- **实测应答形状（关键）**：每个 item 按 section → **仅 `css` 返回 `{validate:true}`，其余 `null`** → HTML server 产出 2 条诊断（`css: property value expected` 1:49 + `javascript: Expression expected.` 1:76）。**返回非空对象给 `html`/`javascript` 反而 0 条**（`dshLshClient` 首版对 html/javascript 返回非空 → 探针 0；改成 css-only 后 2 条）。
- **改动**：
  - `dshLshClient.ts`：`initialize` capabilities 增 `workspace: { configuration: true }`；server→client `workspace/configuration` 请求按 items 逐项回 `section==='css' ? {validate:true} : null`；其余请求仍 `result:null`。
  - `dshMainService.resolveServer`：`.html`/`.htm` → `htmlServerMain.js`（`languageId:'html'`）；注明只校验内嵌 CSS/JS（无裸 HTML 语法校验）。
  - 探针 `probe-dsh-lsh-host.test.mjs` 追加：`p.html`（含 `style>body{color:;}</style>` + `script>var x=;</script>`）→ `ok:true, items:2`，messages 匹配 `property value expected` 与 `Expression expected`；裸畸形 HTML `<div><span></div>` → `ok:true, items:0`。
- **限制（如实）**：HTML 仅内嵌 CSS/JS 诊断返回；**裸 HTML 标签/属性语法错误（如畸形标签）在此捆绑 server 下无诊断**（任何配置）；`format` 对 HTML 未验证（server 的 format require `html.format.enable` 设置，本批未做）；未测 TS/JS 独立文件。
- **验证**：materialize+verify ok；tsc 0；quality exit 0（host 探针含新 HTML 断言、e2e 仍绿）；gulp → stage → **tgz 41,375,361 B / 2792 files** sha `8936b523…`（bundle 含 `htmlServerMain` 与 workspace/configuration css-only 应答）；profile fresh；`ov-p2-j` **20/20 gates green**。
- **子代理**：`html-ls-probe`（调查/证据）、`docs-number-audit`（文档数字审计 → 修复 commit `61a194dd`）。
## 62. AO-17 P2 LSH 第十三批：HTML format 探针 + 文档数字/sha 清扫（`7ccc420a`、`6accb7df`，2026-12-23）

- **HTML format 实测（探针）**：`probe-dsh-lsh-host.test.mjs` 追加断言——`dshLshClient.format` 对 `.html`（`body{color:red}` 内联样式 + `<div><span>x</span></div>` 的丑 HTML）→ `ok:true`、返回 2 空格缩进的 HTML（`<style>` 块、`body {`、`<div><span>x</span></div>`）；`format` 自己调 `ensureSession`（无需先 diagnostics）。**HTML format 可用**；HTML diagnostics 仍只内嵌 CSS/JS。仅探针，无产品代码改动；`dsh:quality` exit 0。
- **子代理 `doc-stale-sweep` 审计** → 修正（`6accb7df`）：方案 32 §13.2 P2 十二批含 HTML 适配、§13.3 tgz **41,375,361 B / 2792 files** sha **`8936b523…`**；报告 37 的 sha 由旧 `33acc46c…` 更正、最近门禁补 `ov-p2-j` 20/20；`docs/README.md`、方案 README、台账、`AGENTS.md` 的「P2 LSH 十一批 / eleven batches」→ **十二批 / twelve batches**。`gen-ledgers --check` OK。
- **当前数字**：tgz 41,375,361 B / 2792 files（sha `8936b523…`）；patches 529 / newFiles 548 / compared 8114；最新门禁 `ov-p2-j` 20/20（整树收口 `ov-final-d` 20/20 @2026-12-23T09:44Z）；long-term `ov-bc1-b`。
- **未做**：TS/JS 独立文件适配（子代理 `ts-ls-probe` 调查中）、`lsh.*` 设置、真机 E2E。
## 63. AO-17 P2 TS/JS 适配调查（子代理 `ts-ls-probe`，2026-12-23，未改代码）

- **结论**：staged app **无 TS/JS 标准 LSP server**，不能直接用 `dshLshClient` 的 Content-Length 帧驱动；可行最小路径是 **tsserver 私有协议薄适配**。
- **证据**：
  - `packages/host/app/extensions/typescript-language-features/dist/extension.js` 只有扩展主进程，无 `server/`；传 `--useInferredProjectPerProjectRoot` 等，无 `--stdio`。
  - `packages/host/app/extensions/node_modules/typescript@6.0.3/lib/` 有 `tsserver.js`（272 B shim → `_tsserver.js`）、`typescript.js`（9.1 MB）；`_tsserver.js` 用 `readline` 按**单行 JSON** 解析，`typescript.js` 直接 `JSON.parse`；无 `tsserverlibrary.js`。
  - 全仓及 `node_modules.asar` 均无 `typescript-language-server`。
  - `.build/ts-probe/probe.cjs`：`node tsserver.js --stdio` 发 LSP 帧 → `Unexpected token 'C', "Content-Length: 215" is not valid JSON`；发行 JSON `configure/open/geterr` → `semanticDiag` 返回 `code:2322 Type 'string' is not assignable to type 'number'`。
- **建议**：`dshMainService.resolveServer` **暂不映射** `.ts/.js` 为 LSP；在 `dshLshClient` 增 tsserver 适配（行 JSON + `configure/open/geterr`，`semanticDiag`→现有诊断项），或引入 `typescript-language-server` 才走 LSP。**尚未实施 tsserver 适配**（另一协议、另一会话模型；本轮只调查记账）。
## 64. AO-17 P2 LSH 第十四批：TS/JS 适配——捆绑 tsserver 的 line-JSON 薄适配（`ceaf77d0`，2026-12-23）

- **子代理 `tsserver-adapter-spike` 实测协议**（`.build/ts-spike/probe1..7.cjs`）：typescript@6.0.3 `tsserver.js` **不是 LSP**：stdin 单行 JSON `{seq,type:'request',command,arguments}`；stdout **Content-Length 帧**（与 LSP 一样分帧）；最小序列 `open{file,fileContent,scriptKindName}` → `geterr{delay:0,files:[file]}`（`configure` 可省）；事件 `syntaxDiag`/`semanticDiag`/`suggestionDiag` + `requestCompleted{body.request_seq}` 收尾；诊断 `start/end` 是 **1-based `{line,offset}`**；`body.file` 为正斜杠绝对路径（小写归一化匹配）；`exit` 命令退出 code 0；单进程 WS 82.5→174 MB。`--disableAutomaticTypingAcquisition` 可省掉 typingsInstaller 子进程。
- **改动**：
  - `dshLshClient.ts`：`DshLshServerResolution.protocol?: 'lsp' | 'tsserver'`；新增 `tsserverDiagnostics(...)`（spawn tsserver → `open` → `geterr` → 收 `syntaxDiag`/`semanticDiag`，映射 `{severity,message,startLine,startColumn,endLine,endColumn,source,code}`，`code` 数字→字符串；`requestCompleted{request_seq}` 结算；超时/退出兜底）；`diagnostics` 在 `server.protocol==='tsserver'` 时走它；`format` 对 tsserver 返回 typed 错误 `language server format unsupported: typescript tsserver adapter provides diagnostics only`。
  - `dshMainService.resolveServer`：`.ts/.tsx/.js/.jsx` → `extensions/node_modules/typescript/lib/tsserver.js`，`languageId:'typescript'`，`args:['--disableAutomaticTypingAcquisition']`，`protocol:'tsserver'`。
  - 探针 `probe-dsh-lsh-host.test.mjs` 追加：`sample.ts` `const x: number = "a";` → `ok:true, items.length:1`，message `/Type 'string' is not assignable to type 'number'/`，`startLine:1,startColumn:7,code:'2322',severity:'error'`；`format` → typed unsupported。
- **验证**：materialize+verify ok；tsc 0；`dsh:quality` exit 0；gulp → stage → **tgz 41,377,140 B / 2792 files** sha `f8b24e33…`（bundle 含 `geterr`/`requestCompleted`/`semanticDiag`/`tsserver.js`/`scriptKindName`）；profile fresh；`ov-p2-k` **20/20 gates green**。
- **限制（如实）**：tsserver 适配 **仅 diagnostics**（每次调用 spawn 一个 tsserver 并退出，未进池/未复用；进程 ~82→174 MB/次）；`format` typed unsupported；未测 `.js/.tsx/.jsx` 实文件（只测 `.ts`）与真机 E2E。
## 65. AO-17 P2 LSH 第十五批：tsserver 会话池化复用（`067aa3d6`，2026-12-23）

- **改动**（`dshLshClient.ts`）：tsserver 从“每次 diagnostics spawn 并退出”改为**按 `workspace|languageId` 复用会话**——新增 `tsSessions: Map<string, TsSession>`，与 LSP `sessions` 共用 `maxServers` LRU、idle 回收、typed backoff；`startTs` 持有长驻 child，`open`/`geterr` 以 `seq` 逐批登记 `batches`（`requestCompleted{request_seq}` 结算）；`exit`/`dispose` 清理。
- **实测**：同一 host 第一次 `diagnostics` **621ms**（1 item），第二次 **26ms**（2 items：`2322` 1:7 + `2322` 2:5）——复用同一 tsserver 进程（`node.exe` tsserver PID 持续存在）；`dispose()` 后进程退出。
- **探针**：`probe-dsh-lsh-host.test.mjs` 追加断言——第二次 `diagnostics` 同 host 返回 2 items（1:7 与 2:5，code 2322）。
- **踩坑（如实）**：首版用 `s.replace('\treturn {')` 把两个方法插进了 `return { … }` 对象字面量内部（`ensureTsSession is not defined`），随后按行修复时切错边界损坏文件 → `git checkout -- dshLshClient.ts` 从 HEAD 恢复后改用**按行号 splice** 精确插入（并处理 CRLF 归一化），diff 89+/60− 局部改动。
- **验证**：materialize+verify ok；tsc 0；`dsh:quality` exit 0（e2e 仍绿）；gulp → stage → **tgz 41,377,399 B / 2792 files** sha `7216b1ba…`（bundle 含 `tsserver exited`/`timed out after`/`geterr`）；profile fresh；`ov-p2-l` **20/20 gates green**。
- **未做**：tsserver `format` 仍 typed unsupported；`.tsx/.jsx/.js` 实文件只做了映射未单独测；TSS 进程内存/空闲回收后的 S4 未复测。

## 66. `lsh.*` 设置通道调查（子代理 `lsh-settings-channel`，2026-12-23，未改代码）

- **实测**（`.build/probe-lsh-config.mjs`，schemastery 3.20.1）：在 `Config` z.object 加**无默认值**的 `z.number().min().max()` 可选键（如 `lshIdleMinutes`）时 `Config({}) === {}`、`Config({ lshIdleMinutes:5 })` 原样保留；`probe-config-schema` 只禁 `z.any/unknown/autoLaunch`。风险：`probe-config-cold-start:84-92` stub 缺 `z.number()`；`probe-config-exec:32` 路径误指 `packages/.build`（当前 SKIP），修正后会因 schemastery 3.20.1 保留 autoLaunch 而失败（**既有问题，与 lsh 无关**）。
- **最小通道**（约 6 文件 / 20 行）：`config.ts:16-20` 加可选数值键 → `index.ts:37,65-69` → `runtime-adapter.ts:27,53-65`（仿 `localeProvider`，免改 `ports.ts`/`controller.ts:344`）→ `launch.ts:126-133,249` → `scrub-env.ts:73-88` 白名单补 `DSH_IDE_LSH_IDLE_MS` / `DSH_IDE_LSH_MAX_SERVERS`（scrub 清 `DSH_*`；`spawn-windows.ts` 不挡 `DSH_IDE_*`；`DSH_IDE_CDP/LOG` 只在 launch.ts 转 argv）→ `dshMainService.ts:81-95` 读 `process.env` 传给 `createDshLshHost({ idleMs, maxServers })`（`dshLshClient.ts:66-67` 已支持）；`startupTimeoutMs` 需另改 `dshLshClient.ts:163`。
- **结论**：方案可行但**本轮未实施**（需改 Host 插件 config + runtime-adapter + env scrub 白名单 + launch；以及先修 `probe-config-exec` 的既有 SKIP/失败）。（**后续：§67/§68 已实施**）
## 67. AO-17 P2 LSH 第十六批：`lsh.*` 设置通道落地（`lshIdleMinutes` / `lshMaxServers`）（`57b65d85`，2026-12-23）

- **配置**（`packages/host/src/config.ts`）：`Config` 增两个**无可默认值**可选数值键——`lshIdleMinutes: z.number().min(1).max(240)`、`lshMaxServers: z.number().min(1).max(16)`；实测 `Config({}) === {}`、显式值原样保留、越界抛错。
- **通道**：`index.ts` `apply(ctx, config)` 读取 `settings.lshIdleMinutes/lshMaxServers`（仅有限数）→ `createRuntimeAdapter({ ..., lsh: { idleMs, maxServers } })` → `runtime-adapter.launch` 透传 `lsh` → `launch.ts` 在 scrub 之后 `Object.assign(env, lshLaunchEnv(lsh))` 写入 `DSH_IDE_LSH_IDLE_MS` / `DSH_IDE_LSH_MAX_SERVERS`（新导出纯函数 `lshLaunchEnv`，非法/缺失值省略）→ `dshMainService.lshHost()` 用 `lshEnvNumber('DSH_IDE_…')` 读回，传给 `createDshLshHost({ idleMs, maxServers })`。`ports.ts` 的 `LaunchPort.launch` input 增可选 `lsh`。
- **探针**：5 个带 schemastery stub 的 host 探针补 `number()`/链式 `min/max`（`probe-config-cold-start`、`probe-import-timing`、`probe-locale-switch`、`probe-plugin-lifecycle`、`probe-reversibility-ledger`）；`probe-scrub-env` 追加 `lshLaunchEnv` 映射与非法值省略断言。
- **踩坑**：首轮 `dsh:quality` 失败 3 项（`probe-import-timing`/`probe-locale-switch`/`probe-plugin-lifecycle`）——它们的 schemastery stub 没有 `z.number` → 补 stub；`probe-import-timing` 的 `chain` 又缺 `min/max` → 补齐后 quality exit 0。
- **验证**：materialize+verify ok；host tsc 0；client tsc 0；`dsh:quality` exit 0；gulp → stage → **tgz 41,377,359 B / 2792 files** sha `a60c6ee9…`（bundle 含 `DSH_IDE_LSH_IDLE_MS`/`DSH_IDE_LSH_MAX_SERVERS`）；profile fresh；`ov-p2-m` **20/20 gates green**。
- **限制**：`startupTimeoutMs` 未加（另需 `dshLshClient.ts:163` 初始化超时参数化；**后续 §68 已加**）；真机/真实 Desktop 启动下设置是否生效未做真机验证；未加 `lsh.*` 的 UI 说明文档。
## 68. AO-17 P2 LSH 第十七批：`lshStartupTimeoutMs`（language server initialize 超时可配）（`9ccc1434`，2026-12-23）

- **改动**：`dshLshClient.ts` `DshLshHostOptions.startupTimeoutMs?: number`（默认 10000）替换硬编码 `initialize` 超时；`config.ts` 加可选无默认键 `lshStartupTimeoutMs: z.number().min(500).max(60000)`；`index.ts`/`runtime-adapter.ts`/`ports.ts`/`launch.ts`（`lshLaunchEnv` 写 `DSH_IDE_LSH_STARTUP_TIMEOUT_MS`）/`dshMainService.lshHost` 读入传 `createDshLshHost`。
- **验证**：非响应 stub server + `startupTimeoutMs: 300` → `language server initialize failed: initialize timeout`，**331ms** 返回（超时生效）；host+client tsc 0；`dsh:quality` exit 0；gulp → stage → **tgz 41,377,534 B / 2792 files** sha `6dda282a…`（bundle 含 `DSH_IDE_LSH_STARTUP_TIMEOUT_MS`）；profile fresh；`ov-p2-n` **20/20 gates green**。
- **限制（如实）**：设置仍只在离线探针验证（`lshLaunchEnv` 映射 + `startupTimeoutMs` 生效）；**未做真实 Desktop 启动下设置生效的真机验证**；`config.ts` 的 schema 校验（500–60000）未加单独探针断言（仅人工/之前同类实测）。
## 69. AO-17 P1 第七批：`ide.buffers` 无窗口快照——从固定空形状到 renderer→main 持久化快照（`10e060ee`，2026-12-23）

- **子代理 `buffers-snapshot-probe` 结论**：`ide.buffers` 固定返回 `{count:0,buffers:[],stale:true,source:'headless'}`；无 buffers 上报通道；renderer 有 `DshCapabilityHandlers.buffers()`（dirty 模型列表）与 `ILifecycleService.onWillShutdown` 钩子；main 有 `userDataPath`、`dshMainService` 已用 readFile/writeFile。
- **改动**：
  - `common/dshProtocol.ts`：新常量 `DSH_BUFFERS_SNAPSHOT_CHANNEL = 'dsh-ide:buffers-snapshot'`。
  - renderer `dshCapabilities.contribution.ts`：注入 `ILifecycleService`（并令 `workspace`/`textFileService`/`modelService` 成 `private readonly` 属性）；`onWillShutdown` 时 `ipcRenderer.send(DSH_BUFFERS_SNAPSHOT_CHANNEL, { buffers: this.collectBuffersSnapshot() })`——`collectBuffersSnapshot()` 取 dirty 文本模型 `{path,languageId,length,preview}`（至多 40 条，preview ≤400）。
  - `dshMainService.ts`：`import { app, ipcMain } from 'electron'`、`join` from node:path；`ipcMain.on(DSH_BUFFERS_SNAPSHOT_CHANNEL, …)` → `saveBuffersSnapshot(payload)`（内存 + `userData/dsh-ide-buffers-snapshot.json`）；`readBuffersSnapshot()` 读内存/磁盘；`createDshHeadlessExecutor` 增 `buffers: { read: () => this.readBuffersSnapshot() }`。
  - `dshHeadlessCore.ts`：`DshHeadlessPorts.buffers?: { read: () => Promise<unknown[] | null> }`；`ide.buffers` 有快照 → `{count: buffers.length, buffers, stale:true, source:'headless'}`；无/异常/null → 旧空形状（兼容旧探针断言）。
  - probe-dsh-headless-core: 追加断言（有快照返回 list + stale:true/count；null → 空形状）。
- **踩坑（如实）**：最初改 `patches/174.patch` 加 ipcMain listener，但 hunk 头计数没同步 → materialize 失败 `corrupt patch at …:390`，workbench 树半坏、tsc 出现大量缺模块错 → `git checkout -- 174.patch` 回退后改为在 `dshMainService` 的 constructor 里直接 `ipcMain.on(...)` 注册（少量、不动补丁计数）。随后 tsc 报 `lifecycleService` 未用/`modelService` 等不存在（构造参数不是属性）→ 给三个参数加 `private readonly` + `this.lifecycleService` 修复。
- **验证**：materialize+verify ok；client tsc 0；`dsh:quality` exit 0（新 buffers 断言过）；gulp → stage → **tgz 41,378,276 B / 2792 files** sha `31ea0882…`（bundle 含 `dsh-ide:buffers-snapshot`/`dsh-ide-buffers-snapshot.json`/`saveBuffersSnapshot`）；profile fresh；`ov-p2-o` **20/20 gates green**。
- **限制（如实）**：只做了「dirty 文本 buffer 的 windowless 快照读取」；**未真机/未 E2E 验证**（没有真实 renderer 关窗→main 写盘的端到端运行）；`stale:true` 恒为 true（设计如此）；快照不含「非 dirty 的打开编辑器」（仅 dirty 文本模型，来自 collectBuffersSnapshot 的 `isDirty` 过滤——与 plan 33「打开的编辑器列表」略有偏差，记为限制）；空快照写 {} 的边界未测。
## 70. AO-17 P1 第八批：无窗口 UI 任务自动后台开窗（`35735a59`，2026-12-23）

- **背景**：`decideDshDispatch` 在无就绪窗口时对 `ide.openFile`/`ide.showDiff`/`ide.openBrowser` 等 UI 能力返回 `{kind:'error', code:'no-window'}`，不自动唤起（计划 33 §5.4 策略 A：自动唤起目标 workspace 窗口、`focus:false` 不抢焦点；显式退出后不再自动起）。
- **改动**：
  - `dshLink.ts`：`launch(workspacePath?, options?: { focus?: boolean })`——payload `focus` 取 `options?.focus !== false`（默认 true 保持菜单行为；`focus:false` 为后台唤起）。
  - `dshMainService.ts` 派发循环：`const decision = dispatcher.dispatch(job);` 若 `decision.kind==='error' && decision.code==='no-window'` 且 `backgroundLifecycle.state()==='windowless'`（非 stopped/显式退出）→ `dshLink.launch(job.target?.workspace, { focus:false })`（fire-and-forget，错误仅 trace）。本次 job 仍回报 typed `no-window` 错误。
- **验证**：materialize+verify ok；client tsc 0；`dsh:quality` exit 0；gulp → stage → **tgz 41,378,431 B / 2792 files** sha `4e1a3ff7…`（bundle 含 `auto-open for`）；profile fresh；`ov-p2-p` **20/20 gates green**。
- **限制（如实）**：**无自动化探针**直接断言该自动开窗分支（`dshLink.launch` 的网络调用在 Electron main 里，离线下无法直证）；**未做真机/E2E**（真实无窗口 + UI 任务 → Host `/launch` → 后台窗口拉起的路径未实测）；`no-window` 错误仍先回给 Host，是否重试/成功打开窗口取决于 Host 侧的 `/launch` 行为；`backgroundLifecycle.state()==='windowless'` 之外（如 `ready` 但无 ready window 的边界）不触发。
## 71. AO-17 P1 第九批（首片）：崩溃恢复策略纯模块 + 离线探针（`e8b2872d`，2026-12-23）

- **子代理 `crash-recovery-probe` 现状调查**：Host 无崩溃恢复——`kernel/lifecycle/controller.ts:117-132` `watchIdeExit` 每 2 s `isAlive` 轮询，发现 IDE 退出只 `trackIde(null)` + `ideSurfaceClosed=true` + 写 `lastSurface=desktop`，无通知、无重拉、无 typed error；`dshLink.ts` 是 IDE→Host 轮询；`window-registry.ts` 无超时；`inbox.ts` 有 5s no-taker→`surface-unavailable`、35s presence 过期、20s dispatcher 超时但无幂等键；renderer 崩溃仅原生弹窗。最小方案：纯函数 crash-recovery + controller 标记/退避重启 + window-registry reset + inbox 幂等 + attach 串联 + `dshMainService` crashed→重建。
- **本批（首片）落地**：新模块 `packages/host/src/kernel/capability/crashRecovery.ts`（纯函数，无 Electron 依赖）——`CRASH_BACKOFF_BASE_MS=1000`、`CRASH_BACKOFF_CAP_MS=30000`、`CRASH_LOOP_LIMIT=5`、`CRASH_WINDOW_MS=60000`；`dshCrashBackoffMs(attempts)` = min(30000, 1000·2^(attempts−1))；`dshCrashLoopStep(state, now)` 记一次崩溃并判 `restart`/`delayMs`（连续 ≥5 次 → `restart:false, delayMs:0`；距上次崩溃 >60s 视为新事件、计数重置 1）；`dshCrashLoopReset()`。
- **探针** `packages/host/scripts/probe-dsh-crash-recovery.test.mjs`（被 `dsh:quality` 自动发现）：退避序列 `[1000,2000,4000,8000,16000,30000]`；循环 5 次 `[[true,1000],[true,2000],[true,4000],[true,8000],[false,0]]`；静默 60s 后重置为 1 次/1000ms；`dshCrashLoopReset`。
- **验证**：host tsc 0；`dsh:quality` exit 0；`build-host` → `build-plugin` → **tgz 41,380,245 B / 2793 files**（+1 文件）sha `7c651d2a…`；profile fresh；`ov-p2-q` **20/20 gates green**。
- **明确未做（如实）**：**未接线**——`controller.ts` `watchIdeExit` 仍只标 `ideSurfaceClosed`，没有自动重启/退避计时/崩溃循环判定调用；`window-registry` 无 reset；`inbox` 无幂等键；renderer 崩溃重建未做；**无真机/E2E**。本批只落纯策略 + 探针（first slice），自动重启留待后续。
- 另：文档清扫由子代理 `doc-sweep-77` 审计后修 25 处（commit `aa75c5d9`）。
## 72. AO-17 P1 崩溃恢复「接线」评审（子代理 `crash-wire-review`，2026-12-23，未改代码）

- **结论：暂不接线**，理由如下（逐条核实）：
  1) **信号不足**：`controller.ts` `watchIdeExit`（:117-132）在 pid 不再存活时处理，但无可靠信号区分「崩溃」与「显式退出/关窗」——现有信号只有 `disposed`(:120)、`isAlive`(:123)、`ideSurfaceClosed`(:126/:441，IDE 关窗通知 `index.ts:102` 也会置位)、`teardown`(:195-209)、`restartForLocale`(:409-432，杀旧 pid 后到 `:429` 有约 2 s 窗口)。无差别在 `watchIdeExit` 重启会把显式退出/正常关窗也复活，违背「显式退出后不再自动起」。需要 IDE 新增「预期退出」通知（如 before-quit 上报 Host）才能安全重启。
  2) **探针约束**：`probe-launch-reuse.test.mjs:49` 静态断言 `assert.doesNotMatch(controller, /ideFolders|rememberIdeFolders|startInFlight|setTimeout|1500/)` —— controller 里**禁止 `setTimeout` 字面量**；`probe-kernel-fake-adapters.test.mjs:84-88` 把 fake RuntimePort 计数锁为 `install 1 / launch 1 / stateWrite 2 / sampler 1`，新增状态写入会破。
  3) **改动面**：`start()`(:249) 是唯一 launch 入口（内部 `resolveLiveIdePid`(:307)、`assertReadyStamp`(:280)、`launch`(:344)…）；接退避需要 controller 级 timer（受上述静态断言限制）、`stopIdeExitWatch`/`teardown` 清理、以及 fake clock 的离线探针。估计 4 处 ~10-15 行 + 2 条探针调整 + 一个新的「预期退出」通道。
- **本批交付维持**：纯策略模块 `kernel/capability/crashRecovery.ts` + 探针 `probe-dsh-crash-recovery`（§71，`e8b2872d`）仍有效，但**仍未接入 controller**。
- **后续接线的最小路径（记录备查）**：IDE main 显式退出（`before-quit`/菜单 quit/`restartForLocale` 的 kill）先经 `dshLink.notifyIde({kind:'expected-exit'})` 或现有 surface-closed 语义告知 Host → Host 在 `watchIdeExit` 触发时若 `ideSurfaceClosed`/预期退出则维持现状，否则视为崩溃 → 用 `dshCrashLoopStep` 计算 delay → controller 级 timer（需调整 `probe-launch-reuse` 的静态断言或用注入的 scheduler 避免字面量 `setTimeout`）→ 到期 `start('crash-recovery', {restoreWindows:'all'})`；重试成功 `dshCrashLoopReset`；需要 fake clock 探针覆盖退避/上限/重置。
- **文档**：同轮 `doc-sweep-78` 审计后修 17 处（`25ec9a8b`）：P1 九批、`ov-p2-q`、tgz 41,380,245 B / 2793 files / sha `7c651d2a…`。
## 73. AO-17 P1 第十批：崩溃恢复接线——`ide.expected.exit` 信号 + exit watcher 内的退避重启（`8f30398b`，2026-12-23）

- **信号**：`dshProtocol.ts` 新常量 `DSH_IDE_NOTIFY_EXPECTED_EXIT = 'ide.expected.exit'`；IDE main `app.on('before-quit')` 里 `void dshLink.notifyIde({kind: DSH_IDE_NOTIFY_EXPECTED_EXIT})`（fire-and-forget，Host 可能已不在）；Host `index.ts` 的 `broker.subscribeNotify` 分派 `event.kind === 'ide.expected.exit'` → `kernel.noteExpectedExit?.()`。
- **controller.ts**：`expectedExit` 标志；`crashLoop: {crashes,lastCrashAt}`、`recoverAt`、`recovering` 状态；导入 `dshCrashLoopStep/dshCrashLoopReset`（`kernel/capability/crashRecovery.ts`）。`watchIdeExit` **沿用原有 2 s `setInterval`**（未引入 `setTimeout` 字面量，`probe-launch-reuse` 的 `doesNotMatch(controller,/…setTimeout…/)` 仍过）改逻辑：
  - pid 不 inAlive 时：若 `recoverAt>0 && clock.now()>=recoverAt` → 调 `start('crash-recovery', {restoreWindows:'all'})`（成功 → `dshCrashLoopReset()`；失败仅 trace）；
  - 若 `expectedExit || ideSurfaceClosed` → 原路径（`stopIdeExitWatch`、`trackIde(null)`、`writeStartupState lastSurface=desktop`、trace）——不重启；
  - 否则（意外退出）→ `dshCrashLoopStep(crashLoop, clock.now())` → 允许重启：`recoverAt = now + delayMs` 并保持 watcher 存活；不允许（连续≥5）：`stopIdeExitWatch()` + `expectedExit=false` + `ideSurfaceClosed=true`。
  - `start()` 成功路径重置 `expectedExit=false; recoverAt=0; crashLoop=dshCrashLoopReset()`；`restartForLocale` 杀 pid 前置 `expectedExit=true`；`noteExpectedExit()` 新导出（ports.ts `LifecycleCommands.noteExpectedExit?()`）。
- **验证**：materialize+verify ok；host tsc 0；client tsc 0；敏感探针 `probe-launch-reuse`、`probe-kernel-fake-adapters`、`probe-reversibility-audit` 全过；`dsh:quality` exit 0；gulp → stage → **build-host** → build-plugin → **tgz 41,380,722 B / 2793 files** sha `99c192aa…`（注意：`build-plugin` 不会重建 host dist 的 kernel，必须 `build-host`，首轮漏跑时 dist 里没有 expectedExit）；profile fresh；`ov-p2-r` **20/20 gates green**。
- **限制（如实）**：**无自动化探针**直接驱动 controller 的崩溃→退避→重启循环（fake clock 的 kernel 测试未写）；**未真机/E2E**（真实 kill IDE main → Host 2 s 内发现 → 1s 后 start 的路径未实跑）；「预期退出」信号依赖 IDE 能在退出前成功 POST `ide.expected.exit`（Host 已不在/网络失败时按崩溃处理，可能误重启——未处理）；`before-quit` 对 `app.quit()` 与 `restartForLocale` 的 kill 都发通知；renderer 崩溃重建未做。
## 74. AO-17 P1 第十一批：崩溃恢复接线探针 + 修复 recoverAt 检查顺序 bug（`8d005982`，2026-12-23）

- **新探针** `packages/host/scripts/probe-dsh-crash-wire.test.mjs`：fake RuntimePort + 真实 clock + 真实 2 s tick（约 9 s）。
  - **A（意外退出）**：`install`→`start`（launch=1）→ 假进程表 pid 置死 → 第一 tick 发现并 `recoverAt=now+1000`→ 后续 tick 到点后 `start('crash-recovery',{restoreWindows:'all'})` → **launch 1→2，新 pid 被 track**。
  - **B（预期退出）**：`kernel.noteExpectedExit()` 后 pid 死 → 不重启（launch 仍 1）。
- **被探针抓到的 bug**：`watchIdeExit` 原先在 pid 守卫（`if (typeof pid !== 'number' || pid <= 0) return`）**之后**才检查 `recoverAt`；而崩溃分支先 `trackIde(null)` → 下一 tick `getIdePid()` 为 null → 提前 return，退避截止永不到达，重启从不发生。修复：把 `recoverAt` 块前移到 pid 守卫之前（先 `const pid=lifecycle.getIdePid()`，检查 recoverAt 期限，再 pid 守卫）。`host tsc 0`。
- **验证**：`dsh:quality` exit 0（自动发现新探针）；`build-host` → build-plugin → **tgz 41,380,701 B / 2793 files** sha `dbce1eba…`；profile fresh；`ov-p2-s` **20/20 gates green**。
- **限制（如实）**：探针用真实 2 s tick + `clock.now()=Date.now()`（不是完全 fake timer）；**未真机/E2E**（真实 kill IDE main 的路径未实跑）；崩溃循环上限（≥5 次停止）与 60 s 静默重置在 controller 集成层未专门断言（纯策略层 §71 探针已断言）；renderer 崩溃重建未做。
## 75. 收口门禁复跑五：`ov-final-e` 20/20（2026-12-23T12:17Z，P1 十一批 + P2 十七批之后，干净 HEAD `6e0a1c76`）

- `node scripts/dsh-opt-gates.mjs ov-final-e` → **20/20 gates green**；`.build/opt/gates/ov-final-e/gates-summary.json`（20 results / exit0 20，recordedAt `2026-12-23T12:17:02.699Z`；运行前 `git status` 0）。
- 覆盖自 `ov-final-d` 后的全部批次：P1 七–十一批（buffers 快照、无窗 UI 自动后台开窗、崩溃恢复策略/接线/探针+recoverAt 修复）、P2 十二–十七批（HTML 适配、HTML format 探针、TS/JS tsserver 适配+池化、lsh.* 设置、lshStartupTimeoutMs）、文档清扫。
- 当前数字：**tgz 41,380,701 B / 2793 files** sha `dbce1eba…`；overlay patches 529 / newFiles 548 / compared 8114；长期基线 `ov-bc1-b`；desktop profile fresh。
- 文档同步：report 37「最近门禁/整树收口」→ `ov-final-e`（2026-12-23T12:17:02Z）；README/AGENTS/32 的 `ov-final-d` → `ov-final-e`；门禁目录 `.build/opt/gates/ov-final-e/`。
- 同轮另修（`4421e512`）：子代理 `doc-audit-81` 审计后清掉「P1 崩溃恢复未做/仅纯策略」7 处过时措辞（接线 8f30398b + 探针 8d005982 已落，P1 仅余真机 E2E）。
## 76. AO-17 P2 第十八批：tsserver `format-full` 适配（`477ffd7d`，2026-12-23）

- **子代理 `tsserver-format-spike` 实测**（脚本在 `.build/ts-format-spike/`）：tsserver **支持格式化**——`format-full`（`{file}` 整文档，按 0-based 字符偏移返回 `{span:{start,length},newText}[]`）；`formatRange-full`（`{file,position,endPosition}`）；`format`（1-based `{line,offset,endLine,endOffset}`，不接受 `{lineOffset,endLineOffset}`）。`getformattingEditsForDocument`/`ForRange` → `Unrecognized JSON command`。
- **改动** `dshLshClient.ts`：`TsSession` 接口加 `format`；`startTs` 内新增 `responses` map，`onData` 处理 `type:'response'`（按 `request_seq` 交回等待者），child exit 清空；`format(full,text,scriptKind,timeoutMs)`：`write('open',…)` → 发 `{command:'format-full',arguments:{file:full}}` → 把 `body` 的 `{span:{start,length},newText}` 过滤后按 `span.start` **降序**替换得到文本；超时 500ms 下限 / 失败返回 typed error；`format()` 的 `tsserver` 分支从「typed unsupported」改为 `ensureTsSession` → `session.format(tsFullPath(workspace,path), text, scriptKindOf(path), timeoutMs)`。
- **探针** `probe-dsh-lsh-host.test.mjs` 更新：`format(const   x   =   1;\n)` → `const x = 1;\n`；`format(function f(){return 1}\n)` → `function f() { return 1 }\n`；池化 tsserver 会话复用仍断言 2322 诊断。
- **踩坑**：写改文件的脚本用 JS 模板拼接把 `\t`/`\n` 转义弄坏多次；最终用「按行号 splice + `String.fromCharCode(10)`」的 line-splice 脚本（`.build/ov-ts-format-wire5.mjs`）一次通过。另：探针 import 的是 **materialized** `packages/workbench/...`，改 overlay 后必须先 `dsh-upstream-materialize.mjs` 才能让探针看到新代码。
- **验证**：materialize+verify ok；client tsc 0；`probe-dsh-lsh-host` 通过（含新 format 断言）；`dsh:quality` exit 0；gulp → stage → build-plugin → **tgz 41,380,738 B / 2793 files** sha `f63f92bd…`；profile fresh；`ov-p2-t` **20/20 gates green**。
- **限制（如实）**：只断言了 `.ts` 两个样例（未测 `.tsx/.js/.jsx`、未测 `formatRange-full`、未测大文件/多行 diff 的边界）；无真机/E2E；`format` 走 1-based 的 tsserver `format` 命令未接入（本批用 `format-full`）。另：`overlay patches 529` 等数字不变（new-files 改动不改 patches）；文档数字在下一提交同步。
## 77. AO-17 P2 第十九批：`.tsx`/`.js` format 探针覆盖 + 边界审计（`9049d83b`，2026-12-23，无产物变化）

- **探针** `probe-dsh-lsh-host.test.mjs` 追加：`view.tsx` `const el=(<div   className="a">hi</div>)\n` → `ok` 且 `/ <div className="a">hi<\/div>/` 属性间距归一；`lib.js` `function g(){return   2}\n` → `'function g() { return 2 }\n'`。原 `.ts` 两样例保留。
- **子代理 `ts-format-edge-audit` 边界审计**（证据 `.build/ts-format-edge/result*.json`）：
  1) `scriptKindOf(.tsx)=TSX`、`(.js)=JS`；`tsFullPath('D:\\DSH-IDE','x.tsx')='D:/DSH-IDE/x.tsx'`；`.tsx const x=<div/>` → `const x = <div />`；`.js` → `const a = 1;\nfunction f() { return a }`；`.js` 无 tsconfig 时 allowJs 默认开，类型错误 0 项、TS 语法 8010、`@ts-check` 2349。
  2) 多 edits：13 spans（含代理对样例 6 个），无重叠、无 `start` 落在代理对中间；降序替换 = tsserver 自身结果。
  3) CRLF：默认 `newLineCharacter="\n"` 但 spans 不含 `\r`，`\r\n` 保留，**无需归一**（`const x = 1;\r\n`）。
  4) 空/空白/语法错：均 success；`''` → `[]` 原样；`'   '` → 删除 span → `''`；`'const = ;'` → `const =;`；安全。
  5) 依赖 `open`：未 open → `success:false "No Project."`（我们的实现每次先 `open`）；同文件重复 format 不同 text 及诊断/格式交替均正确，无陈旧缓存。
- **结论**：审计**未发现需修的边界问题**；无代码改动，只加探针。
- **验证**：`dsh:quality` exit 0；`gen-ledgers --check` OK；`build-plugin` 复建 → **tgz 41,380,738 B / 2793 files sha `f63f92bd…` 不变**（探针不入包）→ 未重跑门禁（产物逐字节相同，上次 `ov-p2-t` 20/20 仍代表当前包）。
- **限制（如实）**：边界审计是子代理外部实测非入仓探针；`.jsx`、`formatRange-full`、多行 diff 仍只在审计里未入探针。
## 78. 整树收口门禁复跑六：`ov-final-f` 20/20（2026-12-23T12:43:24Z，HEAD `de060ad2`，P1 十一批 + P2 十九批后）

- clean HEAD `de660ad2`（`de060ad2`，`git status` 0 / ahead 0）上 `node scripts/dsh-opt-gates.mjs ov-final-f` → **20/20 gates green**；`.build/opt/gates/ov-final-f/gates-summary.json`（20 results / exit0 20，recordedAt `2026-12-23T12:43:24.194Z`）。
- 覆盖自 `ov-final-e` 后：P2 十八批 tsserver `format-full` 适配（`477ffd7d`）+ 十九批 `.tsx`/`.js` 探针（`9049d83b`）+ 记录 §77/文档同步 + ledgers 时间戳刷新。
- **子代理 `doc-audit-84` 审计 → 修 11 处**：docs/README、台账去掉「P1 十一批+P2 十八批」混写 →「P1 十一批、P2 LSH 十九批」；报告 37 的 tgz 行改「P2 第十八批 `477ffd7d` 后；第十九批 `9049d83b` 仅探针，产物不变」，旧「未做 HTML format/TS/JS 独立文件」措辞改为「后续已落」；37「最近门禁/整树」→ `ov-final-f` 20/20（12:43:24Z）+ 门禁日志路径 `.build/opt/gates/ov-final-f/`；32 记录 P0 十批→十一批、tgz 行→十九批后；AGENTS 整树 `ov-final-f`。当前数字：tgz 41,380,738 B / 2793 files sha `f63f92bd…`；patches 529 / newFiles 548 / compared 8114；基线 `ov-bc1-b`。
## 79. AO-17 P1「renderer 崩溃重建」现状调查（2026-12-23，未改代码）

- **计划 33 §11（第 169 行）**：崩溃恢复——「main/core 崩溃 → Host 标记 + 按需重启（指数退避 + 崩溃循环上限）；**renderer 崩溃 → 重建窗口并 attach**；任务重试须幂等」。
- **上游（stock）行为** `packages/workbench/src/vs/platform/windows/electron-main/windowImpl.ts`：
  - `:1002` 监听 `webContents.on('render-process-gone')` → `onWindowError(WindowError.PROCESS_GONE, details)`；
  - `:1084` `onWindowError` 的 `:1197` 分支：`dialogMainService.showMessageBox` 警告框，按钮 `Reopen`（有 workspace 时）/`Close`，detail 提示可重开继续；
  - 用户选 `Reopen` → `destroyWindow(reopen=true, checkboxChecked)`（`:1231`）→ `:1265` `windowsMainService.open({context: Context.API, folderUri/workspaceUri…})` 重新开同一 workspace 的新窗口（并可选不恢复编辑器）。即「重建窗口」上游已有但**要用户点一下**，非自动。
- **我们的 overlay**：`dsh/workbench-overlays/new-files/src/vs/platform/dsh/electron-main/` 下（dshBackgroundLifecycle/dshCapabilityDispatcher/dshHeadlessCore/dshLink/dshLshClient/dshMainService/dshProcessReport/dshWindowRestore/dshBrowserGuests/dshBootHtml/dshOrigin/dshParentLifecycle）**没有**自定义 `render-process-gone` 处理器或自动重建逻辑；`git grep` 仅 dshBrowserGuests/browser editor 命中（那是对 browser guest 的处理，非主窗口 renderer）。
- **现状结论**：main/core 崩溃恢复已由 §71–§74（crashRecovery 策略 + ide.expected.exit + controller watchIdeExit 退避重启 + 探针）落地；**renderer 崩溃仅股票弹窗→用户点 Reopen 的手动路径，自动「重建窗口并 attach」未实现**（未改代码，留作后续）。若要做，最小路径：在 `dshMainService` 或 windowImpl overlay 对 `render-process-gone` 的 `reason`（如 `crashed`/`oom`）做计数 + `dshCrashLoopStep` 退避后调用 `windowsMainService.open` 同 folder（或直接 `destroyWindow(true)`），并用 `dshBackgroundLifecycle`/window registry 重新 attach；需新增探针（Electron 主进程崩溃难以在离线探针模拟）。
## 80. tgz 体积预算缺口审计（子代理 `tgz-size-audit`，2026-12-23，只读，未改包体）

- 当前 tgz **41,380,738 B**，预算 ≤31,739,511 B，缺口 **9,641,227 B**。
- Top-10（原始 / 约压缩 B）：`app/out/vs/workbench/workbench.desktop.main.js` 15,084,782 / 3,836,114；`app/node_modules.asar` 13,035,191 / 3,239,625；`app/extensions/node_modules/typescript/lib/typescript.js` 9,144,216 / 1,611,992；`app/out/docpreview/runtime/excel.js` 6,174,543 / 1,297,074；`app/node_modules.asar.unpacked/@vscode/ripgrep-universal/bin/win32-x64/rg.exe` 5,430,784 / 2,072,366；`app/extensions/microsoft-authentication/dist/msalruntime.dll` 3,142,728 / 1,326,150；`typescript/lib/lib.dom.d.ts` 2,349,483 / 348,791；`markdown-language-features/dist/extension.js` 2,257,214 / 656,671；`app/out/vs/workbench/api/node/extensionHostProcess.js` 2,221,849 / 602,963；`vscode-language-pack-ru/translations/main.i18n.json` 2,108,671 / 398,948。
- 观察：无 `.map`/测试；`.md/.txt` 92 KB + LICENSE 91 KB；同 sha256 41 组冗余 755,654 B（约 337 KB）；`app/out` 已 minify（2% 空白），未压缩 JS 约 270 KB；语言包 7 个共 2.42 MB 压缩；`dsh/client/ui-settings-account` onboarding webp 2.36 MB。
- **候选（只列未做，多数需用户拍板——语言包是用户已批「全 8 语言包」；删内容属产品决定）**：去重 0.34 MB；语言包只留 zh-hans+en 省 ~2.1 MB（**与用户已批的全语言包冲突，不可擅自做**）；onboarding webp 转码 ~2.0 MB；docpreview 裁 cmaps/字体 ~1.0 MB；TS d.ts+未用扩展 ~0.6 MB。合计约 6 MB 后仍差 ~3.6 MB（rg.exe 2.07 MB、asar 3.24 MB 仍是大头）。
- 结论：**未改动**；预算缺口如实保留为「未达」。
## 81. AO-17 P1 第十二批：renderer 崩溃自动重建（overlay patch 904，`a154e44c`，2026-12-23）

- **背景**：§79 调查显示上游 `windowImpl.ts` 的 `render-process-gone` 只弹 `Reopen/Close` 对话框（手动）。本批把它变成 DSH 壳下的自动行为。
- **新 overlay patch `904`**（`dsh/workbench-overlays/patches/904.patch`，manifest patches **529→530**，target `src/vs/platform/windows/electron-main/windowImpl.ts`）：在 `onWindowError(PROCESS_GONE)` 的 `// Handle choice` 之后，新增 `const dshRecovery = globalThis.__DSH_IDE_RENDERER_RECOVERY__ === true; if (dshRecovery) {…}`：用 `globalThis.__DSH_IDE_RENDERER_CRASH_STATE__` 在 60 s 窗口内计数；`state.count <= 3` 时按 500 ms / 1500 ms / 3000 ms 退避（清旧 timer 后 `setTimeout`）→ `void this.destroyWindow(true, false)` 重开同一 workspace；超过 3 次则 warn 并落回原 stock 对话框（`Reopen/Close`）。
- **`dshMainService.ts`**（overlay new-files）：构造器内（`dsh-parent-pid` 分支）设置 `(globalThis as { __DSH_IDE_RENDERER_RECOVERY__?: boolean }).__DSH_IDE_RENDERER_RECOVERY__ = true;`，仅 DSH 壳启用；独立 Desktop / 无壳环境保持原行为。
- **探针** `packages/host/scripts/probe-dsh-renderer-recovery.test.mjs`（静态，质量门禁自动发现）：manifest 有 904 / `904.patch` 存在 / 物化后的 windowImpl 有 `__DSH_IDE_RENDERER_RECOVERY__`、`__DSH_IDE_RENDERER_CRASH_STATE__`、`state.count === 1 ? 500 : …1500 : 3000`、`state.count <= 3`、`destroyWindow(true, false)`；自动分支位于 PROCESS_GONE 分支内、stock `const reopen = response === 0;` 之前；overlay `dshMainService.ts` 设置标志。
- **踩坑**：(a) 首版手写 unified diff hunk 行数/空白错 → materialize `corrupt patch at .tmp:35`；(b) 第二版用 JS 生成 diff 时 `// Handle choice` 第一次命中的是 UNRESPONSIVE 分支 → 改用 `PROCESS_GONE` 之后查找并取行首；(c) 探针正则初版匹配不到（多余 `\?`）；(d) `manifest.json` 重写时 indent 从 2 变 1 → 8800 行 diff，已改回 `JSON.stringify(m,null,2)+'\n'`（最终 manifest diff 仅 +8 行）。
- **验证**：materialize ok（patches 530 / patchFailures [] / newFiles 549）；verify ok（compared 8115）；client tsc 0；`dsh:quality` exit 0；gulp → stage → build-plugin → **tgz 41,380,748 B / 2793 files** sha `9ece996c…`（`app/out/mainImpl.js` 含 `__DSH_IDE_RENDERER_RECOVERY__`）；profile fresh；**`ov-p2-u` 20/20 gates green**。
- **限制（如实）**：**未真机/E2E**（真实 kill renderer 未做）；静态探针只断言源码/物化文本，不执行 Electron；崩溃循环上限（3 次/60 s）在代码里但未动态验证；`destroyWindow(true,false)` 依赖原 `windowsMainService.open` 重开同 workspace 的 stock 行为；不影响 stock Desktop（无标志时走对话框）。
## 82. 整树收口门禁复跑七：`ov-final-g` 20/20（2026-12-23T13:11:03Z，HEAD `82521e77`，P1 十二批 + P2 十九批后）

- clean HEAD `82521e77` 上 `node scripts/dsh-opt-gates.mjs ov-final-g` → **20/20 gates green**；`.build/opt/gates/ov-final-g/gates-summary.json`（20 results / exit0 20，recordedAt `2026-12-23T13:11:03.543Z`）。
- 覆盖：P1 第十二批 renderer 崩溃自动重建（patch 904）后的整树验证。
- **子代理 `doc-audit-87` 审计 → 修 10+ 处**：docs/README 续写至 §81 / 整树 `ov-final-g`；方案 README §81；报告 37 patches 530、tgz 行「P2 第十八批 `477ffd7d` 后；第十九批仅探针」、`其余 P1 未做` 改为已落 `a154e44c`、`patches ≤40 …现为 530 / 257`、最近门禁 `ov-final-g`；32 记录 patches 530 / §81 / 仍进行中→真机验收 / 整树 `ov-final-g`；台账 P1 十二批说明 + 去重 P2 十九批。
- 当前数字：tgz 41,380,748 B / 2793 files sha `9ece996c…`；patches 530 / newFiles 548 / compared 8115；基线 `ov-bc1-b`；`dsh:quality` exit 0。
## 83. AO-17 P1 第十三批：崩溃循环上限/失败重挂修复（controller.ts，2026-12-23，第 88 轮）

- **起因**：子代理 `crash-loop-audit` 审查 + 主代理复现（`.build/crash-loop-repro.mjs`，fake RuntimePort）发现崩溃恢复三缺陷：
  1) `start()` 成功路径无条件 `crashLoop = dshCrashLoopReset()`（且 crash-recovery 分支又 reset 一次）→ 即死重启时计数永远回到 1，`dshCrashLoopStep` 的连续 ≥5 停止上限**永不触发**。复现：每次 relaunch 100 ms 内即死的 IDE，26 s 内 launches=7（期望 5）。
  2) 恢复 `start()` 失败（ok:false / 抛错）只写 trace → 此前已 `trackIde(null)`，下一 2 s tick 在 `typeof pid !== 'number'` 守卫直接 return → 恢复**静默停摆**（复现：launches 停在 2，再等 5 s 仍 2）。
  3) `expectedExit` 无时间界：若取消的退出/失败启动残留标志，后续真实崩溃会被当作预期退出。
- **修复**（`packages/host/src/kernel/lifecycle/controller.ts`，CRLF 保留）：新增 `crashSince`、`expectedExitAt`；`start()` 仅在 `reason !== 'crash-recovery'` 时清 `recoverAt` 与 `crashLoop`；crash-recovery 成功只置 `crashSince = clock.now()`，存活分支需 `now - crashSince >= CRASH_WINDOW_MS`(60 s) 才 `dshCrashLoopReset()`；新增 `recoveryFailed()`：恢复失败用 `dshCrashLoopStep` 计入崩溃计数并 `recoverAt = now + delayMs` 重试，达到上限停 watcher、置 `ideSurfaceClosed=true`、trace `giving up`；`expectedExit` 置位时记 `expectedExitAt`，存活分支超窗自动失效；未新增 `setTimeout`/`1500` 字面量（`probe-launch-reuse` 约束）、状态写计数不变。
- **探针** `packages/host/scripts/probe-dsh-crash-wire.test.mjs` 增 C/D 用例（fake launch 支持 `opts.failFrom`）：
  - C（连崩）：1s→2s→4s→8s 退避、第 5 崩 `crash loop limit reached (5)` 拒绝重启、launches=5 后不再重启；
  - D（恢复失败）：失败计入 `consecutive=2` → 2 s 重试，连续失败到 5 次 `giving up` 后停；无静默停摆。
  - 全套 A/B/C/D 通过（整探针约 1 分钟，此前 9.6 s）；原有 A/B 仍绿。
- **验证**：host tsc exit 0；`probe-launch-reuse` / `probe-kernel-fake-adapters` / `probe-dsh-crash-recovery` / `probe-dsh-renderer-recovery` / `probe-dsh-background-window` 全 exit 0；`node scripts/dsh-quality.mjs` exit 0（自动发现 C/D）。
- **重建**：`build-host`（77 ESM）→ `build-plugin --no-probes`：tgz **41,380,457 B / 2793 files / sha256 `ad87b5a7…`**（此前 41,380,748 / `9ece996c…`）；profile 重装 OK、`probe-installed-plugin-freshness` OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md` tgz 行（41380457 / ad87b5a78aed4dbd…）。
- **整树门禁**：`ov-final-h` 首跑 **18/20**（`dsh-quality` 的 gen-ledgers-check 因刚重建后旧台账数字漂移失败；功能探针全过）→ `gen-ledgers` 后再跑 `ov-final-i`（见 §84）。
- **仍未做（如实）**：真机/E2E（真实 kill IDE main → 自动重建的全程）；`expectedExit` 在『退出被取消/启动失败但进程仍在』场景的探针未加；renderer 自动重建仍只静态探针。
- **同时**：子代理 `tgz-safe-savings` 只读实测（`.build/tgz-safe-savings/`）：不碰 8 语言包/已批功能前提下 Top5 可减项约 6.05 MB（onboarding webp ~2.40 MB、pdfjs cmaps/fonts ~1.54 MB、typescript lib *.d.ts ~0.61 MB、pdfjs wasm ~0.55 MB、js-debug readme 图 ~0.95 MB；粗估），仍差 ~3.6 MB；同 sha 去重等再 ~0.9–1.4 MB。**均未实施**，需用户对『PDF 退化/TS 补全退化/README 图』风险拍板。
## 84. 整树收口门禁复跑八：`ov-final-i` 20/20（2026-12-23T14:03:46Z，P1 十三批重建后，基线 `46926993` + 本批工作树改动；提交 `8188b4ae`）

- `ov-final-h` 首跑 **18/20**：`dsh-quality`（内含 `gen-ledgers --check`）与 `gen-ledgers-check` 因刚重建 tgz 后旧台账数字漂移失败（`drift: build-snapshot`），其余 18 项含全部功能探针通过。
- `node scripts/gen-ledgers.mjs` 更新 `docs/DSH-IDE-台账.md`（tgz 41380457 / `ad87b5a78aed4dbd…`）→ 重跑 `node scripts/dsh-opt-gates.mjs ov-final-i` → **20/20 gates green**（`.build/opt/gates/ov-final-i/gates-summary.json`，20 results / exit0 20，recordedAt `2026-12-23T14:03:46.672Z`）。
- 之后仅文档措辞收尾（`doc-sync-b13` 同步六文档 + 主代理替换占位语）；`gen-ledgers --check` 仍 OK（10 ledgers match）。
- 提交 `8188b4ae` 已推送 `origin/overlay-migration`（`46926993..8188b4ae`）；工作树干净、ahead 0。
- 当前数字：tgz **41,380,457 B / 2793 files** sha256 `ad87b5a7…`；patches 530 / newFiles 548 / compared 8115；长期基线 `ov-bc1-b`（tgz 数字为当时值）。

## 85. AO-17 P1 第十四批：崩溃恢复探针 E/F（超窗失效与存活清零，仅探针，2026-12-23，第 89 轮）

- **E（stale `expectedExit` 过期）**：`noteExpectedExit()` 后 IDE 仍存活，假 clock 前移 61 s → tick 触发 `ide expected exit flag expired`；随后 kill → 正常恢复重启（launch 1→2）。
- **F（存活满窗后计数清零）**：首崩恢复（launch=2）后假 clock 前移 61 s、存活 tick 清 crash loop、再 kill → 新一次崩溃重新从 `consecutive=1`/1 s 退避开始，无 `consecutive=2` 残留。**注意**：该场景下 `dshCrashLoopStep` 自身的 60 s `freshIncident` 也会给出 `consecutive=1`（子代理 `crash-b13-review` 指出），因此 F 是端到端通过、**未单独隔离** alive 分支的清零行。
- **探针** `packages/host/scripts/probe-dsh-crash-wire.test.mjs` 现含 A–F 六例（假 `clock.now = Date.now() + offset`，仍用真实 2 s `setInterval`；整探针约 1.5 分钟），**6/6 通过**；`node scripts/dsh-quality.mjs` exit 0。无源码/产物变化（tgz 仍 41,380,457 B / 2793 files / sha `ad87b5a7…`）。
- **子代理 `crash-b13-review` 复审第十三批结论**：E 成立；F 成立但不隔离清零行（见上）；`expectedExitAt=0` 不可达；ensure-only reused 路径不重置 `crashSince`，但外部非 crash-recovery `start()` 清 `crashLoop`/`recoverAt` 可绕过 5 崩上限（内部分支保持）；`recoveryFailed` 有 disposed/watch 守卫、teardown 后安全；真实 `Date.now()` 非单调或预期退出 >60 s 时会提前失效（风险备查）。下一批候选：`expected.exit` 丢失；达限/放弃未写 `lastSurface=desktop`。
- 记录 36 §84 为 `ov-final-i`；本批未重建、未再跑整树门禁（上一批 `ov-final-i` 20/20 担保的源码未变）。
## 86. AO-17 P1 第十五批：崩溃恢复让位时的界面记录 + 退避期间显式退出取消重启（controller.ts，2026-12-23，第 90 轮）

- **起因**（子代理 `crash-b13-review` 候选 + `expected-exit-audit`）：① 达限/放弃时未写 `lastSurface=desktop`，`startupWindow:last` 策略可能立刻把刚停止的 IDE 再拉起；② 显式退出通知 `ide.expected.exit` 若在退避窗口内到达（2 s tick 竞态），仍会重启；③ `before-quit` 里 `void notifyIde` fire-and-forget、Host 失联时通知必失败——正常关窗有 `ide.surface.closed`→`ideSurfaceClosed` 兜底，暴露面仅 menu quit/无窗态 quit/Host 已失联（低-中风险）。
- **修复**（`controller.ts`）：新增 `noteCrashRecoveryStopped()`：`ideSurfaceClosed=true; stopIdeExitWatch(); writeStartupState({lastSurface:SURFACE_DESKTOP}); trace`。`recoveryFailed` 达限时改调它；意外退出达 `CRASH_LOOP_LIMIT` 时改调它。`recoverAt` 到点分支新增：若 `expectedExit` 为真 → 取消待执行重启（清 `recoverAt`/`expectedExit`/`expectedExitAt`、`stopIdeExitWatch`、写 `lastSurface=desktop`、trace `cancelled: expected exit noted during backoff`）。
- **探针** `probe-dsh-crash-wire.test.mjs`：C/D 增断言 `state.lastSurface==='desktop'`、`stateWrite===1`（整个崩溃循环只写一次，中间 tick 不写）、trace `ide crash recovery stopped`；新增 **G**（kill → 2.3 s 后退避中 `noteExpectedExit()` → 再等 3.2 s 不重启、trace `cancelled`、`lastSurface=desktop`、stateWrite=1）。**A–G 7/7 通过**（整探针约 2 分钟）。
- **其它验证**：host tsc exit 0；`probe-launch-reuse`/`probe-kernel-fake-adapters`/`probe-dsh-crash-recovery`/`probe-dsh-renderer-recovery`/`probe-dsh-background-window`/`probe-kernel-port-contracts`/`probe-lifecycle-phase-state-machine`/`probe-locale-restart` 全 exit 0；`dsh:quality` exit 0。
- **重建**：build-host（77 ESM）→ build-plugin：tgz **41,380,510 B / 2793 files / sha256 `2dffdee7…`**（此前 41,380,457 / `ad87b5a7…`）；profile 重装 OK、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- **未做（如实）**：`expected.exit` 丢失本身（IDE `before-quit` await/flush）未改——受 `before-quit` 同步限制、收益有限；Host 侧对「退出通知迟到超过 1 s 退避」无宽限，仅退避窗口内的取消已覆盖。真机/E2E 未做。`expected-exit-audit` 草稿 `.build/expected-exit-audit/audit.md`。

## 87. 整树收口门禁复跑九：`ov-final-j` 20/20（recordedAt `2026-12-23T14:34:32.766Z`，P1 十五批重建后）

- 重建后整树 `node scripts/dsh-opt-gates.mjs ov-final-j` → **20/20 gates green**（`.build/opt/gates/ov-final-j/gates-summary.json`：20 results 全 `exit:0`；typecheck-client 87.9 s、dsh-quality 136.8 s、upstream-sync-selfcheck 356.0 s、materialize-check 26.7 s 等）。
- 说明：作者一度用错字段名（`code`，实际为 `exit`）误判失败，复核后确认全部 exit=0；`ov-final-h` 18/20 同样是重建后旧台账数字漂移所致（`gen-ledgers` 后自愈）。
- 本批数字：tgz **41,380,510 B / 2793 files / sha256 `2dffdee7…`**；`patches 530 / forks 8 / newFiles 548 / transforms 46`；verify compared 8115；profile 重装 + freshness OK。
- 文档：六件套 P1 批十五、tgz 新值、门禁标签 `ov-final-j` 已同步；`gen-ledgers --check` OK。

## 88. AO-17 P1 第十六批：无窗口 `ide.statPath`（dshHeadlessCore + 双 dispatcher + renderer 同形状，2026-12-23）

- **缺口**（子代理 `p1-gap-audit` 审计，plan 33 §6.3 要求 `statPath` 类纯 fs 操作无窗口可服务）：headless 执行器原先只有 `ide.scmStatus` / `ide.buffers` / `ide.searchView` / `ide.diagnostics` / `ide.format`，`statPath` 仅在 renderer 有 `dsh.ide.statPath` 命令。
- **实现**：
  - `dsh/workbench-overlays/new-files/.../dshHeadlessCore.ts`：新增 `parseDshIgnore(content)` / `isDshIgnoredByRules(rules, relPath)` / `dshIgnoreGlobToRegExp`（与 renderer `dshIgnore.ts` 同一 gitignore 子集方言：`!` 取反、尾 `/`、前导 `/` 锚定、`*` `**` `?`），`DshHeadlessPorts.files.stat?: (abs) => Promise<'file'|'folder'|'missing'>`；新增 `statPath(job)`：需 `target.workspace`，`insideWorkspace` 边界（拒绝 `..` 与越界绝对路径，Windows 大小写不敏感），空路径 → `{kind:'missing',path:'',source:'headless'}`，读 `<workspace>/.dshignore`（经 `ports.files.read`）命中即 `{ok:false,error:'path … is ignored by .dshignore'}`；返回 `{kind,path(rel),source:'headless'}`；`switch` 增 `case 'ide.statPath'`。
  - `packages/host/src/kernel/capability/dispatcher.ts`：`HEADLESS_CAPABILITIES` 与 `READ_ONLY_SAFE_CAPABILITIES` 增 `ide.statPath`；`dshCapabilityDispatcher.ts` 的 `DSH_HEADLESS_CAPABILITIES`、`DSH_READ_ONLY_SAFE_CAPABILITIES` 同步。
  - `dshCapabilityHandlers.ts`（renderer）：新增 `statPath(args)` 方法返回 `{kind,path,source:'window'}`（`resolveWorkspacePath` + `assertNotIgnored` + `fileService.stat`），`execute` 增 case，构造器 `fileService` 改 `private readonly`。
  - `dshMainService.ts`：`import { readFile, stat, writeFile } from 'node:fs/promises'`；headless 端口 `files.stat` 实现（`stat().isDirectory()` → folder/file，异常 → missing）。
  - `dsh/workbench-overlays/new-files/test/dsh-probes/probe-wave4-ai-convergence.test.mjs`：闭集 `known` 登记 `ide.statPath`（plan 33 §6.3 既有能力名，无新通道）。
- **探针** `packages/host/scripts/probe-dsh-headless-core.test.mjs` 追加 batch16 段：`.dshignore` 规则单测（取反/目录/锚定/否定）、headless file/folder/missing、空参数 → missing、越界 `../` 拒绝、`.dshignore` 命中拒绝、绝对路径在 workspace 内接受/越界拒绝、无 workspace 报错、无 `files.stat` 端口 typed error、双 dispatcher `ide.statPath` → headless。整探针 **8 段全过**。
- **验证**：materialize exit 0（530 patches / compared 8115）、verify exit 0；host tsc exit 0、client tsc exit 0；`dsh:quality` 首次因 wave4 闭集探针拒收 `ide.statPath` 失败，登记后复跑 **exit 0**。
- **本轮上下文**：子代理 `p1-gap-audit` 只读审计还指出以下缺口（**未做**，留待后续）：`dshBackgroundLifecycle` 硬编码 30min / 无 in-flight 引用计数、config 仅 3 个 lsh* 键、自动开窗无探针、buffers 单全局不按 workspace 隔离、`searchView` 未显式处理 `.dshignore`、policy 错误码未映射 no-window；`p2-gap-audit` 子代理因服务 503 失败未产出。

## 89. 整树收口门禁复跑十：`ov-final-k` 20/20（recordedAt `2026-12-23T15:50:45.713Z`，P1 十六批重建后）

- 重建：gulp vscode-win32-x64-min exit 0（3.63 min）→ stage exit 0（staged slim app 141.0 MB，saved 12.9 MB）→ build-host exit 0 → build-plugin exit 0：tgz **41,380,815 B / 2793 files / sha256 `fd463b8e…`**（十六批前 41,380,510 B / `2dffdee7…`）。
- profile 重装 exit 0、`probe-installed-plugin-freshness` OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`（tgz 41380815 / fd463b8e…）。
- `node scripts/dsh-opt-gates.mjs ov-final-k` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-k/gates-summary.json`）。
- 本批同时修复了 `probe-wave4-ai-convergence` 闭集注册 `ide.statPath`、`probe-dsh-headless-core` 新增 batch16 段。

## 90. AO-17 P1 第十七批：后台无窗口核心 in-flight 引用计数 + 可配置 idle 窗口（2026-12-23，第 100 轮）

- **缺口**（`p1-gap-audit` 审计）：`dshBackgroundLifecycle` 硬编码 30 min、无 in-flight 引用计数——长 headless job 运行中 idle 定时器仍会到时回收（reap）并 quit。同时缺 Host config → IDE main 的 idle 配置通道（config 仅 3 个 lsh* 键）。
- **实现**：
  - `dshBackgroundLifecycle.ts`（overlay new-files）：接口增 `beginWork()` / `endWork()` / `inFlight()`；内部 `let work = 0`，idle 定时器回调加 `if (work > 0) return`（在 `state='reaping'` 前）；`beginWork` 在 `disposed/stopped/reaping` 时忽略否则 `work++`；`endWork` 在 `work>0` 时 `work--` 并在 `work===0 && windowless && !disposed` 时重新 `arm()`；`inFlight: () => work`。
  - `dshMainService.ts`：`backgroundLifecycle` 创建时读 `lshEnvNumber('DSH_IDE_BACKGROUND_IDLE_MS')` 作 `idleMs`（仅有限正数）；dispatcher `headless` 回调用 `beginWork()`/`endWork()` 包裹 `headlessExecutor.execute`（`.then` 两个分支与同步 `catch` 均 settle）。
  - 配置链路：`packages/host/src/config.ts` 增可选 `backgroundIdleMinutes: z.number().min(1).max(240)`；`index.ts` apply 签名与 `createRuntimeAdapter` 选项增 `background: { idleMs? }`（分钟×60000，非法省略）；`runtime-adapter.ts` 传 `background`；`launch.ts` 解构 `background` 并写 `DSH_IDE_BACKGROUND_IDLE_MS`（仅有限正数）。
- **探针** `packages/host/scripts/probe-dsh-background-lifecycle.test.mjs` 追加 batch17 段：in-flight 1 个钉住不 reap → endWork 后重新武装并 reap；2 个并发 → 只结束 1 个仍不 reap、全结束后 reap；空 endWork 无操作；stopped 后 beginWork 被忽略；idleMs 0 仍立即 reap；`backgroundIdleMinutes` 键存在且 `lshLaunchEnv` 行为不变。原有 6 段 + batch6 仍绿，整探针全过。
- **验证**：materialize exit 0（530 patches / compared 8115）、verify exit 0；host tsc exit 0、client tsc exit 0；`probe-config-schema`/`probe-config-cold-start`/`probe-config-exec`/`probe-scrub-env`/`probe-dsh-background-lifecycle`/`probe-dsh-headless-core` 全 exit 0；`dsh:quality` exit 0。
- 重建/门禁/文档结果见 §91。

## 91. 整树收口门禁复跑十一：`ov-final-l` 20/20（recordedAt `2026-12-23T16:09:15.833Z`，P1 十七批重建后）

- 重建：gulp vscode-win32-x64-min exit 0（3.67 min）→ stage exit 0（staged slim app 141.0 MB）→ build-host exit 0 → build-plugin exit 0：tgz **41,380,911 B / 2793 files / sha256 `e51d4521…`**（十七批前 41,380,815 B / `fd463b8e…`）。
- profile 重装 exit 0、`probe-installed-plugin-freshness` OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`（tgz 41380911 / e51d4521…）。
- `node scripts/dsh-opt-gates.mjs ov-final-l` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-l/gates-summary.json`）。

## 92. AO-17 P1 第十八批：无窗口 UI 动作自动开窗策略纯决策函数 + `backgroundAutoOpenWindow` 可配置（2026-12-24，第 101 轮）

- **缺口**（`p1-gap-audit` 审计）：`dshMainService` 的自动开窗逻辑是内联条件（`decision.kind==='error' && decision.code==='no-window' && backgroundLifecycle.state()==='windowless'`），无设置可关、无离线探针覆盖；方案 33 §6.2 要求「无窗口时自动打开工作区窗口」默认开、可关闭、显式退出后不再自动起。
- **实现**：
  - `dshBackgroundLifecycle.ts`（overlay new-files）末尾追加纯函数：`DshAutoOpenInput { decisionKind:'window'|'headless'|'error'; errorCode?; capability; workspace?; backgroundState; autoOpenEnabled }`、`DshAutoOpenResult { open; workspace?; focus:false; reason }`、`decideAutoOpenWindow(input)`。仅当 `decisionKind==='error' && errorCode==='no-window' && autoOpenEnabled && backgroundState==='windowless'` 才 `open:true`（`workspace` trim 后非空才带，reason `auto-open-workspace` / `auto-open-any`）；否则 `open:false`，reason 依次为 `not-a-windowless-ui-job` / `disabled-by-setting` / `explicitly-quit`（stopped）/ `not-windowless`（ready、reaping）。
  - `dshMainService.ts`：import 增 `decideAutoOpenWindow`；新增字段 `private readonly backgroundAutoOpenWindow = process.env.DSH_IDE_BACKGROUND_AUTO_OPEN_WINDOW !== '0'`；dispatch 循环原内联自动开窗块改为调用 `decideAutoOpenWindow({ decisionKind: decision.kind, errorCode: decision.kind==='error' ? decision.code : undefined, capability: job.capability, workspace: job.target?.workspace, backgroundState: this.backgroundLifecycle?.state() ?? 'ready', autoOpenEnabled: this.backgroundAutoOpenWindow })`，仅 `autoOpen.open` 时 `dshLink.launch(autoOpen.workspace, { focus:false })`（失败只 trace）。
  - 配置链路：`config.ts` 增 `backgroundAutoOpenWindow: z.boolean()`（可选无默认，`Config({})` 仍 `{}`）；`index.ts` apply 签名与 `background: { idleMs, autoOpenWindow }` 透传（仅 boolean）；`runtime-adapter.ts` options/透传 `autoOpenWindow?: boolean`；`launch.ts` JSDoc 增字段并写 env `DSH_IDE_BACKGROUND_AUTO_OPEN_WINDOW` 为 `'1'`/`'0'`（仅 boolean 时）；默认（env 缺失）为开。
- **探针** `packages/host/scripts/probe-dsh-background-lifecycle.test.mjs` 追加 batch18 段：no-window+windowless+enabled → `open:true`、`focus:false`、workspace trim（含空白→auto-open-any）；`autoOpenEnabled:false` → `disabled-by-setting`；`stopped` → `explicitly-quit`；`ready`/`reaping` → `not-windowless`；`decisionKind` 为 window/headless 或 errorCode 非 no-window/undefined → `not-a-windowless-ui-job`；静态断言 `dshMainService` 引用 `decideAutoOpenWindow({`、`DSH_IDE_BACKGROUND_AUTO_OPEN_WINDOW`、`dshLink.launch(autoOpen.workspace, { focus: false })`，`config.ts` 含 `backgroundAutoOpenWindow: z.boolean()`、`index.ts` apply 签名含该键、`launch.ts` 写 `'1'`/`'0'`。
- **顺带修复**：`probe-import-timing.test.mjs` 内联的 schemastery 桩只有 `object/string/number`，新增 `z.boolean()` 后 `dsh:quality` 首跑失败（`TypeError: z.boolean is not a function`）；桩补 `const boolean = () => chain` 并加入 `z`，探针恢复 exit 0（cold import 78.3 ms）。
- **验证**：materialize exit 0（530 patches / compared 8115）、verify exit 0；host tsc exit 0、client tsc exit 0；`probe-config-schema`/`probe-config-cold-start`/`probe-config-exec`/`probe-scrub-env`/`probe-dsh-background-window`/`probe-dsh-headless-core`/`probe-window-dispatcher`/`probe-dsh-background-lifecycle`/`probe-import-timing` 全 exit 0；`dsh:quality` 见下。


## 93. 整树收口门禁复跑十二：`ov-final-m` 20/20（recordedAt `2026-12-24T01:34:02.493Z`，P1 十八批重建后）

- 重建：gulp vscode-win32-x64-min exit 0（3.17 min）→ stage exit 0（staged slim app 141.0 MB）→ build-host exit 0 → build-plugin exit 0：tgz **41,381,075 B / 2793 files / sha256 `8eb04e9a…`**（十八批前 41,380,911 B / `e51d4521…`；+164 B 为 `backgroundAutoOpenWindow` 配置键与 `decideAutoOpenWindow` 纯函数）。
- profile 重装 exit 0、`probe-installed-plugin-freshness` OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-m` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-m/gates-summary.json`）。
- 备注：`dsh:quality` 首跑在 `probe-import-timing.test.mjs` 失败（内联 schemastery 桩缺 `boolean`），补桩后重跑 exit 0；重建后的整树门禁 20/20 为此修复后的结果。


## 94. AO-17 P2 第二十批：已销毁 LSH host 封禁 + IDE main 的 lsh 端口改为活端口（2026-12-24，第 102 轮）

- **缺口**（`p2-gap-audit` 只读审计第 1 条）：`dshLshClient.ts` 的 `dispose()` 不封实例——`disposeLsh()`（窗口重开 / 显式退出后）只丢弃引用，任何仍持有旧实例的调用方仍可让它重新 spawn；且 `dshMainService.ts:223` 在 `startCapabilityDispatch` 时把 `this.lshHost()` 的结果一次性捕获进 headlessExecutor 的 `lsh` 端口，窗口重开后该实例已被 dispose 而端口仍指向它。
- **实现**：
  - `dshLshClient.ts`：新增 `let disposed = false`；`diagnostics`/`format` 开头 `if (disposed) return { ok: false, error: 'language service host is disposed' }`；`dispose()` 首先 `disposed = true`（重复 dispose 幂等，已清理的 Map 为空）。
  - `dshMainService.ts`：`lsh: this.lshHost()` 改为按调用取当前实例的活端口 `lsh: { diagnostics: (ws, path, text, timeoutMs) => this.lshHost().diagnostics(...), format: (...) => this.lshHost().format(...) }`——窗口重开时 `disposeLsh()` 丢弃实例，下次无窗调用再懒创建新实例。
- **探针** `packages/host/scripts/probe-dsh-lsh-host.test.mjs` 追加 batch20 段：dispose 后 `diagnostics`/`format` 返回 typed `disposed` 错误；用会写 marker 文件的假 server 证明 dispose 后调用绝不会重新 spawn（marker 不存在）；重复 dispose 幂等；静态断言 main 的 lsh 端口按调用解析 `this.lshHost()` 且不再捕获单实例。
- **验证**：materialize exit 0、verify exit 0；client tsc exit 0；`probe-dsh-lsh-host` / `probe-dsh-lsh` / `probe-dsh-lsh-e2e` / `probe-dsh-headless-core` / `probe-dsh-background-lifecycle` 全 exit 0；`dsh:quality` 见下。


## 95. 整树收口门禁复跑十三：`ov-final-n` 20/20（recordedAt `2026-12-24T01:48:29.444Z`，P2 二十批重建后）

- 重建（P2 第二十批）：gulp exit 0（1.15 min）→ stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,381,061 B / 2793 files / sha256 `d0737dff…`**（二十批前 41,381,075 B / `8eb04e9a…`；−14 B 为 dispose 守卫与活端口改动的压缩差）。
- profile 重装 exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-n` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-n/gates-summary.json`）。


## 96. AO-17 P2 第二十一批：无窗口 LSH 的 `ide.diagnostics` / `ide.format` 复核 `.dshignore`（2026-12-24，第 102 轮）

- **缺口**（`p2-gap-audit` 只读审计第 3 条）：`dshHeadlessCore.ts` 的 `lshDiagnostics`（~236）与 `lshFormat`（~255）只做 `insideWorkspace` 越界检查，没有像 `statPath` 那样读 `.dshignore` 复核——被忽略路径仍会被读取并送去诊断/格式化（format 还会写回）。方案 33 §7.4「`.dshignore`、workspace 边界…在 Host 与 LSH 双侧复核」、§7.3/§9。
- **实现**：在 `dshHeadlessCore.ts` 内新增共享 `async function dshIgnored(cwd, label)`：无 `files.read` 时返回 false；读 `<ws>/.dshignore`（读失败为 null）后 `isDshIgnoredByRules(parseDshIgnore(text), label)`。`lshDiagnostics` 与 `lshFormat` 在 `insideWorkspace` 之后、读取文件之前加 `if (await dshIgnored(cwd, relLabel(cwd, full))) return { ok:false, error: `path ${label} is ignored by .dshignore` }`；`statPath` 改为复用同一 helper（去重）。
- **探针** `packages/host/scripts/probe-dsh-headless-core.test.mjs` 追加 batch21 段：`.dshignore` 含 `secret.txt`、`build/`、`*.json`、`!keep.json`；`ide.diagnostics`/`ide.format` 对 `secret.txt`、`build/out.ts`、`data.json` 均 `ok:false` 且 error 匹配 `.dshignore`，期间 LSH 调用 0 次、写入 0 次；否定规则 `keep.json` 与普通 `a.ts` 放行并正常走 LSH/写入；无 `.dshignore` 文件的工作区正常放行；静态断言 `await dshIgnored(cwd, ` 出现 3 次（diagnostics、format、statPath）、`async function dshIgnored(` 1 次。
- **验证**：materialize exit 0、verify exit 0；client tsc exit 0；`probe-dsh-headless-core` / `probe-dsh-lsh-host` / `probe-dsh-lsh` / `probe-dsh-lsh-e2e` / `probe-dsh-background-lifecycle` exit 0；`dsh:quality` 见下。


## 97. 整树收口门禁复跑十四：`ov-final-o` 20/20（recordedAt `2026-12-24T02:01:24.603Z`，P2 二十一批重建后）

- 重建（P2 第二十一批）：gulp exit 0（1.18 min）→ stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,381,133 B / 2793 files / sha256 `3fea4063…`**（二十一批前 41,381,061 B / `d0737dff…`；+72 B 为 `dshIgnored` 共享 helper 与 LSH 两处 `.dshignore` 门）。
- profile 重装 exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-o` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-o/gates-summary.json`）。


## 98. AO-17 P1 第十九批：无窗口 `ide.searchView` 应用 `.dshignore` 过滤（2026-12-24，第 103 轮）

- **缺口**（`p1-gap-audit` 遗留项）：`dshHeadlessCore.ts` 的 `searchView` 直接 `rg --json -e <query> .` 后把全部 match 汇入结果，没有像 `statPath`/LSH 那样读 `.dshignore`；被忽略路径（secret.txt、build/、*.log 等）会出现在无窗口搜索结果里。
- **实现**：`searchView` 在 `limit` 之后先读取规则：仅在 `ports.files?.read` 存在时读 `<ws>/.dshignore`（读失败/无文件 → `ignoreRules = []`），`parseDshIgnore` 解析；解析 match 后对 path（已去 `./`、统一 `/`）做 `if (ignoreRules.length > 0 && isDshIgnoredByRules(ignoreRules, path)) continue;`——`total`、`files` 集合、`matches` 都基于过滤后的结果，`limit` 在过滤之后再截断；`rg` 调用参数保持不变（无文件端口时行为不变）。
- **探针** `packages/host/scripts/probe-dsh-headless-core.test.mjs` 追加 batch22 段：`.dshignore` 含 `secret.txt`、`build/`、`*.log`、`!keep.log`；5 个 match → 仅 `src/a.ts`、`logs/keep.log`（否定保留）、`src/b.ts` 3 条，`count`/`fileCount` 均 3；无 `.dshignore` 文件 → 5 条全出；无 `files` 端口 → 5 条（旧断言 `['--json','--color','never','-e','foo','.']` 不变）；`limit:2` 时取过滤后前 2 条且 `count` 仍 3；静态断言读规则与过滤两处代码。
- **验证**：materialize exit 0、verify exit 0；client tsc exit 0；`probe-dsh-headless-core` / `probe-dsh-background-lifecycle` / `probe-window-dispatcher` / `probe-dsh-lsh-host` exit 0；`dsh:quality` 见下。


## 99. 整树收口门禁复跑十五：`ov-final-p` 20/20（recordedAt `2026-12-24T02:17:40.883Z`，P1 十九批重建后）

- 重建（P1 第十九批）：gulp exit 0（1.17 min）→ stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,381,277 B / 2793 files / sha256 `6bdbc84f…`**（十九批前 41,381,133 B / `3fea4063…`；+144 B 为 `searchView` 的 `.dshignore` 读规则与过滤代码）。
- profile 重装 exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-p` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-p/gates-summary.json`）。


## 100. AO-17 P1 第二十四批：`ide.buffers` 快照按 workspace 分桶（2026-12-24，第 103 轮）

- **缺口**（`p1-gap-audit` 遗留项）：`dshMainService` 的 `buffersSnapshot` 是单个全局数组（持久化文件 `dsh-ide-buffers-snapshot.json` 也是裸数组）——多 workspace 依次关窗时后写覆盖前写，无窗口 `ide.buffers` 不区分 workspace 直接返回别人窗口的快照。
- **实现**：
  - `dshHeadlessCore.ts`：新增纯 helpers `DshBuffersSnapshot { version: 2; byWorkspace: Record<string, unknown[]> }`、`normalizeDshBufferWorkspace(workspace)`（trim→`\`→`/`、去尾斜杠、小写；非字符串/空白→`''`）、`normalizeDshBuffersSnapshot(stored)`（v2 文档→读 `byWorkspace` 合法数组；旧裸数组与旧 `{buffers}` 统一落到 `''` 桶，不泄漏给具名 workspace）、`mergeDshBuffersSnapshot(stored, workspace, payload)`（只替换该 workspace 桶）、`pickDshBuffersSnapshot(stored, workspace)`（不匹配→null）。`DshHeadlessPorts.buffers.read` 签名改为 `(workspace?: string) => Promise<unknown[] | null>`；`ide.buffers` 分支改为 `ports.buffers.read(workspaceOf(job))`。
  - `dshMainService.ts`：`buffersSnapshot` 改为 `buffersSnapshots: Record<string, unknown[]> | null`；`saveBuffersSnapshot(payload)` 从 `{buffers, workspace}` 载荷取 workspace，经 `loadBuffersSnapshots()`（内存缓存或从文件读并 normalize）→ `mergeDshBuffersSnapshot` → 写 `version:2 byWorkspace` JSON；`readBuffersSnapshot(workspace?)` 经 `loadBuffersSnapshots` → `pickDshBuffersSnapshot(doc, workspace)`；`buffers` 端口改 `read: (workspace?: string) => this.readBuffersSnapshot(workspace)`。
  - renderer `dshCapabilities.contribution.ts`：`DSH_BUFFERS_SNAPSHOT_CHANNEL` 发送载荷加 `workspace: this.workspace.getWorkspace().folders[0]?.uri.fsPath`。
- **探针** `probe-dsh-headless-core.test.mjs` 追加 batch24 段：归一化 key（大小写/斜杠/尾斜杠/空白）；merge/pick 两 workspace 隔离、未知名 null、`''` 桶（匿名与 legacy 数组/`{buffers}` 兼容）不泄漏给具名 workspace、重存 A 不覆盖 B、无 buffers 的 payload 忽略；executor `buffers.read` 收到 job 的 `target.workspace` 且只返回该 workspace 快照（stale:true 保持；无 target→undefined→null→空形状）；静态断言 main `buffers` 端口签名与 renderer workspace tag。旧 `ide.buffers` 两项断言仍过（无参 port 接受 undefined 实参）。
- **验证**：materialize exit 0、verify exit 0；client tsc exit 0；`probe-dsh-headless-core` / `probe-dsh-background-lifecycle` / `probe-dsh-lsh-host` / `probe-window-dispatcher` / `probe-dsh-background-window` exit 0；`dsh:quality` 见下。


## 101. 整树收口门禁复跑十六：`ov-final-q` 20/20（recordedAt `2026-12-24T02:32:58.256Z`，P1 二十四批重建后）

- 重建（P1 第二十四批）：gulp exit 0（1.15 min）→ stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,381,675 B / 2793 files / sha256 `9fda4b00…`**（二十四批前 41,381,277 B / `6bdbc84f…`；+398 B 为 per-workspace 快照 helpers、main service 分桶与 renderer workspace tag）。
- profile 重装 exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-q` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-q/gates-summary.json`）。


## 102. AO-17 P1 第二十五批：`before-quit` 有界等待 `expected.exit` 通知（修 fire-and-forget 丢通知）（2026-12-24，第 104 轮）

- **缺口**（`p1-gap-audit` 遗留 + 记录 §86 第十五批 noted）：`dshMainService.ts` 的 `app.on('before-quit', …)` 里 `void dshLink.notifyIde({ kind: DSH_IDE_NOTIFY_EXPECTED_EXIT }).catch(…)` 是 fire-and-forget——Electron 不 await `before-quit` 监听器，fetch 与退出竞速，`expected.exit` 常到不了 Host，crash recovery 把显式退出误判为崩溃。
- **实现**：
  - `dshBackgroundLifecycle.ts` 末尾新增 `createDshQuitNotifier(ports: { notify, quit, timeoutMs?, onError? })`：`beforeQuit()` 首次调用置 `waiting`、`setTimeout(finish, timeoutMs||500)` 并启动 `notify()`；`finish` 幂等 → 清定时器 → 置 `requit` → 调 `quit()`；等待中再次 `beforeQuit()` 仍返回 true（不重复 notify）；`requit` 状态下 `beforeQuit()` 返回 false 并复位 `idle`（放行真正的 `app.quit()`）；`notify` 同步 throw 或 reject → `onError` 后仍 `finish`（绝不挂死）；`pending()` 报告 waiting。
  - `dshMainService.ts`：`import` 增 `createDshQuitNotifier`；`app.on('before-quit', (event) => { …; if (quitNotifier.beforeQuit()) event.preventDefault(); })`，`quitNotifier = createDshQuitNotifier({ notify: () => dshLink.notifyIde({ kind: DSH_IDE_NOTIFY_EXPECTED_EXIT }), quit: () => app.quit(), onError: trace })`；`disposeLsh()` / `onQuitRequested()` 保持同步先行（幂等）。
- **探针** `packages/host/scripts/probe-dsh-background-lifecycle.test.mjs` 追加 batch25 段：notify 15ms 解析 → 首次 `beforeQuit()` 返回 true（preventDefault）、期间二次调用仍 true 且 notify 只 1 次 → settle 后 `quit` 恰 1 次、顺序 `notify:start → notify:end → quit`；随后放行 pass 返回 false（不 preventDefault），再下一次真实退出再次延迟一次；reject 仍 quit 且 `onError` 收到；never-settle 被 `timeoutMs:40` 有界后在 ~120ms 内 quit；同步 throw 仍 quit 且上报；默认 500ms 界（60ms 时未 quit、700ms 后已 quit）；静态断言 main 引用 `createDshQuitNotifier({`、`if (quitNotifier.beforeQuit()) event.preventDefault();`、`notify: () => dshLink.notifyIde({ kind: DSH_IDE_NOTIFY_EXPECTED_EXIT })` 且不再有 `void dshLink.notifyIde(...).catch(`。原有 batch6/17/18 段仍绿。
- **验证**：materialize exit 0、verify exit 0；client tsc exit 0；`probe-dsh-background-lifecycle` / `probe-dsh-headless-core` / `probe-dsh-lsh-host` / `probe-dsh-background-window` / `probe-window-dispatcher` / `probe-config-schema` exit 0；`dsh:quality` 见下。


## 103. 整树收口门禁复跑十七：`ov-final-r` 20/20（recordedAt `2026-12-24T02:48:08.660Z`，P1 二十五批重建后）

- 重建（P1 第二十五批）：gulp exit 0（1.22 min）→ stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,381,884 B / 2793 files / sha256 `189503e3…`**（二十五批前 41,381,675 B / `9fda4b00…`；+209 B 为 `createDshQuitNotifier` 与 `before-quit` 延迟退出接线）。
- profile 重装 exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-r` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-r/gates-summary.json`）。


## 104. AO-17 P2 第二十六批：LSH 语言服务子进程登记进 Host 进程账（`onProcess` 钩子）（2026-12-24，第 105 轮）

- **缺口**（`p2-gap-audit` 第 4 条，`p2-gap-recheck` 复核确认仍成立）：`dshLshClient` spawn 的 JSON/CSS/HTML/tsserver 子进程只在 IDE main 本地 `sessions`/`tsSessions` 里持有，从未经 W2 D1 通道（`POST /dsh-ide/ide/process`，`dshProcessReport.reportDshProcessSpawn/Exit`）登记到 Host 进程登记表——`snapshotProcesses()` 看不到它们，看门狗/强退/资源账都漏。方案 33 §7.5「S5 活跃允许 LSH 1 + 语言 server ≤ lsh.maxServers 的临时进程，全部在 Host 进程树内登记、看门狗可回收；S6 零残留」。
- **实现**：
  - `dshLshClient.ts`：`DshLshHostOptions` 增 `onProcess?: (event: { kind: 'spawn' | 'exit'; pid: number | undefined; label: string }) => void`。LSP `start()` 与 tsserver `startTs()` 在 `spawn(...)` 后立刻 `try { options.onProcess?.({ kind:'spawn', pid: child.pid, label: 'lsh:'+server.languageId }); } catch {}`；`onExit` 与 `dispose` 各自先 `onProcess({kind:'exit'})`（同一 pid 重复 exit 由 Host 登记表按 pid 幂等销账；dispose 先报 exit 再 kill，真实 exit 事件再来时不重复上报——测试已断言 exit 恰 1 次）。观察者抛错被吞，绝不影响 spawn/诊断。
  - `dshMainService.ts`：`import { reportDshProcessExit, reportDshProcessSpawn } from './dshProcessReport.js'`；`createDshLshHost({ … onProcess: (event) => { if (event.kind === 'spawn') reportDshProcessSpawn('lsh', event.pid, event.label); else reportDshProcessExit(event.pid); } })`。
- **探针** `packages/host/scripts/probe-dsh-lsh-host.test.mjs` 追加 batch26 段：JSON LSP 一次诊断 → 恰 1 个 spawn 事件（pid 正整数、label `lsh:json`）、存活期 0 exit；`dispose()` 后 exit 恰 1 次且 pid 一致，再等 120ms 真实子进程退出不重复上报；抛错 observer 下诊断仍 ok；tsserver 路径同样 spawn(label `lsh:typescript`)+dispose exit 1；静态断言 main import 与 `onProcess` 接线。
- **验证**：materialize exit 0、verify exit 0；client tsc exit 0；`probe-dsh-lsh-host` / `probe-dsh-headless-core` / `probe-dsh-lsh` / `probe-dsh-lsh-e2e` / `probe-dsh-background-lifecycle` / `probe-process-registry` exit 0；`dsh:quality` 见下。
- **`p2-gap-recheck` 复核结论（只读，2026-12-24）**：剩余 P2 缺口排序——①#4 LSH 进程账（本批已修）；②#6 设置仅冷启 env + 缺静默/缓存/CPU 看门狗（M）；③#5 缺 LSP 映射表（M）；④新发现：`dshLshClient` 诊断超时后不删 waiter 且仍返回 `ok:true` 空 items（假阴性，违 §12.3；S）；⑤#2 显式退出无持久态（S）。


## 105. 整树收口门禁复跑十八：`ov-final-s` 20/20（recordedAt `2026-12-24T03:04:54.231Z`，P2 二十六批重建后）

- 重建（P2 第二十六批）：gulp exit 0（1.17 min）→ stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,382,009 B / 2793 files / sha256 `ee71ca05…`**（二十六批前 41,381,884 B / `189503e3…`；+125 B 为 `onProcess` 钩子、两处 spawn/exit/dispose 上报与 main 的 `dshProcessReport` 接线）。
- profile 重装 exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-s` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-s/gates-summary.json`）。


## 106. AO-17 P2 第二十七批：LSH 诊断超时假阴性修复（typed 错误 + waiter 清理）（2026-12-24，第 106 轮）

- **缺口**（`p2-gap-recheck` 新发现，违方案 33 §12.3「超时/取消：server 无响应按 typed 错误返回（不挂死）」）：`dshLshClient.ts` 的 `diagnostics()` 用 `Promise.race([new Promise<void>((r) => { const l = session.waiters.get(uri) ?? []; l.push(r); session.waiters.set(uri, l); }), setTimeout(...)])` 等待 `textDocument/publishDiagnostics`——超时后 **waiter 从不从 `session.waiters` 删除**（每次超时泄漏一个闭包），且 `race` 正常 resolve 后 **仍返回 `{ ok: true, items: session.diag.get(uri) ?? [] }`**：对不响应的语言 server 返回「0 条诊断」的假阴性，上层 `lshDiagnostics` 会报 `count: 0` 成功。同类问题：tsserver 会话中途退出时 `batches.values()` 的 `done([])` 也把「已退出」报告成 `ok:true, items: []`。
- **实现**：
  - `dshLshClient.ts` 新增导出纯函数 `awaitDiagnosticsPublish(waiters, uri, timeoutMs): Promise<'published' | 'timeout' | 'closed'>`：`settle(outcome)` 幂等（`done` 标志 + `clearTimeout`）并从 `waiters.get(uri)` 中 `splice` 掉自身、空列表即 `delete(uri)`；onPublish 包装 `onPublish = (published: boolean) => settle(published ? 'published' : 'closed')`，定时器在 `Math.max(200, timeoutMs)` 后 `settle('timeout')`。`ActiveSession.waiters` 与 `start()` 内局部 `waiters` 类型改为 `Map<string, ((published: boolean) => void)[]>`。
  - `start()`：`publishDiagnostics` 时先 `waiters.delete(uri)` 再对快照逐个 `w(true)`；`onExit` 与 `dispose` 先对全部 waiter 调 `w(false)`、清空 waiters（server 退出/被回收时不再挂死到超时）。
  - `diagnostics()`：发 `didOpen` 前 `session.diag.delete(uri)`（旧版诊断不会冒充新结果）；随后 `const waited = await awaitDiagnosticsPublish(session.waiters, uri, timeoutMs)`；`'timeout'` → `{ ok: false, error: 'language server timed out after Nms waiting for diagnostics of <path>' }`；`'closed'` → `{ ok: false, error: 'language server exited before publishing diagnostics' }`；只有 `'published'` 才返回 `{ ok: true, items: session.diag.get(uri) ?? [] }`。
  - `startTs()`：`batches` 值类型增 `fail: (error: string) => void`（清定时器并 `resolve({ ok: false, error })`）；`child.on('exit')` 改为 `b.fail('tsserver exited')` 而不再 `done([])` 假成功；`diagnostics()` 内 `batches.set(...)` 补 `fail` 回调。
- **探针** `packages/host/scripts/probe-dsh-lsh-host.test.mjs` 追加 batch27 段：
  - 纯 helper `awaitDiagnosticsPublish`：publish → `'published'` 且 map 清空；40ms 超时 → `'timeout'`、耗时 ≥30ms 有界、map 清空（无泄漏）；close → `'closed'` 且清空。
  - 不响应 server（应答 `initialize` 后对 `didOpen` 静默）：`diagnostics(…, 300)` → `ok:false` 且 error 匹配 `/language server timed out after \d+ms waiting for diagnostics of silent\.json/`；第二次调用仍干净超时。
  - tsserver 进程收到首个请求后 30ms 退出：`diagnostics` → `ok:false` + `/tsserver exited/`（不再空成功）。
  - 真实 JSON server 回归：`ok:true` 且仍有 `Colon expected` 诊断。
  - 静态断言：导出 helper、`const waited = await awaitDiagnosticsPublish(session.waiters, uri, timeoutMs)`、`'timeout'`/`'closed'` 两个 typed 分支、旧的 `await Promise.race([new Promise<void>((r) => { const l = session.waiters` 不再存在、`b.fail('tsserver exited')`。
- **验证**：`dsh-upstream-materialize` exit 0 → `dsh-upstream-verify` exit 0（compared 8115）→ client tsc 首跑 exit 2（局部 `waiters` 仍为旧签名 + `settle` 直接作 waiter 元素），修正为 `((published: boolean) => void)[]` + `onPublish` 包装后 exit 0 → `probe-dsh-lsh-host` exit 0（batch27 段 OK）；`probe-dsh-headless-core` / `probe-dsh-lsh` / `probe-dsh-lsh-e2e` / `probe-dsh-background-lifecycle` / `probe-process-registry` 全 exit 0；`dsh:quality` 见下。

## 107. 整树收口门禁复跑十九：`ov-final-t` 20/20（recordedAt `2026-12-24T03:23:52.230Z`，P2 二十七批重建后）

- 重建（P2 第二十七批）：gulp exit 0（1.17 min）→ stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,382,400 B / 2793 files / sha256 `523379a1…`**（二十七批前 41,382,009 B / `ee71ca05…`；+391 B 为 `awaitDiagnosticsPublish` helper、waiter 类型/清理、`diag.delete(uri)`、tsserver `fail` 回调）。
- profile 重装 exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-t` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-t/gates-summary.json`）。


## 108. AO-17 P2 第二十八批：显式退出持久态——`noteExpectedExit` 立即写 `lastSurface: desktop`（2026-12-24，第 107 轮）

- **缺口**（`p2-gap-recheck` 第 5 条/#2，S 级；方案 33 §6.2「显式退出：立即停止无窗口核心与 LSH，标记 `explicitQuit=true`…不自动起」）：`controller.ts` 的 `noteExpectedExit()` 只把 `expectedExit=true`、`expectedExitAt` 写入内存，`lastSurface: desktop` 要等 watcher 下一个 tick（最多 `IDE_EXIT_POLL_MS` = 2 s）或 `teardown()` 才落盘。若 Host 在这 2 s 窗口内重启/重载（升级、HMR、崩溃），`teardown()` 的 `ideOpenAtExit = typeof liveIde === 'number' && liveIde > 0 && !ideSurfaceClosed` 仍为真（pid 还被 track、`ideSurfaceClosed` 未置位）→ 把 `lastSurface` 写成 `ide`；下次 `startupWindow: last` 又把用户刚显式退出的 IDE 启回来。
- **实现**（`packages/host/src/kernel/lifecycle/controller.ts`）：
  - `noteExpectedExit()`：置内存标志后立刻 `const outcome = runtime.state.writeStartupState({ lastSurface: SURFACE_DESKTOP })`（仿 `noteCrashRecoveryStopped` :155），trace 改为 `` `ide expected exit noted; lastSurface=${outcome.lastSurface} ok=${outcome.ok}` ``。
  - `teardown()`：新增 `const expectedPending = expectedExit && expectedExitAt > 0 && clock.now() - expectedExitAt < CRASH_WINDOW_MS`，`ideOpenAtExit = … && !expectedPending` —— 刚收到显式退出通知的窗口期卸载保持 `desktop`，不因 pid 仍被 track 而覆盖回 `ide`；过期标志（退出被取消、IDE 仍活着）不在此列。
  - watcher alive 分支：陈旧 `expectedExit` 标志过期时恢复 `lastSurface: ide`（`writeStartupState({ lastSurface: SURFACE_IDE })`，trace 带恢复结果）——退出被取消后「最后使用的界面」回到 IDE，随后真实崩溃仍可恢复。
- **探针**（`packages/host/scripts/probe-dsh-crash-wire.test.mjs`）：G 段 `stateWrite` 断言 1→2（`noteExpectedExit` 立即 1 次 + 取消分支 1 次）；新增 H 段：`noteExpectedExit()` 后 `state.lastSurface==='desktop'` 且 `stateWrite===1`、trace 含 `lastSurface=desktop ok=true`；2 s 窗口内 `teardown()` 后仍为 `desktop`、launch 仍 1。新增 I 段：`noteExpectedExit()` + `state.target='last'` → `getStartup().launchIde===false`、`lastSurface==='desktop'`；时钟 +61 s 过期 → trace `lastSurface=ide ok=true`、`state.lastSurface==='ide'`、恰多 1 次写；随后 `kill()` 真实崩溃 → launch 1→2 仍恢复。
- **验证**：host tsc exit 0；`probe-dsh-crash-wire` exit 0（A–I 共 15 条 OK，约 2 分钟）；`probe-kernel-fake-adapters` / `probe-kernel-port-contracts` / `probe-lifecycle-phase-state-machine` / `probe-lifecycle-regressions` / `probe-locale-restart` / `probe-shutdown-sequence` / `probe-startup-window` / `probe-dsh-background-lifecycle` / `probe-dsh-headless-core` / `probe-process-registry` 全 exit 0；`dsh:quality` 见下。

## 109. 整树收口门禁复跑二十：`ov-final-u` 20/20（recordedAt `2026-12-24T03:45:03.422Z`，P2 二十八批重建后）

- 重建（P2 第二十八批）：gulp exit 0（1.33 min）→ stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,382,518 B / 2793 files / sha256 `c0aea46c…`**（二十八批前 41,382,400 B / `523379a1…`；+118 B 为 `noteExpectedExit` 立即 `writeStartupState({lastSurface: desktop})`、teardown `expectedPending` 守卫、过期恢复 `ide` 与注释）。
- profile 重装 exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-u` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-u/gates-summary.json`）。


## 110. AO-17 P2 第二十九批：可配置 LSP 语言映射表（`lshLanguages` 配置 + 纯 helper `parseDshLshLanguages`/`resolveDshLshTable`）（2026-12-24，第 108 轮）

- **缺口**（`p2-gap-recheck` #5；方案 33 §7.2「其他语言：可配置 LSP 表：命令 + args + 扩展名…」）：`dshMainService.lshHost()` 的 `resolveServer` 是硬编码的 4 类（json/css/html/ts），用户无法配置其他语言的 LSP（pyright / gopls / rust-analyzer 等），未知扩展永远 `no-language-service`。
- **实现**：
  - `dshLshClient.ts` 新增导出 `DshLshLanguageEntry`、`parseDshLshLanguages(raw)`（把 `lshLanguages` JSON 文本解析为校验过的表：languageId/script 非空、extensions 数组非空；扩展名小写并补前导点、去重；args 仅字符串；protocol 仅 `'tsserver'` 否则 `'lsp'`；无效条目丢弃、永不 throw；非字符串/空串/非数组 → `[]`）、`resolveDshLshTable(table, path, appRoot)`（按扩展名首个匹配；绝对路径原样用，相对 script 相对 appRoot 解析，剥离 `./` 与前导 `/`；`appRoot` undefined 时原样用 script；返回 `DshLshServerResolution`）。
  - `dshMainService.ts`：`import { createDshLshHost, parseDshLshLanguages, resolveDshLshTable } from './dshLshClient.js'`；`lshHost()` 里 `const customTable = parseDshLshLanguages(process.env.DSH_IDE_LSH_LANGUAGES)`，`resolveServer` 首行 `const custom = resolveDshLshTable(customTable, path, appRoot); if (custom !== undefined) return custom;`（自定义表优先，内置表兜底）。
  - Host 配置链：`config.ts` 增 `lshLanguages: z.string().description(...)`（JSON 文本，沿用 z.string 以兼容 `probe-import-timing` 的 schemastery 桩）；`index.ts` apply config 类型增 `lshLanguages?: string`，`lsh` 对象字面量加 `languages: typeof settings.lshLanguages === 'string' && settings.lshLanguages.trim() !== '' ? settings.lshLanguages : undefined`；`runtime-adapter.ts` 与 `launch.ts` 的 lsh 参数类型增 `languages?: string`；`lshLaunchEnv` 增 `if (typeof lsh?.languages === 'string' && lsh.languages.trim() !== '') out.DSH_IDE_LSH_LANGUAGES = lsh.languages.trim()`。
- **探针**：`probe-dsh-lsh-host.test.mjs` 追加 batch29 段（parse：合法 2 条存活/无效 4 条丢弃、扩展名 `.FOO`→`.foo` 去重、args/protocol；resolve：相对路径 → `/app/extensions/...`、绝对 `C:\tools\pyright-langserver.js` 原样、未知扩展 undefined；集成：自定义表 `.foo` → 真实 bundled JSON server 诊断 `Colon expected`、未映射 → `no-language-service`；静态：main import/parse/先查自定义表）。`probe-scrub-env.test.mjs` 追加 batch29（`lshLaunchEnv({languages})` → `DSH_IDE_LSH_LANGUAGES`，空白/undefined 省略，与 idleMs 共存）。`probe-config-schema.test.mjs` 追加 batch29（`lshLanguages: z.string()` 与 apply 类型 `lshLanguages?: string`）。
- **验证**：host tsc exit 0；materialize/verify exit 0；client tsc 首跑 exit 2（`resolveDshLshTable` 的 `replace(/^\\.?\\/+/, '')` 正则写法致 TS1109/TS1161 语法错），改为 `while (rel.startsWith('./')) rel = rel.slice(2); while (rel.startsWith('/')) rel = rel.slice(1);` 后 exit 0；`probe-dsh-lsh-host` exit 0（batch29 段 OK；中间两次探针数据/正则修正：extensions 数组、静态正则 `\r?\n` 容错 CRLF）；`probe-scrub-env` / `probe-config-schema` / `probe-config-exec`（SKIP）/ `probe-import-timing` / `probe-config-cold-start` / `probe-dsh-lsh` / `probe-dsh-lsh-e2e` / `probe-dsh-headless-core` / `probe-dsh-background-lifecycle` / `probe-process-registry` 全 exit 0；`dsh:quality` 见下。

## 111. 整树收口门禁复跑二十一：`ov-final-v` 20/20（recordedAt `2026-12-24T04:06:17.409Z`，P2 二十九批重建后）

- 重建（P2 第二十九批）：gulp exit 0（1.15 min）→ stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,383,988 B / 2793 files / sha256 `c840dc21…`**（二十九批前 41,382,518 B / `c0aea46c…`；+1,470 B 为 `parseDshLshLanguages`/`resolveDshLshTable` helper、`lshLanguages` config 字段 + index/runtime-adapter/launch 传参、`DSH_IDE_LSH_LANGUAGES` env、main `resolveServer` 自定义表优先与探针）。
- profile 重装 exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-v` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-v/gates-summary.json`）。


## 112. AO-17 P2 第三十批：LSH 池运行期控制（`reconfigure`/`stats`）+ 挂死调用看门狗（2026-12-24，第 109 轮）

- **缺口**（`p2-gap-recheck` #6 之一）：`dshLshClient` 的 `idleMs`/`maxServers`/`startupTimeoutMs` 在 `createDshLshHost()` 时以 `const` 固化，pool 创建后无法调整；且没有「调用挂死」看门狗——语言 server 若应答 `initialize` 后不再响应，诊断调用会一直占着会话直到调用方超时，期间该会话仍在池中。方案 33 §7.3「状态懒清理…CPU 看门狗超阈值强制回收」。
- **实现**：
  - `dshLshClient.ts`：`idleMs`/`maxServers`/`startupTimeoutMs` 改为 `let`，新增 `let watchdogMs`（默认 60000，可由 `DshLshHostOptions.watchdogMs` 配置）与 `reapedStuck` 计数；`ActiveSession`/`TsSession` 增可选 `busy?`/`busySince?`；新增 `withBusy(session, fn)` 包装（进入 +1/首次记时，退出 -1/清零）；新增 `armWatchdog()`/`clearWatchdog()`：对最早 busy 会话按 `watchdogMs` 设一次定时器，到点把 `now - busySince >= watchdogMs` 的会话从池删除、`dispose()`、`noteFailure()` 并 `reapedStuck++`，无 busy 即不排定时器（unref）。`DshLshHostPort` 增 `reconfigure({ idleMs?, maxServers?, startupTimeoutMs?, watchdogMs? })`（正有限数校验，非法 → `{ ok:false, error: '<key> must be a positive finite number' }` 且不改任何值；合法 → 更新、`armIdle()`/`evictLru()`/重排看门狗）与 `stats()`（sessions/tsSessions/idleMs/maxServers/startupTimeoutMs/watchdogMs/reapedStuck）。`diagnostics()`/`format()` 的 LSP 与 tsserver 两条路径都用 `withBusy` 包住；`dispose()` 清看门狗。
  - `dshMainService.ts`：`lshHost()` 读取 `DSH_IDE_LSH_WATCHDOG_MS`（`lshEnvNumber`）→ `watchdogMs`；新增 `reconfigureLsh(patch)`（无 live host 时 `{ ok:true }`，有则转发到池的 `reconfigure`）与 `lshStats()`（无 host → null）。
- **探针**（`probe-dsh-lsh-host.test.mjs` batch30 段）：(a) `stats()` 默认值（sessions 0 / idleMs 60000 / maxServers 2 / startupTimeoutMs 10000 / watchdogMs 60000）与 `reconfigure({maxServers:0})`、`reconfigure({idleMs:'soon'})` 的类型化拒绝（错误文案、限制不变）；(b) 运行期把 `idleMs` 从 60000 改成 80 后，已池化的真实 JSON server 会话在 ~400ms 内被回收（`stats().sessions===0`、`onProcess` exit 恰 1 次）；(c) 挂死看门狗：应答 `initialize` 后静默的 fake server，`watchdogMs=120`、调用方 `timeoutMs=5000` → 调用在 4s 内以 typed 错误返回（`exited before publishing diagnostics`），`stats().reapedStuck===1`、`sessions===0`；(e) 静态断言 main 读取 `DSH_IDE_LSH_WATCHDOG_MS` 并暴露 `reconfigureLsh`/`lshStats`。
- **验证**：host tsc exit 0；materialize/verify exit 0（patches 530 / compared 8115）；client tsc exit 0；`probe-dsh-lsh-host` exit 0（batch30 段 OK）；`probe-dsh-lsh`、`probe-dsh-lsh-e2e`、`probe-dsh-headless-core`、`probe-dsh-background-lifecycle`、`probe-process-registry`、`probe-scrub-env`、`probe-config-schema` 全 exit 0；`dsh:quality` 见下。
- **仍余（#6 另一半）**：Host `settings/document-updated` → IDE main 的运行期下发通道（写运行期设置文件 + IDE main `watchFile` 转发到 `reconfigureLsh`），下一批。

## 113. 整树收口门禁复跑二十二：`ov-final-w` 20/20（recordedAt `2026-12-24T05:26:17.545Z`，P2 三十批重建后）

- 重建（P2 第三十批）：gulp exit 0（8.43 min）→ stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,384,997 B / 2793 files / sha256 `be8b716b…`**（三十批前 41,383,988 B / `c840dc21…`；+1,009 B 为 `reconfigure`/`stats`/`withBusy`/看门狗、main 的 `DSH_IDE_LSH_WATCHDOG_MS` 与 `reconfigureLsh`/`lshStats`、batch30 探针）。
- profile 重装 exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-w` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-w/gates-summary.json`）。


## 114. AO-17 P2 第三十一批：Host 设置热更新通道——`lsh.*` 运行期生效（`runtime-settings.ts` + `watchFile`）（2026-12-24，第 110 轮）

- **缺口**（`p2-gap-recheck` #6 的另一半，方案 33 §7.3）：`lshIdleMinutes`/`lshMaxServers`/`lshStartupTimeoutMs`/`lshWatchdogMs`/`lshLanguages` 只在 IDE 冷启动时由 Host launcher 以 `DSH_IDE_LSH_*` env 注入（`lshLaunchEnv`），用户在设置里改动后要重启 IDE 才生效；第三十批已让池可运行期 `reconfigure()`，但没有任何东西把 Host 的设置变更送到 IDE main。
- **实现**：
  - 新文件 `packages/host/src/adapters/runtime/runtime-settings.ts`：`RUNTIME_SETTINGS_FILE = 'dsh-ide-runtime-settings.json'`、`runtimeSettingsPath(userDataDir)`、`runtimeSettingsDocument(values)`（只保留正有限数/非空串，字段名沿用插件行 `idleMinutes`/`maxServers`/`startupTimeoutMs`/`watchdogMs`/`languages`——每次全量发布，被清空的字段自然从文档消失）、`serializeRuntimeSettings`（确定性 JSON+LF，供比较）、`writeRuntimeSettings(userDataDir, values)`（`mkdir -p` → 写 `.tmp` → `renameSync` 原子替换；返回 `{ok,path,text}` 或 `{ok:false,error}`，永不 throw）。
  - `packages/host/src/index.ts`：`readLshValues()` 从 `ctx.get('settings').describe()` 取行（先按 `ns === 'dsh-ide'`，回退到含任一 `lsh*` 键的行，最后回退 `apply()` 收到的 `settings`）→ `publishRuntimeSettings()`：写文档、文本未变则跳过、失败只 `trace`；`apply()` 时发布一次（IDE 关闭期间的改动在下次启动被读取），并注册 `ctx.on('settings/document-updated', …)` 重写（在 `ctx.effect` 内，卸载时移除）；`apply` 类型与 `lsh` 传参加入 `lshWatchdogMs`。
  - `packages/host/src/config.ts` 新增 `lshWatchdogMs: z.number().min(100).max(600000)`；`adapters/runtime/runtime-adapter.ts` 与 `launch.ts` 的 lsh 类型加入 `watchdogMs?: number`；`lshLaunchEnv` 增 `DSH_IDE_LSH_WATCHDOG_MS`；`launch.ts` 注入 `env.DSH_IDE_RUNTIME_SETTINGS = runtimeSettingsPath(dataDir)`。
  - `dshLshClient.ts`：导出 `DshLshRuntimePatch`；`parseRuntimeLshSettings(raw)` → `{ok:true, patch, clear, languages?} | {ok:false, error}`：插件行键 `idleMinutes`→`idleMs`×60000，`maxServers`/`startupTimeoutMs`/`watchdogMs` 原样（也接受 `idleMs` 别名，不再二次换算）；文档里缺失的池限制进入 `clear`；`languages` 为数组/JSON 文本/空串/null 时总会给出解析后的表（`[]` 表示清除并回退内置表）；空文档、非 JSON、非对象、负数/非数 → 类型化错误。`reconfigure(patch)` 接受 `number | null`：`null` 恢复默认（idleMs 600000 / maxServers 2 / startupTimeoutMs 10000 / watchdogMs 60000）。
  - `dshMainService.ts`：`lshCustomTable` 从 `lshHost()` 局部变量提升为字段（初值 `parseDshLshLanguages(process.env.DSH_IDE_LSH_LANGUAGES)`），`resolveServer` 读 `this.lshCustomTable`；新增 `applyRuntimeLshSettings(raw)`（解析失败只 trace 返回 `{ok:false,error}`；`languages` 直接替换字段；池限制 + `clear` 映射为 `null` 交给 `reconfigure`；无 live host 时也更新字段）与 `watchRuntimeLshSettings()`（`DSH_IDE_RUNTIME_SETTINGS` 未戳时 no-op；否则启动 `readFileSync` + apply 一次，`fs.watchFile(file,{interval:500})` 每次重读，`app.once('will-quit')` 时 `unwatchFile`）；构造函数内调用。
- **探针**：新 `packages/host/scripts/probe-lsh-runtime-settings.test.mjs`（以 `probe-locale-switch` 的 Cordis ctx 桩为范本，4 段）：① Host 发布——`apply()` 后 `%LOCALAPPDATA%/dsh-ide/vscode-data/dsh-ide-runtime-settings.json` 存在，`version:1`、`lsh.idleMinutes 5`/`maxServers 3`、未设字段不出现；`settings/document-updated('dsh-ide')` 后文档重写为 `idleMinutes 2`/`watchdogMs 1200`/`languages`，被清空的 `maxServers` 消失，无 `.tmp` 残留；② IDE 解析——发布的文档解析为 `patch.idleMs = 2*60000`、`watchdogMs 1200`、`clear ['maxServers','startupTimeoutMs']`、`languages[0].languageId lua`；手写 `idleMs:45000` 原样；非法/空/空块各自得到类型化错误或全 `clear`；③ 静态接线——`launch.ts` `env.DSH_IDE_RUNTIME_SETTINGS = runtimeSettingsPath(dataDir)`，`dshMainService` 有 `watchRuntimeLshSettings()`/`readFileSync(file,'utf8')`/`this.lshHostInstance.reconfigure(limits)`/`this.lshCustomTable = parsed.languages`/`unwatchFile(file)`；④ unload 后 `settings/document-updated` 不再改写文档。`probe-dsh-lsh-host` 的 batch29/batch30 静态断言同步到新结构（`this.lshCustomTable`、可空 `reconfigure` 签名）。 `probe-reversibility-audit.test.mjs` 的 ALLOW 行号表随 `launch.ts` 新增 import 行下移 1 行而同步（86/106/109/116 → 87/107/110/117），BARE 0。
- **验证**：host tsc exit 0；materialize exit 0、verify exit 0（patches 530 / compared 8115 / newFiles 549（含新 `runtime-settings.ts`））；client tsc exit 0（首跑一处 TS6133 未用字段已删、一处括号因 splice 少保留一行已补）；新探针 exit 0；`probe-config-schema`/`probe-scrub-env`/`probe-dsh-lsh-host`/`probe-dsh-lsh`/`probe-dsh-lsh-e2e`/`probe-dsh-headless-core`/`probe-dsh-background-lifecycle`/`probe-process-registry`/`probe-locale-switch`/`probe-import-timing` 全 exit 0；`dsh:quality` exit 0。重建与整树门禁见 §115。


## 115. 整树收口门禁复跑二十三：`ov-final-x` 20/20（recordedAt `2026-12-24T06:24:19.119Z`，P2 三十一批重建后）

- 重建（P2 第三十一批）：gulp exit 0（1.58 min）→ stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,386,909 B / 2794 files / sha256 `ded8e3ed…`**（三十一批前 41,384,997 B / 2793 files / `be8b716b…`；+1,912 B / +1 file 为 `runtime-settings.ts`、新探针 `probe-lsh-runtime-settings.test.mjs` 及其打包增量）。
- profile 重装 exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-x` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-x/gates-summary.json`）。


## 116. AO-17 P2 第三十二批：`headlessReady` 真实推导 + IDE main 补报 `closing` / `workspace-changed`（2026-12-24，第 111 轮）

- **缺口**（`p2-gap-audit-b31` 候选 #4 #6，方案 33 §5.3/§5.1/§8.1）：①`inbox.presenceSnapshot()`/`snapshot()` 的 `headlessReady` 恒为 `false`——Host 无法知道拥有无头执行器（headless executor + LSH）的 IDE main 是否在线，presence 订阅者与 `/ide/windows` presence 永远看不到 headless 就绪；②IDE main 只上报 opened/ready/focus/blur/closed，从不报 `closing`（Host registry 的 `closing` 分支与 dispatcher 的 `window-closing` 提前失败永不会发生）或 `workspace-changed`（同窗切换 folder/workspace 时 Host registry 的 workspace 不更新）。
- **实现**：
  - `packages/host/src/kernel/capability/inbox.ts`：新增 `let headlessLastPollAt = 0` 与 `function headlessReady()`（`!disposed && headlessLastPollAt > 0 && Date.now() - headlessLastPollAt < PRESENCE_GRACE_MS`）；`take()` 中 `takerWorker === undefined` 的匿名长轮询即 IDE main 唯一 inbox 消费者（renderer 已不再 poll）时记 `headlessLastPollAt = lastTakerAt` 并 `publishWindowPresence()`；带 `workerId` 的窗口 take 不置 headless 就绪。`presenceSnapshot()` 返回 `headlessReady: headlessReady()`；`snapshot()` 同步返回真实值（原为常量 `false`）。
  - `dshMainService.ts`：新增字段 `reportedWorkspace = new Map<number, string | null>()` 与 `closeHooked = new WeakSet<object>()`。`onDidSignalReadyWindow` 回调：读 `openedWorkspace` 的 fsPath（与 `reportWindow` 同 cast），若该窗口此前已有上报且 workspace 变了则 `reportWindow(window, 'workspace-changed', …)`，否则原样 `'ready'`；并记住新值。`win` 存在时幂等挂 `win.on('close', () => { if (!win.isDestroyed()) this.reportWindow(window, 'closing'); })`（WeakSet 防止 enter-workspace 再次触发 ready 时重复挂）；`onDidDestroyWindow` 里 `reportedWorkspace.delete(window.id)`。
- **探针**：`probe-inbox-window-presence.test.mjs` 追加 batch32 段（新鲜 inbox `headlessReady:false`；仅窗口 `take(workerId)` 仍 false；匿名 `take()` → `presenceSnapshot().headlessReady === true` 且 `snapshot().headlessReady === true`、window-presence 订阅者收到翻转；`dispose()` 清除）；`probe-dsh-window-reporting.test.mjs` 追加 batch32 静态断言（`win.on('close'` + `reportWindow(window, 'closing')`、`isWorkspaceSwitch ? 'workspace-changed' : 'ready'`、`reportedWorkspace.set/delete`、`closeHooked.has`），并把旧 `/reportWindow(window, 'ready'/` 断言更新为新三元写法。
- **验证**：host tsc exit 0；materialize exit 0、verify exit 0（patches 530 / compared 8115 / newFiles 549）；client tsc 首跑 2 处 `openedWorkspace` 联合类型误（改用与 `reportWindow` 相同的 cast）后 exit 0；`probe-inbox-window-presence` exit 0；`probe-dsh-window-reporting` exit 0；相关 10 个 Host 探针（window-registry、inbox、inbox-state-machine、inbox-backpressure、command-bus、headless-core、background-lifecycle、lsh-host、crash-wire、lsh-runtime-settings）与 dispatcher、window-restore 探针全 exit 0；`dsh:quality` exit 0。重建与整树门禁见 §117。


## 117. 整树收口门禁复跑二十四：`ov-final-y` 20/20（recordedAt `2026-12-24T06:51:22.929Z`，P2 三十二批重建后）

- 重建（P2 第三十二批）：gulp exit 0（1.5 min）→ stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,386,915 B / 2794 files / sha256 `70741325…`**（三十二批前 41,386,909 B / 2794 files / `ded8e3ed…`；+6 B 为 inbox.ts 的 `headlessLastPollAt`/`headlessReady()` 与 dshMainService 的 `reportedWorkspace`/`closeHooked`/closing/workspace-changed 逻辑）。
- profile 重装 exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-y` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-y/gates-summary.json`）。


## 118. AO-17 P2 第三十三批：能力错误分类（`code` + `retryable`）贯通 IDE main → Host（plan 33 §8.4）（2026-12-24，第 112 轮）

- **缺口**（`p2-gap-audit-b31` 候选 #8，方案 33 §8.4/§11「错误码：…（带 `retryable` 分类）」「给 DSH 明确『可重试 / 不可重试』分类；文案不隐喻」）：派发/无头/LSH 的失败只回一个自由文本 `error` 字符串，`DshCapabilityResult`/`IDshIdeCapabilityResult` 没有 `code`/`retryable` 字段，Host 的 `DshIdeError` 也没有可重试标记——DSH 只能解析文案猜测能否重试。
- **实现**：
  - `dshCapabilityDispatcher.ts`：导出 `DshDispatchFailureClass` 与纯函数 `classifyDispatchFailure(message)`，按 §8.4 码表首条命中：`window-closing`/`background-unavailable`（retryable）、`version-mismatch`/`workspace-mismatch`/`no-language-service`（不可重试）、`no-window`（含 requires a ready window / no ready window / is not ready / needs a workspace / outside the workspace；可重试）、`server-start-failed`（initialize failed / server-start / format failed / language server failed / cannot write / not readable；可重试）、`reaped`（backing off / timed out / did not answer / exited / is disposed / reaped；可重试）；未知失败 fail-closed → `{ code: 'capability-failed', retryable: false }`。`DshCapabilityResult` 增可选 `code`/`retryable`。`reportResult()` 对每个失败结果补 `code`+`retryable`（成功结果不带）；headless 超时→`reaped`、headless 结果按 `outcome.error` 分类、headless 抛错→`capability-failed`、窗口超时→`reaped`、发送失败→`window-closing`、`windowClosed` 在途失败→`window-closing`、`acceptResult` 渲染器失败按 `body.error` 分类。
  - `dshProtocol.ts`：`IDshIdeCapabilityResult` 增可选 `code?: string`、`retryable?: boolean`。
  - `dshMainService.ts`：`report: (result) => dshLink.reportCapabilityResult({ … 原有字段, ...(code), ...(retryable) })` 透传（`dshLink` 本就 JSON.stringify 整个对象）。
  - `packages/host/src/kernel/errors.ts`：`DshIdeError` 增 `readonly retryable: boolean` 与 `readonly failureClass: string | undefined`；构造 options 增 `retryable?: boolean`、`failureClass?: string`（默认 `false`/`undefined`，既有调用不受影响）。
  - `packages/host/src/kernel/capability/inbox.ts`：`complete(body)` 接受 `code?: string`、`retryable?: boolean`，在 `inbox.remote-error` 上带 `{ retryable: body.retryable === true, ...(非空 code → failureClass) }`；非布尔 `retryable`/空 `code` 被忽略 → `retryable:false`、`failureClass:undefined`。
- **探针**：`probe-dsh-capability-dispatcher.test.mjs` 追加 batch33 段（`classifyDispatchFailure` 对 §8.4 全部码与代表文案的分类断言、未知与 `undefined` 输入 fail-closed；`reportResult`：成功结果无 `code`/`retryable`，渲染器失败 `no-language-service`(false)/`window-closing`(true) 传播，headless 超时 `reaped`(true)）；`probe-inbox-state-machine.test.mjs` 追加 batch33 段（`complete({code,retryable})` → ask 者收到 `DshIdeError.retryable`/`failureClass`；缺字段与非布尔/空 code fail-closed）。
- **验证**：host tsc exit 0；materialize exit 0、verify exit 0（patches 530 / compared 8115 / newFiles 549）；client tsc exit 0；两探针 exit 0；`probe-inbox`/`probe-inbox-backpressure`/`probe-inbox-window-presence`/`probe-command-bus`/`probe-dsh-headless-core`/`probe-dsh-crash-wire`/`probe-dsh-lsh-host`/`probe-lsh-runtime-settings`/`probe-dsh-background-lifecycle`/`probe-typed-errors`/`probe-kernel-port-contracts`/`probe-reversibility-audit` 与 `probe-dsh-window-reporting`/`probe-dsh-window-restore` 全 exit 0；`dsh:quality` exit 0。重建与整树门禁见 §119。


## 119. 整树收口门禁复跑二十五：`ov-final-z` 20/20（recordedAt `2026-12-24T07:31:14.495Z`，P2 三十三批重建后）

- 重建（P2 第三十三批）：gulp exit 0（1.85 min）→ stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,387,298 B / 2794 files / sha256 `12290152…`**（三十三批前 41,386,915 B / 2794 files / `70741325…`；+383 B 为错误分类 `classifyDispatchFailure`/`code`/`retryable` 相关）。
- profile 重装 exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-z` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-z/gates-summary.json`）。
- 注：首跑（recordedAt `2026-12-24T07:23:50.464Z`）仅 typecheck-client exit 0，其余 19 个 gate 以 `0xC0000142`（STATUS_DLL_INIT_FAILED，Windows 进程创建失败，非代码失败）瞬时退出；同时 profile 的 `node_modules/dsh-ide` 残缺（只有 `app/`，`package.json` 缺失、freshness 报 SKIP）。处理：profile 用 desktop 自带 pnpm `add file:D:/DSH-IDE/packages/host/dist/dsh-ide-1.0.0-dev.2.tgz --force` 重装 → freshness OK（`profile "desktop" v1.0.0-dev.2 matches repo bytes`）→ 复跑 `ov-final-z` 20/20。

## 120. AO-17 P2 第三十四批：LSH 文档同步（didOpen 一次 → didChange → 有界 didClose）+ 诊断 180 ms 静默期（plan 33 §7.3/§12.3）（2026-12-24，第 113 轮）

- **缺口**（`p2-gap-audit-b31` 候选 #2；方案 33 §7.3「文档同步：… `textDocument/didOpen` / `didChange`（如已打开）→ 请求 → 结束后按需 `didClose`（或缓存 idle 文档）」与 §12.3「诊断等待静默与超时符合 180 ms / 2.5 s 语义」）：`dshLshClient.ts` 的 LSP 路径每次 `diagnostics`/`format` 都重发一次 `textDocument/didOpen`（version 递增），从不发 `didChange`/`didClose`，也无 180 ms 静默期（publish 一到就返回）。
- **实现**：
  - `dshLshClient.ts`：`awaitDiagnosticsPublish(waiters, uri, timeoutMs, quietMs = 0)` 增静默期语义——首个 publish 后不再立即结算，而是等 `quietMs`；期间同 URI 的再次 publish 重置静默窗；总体 deadline 仍为首个截止（不因 quiet 延长）；timeout / closed / settle 均清理 waiter 与两个计时器。`DSH_LSH_DIAG_QUIET_MS = 180`、`DSH_LSH_OPEN_DOC_LIMIT = 32`。
  - 新增纯函数 `nextDshLshDocumentAction(prev, text)` → `'open' | 'change' | 'none'`（无记录→open；同文本→none；不同→change）与导出类型 `DshLshDocumentAction`。
  - `ActiveSession` 增 `docs: Map<string, { version, text }>`；`start()` 建 docs 并在 exit/dispose 清空。新增 `syncDocument(session, uri, languageId, text, force=false)`：open → `didOpen`（version 递增）并在 `docs.size > 32` 时对最早文档 `didClose`；change → `didChange`（全文 `contentChanges:[{text}]`）；none → 不发；`force` 时把 none 转 change。
  - `diagnostics`：先 `syncDocument`；同文本且缓存有诊断 → 直接返回缓存（不发任何通知）；同文本但无缓存 → force didChange 再等；随后删旧诊断并 `awaitDiagnosticsPublish(..., DSH_LSH_DIAG_QUIET_MS)`。`format` 亦改用 `syncDocument`（不再每次 didOpen）。
  - `dshLshClient.ts` 的 publish 处理：不再删除 waiter 列表（保留给静默窗内的后续 publish）；仅当列表为空时才删除 key。
- **探针**：`packages/host/scripts/probe-dsh-lsh-host.test.mjs` 更新旧静态断言（`awaitDiagnosticsPublish(session.waiters, uri, timeoutMs, DSH_LSH_DIAG_QUIET_MS)`），并追加 batch34 段（encode 纯函数三态、quiet 窗重置与总 deadline 兜底、记录型 fake LSP server：首次 didOpen v1 / 同文本 no-op / 改文本 didChange v2 全文 / format 同步 didChange、第 33 个文档 didClose 最早 evict-1.json、静态断言）。
- **验证**：client tsc exit 0；materialize/verify exit 0（patches 530 / compared 8115 / newFiles 549）；`probe-dsh-lsh-host` exit 0（含 batch34 OK 行）；`probe-dsh-lsh` / `probe-dsh-lsh-e2e` / `probe-lsh-runtime-settings` / `probe-dsh-headless-core` / `probe-dsh-background-lifecycle` / `probe-dsh-crash-wire` / `probe-dsh-capability-dispatcher` 全 exit 0；`gen-ledgers --check` OK；`dsh:quality` exit 0。

## 121. 整树收口门禁复跑二十六：`ov-final-aa` 20/20（recordedAt `2026-12-24T08:00:32.910Z`，P2 三十四批重建后）

- 重建（P2 第三十四批）：gulp exit 0（~1.9 min）→ stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,387,619 B / 2794 files / sha256 `f5c5e310…`**（三十四批前 41,387,298 B / 2794 files / `12290152…`；+321 B 为 LSH 文档同步 `docs` Map / `syncDocument` / `nextDshLshDocumentAction` 与 180 ms 静默期）。
- profile 重装（删 `node_modules/dsh-ide` 后 `pnpm add file:…tgz --force`）exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-aa` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-aa/gates-summary.json`）。

## 122. AO-17 P2 第三十五批：`ide.diagnostics` 的 `scope: 'workspace'` — 返回 LSH 已缓存诊断（plan 33 §7.3，不做全盘扫描）（2026-12-24，第 114 轮）

- **缺口**（`p2-gap-audit-b31` 候选 #2 的 workspace 范围一半；方案 33 §7.3「workspace 范围 → 返回 LSH 已缓存诊断（来自被分析过的文件），不做全盘扫描（文档标明语义，不夸大）」）：headless `lshDiagnostics` 只接受 `{ path }` 的文件级诊断，`scope:'workspace'` 会被忽略（`args.scope` 未读）；渲染器路径已有 workspace 范围（读 `IMarkerService` 全部），无窗口路径没有。
- **实现**：
  - `dshLshClient.ts`：`DshLshHostPort` 增 `cachedDiagnostics(workspace): { ok: true; items: unknown[] } | { ok: false; error: string }`；实现遍历 `sessions` 的 `diag` Map（uri→items），只保留 `file:///` 开头、路径在 workspace 前缀内的条目，把 `file:///` URI 转成 workspace 相对 `path` 并附在 item 上；disposed → typed `language service host is disposed`。纯缓存读，不 spawn、不扫描。
  - `dshHeadlessCore.ts`：`DshHeadlessPorts.lsh` 增可选 `cachedDiagnostics?`；`lshDiagnostics` 在 `cwd` 解析后加 `if (args.scope === 'workspace')` 分支：缺 cache 端口 → typed `no-language-service: LSH diagnostics cache is not available`；否则读 cache、过滤 `severity === error|warning`、对带 `path` 的条目走 `dshIgnored(cwd, path)` 过滤、返回 `{ count, truncated: count>50, items: slice(0,50), source: 'lsh', scope: 'workspace', cached: true }`。
  - `dshMainService.ts`：`lsh` 端口加 `cachedDiagnostics: (workspace) => this.lshHost().cachedDiagnostics(workspace)`。
- **探针**：`probe-dsh-headless-core.test.mjs` 更新旧 dshIgnored 计数断言 3→4（workspace 分支也调用它），追加 batch35 段（cache 只被 workspace 分支调用 1 次；只返回 error/warning 且 .dshignore 过滤后 count 1；scope/cached/source 字段；无 cache 端口 typed error；file 范围不受影响；静态断言）。`probe-dsh-lsh-host.test.mjs` 追加 batch35 段（空缓存、diagnostics 后 cache 有带相对 path 的 items、其他 workspace 空、dispose 后 typed error）。
- **验证**：client tsc exit 0；materialize/verify exit 0（patches 530 / compared 8115 / newFiles 549）；`probe-dsh-lsh-host`、`probe-dsh-headless-core` exit 0（含 batch35 OK 行）；`probe-dsh-lsh` / `probe-dsh-lsh-e2e` / `probe-lsh-runtime-settings` / `probe-dsh-background-lifecycle` / `probe-dsh-crash-wire` / `probe-inbox` / dispatcher 全 exit 0；`gen-ledgers --check` OK；`dsh:quality` exit 0。

## 123. 整树收口门禁复跑二十七：`ov-final-ab` 20/20（recordedAt `2026-12-24T08:28:55.265Z`，P2 三十五批重建后）

- 重建（P2 第三十五批）：gulp exit 0 → stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,387,787 B / 2794 files / sha256 `d8827309…`**（三十五批前 41,387,619 B / 2794 files / `f5c5e310…`；+168 B 为 `cachedDiagnostics` + workspace 范围诊断分支）。
- profile 重装（删 `node_modules/dsh-ide` 后 `pnpm add file:…tgz --force`）exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-ab` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-ab/gates-summary.json`）。

## 124. AO-17 P2 第三十六批：`lsh.diagnosticQuietMs` / `lsh.diagnosticMaxMs` 设置贯通（plan 33 §6/§7.3）（2026-12-24，第 115 轮）

- **缺口**（方案 33 §6「`lsh.diagnosticQuietMs = 180`，`lsh.diagnosticMaxMs = 2500`」与 §7.3「诊断等待静默与超时」）：批次 34 的 180 ms 静默期与 2500 ms 诊断上限都是硬编码常量（`DSH_LSH_DIAG_QUIET_MS`、`timeoutMs 2500`），`config.ts` 只有 lshIdleMinutes/lshMaxServers/lshStartupTimeoutMs/lshWatchdogMs/lshLanguages，没有这两个设置项。
- **实现**：
  - `dshLshClient.ts`：`DshLshHostOptions` 增 `diagnosticQuietMs?` / `diagnosticMaxMs?`（默认 180 / 2500）；池内 `let diagnosticQuietMs` / `let diagnosticMaxMs`；`reconfigure` 接受这两个 key（null → 恢复默认 180 / 2500，非法值 typed 拒绝，合法值立即生效）；`stats()` 返回 `diagnosticQuietMs`、`diagnosticMaxMs`；`DshLshRuntimePatch` 与 `parseRuntimeLshSettings` 的字段表增 `diagnosticQuietMs` / `diagnosticMaxMs`（字段名同名，1:1 毫秒）；diagnostics 调用改为 `awaitDiagnosticsPublish(session.waiters, uri, Math.min(timeoutMs, diagnosticMaxMs), diagnosticQuietMs)`（总上限被 diagnosticMaxMs 夹住）。
  - `packages/host/src/config.ts`：增 `lshDiagnosticQuietMs`（z.number().min(1).max(5000)）与 `lshDiagnosticMaxMs`（min(200).max(60000)）两项带 description。
  - `packages/host/src/index.ts`：`apply` 签名加两字段、`settings.lsh` 映射补 diagnosticQuietMs/diagnosticMaxMs、`readLshValues` 的 row 探测（`'lshDiagnosticQuietMs' in entry.value || 'lshDiagnosticMaxMs' in entry.value`）与返回值补两字段。
  - `packages/host/src/adapters/runtime/runtime-adapter.ts`：lsh 选项类型补两字段。`launch.ts`：`lshLaunchEnv` 增加 `DSH_IDE_LSH_DIAGNOSTIC_QUIET_MS` 与 `DSH_IDE_LSH_DIAGNOSTIC_MAX_MS`（>0 才写）。`runtime-settings.ts`：`RuntimeLshValues` 加两字段，`runtimeSettingsDocument` 写 `lsh.diagnosticQuietMs` / `lsh.diagnosticMaxMs`。
  - `dshMainService.ts`：`lshHost()` 的 createDshLshHost options 从 env 读 `DSH_IDE_LSH_DIAGNOSTIC_QUIET_MS` / `DSH_IDE_LSH_DIAGNOSTIC_MAX_MS` 并传 `diagnosticQuietMs` / `diagnosticMaxMs`。
- **探针**：`probe-dsh-lsh-host.test.mjs` 更新旧静态断言（新调用形如 `Math.min(timeoutMs, diagnosticMaxMs), diagnosticQuietMs`），追加 batch36 段（stats 默认 180/2500；reconfigure 两个 key 接受、非法拒绝、null 回默认；配置 120 ms 静默窗可见；diagnosticMaxMs 300 夹住等待；Host config→launch env→main→pool 静态接线）。`probe-lsh-runtime-settings.test.mjs` 更新旧 clear 列表断言（新增两字段），追加 batch36 段（lshRow 设 lshDiagnosticQuietMs 90 / lshDiagnosticMaxMs 4000 → 文档出现 → parse patch 带出）。
- **验证**：host tsc exit 0；materialize/verify exit 0（patches 530 / compared 8115 / newFiles 549）；client tsc exit 0（首跑一处 tuple 少了 target 键的 TS2322，改后重物化通过）；`probe-dsh-lsh-host`、`probe-lsh-runtime-settings` exit 0（含 batch36 OK 行）；`probe-dsh-headless-core` / `probe-dsh-lsh-e2e` / `probe-dsh-lsh` / `probe-dsh-background-lifecycle` / `probe-dsh-crash-wire` 全 exit 0；`gen-ledgers --check` OK；`dsh:quality` exit 0。

## 125. 整树收口门禁复跑二十八：`ov-final-ac` 20/20（recordedAt `2026-12-24T09:06:10.592Z`，P2 三十六批重建后）

- 重建（P2 第三十六批）：gulp exit 0 → stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,388,162 B / 2794 files / sha256 `1e8040fc…`**（三十六批前 41,387,787 B / 2794 files / `d8827309…`；+375 B 为 `diagnosticQuietMs`/`diagnosticMaxMs` 设置贯通：Host config/index/runtime-settings/launch + IDE main 池 reconfigure/stats + diagnostics 调用）。
- profile 重装（删 `node_modules/dsh-ide` 后 `pnpm add file:…tgz --force`）exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-ac` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-ac/gates-summary.json`）。

## 126. AO-17 P2 第三十七批：JSONC / SCSS / LESS 覆盖（plan 33 §7.2 语言表）（2026-12-24，第 116 轮）

- **缺口**（`p2-gap-audit-b31` 候选 #9；方案 33 §7.2 表：「JSON / JSONC → json-language-features server」「CSS / SCSS / LESS → css-language-features server」）：`dshMainService.ts` 的 `resolveServer` 只映射 `.json`（languageId json）、`.css`（css）、`.html?`、`.ts|tsx|js|jsx`；`.jsonc`、`.scss`、`.less` 没有映射 → headless diagnostics/format 返回 `no-language-service`。
- **实测**（对内置 server 直接探测）：JSON server 以 `languageId: jsonc` 时注释不再报错（`json` 会报 `Comments are not permitted in JSON.`）、尾随逗号降为 warning；以 `json` 时为 error。CSS server 对 `languageId: scss`/`less` 会向客户端发 `workspace/configuration` 请求 section `scss`/`less`，只有回复 `{validate:true}` 才发布诊断（回复 null 时 8s 超时）；format 两种 languageId 都正常。
- **实现**：
  - `dshLshClient.ts`：`workspace/configuration` 的回复从「仅 `css` 段 → `{validate:true}`」改为「`css`/`scss`/`less` 三段 → `{validate:true}`，其余 null」。html/javascript 段仍回 null（此前实测非 null 会让 html server 的嵌入式校验冻结）。
  - `dshMainService.ts` `resolveServer`：增 `.jsonc` → json server + `languageId: 'jsonc'`；`.scss` → css server + `languageId: 'scss'`；`.less` → css server + `languageId: 'less'`（顺序在 `.css` 之前，避免被 `.css` 正则漏掉；实际不冲突）。
- **探针**：`probe-dsh-lsh-host.test.mjs` 追加 batch37 段（jsonc 注释无诊断 / 尾随逗号 warning、纯 json 尾随逗号 error；scss/less diagnostics 不超时且 `property value expected`、source 分别 scss/less；scss/less format 输出 `a {\n  color: red\n}`；静态断言 configuration 回复含 css/scss/less 三段、main 三个新映射）。
- **验证**：client tsc exit 0；materialize/verify exit 0（patches 530 / compared 8115 / newFiles 549）；`probe-dsh-lsh-host` exit 0（含 batch37 OK 行）；`probe-dsh-lsh-e2e` / `probe-dsh-lsh` / `probe-lsh-runtime-settings` / `probe-dsh-headless-core` / `probe-dsh-background-lifecycle` / `probe-dsh-crash-wire` 全 exit 0；`gen-ledgers --check` OK；`dsh:quality` exit 0。

## 127. 整树收口门禁复跑二十九：`ov-final-ad` 20/20（recordedAt `2026-12-24T09:28:32.550Z`，P2 三十七批重建后）

- 重建（P2 第三十七批）：gulp exit 0 → stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,388,037 B / 2794 files / sha256 `6e5005da…`**（三十七批前 41,388,162 B / 2794 files / `1e8040fc…`；−125 B 为 JSONC/SCSS/LESS 映射 + configuration 回复 `css|scss|less` 三段）。
- profile 重装（删 `node_modules/dsh-ide` 后 `pnpm add file:…tgz --force`）exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-ad` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-ad/gates-summary.json`）。

## 128. AO-17 P2 第三十八批：LSP `$/cancelRequest` 取消语义（plan 33 §7.3 超时/取消）（2026-12-24，第 117 轮）

- **缺口**（`p2-gap-audit-b31` 候选 #2 的取消一半；方案 33 §7.3「超时/取消：每请求可取消（CancellationToken 映射到 LSP `$/cancelRequest`）；初始化 10 s 超时；server 无响应按 typed 错误返回（不挂死）」）：`dshLshClient.ts` 的 LSP `request(method, params)` 只有 2 个参数，timeout 靠外层 `Promise.race` 返回错误；超时后既不发 `$/cancelRequest`，也不清理 `pending`（迟到回复仍会调用已 settle 的 resolve，pending 槽泄漏到 server 退出）。
- **实现**（`dshLshClient.ts`）：
  - `ActiveSession.request` 签名增可选第三参 `cancelAfterMs?: number`；实现内 `request(method, params?, cancelAfterMs?)`：当 `cancelAfterMs > 0` 时设 timer，到点时若 `pending.delete(id)` 成功则 `notify('$/cancelRequest', { id })` 并 `resolve({ error: { message: `request cancelled after ${cancelAfterMs}ms` } })`；正常回复路径 `clearTimeout(timer)`；无 cancelAfterMs 时行为不变。
  - `format`：`session.request('textDocument/formatting', {…}, timeoutMs)`（去掉外层 `Promise.race` + `formatting timeout`）；超时错误文案变为 `language server format failed: request cancelled after Nms`。
  - `initialize`：`fresh.request('initialize', {…}, startupTimeoutMs)`（去掉外层 `Promise.race` + `initialize timeout`）；启动超时 → `language server initialize failed: request cancelled after Nms`。
- **探针**：`probe-dsh-lsh-host.test.mjs` 追加 batch38 段——记录型 fake LSP server（记录 initialize/formatting/`$/cancelRequest`）：不回复 formatting 的 server 在 300 ms 被取消，format 返回 typed `language server format failed: request cancelled after 300ms`；cancel 日志与 formatting 的 id 相同且在其后到达；不回复 initialize 的 server 在 250 ms 被取消 → `language server initialize failed: request cancelled after 250ms`；静态断言 `notify('$/cancelRequest', { id })`、`cancelAfterMs?: number`、format 与 initialize 传 cancelAfterMs。
- **验证**：materialize/verify exit 0（patches 530 / compared 8115 / newFiles 549）；client tsc exit 0；`probe-dsh-lsh-host` exit 0（含 batch38 OK 行）；`probe-dsh-lsh-e2e` / `probe-dsh-lsh` / `probe-lsh-runtime-settings` / `probe-dsh-headless-core` / `probe-dsh-background-lifecycle` / `probe-dsh-crash-wire` 全 exit 0；`gen-ledgers --check` OK；`dsh:quality` exit 0。

## 129. 整树收口门禁复跑三十：`ov-final-ae` 20/20（recordedAt `2026-12-24T09:48:04.789Z`，P2 三十八批重建后）

- 重建（P2 第三十八批）：gulp exit 0 → stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,388,079 B / 2794 files / sha256 `bfecd2a2…`**（三十八批前 41,388,037 B / 2794 files / `6e5005da…`；+42 B 为 `$/cancelRequest` 取消语义：request 第三参 cancelAfterMs + format/initialize 取消）。
- profile 重装（删 `node_modules/dsh-ide` 后 `pnpm add file:…tgz --force`）exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-ae` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-ae/gates-summary.json`）。

## 130. AO-17 P2 第三十九批：S1–S6 状态感知整栈采样入口（plan 33 §9.1 / §12.4）（2026-12-24，第 118 轮）

- **缺口**（`p2-gap-audit-b31` 候选 #10；方案 33 §9.1「新增状态（`dsh-opt-env` / `dsh-opt-baseline` / `dsh-opt-connected` 的 `wholeStack` 采样纳入）」、§12.4「S1–S6 工作集/进程数/CPU/句柄；`wholeStack` 采样含后台态与 LSH 活跃态」）：`scripts/dsh-opt-env.mjs` 的 `wholeStackMetrics({idePid,hostPid})` 只有 ide/hostPeer/desktopApp/whole/productEstimate，没有 S1–S6 状态标签、没有整栈 idle CPU 窗口、也没有 LSH 活跃态（S5）的池统计；六态口径只在方案文字里。
- **实现**（`scripts/dsh-opt-env.mjs`，纯增量、不改既有字段与调用方）：
  - `WHOLE_STACK_STATES`：S1 无 IDE（基线）/ S2 单窗 / S3 N 窗（每窗增量单列）/ S4 关窗后无窗口核心空闲（无 LSH/language server）/ S5 后台被调用中（LSH + language server 活跃，单独记账）/ S6 关窗空闲回收后零残留（=S1）；每态带 `label`、`budget`（idle/window/s4/s5）与 `countInIdleBudget`（S1/S2/S4/S6 为 true，S3/S5 为 false，对应 §9.1「空闲 CPU ≤0.8% 只在 S1/S2/S4 量；S5 活跃只记账」）。
  - `normaliseWholeStackState(value)`：' s4 ' → 'S4'，未知 → null。
  - `classifyWholeStackState(signals)`（纯函数）：windowCount≥2→S3；==1 且 ideAlive→S2；==0 且 ideAlive 时 lshSessions>0→S5、==0→S4；==0 且无 IDE 时 hasRunBefore?→S6:S1；其余（缺信号/矛盾）→ null，绝不猜。
  - `wholeStackStateExpectation(state, {ideProcesses, lshSessions, idleCpuPercentOfOneCore})` → `{ok, reasons[]}` 交叉校验：S1/S6 要求 IDE 进程 0 且 LSH 0；S4 要求 ideProcesses≥1 且 LSH 0（有 session 则报「that is S5」）；S5 要求 LSH≥1；S2/S3 要求 IDE 进程树存在；带 `countInIdleBudget` 的态 CPU>0.8% 判超预算（S3/S5 豁免）；未知状态 fail。
  - `wholeStackStateSample({state, idePid, hostPid, idleSeconds, lshStats})`：校验 state（否则抛 TypeError）→ `wholeStackMetrics` → `lshSessions = stats.sessions + stats.tsSessions`（无 stats → null，不虚报 0）→ `idleSeconds>0` 时 `idleCpuPids(stackPids)` → 返回 `{state, stateLabel, budgetClass, countInIdleBudget, ...wholeStackMetrics, lshStats, lshSessions, idleCpuWhole, observed, expectation}`。
  - `wholeStackMetrics` 返回值**新增** `stackPids`（ide ∪ hostPeer ∪ desktopApp，去重 pid），供整栈 idle CPU 用；既有字段不变。
  - CLI：`node scripts/dsh-opt-env.mjs --whole-stack-state S4 [--ide-pid N] [--host-pid N] [--idle-seconds N] [--lsh-stats JSON] [--out FILE]`；`--help` 打印用法；缺参 exit 2；`--out` 写 JSON 并打印 `state=… expectation=ok|MISMATCH: reasons`。
- **探针**：新 `packages/host/scripts/probe-dsh-opt-state.test.mjs`（dsh-probe-plugin 自动发现，离线、无系统命令断言）：五段——六态定义与 idle 预算归属；normalise + classify 全态与 null（不可判定）；expectation 交叉校验（S4+LSH→S5 矛盾、idle 态 CPU>0.8% 失败、S3/S5 豁免、S5 需≥1 LSH、未知态 fail）；真实 S1 采样（无 idePid → ide 0、stackPids 为数组、lshSessions=0、expectation ok；S5 样例 lshSessions=1+1=2；无 lshStats → null 且 expectation 报未验证；非法 state 抛错）；静态断言（stackPids 接线、导出与 CLI 标志存在）。
- **实测（CLI 冒烟）**：`--whole-stack-state S1` → `ide.processCount 0`、`stackPids 17`、`totalSystemProcesses 288`、expectation 仅「lshSessions not observed」；带 `--lsh-stats {"sessions":1,"tsSessions":1}` 的 S5 → `state=S5 budgetClass=s5 lshSessions=2 expectation=ok []`。`probe-groups --json` 把新探针归入 host-offline，`probe-groups --check` OK。
- **验证**：`node --check scripts/dsh-opt-env.mjs` exit 0；`probe-dsh-opt-state.test.mjs` exit 0（5 段 OK）；`gen-ledgers --check` OK；`dsh:quality` exit 0（含 dsh-probe-plugin 自动运行新探针）。

## 131. 整树收口门禁复跑三十一：`ov-final-af` 20/20（recordedAt `2026-12-24T10:11:46.110Z`，P2 三十九批重建后）

- 重建（P2 第三十九批）：gulp exit 0 → stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,388,093 B / 2794 files / sha256 `529a9d32…`**（三十九批前 41,388,079 B / 2794 files / `bfecd2a2…`；+14 B 为 `scripts/dsh-opt-env.mjs` 的 S1–S6 状态采样入口，未改 IDE 包内代码）。
- profile 重装（删 `node_modules/dsh-ide` 后 `pnpm add file:…tgz --force`）exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-af` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-af/gates-summary.json`）。

## 132. AO-17 P2 第四十批：LSH 子进程 kind `lsh` 在 `PROCESS_MANIFEST` 声明（plan 33 §7.5/§12.3）（2026-12-24，第 119 轮）

- **缺口**（方案 33 §7.5「进程数：… 全部在 Host 进程树内登记、看门狗可回收」/ §12.3「LSH 进程/语言 server 全进进程登记」）：P2 batch 26 起 `dshMainService.ts:170` 的 `onProcess` 以 `reportDshProcessSpawn('lsh', event.pid, event.label)` 把每个 LSH 子进程（JSON/CSS/HTML LSP server 与 tsserver）登记进 Host fiber registry（kind 字面量 `'lsh'`）；但 `packages/host/src/kernel/process/manifest.ts` 的 `PROCESS_MANIFEST` 没有 `lsh` 条目 → `diffProcessLedger`（`kernel/process/ledger.ts:63-66`）对每条 live 的 `lsh` 行产出 `manifest-external`「live process kind is not declared in the manifest」，且 `getResourceLedger()`（`controller.ts:603`）/ `snapshotResourceLedger`（`process-sampler.ts:86`）在 LSH 活跃时 `ok:false`。`probe-dsh-lsh-s5.mjs` 也未入离线门禁基线。
- **实现**（`packages/host/src/kernel/process/manifest.ts`，只增一条）：在 `PROCESS_MANIFEST` 的 `debug-adapter` 之后追加
  - `{ kind: 'lsh', role: 'Windowless language-service host child (LSH: JSON/CSS/HTML LSP server or tsserver)', parent: 'ide-main (dshMainService lshHost onProcess → reportDshProcessSpawn)', condition: 'ondemand', owner: 'dshLshClient pool (idle reap / LRU evict / dispose) → exit report; dshMainService.disposeLsh on window return', allowIdle: true, expected: null, observable: 'registry', note: '…' }`。
  - **`expected: null`（open-ended）而不是拍一个常数**：活跃 LSH 子进程数由运行时设置 `lsh.maxServers`（`config.ts` z.number().min(1).max(16)，默认 2）与空闲回收（`lsh.idleMinutes` 默认 10）决定，不是固定稳态地板 —— 不写猜测常数（`RESOURCE_LEDGER_WATERMARKS` 同为「未实测不写」。`ondemand` + `expected:null` → ledger 的 over-expected（需 `expected !== null`）与 missing-eager（需 `condition==='eager'`）均不触发，`manifest-external` 消除；shutdown 后 live 行仍被判 `leak`。
- **探针**（`packages/host/scripts/probe-resource-gates.test.mjs`）：
  - 原第 1 段 `typeof entry.expected === 'number'` 的断言改为「numeric **or null**」并加约束「只有非 eager kind 才可 open-ended」（manifest 类型本就是 `number | null`）。
  - 追加第 6 段（batch40）：`kinds.has('lsh')`；条目 `condition==='ondemand'`、`expected===null`、`allowIdle===true`、`observable==='registry'`；`diffProcessLedger(base)` byKind.lsh.live=0；加两个 `lsh` live 行（默认 `lsh.maxServers` 2）→ `ok:true`、无 `manifest-external`、无 `over-expected`、byKind.lsh.live=2；`shutdownDone:true` 下仍检出 `leak`（kind `lsh`）。
- **验证**：host tsc exit 0；`probe-resource-gates.test.mjs` exit 0（含 batch40 OK 行）、`probe-process-ledger.test.mjs` exit 0、`probe-dsh-lsh-s5.mjs` exit 0、`probe-process-registry.test.mjs` exit 0、`probe-dsh-lsh-host.test.mjs` exit 0；`gen-ledgers --check` OK；`dsh:quality` exit 0。

## 133. 整树收口门禁复跑三十二：`ov-final-ag` 20/20（recordedAt `2026-12-24T10:34:12.060Z`，P2 四十批重建后）

- 重建（P2 第四十批）：gulp exit 0 → stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,388,015 B / 2794 files / sha256 `d94284d8…`**（四十批前 41,388,093 B / 2794 files / `529a9d32…`；−78 B：本批改动为 `packages/host/src/kernel/process/manifest.ts` 增一条 `lsh` 声明与 `probe-resource-gates.test.mjs` 断言，tgz 内为压缩后净差异，未进一步归因）。
- profile 重装（删 `node_modules/dsh-ide` 后 `pnpm add file:…tgz --force`）exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-ag` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-ag/gates-summary.json`）。

## 134. AO-17 P2 第四十一批：格式化写回保持 BOM/EOL + 原子写 + `workspace/didChangeWatchedFiles`（plan 33 §7.3）（2026-12-24，第 120 轮）

- **缺口**（方案 33 §7.3「格式化：… 在内存应用 `TextEdit[]` → 原子写回磁盘（保持原 EOL/编码…）」与「文件变化用 `workspace/didChangeWatchedFiles`（由 LSH watcher 或 Host 通知）」）：`dshHeadlessCore.ts` 的 `lshFormat` 直接把 `res.text` 交 `ports.files.write`；`dshMainService.ts:347` 的 `files.write` 是裸 `writeFile(absolutePath, text, 'utf8')`（截断后重写，非原子，中途失败会留下半截文件）；`workspace/didChangeWatchedFiles` 从未发送（全仓无该 method），format 写回后该 uri 的 `diag` 缓存仍旧，`cachedDiagnostics(workspace)` 会返回陈旧条目。
- **实测（本轮）**：内置 JSON server 的 formatting 会保留源文本的 CRLF 与 BOM（`crlf 6 / bom kept true`）；tsserver 的 `format-full` 保留 CRLF 但**丢 BOM**（`charCodeAt(0)===0xFEFF` false）→ 必须由写回侧按原文本还原。
- **实现**：
  - `dshHeadlessCore.ts`：新增导出纯函数 `applyDshFormatStyle(original, formatted)` —— 原文本有 BOM 而 formatted 无则补 `\uFEFF`，原无而返回有则剥除；原文本含 `\r\n` 时把 formatted 的 `\r?\n` 全部规整为 `\r\n`，原为纯 LF 则 `\r\n`→`\n`；空 formatted 原样返回。`lshFormat` 里 `const styled = applyDshFormatStyle(text, res.text)` 后写 `ports.files.write(full, styled)`；写成功后 `ports.lsh.notifyWatchedFiles?.(cwd, [{ uri: 'file:///' + full..., type: 2 }])`（try/catch 包裹，旧端口无该方法时静默跳过）。`DshHeadlessPorts.lsh` 增 `notifyWatchedFiles?` 类型。
  - `dshLshClient.ts`：`DshLshHostPort` 增 `notifyWatchedFiles?(workspace, changes: Array<{uri, type:1|2|3}>): number`；实现遍历 live `sessions`（按 `workspace|languageId` key 的 workspace 段匹配，`disposed → 0`），向每个匹配会话 `session.notify('workspace/didChangeWatchedFiles', { changes })`，并 `for (const c of changes) if (c.type !== 1) session.diag.delete(c.uri)`；返回通知到的会话数（不 spawn，tsSessions 不走 LSP 不通知）。
  - `dshMainService.ts`：`files.write` 改为原子写 —— 同目录 temp `` `${absolutePath}.${process.pid}.${Date.now()}.${random}.tmp` `` → `writeFile(temp, text,'utf8')` → `rename(temp, absolutePath)`；任何失败 `unlink(temp)` 并返回 `{ok:false,error}`（原文件保持不动）；`import { readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'`。lsh 端口增 `notifyWatchedFiles: (workspace, changes) => this.lshHost().notifyWatchedFiles?.(workspace, changes) ?? 0`。
- **探针**：
  - `probe-dsh-headless-core.test.mjs` 追加 batch41 段：`applyDshFormatStyle` 纯函数 6 例（CRLF+BOM 还原、LF 保持、已有 BOM 不重复、多余 BOM 剥除、空 formatted、空 original）；executor 用注入的 files/lsh 端口：源 `\uFEFF{CRLF…}`、server 返回 LF 无 BOM → 写入文本为 `\uFEFF{CRLF…}`、`notifyWatchedFiles` 恰 1 次且 `[{ uri:'file:///C:/work/a/bom.json', type:2 }]`、workspace 正确；旧端口无 notify 仍写 styled 文本；no-edits 不发通知；静态断言（styled 写回、notify 调用、类型定义、main 的 rename/unlink/透传）。
  - `probe-dsh-lsh-host.test.mjs` 追加 batch41 段（记录型 fake server，`DSH_B41_LOG` 记录 didOpen 与 watched）：无 live session 时 `notifyWatchedFiles` 返回 0 且不 spawn；真实 diagnostics 后 `cachedDiagnostics` 有 1 条；`notifyWatchedFiles(ws, [{uri,type:2}])` 返回 1 → 250ms 后日志里出现 `workspace/didChangeWatchedFiles` 且 `changes` 深等于 `[{uri,type:2}]`；缓存清空为 0 条；再次通知仍返回 1；别的 workspace → 0 且不创建会话；`dispose()` 后 → 0；静态断言（`session.notify('workspace/didChangeWatchedFiles', { changes })`、端口类型、`if (c.type !== 1) session.diag.delete(c.uri)`）。
- **实测端到端**：真实 JSON server + 真文件 `\uFEFF{CRLF}` → headless `ide.format` → 磁盘文件 `BOM kept true / CRLF 6 / LF-only 0`、无 `.tmp` 残留、`notifyWatchedFiles` 被调 1 次（uri 带盘符规范化 `file:///C:/...`）。既有行为注记：带 BOM 的 JSON 文档 diagnostics 会报 1 条 `Expected a JSON object, array or literal.`（format 前后都在，纯 CRLF 无 BOM 为 0 条）→ 属 BOM 的既有 server 行为，非本批回归。
- **验证**：materialize exit 0（patches 530 / compared 8115 / newFiles 549，verify exit 0）；client tsc exit 0；`probe-dsh-headless-core`、`probe-dsh-lsh-host` exit 0（含 batch41 OK 行）；`probe-dsh-lsh-e2e`/`probe-dsh-lsh`/`probe-lsh-runtime-settings`/`probe-dsh-background-lifecycle`/`probe-dsh-crash-wire`/`probe-dsh-opt-state` 全 exit 0；`gen-ledgers --check` OK；`dsh:quality` exit 0。

## 135. 整树收口门禁复跑三十三：`ov-final-ah` 20/20（recordedAt `2026-12-24T10:58:34.831Z`，P2 四十一批重建后）

- 重建（P2 第四十一批）：gulp exit 0 → stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,388,154 B / 2794 files / sha256 `21d5d9de…`**（四十一批前 41,388,015 B / 2794 files / `d94284d8…`；+139 B：dshLshClient 的 notifyWatchedFiles + dshHeadlessCore 的 applyDshFormatStyle/通知 + dshMainService 原子写与透传，及两条探针段）。
- profile 重装（删 `node_modules/dsh-ide` 后 `pnpm add file:…tgz --force`）exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-ah` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-ah/gates-summary.json`）。

## 136. AO-17 P2 第四十二批：§8.3 薄门面 `lsh/status()` + 优雅 `lsh/shutdown()`（plan 33 §8.3）（2026-12-24，第 121 轮）

- **缺口**（方案 33 §8.3「LSH 内部接口（Host ↔ LSH，stdio JSON-RPC）」：`lsh/status()` → `{ servers: [{ workspaceRoot, languageId, pid, state, lastUsedAt }], lru }`；`lsh/shutdown()` / 事件 `lsh/serverExit`、`lsh/log`）：`DshLshHostPort`（`dshLshClient.ts`）只有 diagnostics/format/dispose/reconfigure/stats/cachedDiagnostics/notifyWatchedFiles —— `stats()` 只有计数（sessions/tsSessions/limits），没有每个 server 的 workspaceRoot/languageId/pid/state/lastUsedAt 与 LRU 次序；`dispose()` 是同步 kill，没有 LSP 规范的 `shutdown`→`exit` 优雅路径。
- **实现**（`dshLshClient.ts`，只增不改既有签名/语义）：
  - `DshLshHostPort` 增 `status(): { servers: Array<{ workspaceRoot; languageId; pid: number|null; state: 'starting'|'idle'|'busy'|'exited'; lastUsedAt }>; lru: Array<{ workspaceRoot; languageId }> }` 与 `shutdown(graceMs?: number): Promise<void>`。
  - 会话字段：`ActiveSession` 与 `TsSession` 增可选 `pid?: number`、`starting?: boolean`；`start()` 构造处 `pid: child.pid, starting: true`（initialize 成功后 `fresh.starting = false`）；`startTs()` 返回 `pid: child.pid, starting: false`。
  - `status()`：对 `sessions` + `tsSessions` 每项按 `key.lastIndexOf('|')` 切出 `workspaceRoot`/`languageId`（workspace 路径含 `|` 也正确；languageId 不含 `|`）；pid 取 `sess.pid`（回落 `sess.child?.pid`，再 null）；state = `alive===false → 'exited'`，否则 `busy>0 → 'busy'`，`starting===true → 'starting'`，否则 `'idle'`；`lru` = 按 `lastUsedAt` 升序的 `{workspaceRoot, languageId}` 列表（同 `evictLru` 的取最小规则）。纯读、不 spawn。
  - `shutdown(graceMs = 1000)`：先 `disposed = true`（防复生）、`clearIdle()`、`clearWatchdog()`，取走 `sessions`/`tsSessions` 并清空两 Map；每个 LSP 会话 `await session.request('shutdown', undefined, grace)`（带 cancelAfterMs 超时上限）→`session.notify('exit', undefined)`→**有界等待子进程 exit**（`session.child.exitCode !== null || killed` 立即过；否则 `once('exit')` 或 `setTimeout(resolve, min(grace,300))`；否则 child.kill 会丢掉未 flush 的 exit 通知）→ `finally { session.dispose() }`；tsserver 会话直接 `dispose()`（其 dispose 已写 `exit` 命令）。全程 try/catch，不抛。
  - `notifyWatchedFiles`（batch41）的 workspace 匹配把 `session.key.split('|')[0]` 换成 `lastIndexOf('|')` 切片（同一隐患一并硬化）。
- **实测（真实 JSON server）**：空池 `status()` → `{servers:[],lru:[]}`；一次 diagnostics 后 → `servers:[{workspaceRoot: <temp ws>, languageId:'json', pid: 4128, state:'idle', lastUsedAt: 1798110327448}], lru:[{workspaceRoot, languageId:'json'}]`；`await shutdown(500)` 后 `status()` → `{servers:[],lru:[]}`，再 `diagnostics` → `{ok:false,error:'language service host is disposed'}`（不复生）。
- **探针**（`probe-dsh-lsh-host.test.mjs` 追加 batch42 段，记录型 fake server 记 `shutdown`/`exit`）：port 上有 `status`/`shutdown`；空池 deepEqual `{servers:[],lru:[]}`；真 diagnostics 后 1 行且 `workspaceRoot === ws`（原样传入）、languageId 'json'、pid 为正数、state 'idle'、lastUsedAt 数字 >0；`lru` 1 项同 workspace/languageId；`await shutdown(500)` → 池空；250 ms 后日志含 `shutdown` 请求与 `exit` 通知且 exit 在 shutdown 之后；再 diagnostics `ok:false` 且 error `/disposed/`；静态断言（port 类型、`request('shutdown', undefined, grace)`、`notify('exit', undefined)`、LSP `pid: child.pid, starting: true`、Ts `pid: child.pid, starting: false`）。
- **验证**：materialize exit 0、verify exit 0（patches 530 / compared 8115 / newFiles 549）；client tsc exit 0；`probe-dsh-lsh-host` exit 0（含 batch42 OK 行）、`probe-dsh-headless-core`/`probe-dsh-lsh-e2e`/`probe-dsh-lsh`/`probe-lsh-runtime-settings`/`probe-dsh-background-lifecycle`/`probe-dsh-crash-wire`/`probe-dsh-opt-state` 全 exit 0；`gen-ledgers --check` OK；`dsh:quality` exit 0。

## 137. 整树收口门禁复跑三十四：`ov-final-ai` 20/20（recordedAt `2026-12-24T11:20:30.670Z`，P2 四十二批重建后）

- 重建（P2 第四十二批）：gulp exit 0 → stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,388,106 B / 2794 files / sha256 `0e802d85…`**（四十二批前 41,388,154 B / 2794 files / `21d5d9de…`；−48 B：dshLshClient 增 status()/shutdown() 与 pid/starting 字段，tgz 压缩后净变化）。
- profile 重装（删 `node_modules/dsh-ide` 后 `pnpm add file:…tgz --force`）exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-ai` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-ai/gates-summary.json`）。

## 138. AO-17 P2 第四十三批：可配置 LSP 表 `rootMarkers` workspace 根标记门控（plan 33 §7.2）（2026-12-24，第 122 轮）

- **缺口**（方案 33 §7.2「其他语言｜可配置 LSP 表：命令 + args + 扩展名 + **workspace 根标记**」、§3.1「命令 + args + 扩展名 + 根标记」）：`DshLshLanguageEntry`（`dshLshClient.ts:31`）只有 languageId/extensions/script/args?/protocol?；`parseDshLshLanguages` 解析时丢弃未知键；`resolveDshLshTable(table, path, appRoot)` 只按扩展名匹配（first match 返回）。没有根标记概念：一条自定义 LSP 条目（如 tsserver）在任何带该扩展名的 workspace 都会命中，无法用 `tsconfig.json` / `package.json` 等 marker 限定「只在有这个 marker 的项目里启用」。
- **实现**（`dshLshClient.ts` + `dshMainService.ts`，只增可选字段/参数，向后兼容）：
  - `DshLshLanguageEntry` 增 `readonly rootMarkers?: readonly string[]`（marker 是相对 workspace 根的文件/目录名）。
  - `parseDshLshLanguages`：对 `rootMarkers` 数组逐项 `trim`、`\`→`/`、去重；丢弃空串、含 `..`、以 `/` 开头、含 `:`（盘符）的条目；过滤后为空 → 字段不出现（无门控）。非数组 → 忽略。
  - `resolveDshLshTable(table, path, appRoot?, opts?)`：新增第 4 可选参数 `opts?: { workspaceRoot?: string; hasMarker?: (workspaceRoot, marker) => boolean }`。对带非空 `rootMarkers` 的条目：需要 `opts.workspaceRoot` 为非空字符串（否则跳过该条目），且 `opts.hasMarker ?? 默认 existsSync(workspaceRoot + '/' + marker)` 对任一 marker 为真；否则跳过该条目继续试后续条目。无 `rootMarkers`（或空数组）的条目行为不变。**不改 workspace 根**（LSH 仍按 (workspace, languageId) 起 server，rootUri 不变）。
  - `DshLshHostOptions.resolveServer` 签名 `(path: string, workspace?: string)`；`diagnostics`/`format` 两处调用改 `options.resolveServer(path, workspace)`。
  - `dshMainService.ts` `resolveServer: (path, workspace?) => { const custom = resolveDshLshTable(this.lshCustomTable, path, appRoot, workspace !== undefined ? { workspaceRoot: workspace } : undefined); ... }`；其余内置映射不变。
  - `packages/host/src/config.ts` `lshLanguages` 描述补 `rootMarkers?: ["tsconfig.json"]` 说明。
- **探针**：`probe-dsh-lsh-host.test.mjs` 更新 batch29 的静态断言（`resolveDshLshTable(this.lshCustomTable, path, appRoot, workspace !== undefined ? { workspaceRoot: workspace } : undefined)`）并追加 batch43 段：parse 对 `rootMarkers` 的 trim/去重/`..`、`/abs`、`C:\x` 剔除与空数组/非数组→字段缺失；`hasMarker` 假探测命中（tsconfig.json / package.json）与未命中→undefined；无 `workspaceRoot` → gated 条目跳过；无 `rootMarkers` 条目不受门控；**真实 fs**：临时 workspace 放 `tsconfig.json` → `.ts` 命中 languageId ts，无 marker 的目录→undefined；3 参旧调用对 ungated 条目仍工作；静态断言（options.resolveServer 签名、两调用点 `options.resolveServer(path, workspace)`、entry.rootMarkers 类型、main 的 resolveServer 签名与 resolveDshLshTable 调用）。
- **验证**：materialize exit 0、verify exit 0（patches 530 / compared 8115 / newFiles 549）；client tsc exit 0；`probe-dsh-lsh-host` exit 0（含 batch43 OK 行）；`probe-dsh-headless-core`/`probe-dsh-lsh-e2e`/`probe-dsh-lsh`/`probe-lsh-runtime-settings`/`probe-dsh-background-lifecycle`/`probe-dsh-crash-wire`/`probe-dsh-opt-state`/`probe-config-schema` 全 exit 0；`gen-ledgers --check` OK；`dsh:quality` exit 0。

## 139. 整树收口门禁复跑三十五：`ov-final-aj` 20/20（recordedAt `2026-12-24T11:40:08.172Z`，P2 四十三批重建后）

- 重建（P2 第四十三批）：gulp exit 0 → stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,388,225 B / 2794 files / sha256 `5d33ca0f…`**（四十三批前 41,388,106 B / 2794 files / `0e802d85…`；+119 B：`rootMarkers` 门控字段/解析/探测 + config 描述 + 探针段）。
- profile 重装（删 `node_modules/dsh-ide` 后 `pnpm add file:…tgz --force`）exit 0、freshness OK；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-aj` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-aj/gates-summary.json`）。

## 140. AO-17 P2 第四十四批：TS/JS tsserver 诊断进入 workspace 缓存 + `disposeLsh` 改走优雅 `shutdown(500)`（plan 33 §7.3/§8.3/§7.4）（2026-12-24，第 123 轮）

- **缺口**（plan 33 §7.3「workspace→已缓存诊断」/§12.3 TS/JS 范围；§8.3 `lsh/shutdown()`；§7.4 窗口重开回收）：
  - `cachedDiagnostics(workspace)` 只遍历 LSP `sessions` 的 `diag` Map，而 `TsSession`（tsserver 池）没有 `diag` → TS/JS 的 workspace scope 诊断恒为空（tsserver 的 `semanticDiag`/`syntaxDiag` 只填请求内的 `batches`，不落缓存）。
  - `DshLshHostPort.shutdown()` 在 batch 42 已实现，但 `dshMainService.disposeLsh()`（窗口重开 / before-quit 调用）仍直接 `this.lshHostInstance?.dispose()`（同步 kill-only），LSP 收不到 `shutdown`/`exit`。
- **实现**（`dshLshClient.ts`、`dshMainService.ts`）：
  - `TsSession` 增 `readonly diag: Map<string, unknown[]>`；`startTs()` 建 `const diag = new Map()` 并在返回对象里带上。
  - `diagnostics()` 的 tsserver 分支改为 `withBusy(async () => { const tsUri = fileUri(workspace, path); session.diag.delete(tsUri); const res = await session.diagnostics(...); if (res.ok) session.diag.set(tsUri, res.items); return res; })` —— 与 LSP 同键（`file:///…`）、同失效语义。
  - `cachedDiagnostics(workspace)` 改为 `for (const session of [...sessions.values(), ...tsSessions.values()])`。
  - `notifyWatchedFiles(workspace, changes)`：除 LSP 会话（发通知）外，另对 `tsSessions` 里同 workspace 的会话执行 `if (c.type !== 1) session.diag.delete(c.uri)`（tsserver 无 watched-files 通知，只丢缓存）；返回值仍只计 LSP 通知数。
  - `dshMainService.disposeLsh()`：`const host = this.lshHostInstance; this.lshHostInstance = undefined; if (host === undefined) return; void host.shutdown?.(500)?.catch?.(() => undefined);` —— 先摘实例再优雅关闭（`shutdown` 同步置 `disposed`，迟到调用不会重生）；before-quit 的 `createDshQuitNotifier` 500 ms 有界延迟给 grace 留出时间。
- **探针**（`probe-dsh-lsh-host.test.mjs` 追加 batch44 段）：真 tsserver 诊断后 `cachedDiagnostics(ws)` 有 1 条、`path='ts-cache.ts'`、message 为 2322；别的 workspace 为空；type 2 变更后缓存清空（`notifyWatchedFiles` 返回 0）；`shutdown(500)` 后 disposed；静态断言（`TsSession` diag、双池扫描、`diag.set(tsUri, res.items)`、main `shutdown(500)`、旧 `dispose()` 形态不在）。
- **验证**：materialize/verify exit 0（530/8115/549）；client tsc exit 0；`probe-dsh-lsh-host` exit 0（含 batch44 OK 行）；见 §141 的其它探针与门禁结果。

## 141. 整树收口门禁复跑三十六：`ov-final-ak` 20/20（recordedAt `2026-12-24T12:08:28.876Z`，P2 四十四批重建后）

- 重建（P2 第四十四批）：gulp exit 0 → stage exit 0 → build-host exit 0 → build-plugin exit 0：tgz **41,388,458 B / 2794 files / sha256 `5b486c41…`**（四十四批前 41,388,225 B / 2794 files / `5d33ca0f…`；+233 B）。
- profile 重装（删 `node_modules/dsh-ide` 后 `pnpm add file:…tgz --force`）exit 0、freshness OK、mainImpl.js hash 一致；`gen-ledgers` 更新 `docs/DSH-IDE-台账.md`。
- `node scripts/dsh-opt-gates.mjs ov-final-ak` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-ak/gates-summary.json`）。

## 142. AO 阶段 4 第六批：tgz 去重——排除 `native/packages/**` 重复 `.node`（2026-12-24，第 124 轮）

- **背景**：tgz 巡检发现 `package/native/dsh-ide-native.win32-x64-msvc.node`（607,744 B）与 `package/native/packages/win32-x64-msvc/dsh-ide-native.win32-x64-msvc.node`（607,744 B）同大小、同 sha256（`6306648F…`）。运行时只用根 `.node`：`packages/host/native/index.js:150` 与 `native-gate.ts` 只 require `./dsh-ide-native.win32-x64-msvc.node`；`index.js:155-156` 的 `require('dsh-ide-native-win32-x64-msvc')` 仅作 node_modules 回退，不读 `native/packages`。`native/packages/win32-x64-msvc/package.json` 只服务历史独立平台包 prepack（`native/scripts/verify-packed.mjs`），无产品运行时/脚本引用。
- **改动**（不动根 `.node`、不删源文件，只调打包清单）：
  - `packages/host/package.json` `files[]` 在 `"!native/src/**"` 后加 `"!native/packages/**"`（npm-packlist 语义，实测 `npm pack --dry-run` 的 native 文件 19→17、tgz 2794→2792）。
  - `packages/host/scripts/build-plugin.mjs` `forbidden` 清单加 `'native/packages/'`，防以后重新打进包。
  - `packages/host/scripts/probe-package-manifest.test.mjs`：三断言（files[] 含 `!native/packages/**`、仍含 `native/**`、根 `.node` 存在于磁盘）。
  - `packages/host/LAYERS.md` Native gate 段补注：`native/packages/**` 是 dev-time 重复副本，不进 tgz。
- **验证**：`npm pack --dry-run` 文件清单与旧 tgz 逐项比 diff 仅少 `native/packages/win32-x64-msvc/{package.json,dsh-ide-native.win32-x64-msvc.node}`；`probe-package-manifest`/`probe-package-closure`/`probe-native-and-catalog` exit 0；`gen-ledgers --check` OK；`dsh:quality` exit 0；`build-plugin --no-probes` exit 0 → tgz **41,125,950 B / 2792 files / sha256 `3dd5994d…`**（前 41,388,458 B / 2794 files / `5b486c41…`，−262,508 B）；profile 重装、freshness OK、`native/packages` 不在安装树、根 `.node` 存在。

## 143. 整树收口门禁复跑三十七：`ov-final-al` 20/20（recordedAt `2026-12-24T12:31:39.883Z`，阶段 4 第六批重建后）

- 打包（阶段 4 第六批，未重跑 gulp/stage/build-host——app/ 与 dist/ 与 P2 第四十四批相同，仅 `files[]` 变化）：`build-plugin.mjs --no-probes` exit 0 → tgz **41,125,950 B / 2792 files / sha256 `3dd5994d…`**（前 41,388,458 B / 2794 files / `5b486c41…`；−262,508 B，−2 files：`native/packages/win32-x64-msvc/{package.json,dsh-ide-native.win32-x64-msvc.node}`）。
- profile 重装 exit 0、freshness OK；安装树无 `native/packages`、根 `.node` 存在。
- `node scripts/dsh-opt-gates.mjs ov-final-al` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-al/gates-summary.json`）。

## 144. DSH 0.4.0-alpha.1 升级（进行中，2026-12-24 第 125 轮，用户要求）

- **触发**：用户 Desktop 已于 2026-12-23 21:37 升级到 DSH 0.4.0-alpha.1（`%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\app.asar` 0.4.0-alpha.1；`dsh-runtimes` runtime.json desktopVersion 0.4.0-alpha.1）。DSH 0.4 的 plugin 兼容性检查令我们 `engines.dsh ^0.3.0-rc.4` 不满足 → host peer 启动报 `skipping profile bundle "dsh-ide": Plugin dsh-ide@1.0.0-dev.2 is incompatible with dsh 0.4.0-alpha.1`（已用隔离 host peer 捕获 stderr 证实；写入隔离 profile `compatibility.json` 精确豁免 `dsh-ide@1.0.0-dev.2: ["0.4.0-alpha.1"]` 后 endpoint 立刻发布，证明根因）。同时发现 connected 基线采样 3 轮全失败（host endpoint not published within 90s）根因即此。
- **上游差距（git，D:\deepseek-harness 本地克隆）**：`dsh-v0.3.0-rc.4`（22a53e17）→ `dsh-v0.4.0-alpha.1`（e018ed8b99）= **851 commits / 5497 files changed (+159,929 / −100,572)**；`packages/client` 910 文件变更；client 包 82 → 82（**移除 ui-workflow-run、新增 ui-code-viewer**）；24 个 fork 包名全在、version 全部 0.3.0-rc.4→0.4.0-alpha.1；fork 包的上游改 486 文件 +19014/−10751（最大：ui-sidebar-documentpreview 83 文件、ui-plugin-manager 48、ui-chat 35、ui-primitives 31、ui-conversation 29、ui-workspace 28、ui-settings-models 26）。
- **0.4.0-alpha.1 升级指南（docs/upgrade-guide/v0.4.0-alpha.1/）10 条**：cordis EventOptions（ctx.on 第三参数不再接受 boolean）、JobRegistry.detach() 抽象方法 + 'detached' 事件、workspace-identity-by-id（schedule 存储 v3，workspace 改由 workspaceId 指定）、workspace-environment（workspace 存储 v3：Workspace.path / Workspace.status() 移除，workspace 拥有 environment）、newFilePreview 移除、agentCarrier → scopeTarget、auxiliary-model、cordis 关联服务键 `.`→`:`、subagent parentAgentOptionsForDelegation 移除、pi-ai 1.11 model catalog。
- **工具面计量**：`node scripts/dsh-client-upgrade.mjs --upstream .build/dsh-upstream-04/packages/client` → **OK 44 / CONFLICT 35**（79 行 = 24 包）；addedUpstreamFiles 1616。三方合并试验（git merge-file，base=rc.4 上游 / ours=overlay / theirs=0.4.0-alpha.1）：**17/35 干净**，18 文件残留 **31 个冲突标记**（ui-sidebar-right/SidebarRight.tsx 7、ui-workspace/index.ts 3、ui-reference/index.ts 3、ui-sidebar/SidebarRoot.tsx 2、ui-layout/AppFrame.tsx 2、ui-sidebar-right/index.ts 2 等）。
- **已做（未提交，工作树 312 项变更）**：
  - `dsh/client/SOURCE.md` → Commit `e018ed8b99eca2bef24dcd5299146e4e9ab002c4` / Tag `dsh-v0.4.0-alpha.1`；`dsh/upstream.lock.json` dshClient 同；`packages/host/package.json` engines.dsh → `^0.4.0-alpha.1`、peerDeps dsh-subprocess/dsh-tools → `^0.4.0-alpha.1`（schemastery 范围不动）。
  - `.build/dsh-upstream` 检出到 e018ed8b99（82 个 client 目录）；`.build/dsh-upstream-04`（0.4.0-alpha.1 快照）、`.build/dsh-upstream-rc4`（rc.4 快照，备三方合并）各一份。
  - `node scripts/seal-client-baseline.mjs --seal` → **81 packages / 1677 files** @ dsh-v0.4.0-alpha.1（基线已换）。
  - `node scripts/materialize-dsh-client.mjs --force` → wrote 309 files（0.4 上游 src + 旧 overlay 重放，工作树 312 项变更，含 15 删除）。
- **未完（下一轮起）**：① 把 17 个干净三方合并 + 18 个手工解决（31 标记）写回 overlay 并 sync；② **API 破坏适配**：0.4 `dsh-api-session-controller/client/directories` 的 `sessionDirectory` 签名由 `(sessions, sessionId)` 改为 `(session: SessionFace)`、`selectSessionDirectory` 已删除（14 处：ui-chat/apply.ts、ui-deliverables/ReviewTab.tsx、ui-open-in-app/context-menus.tsx、ui-reference/index.ts）——0.4 上游已改用 `listedWorkingDirectory(sessions.list.getSnapshot(), id)` / `sessions.binding(id)`；③ 同步 24 个包 package.json 版本 0.4.0-alpha.1 与 lib 重建（build-dsh-client）；④ `RELEASE-PROVENANCE.json` 补 0.4.0-alpha.1 的官方 build id 证据（否则 dsh-stage-client-runtime fail-closed）；⑤ 更新 `probe-dsh-host-release.test.mjs`、`probe-workbench-packaging-gates.test.mjs`、`sync-dsh-client.ps1`、`dshShell dshHostRelease.test.ts` 的 rc.4 断言；⑥ `dsh/client/lib-manifest.json` 随 stage 重新生成；⑦ 跑全部探针/门禁/重建/安装，重装 desktop profile 并核实 DSH 0.4 加载 dsh-ide。

### 144.1 续记（2026-12-24 夜，第 125 轮内）

- **Junction 陷阱**：`dsh/client` 里 24 个非分叉包是 `link-dsh-client-tsconfig.mjs` 生成的 Junction（指向 `.build/dsh-source/packages/client/<pkg>`，`.gitignore` 的 `BEGIN dsh-client-tsconfig-links` 段）。`materialize-dsh-client` 用 `isDirectory()` 遍历会跳过它们（`lstat` 下不是目录），故必须先 `ensure-dsh-source --force`（需先 `rmdir` 那 24 个 junction，否则 EPERM）→ 再 `link-dsh-client-tsconfig.mjs` 重建（0.4 结果：24 个 junction，含新 `ui-code-viewer`，不含 `ui-workflow-run`）。
- **重放结果**：17 个干净三方合并 + 18 个手工（3 子代理 merge-b1/b2/b3）→ 全树 0 冲突标记、0 旧 `sessionDirectory(sessions,…)`/`selectSessionDirectory` 残留。API 适配：`sessionDirectory(ctx.sessions,id)` → `session.workingDirectory()`；`selectSessionDirectory(snapshot,id)` → `listedWorkingDirectory(snapshot,id)`；ui-reference 用 `localDirectory(id)=listedWorkingDirectory(sessions.list.getSnapshot(), id)` + `sessions.binding(id)?.session.executionWorkingDirectory()`。`dsh-client-delta` 回到 24 forked / 68 modified + 7 added + 4 deleted（与升级前同规模）。
- **非 src 同步**：`dsh/client` 非 src 文件（不含 lib）——与 rc.4 归一化比：same 1348 / upstream-changed 234 / local-only 150；拷贝 upstream-changed 214（非 package.json）+ 52 个 package.json 版本号 → 0.4.0-alpha.1、6 个采用上游 package.json（含新依赖/exports）；补 0.4 新增但 live 缺失的非 src 26 个（含 `modules/tsconfig.client|host.json`、`ui-settings-account/tsconfig.client|host.json` 及 24 个测试）。本地定制的 150 个（52 个 package.json 的原版内容、71 个 README、27 个 tests）保留。`dsh/client/tsdown.client.ts` 换成 0.4 上游版（唯一 diff：`plugin-manager/(?:catalog|grammar|registry)` 加入 INLINE_SAFE + 从 `modules/src/protocol.ts` import optionalStringArray/stripClientSuffix）。
- **RELEASE-PROVENANCE**：新增 0.4.0-alpha.1 条目（buildId `30555dc`，见已装 Desktop `localBuildVersion()` 返回 `0.4.0-alpha.1-30555dc`；Host release 对象无 commit，走 version 回退 `0.4.0-alpha.1 === baseline.dshVersion`）；sourceBaseline 改 e018ed8b99。
- **build-dsh-client 续**：① 首跑 TS 报 13 个错误（RightbarSeat 参数解构被 hooks 块覆盖→重建签名+补 track/toggleFullscreen/fullscreen/autoFullscreen；WorkspaceBrowser.tsx 被截断在 1119 行→按草稿重建 1556 行并解 1 冲突；ui-settings-models/locales.ts 被截断 808 行→按草稿重建 1550 行并解 ru 冲突；ui-reference 缺 isDshIdeShell/openIdeFile import→补）→ ② tsdown 报 `@deepseek-ai/dsh-plugin-manager/catalog` 不在 INLINE_SAFE → 换 0.4 tsdown.client.ts。当前第 5 次 build 在跑。

### 144.2 完成（2026-12-24 22:2x，提交 `2b98a5cb` 已推送）

- `build-dsh-client`（第 6 次）**exit 0**：24 包 lib 在 0.4 源码上重建（含 4 处手工修复：RightbarSeat 签名重建+track/toggleFullscreen/fullscreen/autoFullscreen；WorkspaceBrowser 1556 行重建；ui-settings-models/locales.ts 1550 行重建；ui-reference 补 import）。期间还修了 `tsdown.client.ts`（0.4 版：`plugin-manager/(?:catalog|…)` 加入 INLINE_SAFE；从 `modules/src/protocol.ts` import）与 `scripts/experimental-package-policy.ts`（0.4 版，含 client-ui-worktree 条目——旧本地副本导致 `client bundle isolation` 失败）。
- 误删恢复：一次 build 期间工作树出现 `cli/` 92 文件删除 + `.mcp.json` 变更（与升级无关），已 `git checkout -- cli .mcp.json` 恢复；38 个 dsh/client 删除经核均为 0.4 上游已不存在的文件，101 个未跟踪新文件均为 dsh/client 内 0.4 新增。
- 探针修正：`probe-package-manifest` engines 断言 → `^0.4.0-alpha.1`；`probe-workbench-packaging-gates` 断言 `acceptedReleaseBuildIds.includes('30555dc')` + `dshVersion==='0.4.0-alpha.1'`；`probe-g8-workspace-menus` 菜单 id `workspace.rename`→`workspace.edit`（0.4 改名，IDE 壳检查仍在）。`gen-ledgers` 重生成（5 ledger 漂移已修）。
- **验证**：`dsh-quality` **exit 0**（DSH quality gate passed）；`dsh-client-delta --check` OK；`gen-ledgers --check` OK；freshness OK；stage-client-runtime（24/24 包，lib 30.1 MB，baseline dsh-v0.4.0-alpha.1）；build-host exit 0；build-plugin exit 0 → tgz **45,544,586 B / 2806 files / sha `37a44e5c…`**；staged lib-manifest baseline `{dshTag:'dsh-v0.4.0-alpha.1', dshCommit:'e018ed8b99…', dshVersion:'0.4.0-alpha.1', acceptedReleaseBuildIds:['30555dc']}`。
- **DSH 0.4 实机验证**：隔离 host peer（无 compatibility.json 豁免）加载升级后的 dsh-ide → trace `apply start` + `endpoint written port=53002`、stderr 无 `skipping profile bundle` → **0.4.0-alpha.1 兼容性检查通过**。desktop profile 已重装（freshness OK）。
- **提交**：`2b98a5cb feat(dsh): upgrade DSH client baseline rc.4 -> 0.4.0-alpha.1 (e018ed8b99)` → 已推送（1199 files changed, +31565/−18940）。
- **待续**：六文档回写（AGENTS/docs 仍写 `engines.dsh ^0.3.0-rc.4`、`dsh-v0.3.0-rc.4` 等）；整树门禁（下一个 label `ov-final-am`）；长期基线（`ov-bc1-b` 已很旧）；tgz 45.54MB 已比 41.13MB 涨 4.4MB（0.4 客户端代码增大）。

## 145. 整树收口门禁复跑三十八：`ov-final-am` 20/20（recordedAt `2026-12-24T14:34:16.506Z`，DSH 0.4.0-alpha.1 升级后）

- 对象：DSH client 基线 **rc.4 → 0.4.0-alpha.1** 升级（`2b98a5cb`，记录 36 §144/§144.1/§144.2）+ 本次门禁复跑。
- `node scripts/dsh-opt-gates.mjs ov-final-am` → **20/20 gates green**（全部 exit 0，`.build/opt/gates/ov-final-am/gates-summary.json`）。
- 复跑前状态：`gen-ledgers --check` OK、`dsh-client-delta --check` OK（24 forked / 68 modified + 7 added + 4 deleted，baseline dsh-v0.4.0-alpha.1 e018ed8b99）、desktop profile 重装 freshness OK、`dsh:quality` exit 0。
- tgz（升级后重建）：**45,544,586 B / 2806 files / sha256 `37a44e5c…`**（0.4 客户端代码增大；升级前 41,125,950 B / 2792 files / `3dd5994d…`）。

## 146. 长期基线刷新收口：preload IPC 白名单、conpty.node、CDP browser 审计去外网依赖（终稿，2026-12-24 第 127–128 轮）

- **起点**：长期基线 `scripts/dsh-opt-baseline.recorded.json` 仍停在 `ov-bc1-b`（2026-12-23，tgz 41.36 MB），DSH 0.4 升级后刷新。
- **第一次 connected 采样（14:42Z）假象**：报告 ok=true、windowReadyMs 1912 / dshUsableMs 4679，但 run 1 `ideTree=1`（只剩 9.9 MB 的 conhost）。排查 trace：`launch cold primary=31276 spawn=36252`，而 `code.lock` 来自 **12-23 遗留的旧 run-1 数据目录**（`prepareProfile` 只 mkdir 不清空，31276 为残留 pid，36252 才是新进程）。**已改 `scripts/dsh-opt-connected.mjs`**：每次调用建 `runs/run-<ISO timestamp>/` 新目录（与 `probe-launch-window-visible.mjs:34` 的铁律一致：Electron 的 Node 递归 rmSync 会跟随 junction，每次必须用全新目录）。
- **事故与恢复（如实记录）**：清理旧 `runs/run-1..3` 时用了 PowerShell `Remove-Item -Recurse -Force`，Windows 上递归删除**跟随了** `host-home/profiles/cdp/node_modules/dsh-ide`（junction → `D:\DSH-IDE\packages\host`）以及 runtime 的 `resources/app`、`locales` junction，删掉了 `packages/host/app` 下 2218 个文件。**已用 22:05 生成的完整 tgz 恢复 `packages/host/app`**（2698/2698，missing=0）；用户 Desktop 安装目录检查完好未受影响；之后改用不跟随 junction（lstat 符号链接只 unlink）的安全清理。**教训**：清理 run 目录禁止 `Remove-Item -Recurse`，只能逐项 lstat 后删除。
- **干净复测 connected（15:00Z，全新数据目录）**：`ok=true`、3/3 runs、errors=0、三次 `stage=blocks`、ideTree=7、ideClosed=true；medians `windowReadyMs=2356`、`dshUsableMs=5193`、`ideWorkingSetBytes=1,188,577,280`、`hostWorkingSetBytes=610,304,000`、`ideHandles=3617`、`hostHandles=949`、`idleCpu=0.57%`、`hostIdleCpu=3.42%`。whole-stack / desktopApp 字段被用户运行中的 Desktop（pid 28836，15 进程 / 1.86 GB / CPU ~100%）污染，**不作验收基线**。
- **CDP 七审计首轮（15:05Z，ok=false）与根因（preload IPC 白名单）**：adaptive / rightbar / perf-resize 绿，`startdoors` FAIL 2、`browser` 7 failures、`docpreview` 8 failures、settings `dsh.openSettings` bus 超时。renderer.log 报 `Unable to create workbench contribution 'workbench.contrib.dsh.capabilities'. Unsupported event IPC channel 'dsh-ide:capability-dispatch'`。源头是 `src/vs/base/parts/sandbox/electron-browser/preload.ts` / `preload-aux.ts` 的 `validateIPC`（overlay patches **169** / **168**）：白名单只放行 `vscode:*` + `dsh-ide:boot|launch|endpoint`（169 另有 browser 3 个），**漏掉 AO-17 P0/P1 新增的 4 个 channel**：`dsh-ide:capability-dispatch`、`dsh-ide:capability-result`、`dsh-ide:capability-worker-ready`、`dsh-ide:buffers-snapshot`。修补：168/169 白名单补齐（单行改动保持 hunk 行数）；新增探针 `dsh/workbench-overlays/new-files/test/dsh-probes/probe-preload-ipc-whitelist.test.mjs`（校验 `dshProtocol.ts` 全部 channel 都在 168/169 白名单与 built `preload.js` 内；修补丁后、重建前实测红 → 能抓住该类遗漏）。
- **重建链踩坑（如实记录）**：① `pnpm run gulp vscode-win32-x64-min` 失败（pnpm 尝试安装 pnpm-engine 12.26.0，symlink os error 2）→ 改直接 `node --experimental-strip-types --max-old-space-size=8192 ./node_modules/gulp/bin/gulp.js vscode-win32-x64-min`；② 首次 gulp 在 `clean-vscode-win32-x64` 报 `EBUSY unlink D:\VSCode-win32-x64\resources\app\node_modules.asar` → 自写 NtQueryObject 句柄枚举定位到 **PID 38712**（`dsh-ptc-runtime-node/lib/process.js`，父 23976、祖父 32036 用户运行中的 Desktop host；空闲 2.5h 的泄漏 worker）持有该 asar，`Stop-Process -Force` 后释放；③ 第二次 gulp 报 `spawn signtool.exe ENOENT` → 需把 `C:\Program Files (x86)\Windows Kits\10\bin\10.0.26100.0\x64` 加进 PATH（`24-整体优化记录.md` 早有记载）；带 PATH 第三次 gulp exit 0（2.25 min）。
- **conpty.node 缺失（终端起不来）的根因修复**：`packages/host/app/node_modules.asar` 里 `node-pty` 没有 `prebuilds/win32-x64/conpty.node`。源头是打包链两处把 win32-x64 预编译二进制当「非当前平台」排除了：① overlay `patches/000.patch`（`.moduleignore`）由 `+node-pty/prebuilds/**` 改为只忽略 `darwin-*`/`linux-*`/`win32-arm64`/`win32-x64/*.pdb`；② 新增 overlay `patches/905.patch`（target `build/gulpfile.vscode.ts`，在 `'**/node-pty/build/Release/conpty/*',` 后插 `'**/node-pty/prebuilds/win32-x64/*.node',` 与 `'**/node-pty/prebuilds/win32-x64/conpty/*',`）+ `manifest.json` 追加 id `905`（patches 530 → **531**）；③ `scripts/dsh-stage-slim-app.mjs`：`ASAR_DELETE_PATHS` 只删 5 个非 win32 平台 + 2 个 pdb，`ASAR_UNPACK_GLOBS` 增 `'**/node-pty/prebuilds/win32-x64/*.node'`、`'**/node-pty/prebuilds/win32-x64/conpty/*'`。重建后 `node_modules.asar.unpacked/node-pty/prebuilds/win32-x64/` 含 `conpty.node`(294400)、`conpty_console_list.node`(135680)、`conpty/conpty.dll`、`conpty/OpenConsole.exe`；stage-slim-app 日志 `node_modules.asar 37.5 → 13.0 MB`、`staged client runtime ... packages 24/24 lib bytes 30.1 MB`、`staged slim app: 142.8 MB (saved 12.7 MB)`；build-host exit 0（78 ESM files）；build-plugin exit 0（135 offline probes passed）→ tgz **42,000,735 B / 2807 files / sha256 `94bccc7e51feebe4d46bb109c6ef778a23e1b0600e50ded5230f815f7b981490`**。
- **CDP 第二轮（conpty 修复后）**：`startdoors` 通过（terminal door 绿，trace 注册 `utility:ptyHost`），adaptive / rightbar / settings / docpreview / perf-resize 全绿，**只有 `browser` 间歇失败**：`guest window.open routes to a new tab` / `guest navigated` 偶发失败，或 `renderer evaluation timed out`。临时 DIAG 显示新 webview 的 guest 停在占位文档 `about:blank#<lease>`、`loading:true`、`src` 不变、`tabs:1`，`dom-ready` 从未触发（`executeJavaScript` 挂起）。**根因 = 审计依赖外网，与产品无关**：用 `curl.exe` 实测本机到 `https://example.com/` 首次 TLS 握手 8.73 s（后续 0.6–1.0 s）；系统代理 `HKCU\...\Internet Settings\ProxyEnable=1, ProxyServer=127.0.0.1:17897`，`ProxyOverride` 含 `localhost;127.*;10.*;172.16-31.*;192.168.*`。审计用的 `https://example.com/`、`https://example.org/` 走代理，握手偶发卡住 → 导航 25 s 内不提交 → guest 停在占位/审计超时。**修复（`scripts/dsh-browser-audit.mjs`）**：默认改为**自带本地内容服务器**（`node:http` 绑本机私网 IPv4，优先 `192.168.*`/`10.*`/`172.16-31.*`，`/a`、`/b`、`/popup` 三个静态页）；私网段在 WinINet 代理绕过表内 → 直连不走代理，且不落回环（策略禁止回环主机），导航策略放行；期望主机 `expectedHost` 由 urlA 推导（不再写死 `example.com`），popup URL 用本地 `/popup`；无可用私网 IPv4 时回退外部 URL。实测 `AUDIT_ONLY=browser` 24 s 全绿；**完整七审计 run-2026-12-24T17-00-09-894Z：`ok=true`、errors=0、七项 exit 0（adaptive / rightbar / startdoors / settings / browser / docpreview / perf-resize），dshUsableMs=4964，IDE/host 均干净关闭**。
- **G8 探针修复**：`probe-g8-workspace-menus.test.mjs` 仍断言 `workspace.rename`，而 DSH 0.4 已把该右键菜单动作改名为 `workspace.edit`（`dsh/client/ui-workspace/src/client/index.ts`：`id: 'workspace.edit'`，`if (isDshIdeShell()) return []` 门控仍在；lib 产物为 `id:\`workspace.edit\``）。修 overlay `new-files` 源 + 重新 materialize，断言 `workspace.edit`/`workspace.delete` 的 src 与 lib 双检查；探针 exit 0。
- **验证链（终态）**：
  - `node scripts/dsh-upstream-materialize.mjs` exit 0、`dsh-upstream-verify.mjs` exit 0：**patches 531 / forks 8 / newFiles 550 / transforms 46 / compared 8116 / applied3way 0**。
  - `node scripts/dsh-quality.mjs` **exit 0**（DSH quality gate passed）；`gen-ledgers --check` OK（`docs/DSH-IDE-台账.md` build-snapshot 更新为 tgz 42000735 B / `94bccc7e51feebe4…`）；`gen-peer-paths --check` OK；catalog-client 重建无 diff。
  - `node scripts/dsh-opt-gates.mjs ov-final-an` → **20/20 gates green**（recordedAt `2026-12-24T17:31:45Z`；`.build/opt/gates/ov-final-an/`）。
  - connected 3-run（recordedAt `2026-12-24T17:49:52Z`）：`ok=true`、3/3、errors=[]。medians：`windowReadyMs=643`、`dshUsableMs=3352`、`ideProcessCount=7`、`hostProcessCount=4`、`ideWorkingSetBytes=1,208,492,032`（≈1.13 GiB）、`hostWorkingSetBytes=624,779,264`、`ideHandles=3765`、`hostHandles=1020`、`idleCpu=0.28%`、`hostIdleCpu=1.70%`、`ideIdleWorkingSetBytes=1,207,087,104`。whole/desktopApp 仍被用户 Desktop 污染（desktopApp 15 进程 / 1.86 GB / CPU 100.05%）→ **不作验收基线**。
  - 长期基线：`node scripts/dsh-opt-baseline.mjs --label ov-final-an --record` → `scripts/dsh-opt-baseline.recorded.json` 更新为 **`ov-final-an`（recordedAt `2026-12-24T17:54:27Z`）**，quality 组 20/20、cdp ok=true；`.build/opt/baseline/ov-final-an.json` 落盘。注：BUILD 组读的是旧 `timings.json`（非本次 `--build` 重测）。
  - desktop profile 重装：`pnpm add file:…tgz --force` 在解析外网依赖时挂起（CPU 冻结），已终止 pnpm；安装树 2807 文件齐全、`preload.js` 含 `capability-dispatch`、`conpty.node` 在位，`probe-installed-plugin-freshness` **exit 0**（`OK installed-plugin freshness: profile "desktop" v1.0.0-dev.2 matches repo bytes`）。
- **仍未完成 / 待用户拍板（不代签）**：tgz 42.0 MB 距预算 31,739,511 B 仍差 ~10.3 MB（删减候选：typescript/lib ~13.6 MB、语言包 10.82 MB、docpreview ~9 MB、pdfjs ~3.5 MB、msal ~3.1 MB、onboarding webp ~2.4 MB）；`html[lang]` 单一写入方与第三方 DSH 语言插件规则；`contrib/mcp` 删除；CPU 看门狗 Rust 改动需本机 cargo（当前没有）；真机手动验收由用户本人做（含重启 Desktop 让 profile 新插件生效）。

## 147. Phase 2 批次 13/14a（2026-12-25，第 129 轮）：materialize 过期清理根因修复 + 死 API 文件 prune

- **起点核对**：`git status` 干净，HEAD `bc1a3e20`（ov-final-an）。`dsh-upstream-doctor`：patches 531 / chat 257 / transforms 46 / forks 8 / prune 1847 行 / withinBudget false。
- **根因发现（工具缺陷）**：materialize 只写不删——prune 新增或 patch 下账后的文件会残留在 `packages/workbench`，`verify --check` 报 `workbench tree has extra files not produced by overlay`。修复 `scripts/dsh-upstream-materialize.mjs`：新增 `produced` 集合（upstream + new-files + fork）与第 4 步 stale cleanup（保留本地构建产物 node_modules/dist/tsbuildinfo 与既有 localOnly 白名单），`stats.deletedStale` 计数；验证首次实跑删 241 个残留、verify 转绿。
- **死代码盘点（两轮，教训如实记录）**：
  - 试验 1：只取 `workbench.common.main.ts`/`workbench.desktop.main.ts` 两个入口求可达 → 判 257 个 chat 文件不可达、下账 55 patch。materialize 后 tsc 报 7 条 TS2307（`mainThreadChatSessions` / `mainThreadChatStatus` / `extHostApiCommands` / `extHostLanguageModelTools` 等引用被裁文件）。**结论：入口集合缺扩展宿主入口；且「不可达」不等于「无人 import」——保留但孤立的文件仍参与编译**。已回滚该试验。
  - 试验 2（保留）：入口补 `api/worker/extensionHostWorkerMain.ts`、`api/node/extensionHostProcess.ts`，并加**反向闭包**——凡保留文件 import 的 chat 文件不得裁剪（迭代到不动点）。结果：全树 33,651 文件中可达 4,459；chat 死代码候选仅 16 个、对应 patch 0 个。
  - 规模测量：非 chat 消费者直接 import 的 chat 模块 39 个，其 chat 传递闭包 414 个文件；扩展宿主 API 侧 21 个文件 import 37 个 chat 模块（闭包 397）。**结论：chat 清零不是 prune 能做到的，需要产品级 peel（先切断扩展宿主 API 这条主绳，再逐个剥离贡献点）或整目录契约 shim——后者等于把 414 文件分叉藏进产品层，不可接受**。
- **本批实际落地（batch14a）**：9 个**已从入口注释掉、全树无任何引用**的 stock-AI main-thread 死文件写入 `prune.globs`（追加 9 行、保持原文件顺序）：`mainThreadChatAgents2` / `mainThreadChatCodeMapper` / `mainThreadChatContext` / `mainThreadChatDebug` / `mainThreadChatInputNotification` / `mainThreadLanguageModels` / `mainThreadLanguageModelTools` / `mainThreadChatSessions` / `mainThreadChatStatus`（`mainThreadChatOutputRenderer` 仍被 `mainThreadWebviewManager.ts:14` 引用，未动）。对应 **patch 245 / 246 下账**（`patches 531 → 529`，chat 仍 257）；audit 副本 `.build/pruned-api-patches/batch14/`。
- **验证**：`dsh-upstream-materialize` exit 0（upstream 7496 / pruned 14455 / patches 529 / newFiles 550 / forks 8 / transforms 46 / failures 0）；`dsh-upstream-verify` **ok:true**（compared 8107、chatPatches 257）；`tsc --project packages/workbench/src/tsconfig.json --noEmit --skipLibCheck` **exit 0**；`probe-overlay-tooling` exit 0；`gen-ledgers --check` OK。
- **续工下一步**：chat 清零按 peel 路线——① 扩展宿主 API 侧：`extHost.api.impl.ts` 的 `chat` 命名空间与 `extHost.protocol.ts` 的 chat 类型是最大牵绳，先评估把 chat 命名空间降级为 inert 存根；② 非 chat 消费者 44 文件按「整文件 prune（chat-only 贡献）/ 贡献点 peel / 类型 shim」三类逐批处理；③ 每批 tsc 绿后提交并记账。

## 148. Phase 2 批次 15 实测（2026-12-25，第 129 轮）：chat 整目录 prune 的代价评估（实验，已回滚）

- **做法**：备份 overlay → prune 追加 `src/vs/workbench/contrib/chat/**`、摘掉 257 个 chat patch（audit `.build/pruned-chat-patches/batch15/`）→ materialize → `tsc --noEmit`。
- **结果**：materialize ok（patches 272 / transforms 38 / failures 0）；**tsc 239 条错误 / 70 个文件**。分布：TS2307 164、TS7006 34、TS2339 16、TS18046 12、其它 13；按目录 api/common 79、contrib/chat 残留 36（`new-files` 里 22 个产品自有 chat 文件仍需处理）、contrib/notebook 23、scm 11、debug 10、terminalContrib 10、api/browser 9、terminal 9、search 9、testing 8、codeEditor 8、tasks 6、accessibility 4、markers 3、mcp 3。
- **结论**：整目录 prune 不可直接落地，但比历史试验（试验 A 368 错）小得多——因为本批先前的 prune/transforms 已经削掉了大部分。清零路径 = peel 70 个文件：① api/common（extHost.protocol.ts 12、extHostTypeConverters.ts 26、extHost.api.impl.ts 1、extHostChatAgents2.ts 15、extHostCodeMapper.ts 9、extHostChatSessions.ts 5、extHostLanguageModelTools.ts 4、extHostLanguageModels.ts 3）——先切断扩展宿主 chat/lm 命名空间；② contrib 消费者（notebook 23、scm 11、debug 10、terminal 10+9、search 9、testing 8、codeEditor 8、tasks 6、accessibility 4、markers 3、mcp 3）逐个 peel 或 prune；③ new-files 下 22 个产品自有 chat 文件迁出 `contrib/chat/` 到产品层路径（如 `src/vs/dsh/…`）。
- **已回滚**：`node .build/batch15-chat-prune-all.mjs --restore` → materialize → verify **ok:true**（patches 529 / chat 257 / compared 8107），`git status` 干净。
- **下一批入口**：非 chat 侧继续按五桶减账（当前 272 个非 chat patch）；chat 侧按 peel 顺序从 api/common 开始（先 `extHost.protocol.ts` 与 `extHostTypeConverters.ts` 的 chat 类型引用）。

## 149. Phase 2 批次 16（2026-12-25，第 129 轮）：3 个 build 上游测试文件 prune

- **依据**：非 chat 272 个补丁中，3 个目标是上游 build 测试文件（`build/lib/electronVersion.test.ts`、`build/lib/testAgentHostE2EStartup.test.ts`、`build/lib/tsb/transpiler.test.ts`），均不在既有 prune 范围（既有 prune 只裁 `build/lib/test/*.test.ts` 等 37 个），且全树无任何引用；其补丁内容只是为适配本地裁剪做的路径/导入调整。
- **动作**：3 个文件追加进 `prune.globs`（追加，保持原顺序）；**patch 045 / 082 / 083 下账**（`patches 529 → 526`，chat 仍 257）；audit 副本 `.build/pruned-build-test-patches/batch16/`。
- **验证**：materialize exit 0（upstream 7493 / pruned 14458 / patches 526 / deletedStale 3 / failures 0）；verify **ok:true**（compared 8104 / chatPatches 257）；client tsc **exit 0**；build tsc 147 条错误全部为既有（pruned 测试目录与未跟踪依赖导致，**无一条**指向本批 3 个文件）。
- **观察（不修）**：`packages/workbench/build/tsconfig.json` 的 `tsc --noEmit` 在换轨后从未纳入门禁，当前 147 条既有错误（含 `build/lib/test/*.test.ts` 引用已 prune 的 `azure-pipelines/**`、`build/next/index.ts` 未使用变量等）——属历史欠账，非本批引入，记此备查。
- **续工**：非 chat 侧 526-257=269 个补丁待归类；下一步把 build 侧「根深度 + packages/workbench 前缀」类改写并入 `build-repo-root-depth` transform（候选 040 / 055 / 046 / 043 / 050 / 102 / 104 等），再逐类清点 `src/` 下纯 peel / 纯注释补丁。

## 150. Phase 2 批次 17（2026-12-25，第 129 轮）：12 个 build 路径补丁并入 `build-repo-root-depth` transform

- **依据**：非 chat 侧 build/ 下 12 个补丁目标只做两类确定性改写——① `import.meta.dirname` 深度链（含 `fs.realpathSync.native(path.dirname(...))` 包裹形式）；② 仓库根相对字面量加 `packages/workbench/` 前缀（`product.json`、`src/vscode-dts`、`src/vs/...` 注释、`build/checksums/electron.txt`、`extensions/${extension}`、`../../cgmanifest.json`、`../../tsfmt.json`、`rootDir/src`、`['package.json','remote/package.json']`）。
- **根因修复**：原 `build-repo-root-depth` transform 的深度正则在 `path.dirname(` 与紧跟的 `)` 数量不匹配时会少一个右括号（`fs.realpathSync(path.dirname(path.dirname(...))))` → 少 `)`）。改为**平衡重写**：统计 `path.dirname(` 个数 n，在其后补 n+2 个 `)` 再保留原多余右括号 `close.slice(n)`。先用脚本验证：12 个候选精确匹配当前生成树、既有 13 个 target 结果不变（13/13）。
- **动作**：`transforms/build-repo-root-depth.mjs` 重写（`depth()` + 逐文件字面量表 `LITERALS`）；manifest transform targets **13 → 25**；**下账 12 个 patch**（040 chromiumSource / 055 monaco-api / 046 electronVersion / 043 dependencies / 050 extractExtensionPoints / 102 cloudSandboxSetup / 104 electronTypes / 025 dictation-runtime common / 048 extensionTarget / 036 apiProposalNames / 091 nls-plugin / 109 update-all-grammars）；audit 副本 `.build/folded-transform-patches/batch17/`。
- **验证**：materialize exit 0（patches **514** / transforms **58** / newFiles 550 / forks 8 / failures 0）；verify **ok:true**（compared 8104 / chatPatches 257）；client tsc **exit 0**；`probe-workbench-boundary` exit 0（13 self-test）；`gen-ledgers --check` OK。
- **账**：patches 531（本轮起点）→ 514（−17）；chat 257 未动；transforms 46 → 58；非 chat 272 → 257。

## 151. Phase 2 批次 18（2026-12-25，第 129 轮）：新增 2 个 transform 吸收 9 个补丁

- **新 transform 1 `lazy-singleton-registration.mjs`**（6 targets）：W2.5 Q51 启动优化——上游用 `InstantiationType.Delayed` 注册的 6 个单例改为 `InstantiationType.Lazy` 并附原因注释（`extensionResourceLoaderService` / `extensionManagementServerService` / `extensionTipsService` / `integrityService` / `tunnelService` / `userDataAutoSyncService`）。下账 patch 201 / 823 / 824 / 829 / 836 / 838。
- **新 transform 2 `sourcemap-ignore.mjs`**（3 targets）：html/json/markdown-language-features 的 `.vscodeignore` 在 `**/*.tsbuildinfo` 后插入 `**/*.js.map`、`**/*.css.map`（VSIX 不带 source map）。下账 patch 121 / 122 / 123。
- **中途缺陷（已修）**：`sourcemap-ignore.mjs` 头部块注释里写了含 `*/` 的 glob，提前结束注释 → `node --check` SyntaxError；改注释措辞后通过。
- **验证**：materialize exit 0（patches **505** / transforms **67 targets** / failures 0）；verify **ok:true**（compared 8104 / chat 257）；client tsc **exit 0**；`probe-workbench-boundary` exit 0；`gen-ledgers --check` OK。
- **账**：本轮起点 531 → 505（−26）；chat 257 未动；transforms 46 → 67 targets（7 个 transform 条目）；非 chat 272 → 248。

## 152. Phase 2 批次 19（2026-12-25，第 129 轮）：剥离 5 个 chat-only 消费者 → chat 补丁 257 → 203

- **策略依据**：可达性模拟（`.build/simulate-peel*.mjs`）——workbench 两个 main + 扩展宿主两个入口的可达图中，`debug/markers/search/testing` 四个普通贡献里的 5 个 chat 上下文贡献文件（`debugChatIntegration.ts`、`markersChatContext.ts`、`searchChatContext.ts`、`testingChatIntegration.ts`、`testingChatAgentTool.ts`）是 stock chat 目录的主要入口；剥离它们可让 **249** 个 chat 文件不可达（扣掉 `new-files` 里 16 个产品自有文件后实际 prune **232** 个）。
- **动作**：① 5 个消费者 + 232 个 chat 死文件写入 `prune.globs`；② **54 个 chat patch 下账**（296–300、334、346、347、349、360、375、384、495、498、582、853–895 中 53 个 + `898`）；③ 新增 transform `stock-chat-peel-registrations.mjs`（4 个贡献文件：移除 chat 上下文 import + 注册行，并按「使用计数」清理因此变为未使用的 import 说明符——`search.contribution.ts` 的 `registerWorkbenchContribution2/WorkbenchPhase` 正属此类）。
- **中途缺陷（已修）**：① 首跑 materialize 后 `898.patch` 目标已被 prune 仍留在 manifest → verify 报 `collision: patch target also pruned`，下账 898 后恢复；② 首版 transform 只删行不清理未使用 import → tsc 报 1 条 `TS6192: All imports in import declaration are unused`；改为按文件剩余文本做标识符出现计数，`kept.length === 0` 时整行删除。
- **验证**：materialize exit 0（upstream 7256 / pruned 14695 / patches **450** / deletedStale 237 / failures 0）；verify **ok:true**（compared 7867 / chatPatches **203**）；client tsc **exit 0**；`probe-workbench-boundary` exit 0；`probe-overlay-tooling` exit 0；`gen-ledgers` 重生成后 `--check` **OK**（10 个账本；`stock-changes` 169 条、`workbench-boundary` 7 条）。
- **账**：本轮起点 531 → **450**（−81）；chat 257 → **203**（−54）；prune globs 1847 → 2096；transforms 7 → 8 条（71 targets）。
- **续工**：chat 余 203 个补丁集中在 `browser/widget`(106)、`browser/agentSessions`(15)、`browser/attachments`(13)、`common/promptSyntax`(11) —— 下一批继续 peel（notebook chat 目录、terminal/voice/dictation、scm/debug 的 chat 上下文消费点），并把 new-files 下 22 个产品自有 chat 文件迁到产品层路径。

### 152.1 chat 清零路径的可行性测量（2026-12-25，第 129 轮，结论：成本不可接受，改走非 chat 减账）

- **测量方法**：以 workbench 两个 main + 扩展宿主两个入口做静态可达图，把「非 chat 文件对 chat 的 import 边」逐条做成单点剥离模拟（`.build/simulate-fullpeel.mjs`），统计剥离后额外变为不可达的 chat 文件数与该文件承载的 chat 补丁数。
- **结果**：基线（当前 450 patch 状态）下不可达 chat 仅 **16** 个、承载 **0** 个补丁。单点剥离收益最高的两项也只有 +8 文件（`extHostLanguageModelTools.ts` 1 个补丁、`terminal/browser/xterm/decorationAddon.ts` 5 个补丁）；全部单点剥离叠加（去重叠）总共 **25** 个额外 chat 文件、约 **9** 个补丁。剥 10 个 extHost chat 演员组也仅 +8 文件 / +1 补丁。
- **结论**：chat 目录的 203 个补丁不是靠「再 peel 几个消费者」能消掉的——chat 已作为**类型/工具契约**被 API 层、notebook/terminal/tasks/extensions/dsh 产品层广泛引用（`extHost.protocol.ts` 与 `extHostTypeConverters.ts` 是 RPC 契约中心，剥离等于重写扩展宿主协议）。整目录 prune 实测 239 条 tsc 错误 / 70 文件，改造面等于重做一次 stock AI 剥离波（历史波 1 量级）。
- **决策（本轮）**：**不把 chat 清零作为本轮可达目标**；Phase 2 出口的 patch budget 以「非 chat 侧压到 ≤40」为主攻方向，chat 侧保留现状并如实记账（记录 36 与 35 §6 Phase 2 出口偏差）。该偏差与「tgz 42 MB vs 31.7 MB 预算」一并列入待用户拍板项（都是需要独立专项的大改，不应在收口轮硬做）。
- **续工**：非 chat 248 → 目标 ≤40；已完成的机械吸收路径（根深度、lazy 单例、sourcemap 忽略）还可继续复制到 `src/` 侧同类补丁；纯 peel/纯注释/纯删除类逐批清点。

## 153. Phase 2 批次 20（2026-12-25，第 129 轮）：`stock-ai-entry-peel` transform 吸收 5 个纯删除补丁

- **依据**：非 chat 247 个补丁中 28 个为纯删除、24 个纯新增、1 个纯注释。纯删除类经逐条核对，5 个是「stock Chat/AI 入口剥离」的固定行删除（上游锚点稳定、可确定性复现）。
- **新 transform `stock-ai-entry-peel.mjs`**（5 targets）：`build/lib/oxlintConfig.ts` 删 `copilot-local` lint 插件条目；`codeEditor.contribution.ts` 删 dictation 入口；`terminal.all.ts` 删 `terminal.chatAgentTools` + `terminal.chat` 两条贡献入口；`extensions.ts` 删 `SearchAgentPluginsContext`；`extensionPoints.json` 删 `chatResources` / `chatViewsWelcome` / `mcpServerDefinitionProviders`。下账 patch **056 / 727 / 741 / 786 / 826**。
- **验证**：先脚本验证 5/5 精确复现当前生成树；materialize exit 0（patches **445** / transforms **76 targets** / failures 0）；verify **ok:true**（compared 7867 / chat 203）；client tsc **exit 0**；`gen-ledgers` 重生成并 `--check` OK。
- **账**：本轮起点 531 → **445**（−86）；chat 257 → 203；非 chat 274 → **242**。

## 154. Phase 2 批次 21（2026-12-25，第 129 轮）：`product-brand-lines` transform + 全量质量门禁复跑

- **新 transform `product-brand-lines.mjs`（2 targets）**：两行上游产品文案的固定行改名——`extensionsFileTemplate.ts` 的 unwantedRecommendations 注释、`webview/browser/pre/index.html` 的 API 重复获取错误文案（这两文件别处仍有 "VS Code" 且须保留上游原词，故不用整文件 replaceAll）。下账 patch **742 / 794**。
- **验证**：materialize exit 0（patches **443** / transforms **78 targets** / failures 0）；verify **ok:true**（compared 7867 / chat 203）；client tsc **exit 0**；`gen-ledgers` 重生成 OK。
- **全量质量门禁（批次 20 后复跑）**：`node scripts/dsh-quality.mjs` **exit 0** —— 10 类账本、verify-typed-errors、probe-groups、orphan-audit、11 个 workbench 契约探针（boundary/surface-manifest/surface-assembly/packaging-gates/host-release/runtime-regressions/wave3-migration/rightbar-tabs/tool-surface-compass+browser+docpreview）、28 个 workbench 探针、shell-assets、shell-contract 六槽位、shell-regression 5/5 全通过（日志 `.build/batch20-quality.log`）。
- **本轮累计（第 129 轮）**：patches 531 → **443**（−88）；其中 chat 257 → 203（−54，批次 19 peel）、非 chat 274 → **240**（−34：9 死 API + 3 build 测试 prune、12 路径进 transform、9 lazy/sourcemap、5 stock-AI 入口、2 品牌行）；transforms 5 → **10 条 / 78 targets**；prune globs 1847 → 2096；materialize 新增 stale cleanup（根因修复）。

## 155. 整树收口门禁 `ov-final-ao` 20/20（2026-12-25，第 129 轮）

- **触发**：本轮 Phase 2 减账（patches 531 → 443，transforms 5 → 10 条 / 78 targets，prune 1847 → 2096，materialize 根因修复）完成后，跑整树 20 道门禁确认没有破坏产品级契约。
- **结果**：**20/20 全绿，failed: none**（`.build/opt/gates/ov-final-ao/`）。逐项 exit=0：typecheck-client 50.2s、dsh-quality 128.3s、boundary-scan 5.4s、client-delta、lib-freshness、audit-borrow、surface-validate、gen-ledgers-check、probe-groups-check、gen-client-overlays-check、sync-client-overlays-check、verify-client-overlays、overlay-tooling 3.1s、**upstream-sync-selfcheck 546.2s（--to current 完整重放：patches 443 / failures 0）**、materialize-check 40.6s、gen-sync-package-list-check、scan-packaged-artifacts、gen-peer-paths-check、catalog-client-check、coexistence-probes 2.8s。
- **意义**：这是「换轨机制 + 本轮瘦身」在同一次运行中的联合验证——upstream-sync 自检证明 443 个补丁全部能在当前 lock（1.151.1）上干净重放，materialize-check 证明生成树与 overlay 逐字节一致，typecheck/dsh-quality/共存探针证明产品行为未回退。
- **与 35 §6 Phase 2 出口的偏差（如实记账）**：出口要求 `patched upstream files ≤ 40`、chat 目录 0 patch。本轮把总补丁从 531 压到 443（−16.6%）、chat 从 257 压到 203，但**距 ≤40 仍远**；chat 清零经实测（记录 §152.1）需重做一次 stock-AI 剥离量级的专项（整目录 prune 实测 239 条 tsc 错误 / 70 文件），不属于本轮可完成范围。该项与「tgz 42.0 MB vs 31,739,511 B 预算」同列**待用户拍板**。

## 156. Phase 3.5 Rust 候选测量与升降表（2026-12-25，第 129 轮，A 级 = 0）

**口径**：`node scripts/dsh-opt-rust-candidates.mjs` 本机实测（数据 `.build/opt/ao-stage1/rust-candidates/rust-candidates.json`，Node v24.22.1）。阈值按方案 35 §10.3 / 31 §6：只有「热路径占比 ≥15–20% 或单次 >100 ms 且 JS 优化无效」才升 A / 立项 NAPI；未达标维持 B 或降 C 留账。**本轮无任何项升 A → 不建新 crate、不动 `packages/host/native`、tgz 无增量。**

| 编号 | 本轮实测 | 对照阈值 | 结论 |
|---|---|---|---|
| R-C1 asar header/member 读 | header median **17.12 ms**（p95 28.26，cold 21.04）；member median **16.36 ms**（p95 26.12，cold 18.22）；archive 247 MB；每次 open+read+close（无缓存） | 单次 >100 ms 或热路径 ≥15–20% 才升 A | 维持 **B-中**；不升 A。先做 JS 侧缓存（mtime+size 记忆化）比 NAPI 更划算 |
| R-C2 ensureHostPeers（fresh 根链接） | fresh median **130.48 ms**（range 115.92–196.35）；warm 二次 median 113.02 ms | 同上 | 维持 **B-中**；不升 A（先 JS 缓存/减少重复 resolve） |
| R-C3 docpreview runtime（xlsx/pdf 抽取） | 206 文件 / **12.55 MB**；excel.js 6.17 MB、pdf.worker 1.27 MB、office.js 0.66 MB；`previewRenderProfileAvailable=false`（只有尺寸清单，无逐文档 CPU 剖面）；上游已有 PDF Poppler 原生后端证据 | 无剖面 + 上游原生件优先复用（AO-13） | 维持 **B-低**；不立项。先复用上游 Poppler/OfficeKit，不做 Rust→WASM |
| R-C4 工程脚本（boundary-scan 等） | boundary-scan median **5122.5 ms**（2 样本 5274.8 / 5122.5，exit 0）；dsh-client-delta 等另计 | dev-only，不先做 | 维持 **B-低**；不立项 |
| R-C5 dshShell transport rewrite | 20,000 次调用 22.28 ms ⇒ **1.114 µs/次**（92 个典型 URL） | 降 C（已有结论） | **降 C / 不做**（1 µs 级微优化，JS 已足够） |
| R-C6 LSH sidecar | 本轮未测（AO-17 P2 已落地为 Node/TS 实现；LSH 在 S1 空闲态不常驻） | BC-3 测量闸：未测不立项 | 维持 **B**，**观察**；本轮无实测数据不升 A |
| R-C7 overlay 工具链 | 未测（Node 脚本足够；`upstream-sync-selfcheck` 单次 ~546 s 属一次性 CI 门禁非热路径） | 观察项 | **观察**，不立项 |

- **A 级条目：0**（如实写 0）。B 级：R-C1/R-C2（中）、R-C3/R-C4/R-C6（低）。C 级：R-C5（降 C）。
- **本轮未做 Rust 施工**的依据：全部 B 项实测都没过「单次 >100 ms 且 JS 优化无效」的闸；R-C1/R-C2 在 17–130 ms 区间且已有明显 JS 优化空间（缓存/去重 resolve）；R-C3 缺剖面且上游已有原生后端；R-C5 已判 C。
- **续工建议**：JS 侧先做 asar header 记忆化 + ensureHostPeers 结果缓存，再复测；若 JS 后仍 >100 ms 再评估单 crate NAPI（`packages/host/native`，需本机 cargo，当前机器没有）。R-C6 待 LSH 在真实 S4/S5 会话测得客户端占比后再判。

## 157. Phase 5 · CI 固化（2026-12-25，第 129 轮）：`dsh-product.yml` 补 fetch → materialize → verify；删除过期 compose-shell 步骤

- **缺口（提示词 Phase 5 未完成项）**：`.github/workflows/dsh-product.yml` 的 `dsh-quality` job 只跑 `pnpm install` → `pnpm run dsh:quality`，而 `packages/workbench` 是 gitignored 的 materialize 生成树——干净 checkout 没有任何 workbench 文件，`dsh:quality` 必然失败；且 `packages/workbench` 是 pnpm workspace 成员、根 `postinstall` 指向 `packages/workbench/build/npm/postinstall.ts`，安装本身也依赖生成树先存在。
- **新增 `scripts/fetch-vscode-upstream.mjs`**：按 `dsh/upstream.lock.json` 的 `workbench.tag` sparse+blob-filtered (`--filter=blob:none --no-checkout --depth 1 --branch <tag>`) 克隆 `microsoft/vscode` 到 `.build/vscode-upstream/<tag>/`，`sparse-checkout set src build extensions resources test`，checkout `FETCH_HEAD`；已有缓存幂等（本机实跑：HEAD `5333c1dd6782` (1.151.1)，exit 0）。`package.json` 加 `dsh:upstream:fetch`（只加 1 行，保持 CRLF 最小 diff）。
- **CI 步骤改序**：Setup → **Fetch VS Code upstream cache** → **Materialize workbench from overlay** → Install → **Verify overlay** → DSH quality gate。顺序依据：workspace 成员 + postinstall 需要生成树先落地，verify 放 install 之后可同时校验依赖安装未改动生成树。
- **顺带修过期步骤**：原 `Build compose-shell` 调 `node scripts/build-compose-shell.mjs`——该脚本已在 `12212263`（AppFrame 整文件 fork 接管壳，删除 compose-shell）删除，留 CI 里会让 job 必挂；已移除该步并在 YAML 注释保留原因。
- **验证**：`node --check scripts/fetch-vscode-upstream.mjs` exit 0；本机 `node scripts/fetch-vscode-upstream.mjs` exit 0（幂等复用缓存）；`package.json` JSON 解析通过、`dsh:upstream:fetch` 存在；YAML 无 tab、9 个步骤名完整；`gen-ledgers --check` OK。**CI 远端实跑未执行**（本轮无 GitHub Actions 运行权限/未触发 workflow；这是静态修复 + 本机脚本实测，远端首跑结果留待用户/CI）。

## 158. 重建 + 整树门禁 `ov-final-ap2` 20/20（2026-12-25，第 129 轮，Phase 2 减账后首次全链重建）

- **重建链**（按提示词 §3 顺序）：`gulp vscode-win32-x64-min` exit 0（4.07 min）→ `dsh-stage-slim-app.mjs` exit 0（staged slim app 142.6 MB，docpreview 剔除 3 个不可达 chunk ~12.6 MB）→ `build-host.mjs` exit 0（78 ESM）→ `build-plugin.mjs --no-probes` exit 0。
- **新 tgz**：**41,919,746 B / 2704 files / sha256 `4fd8e993d473e574…`**（重建前 42,000,735 B / 2807 files / `94bccc7e…`）→ **−80,989 B / −103 files**（Phase 2 减账的 232 个 chat 文件 + 12 个 API/测试文件从生成树消失的直接结果；距预算 31,739,511 B 仍差 ~10.2 MB，属待拍板）。
- **首次门禁 `ov-final-ap` 18/20**：失败 = `dsh-quality` 与 `gen-ledgers-check`，根因同一个——重建后 tgz 数字变化导致 `build-snapshot` 账本漂移（dsh-quality 内的 ledgers 步骤失败）。`node scripts/gen-ledgers.mjs` 重生成后 `--check` OK，`dsh-quality` 单跑 exit 0。
- **复跑 `ov-final-ap2` 20/20 全绿**（failed: none；`.build/opt/gates/ov-final-ap2/`）：typecheck-client 34.7 s、dsh-quality 127.3 s、boundary-scan 5.0 s、gen-ledgers-check、materialize-check、upstream-sync-selfcheck 34.7 s、overlay-tooling、coexistence-probes 等 20 项全部 exit=0。
- **说明**：`ov-final-ap` 的 18/20 属流程顺序问题（重建→必须先 gen-ledgers 再跑门禁），非代码回归；`ov-final-ap2` 为重建后的有效门禁结果。

## 159. Phase 5 · Overlay 登记生成式文档 + 脚本别名（2026-12-25，第 129 轮）

- **新增 `scripts/gen-overlay-registry.mjs`**（支持 `--check`；**无时间戳**，输出字节稳定）：读 `dsh/upstream.lock.json` + `dsh/workbench-overlays/manifest.json` + `prune.globs` + `new-files/`，生成 **`docs/上游Overlay登记.md`** —— §1 上游锁（workbench 1.151.1 / distro / cache / dshClient dsh-v0.4.0-alpha.1 / overlay 根 / electronTarget 44.11.5）；§2 规模与预算表（patches 443 vs ≤40 未达、chat 203 vs 0 未达、forks 8、new-files 550、transforms 10 条 / 78 targets、prune 2096 行）；§3 transform 表；§4 443 条 patch 逐项（id / target / owner / tests / reason / lastVerifiedTag，按 id 排序）；§5 forks；§6 复现命令（fetch → materialize → verify → verify --budget → doctor → registry --check）。
- **package.json**：新增 `dsh:overlay:registry`、`dsh:overlay:registry:check`；并把 registry check 链进已有 `dsh:overlay:check`（gen-client-overlays + sync-client-overlays + client-delta + gen-overlay-registry 四段）。
- **docs/README.md**：索引表加 `上游Overlay登记.md` 行（紧随 `前端分叉登记.md`）。
- **验证**：`gen-overlay-registry` 首次生成后 `--check` OK；`gen-client-overlays --check` OK（24 包 / 79 文件）；`dsh-overlay-sync --check` OK；package.json JSON 解析通过。
- **说明**：曾尝试把第 11 类账本塞进 `gen-ledgers.mjs`（10 类 + 1），模板字符串转义失败且会扩大既有生成器；改为独立生成器，`gen-ledgers` 保持 10 类不变。


## 160. 重建后 CDP 七审计：首跑 ok=false（启动时序抖动）→ 完整复跑 ok=true（2026-12-25，第 129 轮）

- **首跑（15:13Z，wrapper exit 1）**：`ok=false`，`errors=["settings editor did not open"]`，audits：adaptive 0 / rightbar 0 / startdoors 1（terminal door、browser door FAIL）/ browser 1（7 failures，`browser.open command` 报 `no ready window can serve ide.bus (required=any)`）/ docpreview 1（8 failures）/ perf-resize 0。首跑 `window ready 964ms`、`DSH usable 3821ms`，usable `slots=25`。
- **排查（对照上一轮成功 run-2026-12-24T17-00-09-894Z）**：renderer 日志中的 stock-AI 相关报错（`extensionLockService` UNKNOWN、`Missing IExtensionHostProxy!`、`Unknown actor MainThreadChatSkills`、`aiToolUsageService` UNKNOWN）**两轮完全相同**，不是本轮引入（该 `extensionLockService` import 的删除源自 Phase 3 `77f79273`）。preload IPC 白名单（`capability-dispatch/result/worker-ready/buffers-snapshot`）在 staged app 中完整。Host trace 新旧对比唯一实质差异：旧成功轮有 `utility:ptyHost` 注册与退出，新轮无（因 terminal 未打开所致）。`dsh.openSettings` 的 CDP 求值返回 undefined、`ide.bus` 在 15:13:43.729 报无 ready window（窗口 `ready` 记录在 43.892）——判断为**首启窗口注册略晚于首批总线派发的时序抖动**。
- **h二轮窄跑 `AUDIT_ONLY=settings`（15:35:05Z）**：settings 全部通过（`all core settings sections clean`），但窄跑不构成 ok=true（by design）。
- **三轮完整复跑（15:35:46Z）**：**`DONE ok=true errors=[]`**，`run-2026-12-25T15-35-46-736Z`，7 项审计 exit 全 0（adaptive / rightbar / startdoors / settings / browser / docpreview / perf-resize）。
- **结论**：重建后的 staged app 七审计**通过**；首跑失败记为已知启动时序抖动（非本轮代码回归，不代签真机验收）。后续若 CI/夜间复跑再遇，可考虑在 orchestrator 对首轮窗口注册加退避重试（本轮未改代码，留待观察）。


## 161. 长期基线刷新 `ov-final-ap2` + CDP 七审计确认 + connected 采样（2026-12-25，第 129 轮）

- **CDP 七审计**（重建后）：首跑 ok=false（启动时序抖动，记录 §160）→ 完整复跑 **ok=true**，run `run-2026-12-25T15-35-46-736Z`，7 项全 exit 0。
- **connected 采样**（`ELECTRON_RUN_AS_NODE=1 DeepSeek Harness.exe scripts/dsh-opt-connected.mjs --runs 3 --idle-seconds 5 --settle-seconds 8 --drift-seconds 120 --drift-runs 1 --multi-window`）：exit 0、`ok:true`、errors []。medians：windowReadyMs **877** / dshUsableMs **3145** / IDE 7 进程 1.19 GB / Host 4 进程 0.62 GB / IDE idle CPU 1.44% / host idle 0.57%。desktopApp 组（18 进程 / 2.63 GB / CPU 100.95%）仍被用户运行中的 Desktop 污染 → 不作验收基线；whole 组 29 进程 / 4.44 GB 含 desktopApp，同样仅记录。
- **长期基线**：`node scripts/dsh-opt-baseline.mjs --label ov-final-ap2 --record` → `scripts/dsh-opt-baseline.recorded.json` 更新为 **`ov-final-ap2`**，`.build/opt/baseline/ov-final-ap2.json` 落盘。SIZE：tgz **41,919,746 B / 2704 files** / unpacked 143,894,590 B / staged app 142,631,241 B / in-tree lib 35,967,703 B / 24 in-tree packages；QUALITY：**20/20 green**, offlineProbes 135, workbenchProbes 28；TOKEN：defaultNoDocument 36 chars / typical 388 chars / widestLegal 720 chars；BUILD（本次实测）：gulp 72.8 s、stage 8.8 s、build-plugin 25.6 s、dsh:quality 29.8 s（均 exit 0）。
- **比较**：上一基线 `ov-final-an`：tgz 42,000,735 B / 2807 files → 现 41,919,746 B / 2704 files（−80,989 B / −103 files）；质量从 20/20 保持 20/20；CDP 从 ok=true 保持 ok=true。

## 162. desktop profile 与新 tgz 对齐（2026-12-25，第 129 轮）

- **现状核对**：`%USERPROFILE%\.dsh\profiles\desktop\node_modules\dsh-ide` 安装树 **2807** 文件，新 tgz 条目 **2704** —— 多出 **103** 个文件全部是旧包遗留的 stock chatPet PNG 资产（`app/out/vs/workbench/contrib/chat/browser/widget/media/chatPet/**`），即本轮 prune 从生成树移除后旧 tgz 残留的过期文件；缺失 0。
- **对齐方式（避免 pnpm 网络挂起与 junction 陷阱）**：`node .build/reconcile-installed-profile.mjs --apply` —— 仅按 tgz 清单 lstat 后 unlink 安装树内的过期**常规文件**，拒绝在存在缺失文件时执行。结果：删除 103、安装树 **2704 = tgz 条目数**；`probe-installed-plugin-freshness` **OK**（`profile "desktop" v1.0.0-dev.2 matches repo bytes`）。
- **profile 依赖**：`package.json` 的 `dependencies["dsh-ide"]` 已是 `file:D:/DSH-IDE/packages/host/dist/dsh-ide-1.0.0-dev.2.tgz`（`write-profile-dependency` 提示已指向该路径，不重复写）。
- **真机手动验收**仍由用户本人做（不代签）；用户方便时重启 DSH Desktop 让新 profile 插件生效。


## 163. Phase 2 批次 22（2026-12-25 夜→12-26 凌晨，第 130 轮）：prune 5 个零引用 MCP/agentHost 孤儿文件 + 全链重建（`ov-final-aq` 20/20）

- **发现**：非 chat 侧 240 个补丁中，5 个目标文件在生成树中**零引用**（静态引用 + import 路径双重扫描 + 名称级 grep 复核均 0 命中；它们在上游的 importers 全部来自已被 prune 的 chat/mcp/server 模块）：
  - `src/vs/platform/customizationMarketplace/common/mcpGalleryMarketplaceProvider.ts`（patch 185）
  - `src/vs/platform/mcp/common/allowedMcpServersService.ts`（patch 212）
  - `src/vs/platform/mcp/common/modelContextProtocolApps.ts`（patch 218）
  - `src/vs/workbench/contrib/mcp/common/mcpTelemetry.ts`（patch 897）
  - `src/vs/workbench/services/agentHost/common/agentHostSandboxSource.ts`（patch 900）
- **动作**：5 个文件写入 `prune.globs`；**下账 5 个 patch**（patches **443 → 438**，chat 203 未动）；audit 副本 `.build/pruned-orphan-patches/batch22/`。脚本内置安全校验：若任一目标在树中被他文件引用则拒绝。
- **验证（重建前）**：materialize exit 0（patches 438 / deletedStale 5 / failures 0）；verify **ok:true**（compared 7862 / chat 203）；client tsc **exit 0**；`gen-overlay-registry` 重生成（438）；`gen-ledgers` OK；`probe-workbench-boundary` exit 0；`dsh:quality` exit 0（日志 `.build/quality-batch22.log`）。
- **重建链**（gulp 2.22 min → stage → build-host → build-plugin 全 exit 0）：新 tgz **41,919,900 B / 2704 files / sha256 `f5606a9e0b458f948dc93d384eba513161d98ede80821fc5ffdaeac0144193e7`**（batch22 前 41,919,746 B / `4fd8e993…`；同文件数，体积 +154 B 属 minifier 输出漂移）。
- **整树门禁 `ov-final-aq` 20/20 全绿**（failed: none；`.build/opt/gates/ov-final-aq/`）：typecheck-client 32.9 s、dsh-quality 127.1 s、boundary-scan 5.1 s、upstream-sync-selfcheck 35.5 s、gen-ledgers-check、materialize-check、overlay-tooling、coexistence-probes 等全部 exit 0。
- **账**：本轮（第 129–130 轮合计）patches **531 → 438**（−93）；chat 257 → 203（−54）；非 chat 274 → **235**（−39）；transforms 5 → 10 条 / 78 targets；prune globs 1847 → 2101；tgz 42,000,735 → **41,919,900 B**（−80,835 B）；2704 files（−103）。
- **续工**：非 chat 235 仍远高于 ≤40 预算——剩余多为真实产品缝（stock-AI 剥离的 23 个纯删 + 193 个语义改动 + 24 个产品灌注 add-only），逐个转 transform 边际收益低、风险高。**chat 203 与 ≤40 出口的差距如实留账，列入待用户拍板**（见记录 §152.1）。


## 164. desktop profile 同步到 batch22 新构建（2026-12-26 凌晨，第 130 轮）

- **发现**：freshness 探针只校验 `dist/**` 与 `catalog/client.js`（`runtimeFiles`），**不覆盖 `app/`**；本轮重建后 `app/out/vs/workbench/workbench.desktop.main.js` 与已安装副本字节不同（15,037,376 vs 15,085,180），另有 langpack 元数据等共 **33** 个文件不同（文件清单一致 2704/2704，无过期、无缺失）。
- **做法**：`.build/sync-installed-profile.mjs` —— `tar -xf` 新 tgz 到临时目录，逐文件字节比较，只覆盖安装树内字节不同的**常规文件**（不改权限/链接，缺失则拒绝）。`--apply` 复制 33 个文件；复检 **changed:0 / missing:0 / stale:0**；`probe-installed-plugin-freshness` 仍 OK。
- **说明**：profile 的 `dependencies["dsh-ide"]` 已指向 `file:D:/DSH-IDE/packages/host/dist/dsh-ide-1.0.0-dev.2.tgz`（同路径新内容），无需改 package.json。真机验收仍由用户本人做；用户方便时重启 DSH Desktop 使新构建生效。


## 165. batch22 重建后 CDP 七审计首跑 ok=true + 基线刷新 `ov-final-aq`（2026-12-26 00:16–00:19 本地）

- **CDP 七审计**（对 batch22 新构建，run `run-2026-12-25T16-16-02-848Z`）：**首跑即 `DONE ok=true errors=[]`**，adaptive / rightbar / startdoors / settings / browser / docpreview / perf-resize 全 exit 0；`windowReadyMs 132`、`dshUsableMs 3002`（前一次 ov-final-ap2 的同一口径：877 / 3145）。说明第 129 轮首跑失败确为一次性启动抖动（§160）。
- **长期基线**：`node scripts/dsh-opt-baseline.mjs --label ov-final-aq --record` → `scripts/dsh-opt-baseline.recorded.json` 更新为 **`ov-final-aq`**（tgz **41,919,900 B / 2704 files**、sha `f5606a9e0b458f…`；quality 20/20；cdp ok=true；connected 沿用最近采样）。`.build/opt/baseline/ov-final-aq.json` 落盘。
- **profile**：已与新 tgz 字节一致（§164）。
- **本轮收尾状态**：patches **438**（chat 203 / 非 chat 235）、transforms 10 条 / 78 targets、prune 2101 行、forks 8、new-files 550；整树门禁 **`ov-final-aq` 20/20**；CDP ok=true；`dsh:quality` exit 0；client tsc exit 0；`gen-ledgers --check` 与 `gen-overlay-registry --check` 均 OK。


## 166. Phase 2 第四类「恢复上游原样」可行性测量（2026-12-26，第 131 轮，结论：不收敛，保留 patch）

- **动机**：chat 203 个补丁中 186 个是 `.ts`；逐一比对「把文件恢复成上游字节」后本地相对 import 是否仍有落点，得到 **105 个** 无缺失依赖的候选（其余 81 个引用已被 prune 的模块，不能恢复）。
- **试验（batch23，可回滚）**：备份 overlay → 从 manifest 摘掉这 105 个 patch（patches 438→333，chat 203→98）→ materialize（333 patch / failures 0）→ verify ok（compared 7862）→ `tsc --noEmit`：**100 条错误 / 36 文件**（TS2339×53、TS2305×16、TS2554×8、TS2353×6、TS2724×4…）。
- **两轮固定点迭代仍不收敛**：① 保留 77 个「自身无错且无非还原错误 importer」的候选、恢复 28 个 → tsc 降到 **14 条 / 10 文件**；② 把 14 条错误文件所 import 的 27 个已还原依赖重新装回补丁 → 又升到 **18 条**（出现新的导出缺失：`chatPlanReviewData` 的导出、`chatModes` 的 `getChatModeSourceLabel`、`hookTypes` 的 `isLocalFormatHookEventName` 等）。
- **结论**：chat 目录的补丁不是「各自独立的本地适配」，而是围绕 **stock-AI 剥离后的公共类型/契约层** 互相咬合的一整套；「恢复上游」会来回拉扯（A 还原→B 报错→B 还原→C 报错），**不是可以逐文件摘除的**。这从另一面印证 §152.1 的判断：chat 清零/大幅还原只能作为一次专门的 stock-AI 剥离专项来做。
- **已回滚**：`node .build/batch23-revert-chat.mjs --restore` → `git status` 干净，manifest/prune/patch 文件与试验前一致（patches 438 / chat 203）。


## 167. Phase 2 批次 24（2026-12-26 凌晨，第 131 轮）：prune 1 个孤儿 agentHost 服务文件 + 重建（`ov-final-ar` 20/20）

- **发现**：非 chat 侧再查孤儿——`src/vs/workbench/services/agentHost/common/agentHostFileSystemService.ts` 在全树（src/build/extensions/test + new-files）**无任何路径 import**（仅 `platform/chatContracts/common/agentHostFileSystemService.ts` 同名 new-file 是产品自有模块，二者互不引用）；该文件带 patch **810**。
- **安全校验教训**：首版脚本按 basename 文本出现判定，误命中 chatContracts 里同名文件的自身导出名（`createDecorator(... 'agentHostFileSystemService')`）→ 拒绝执行。改为按「模块路径 import」判定（`vs/workbench/services/agentHost/common/agentHostFileSystemService` 的 `.js`/引号形式）后通过——同名但不同模块的契约文件不算引用。
- **动作**：该文件写入 `prune.globs`；**下账 patch 810**（patches **438 → 437**，chat 203 未动）；audit `.build/pruned-orphan-patches/batch24/`。
- **验证（重建前）**：materialize exit 0（437 / deletedStale 1）；verify **ok:true**（compared 7861 / chat 203）；client tsc **exit 0**；`gen-overlay-registry` 重生成（437）；`gen-ledgers` 重生成后 `--check` OK；`dsh:quality` **exit 0**（`.build/quality-batch24.log`）。
- **重建链**（gulp 1.95 min → stage → build-host → build-plugin 全 exit 0）：新 tgz **41,919,983 B / 2704 files / sha256 `095b2ba03168c345…`**（前 41,919,900 B / `f5606a9e…`；同文件数，+83 B minifier 漂移）。
- **整树门禁 `ov-final-ar` 20/20 全绿**（failed: none；`.build/opt/gates/ov-final-ar/`）：typecheck-client 35.2 s、dsh-quality 127.3 s、boundary-scan 5.3 s、upstream-sync-selfcheck 35.9 s、gen-ledgers-check、materialize-check、overlay-tooling、coexistence-probes 等全部 exit 0。
- **账**：patches **531 → 437**（−94）；chat 257 → 203；非 chat 274 → **234**；transforms 10 条 / 78 targets；prune 2102 行。


## 168. batch24 后 CDP 七审计 ok=true + 长期基线刷新 `ov-final-ar`（2026-12-26 00:58 本地）

- **CDP 七审计**（对 batch24 新构建）：**首跑 `DONE ok=true errors=[]`**（wrapper exit 0，IDE/host 均 closed=true）。
- **profile**：`sync-installed-profile` 复制 15 个变动文件后 `changed:0 / missing:0 / stale:0`（2704/2704）；`probe-installed-plugin-freshness` OK。
- **长期基线**：`node scripts/dsh-opt-baseline.mjs --label ov-final-ar --record` → `scripts/dsh-opt-baseline.recorded.json` 更新为 **`ov-final-ar`**（recordedAt `2026-12-25T16:58:43.157Z`）；`.build/opt/baseline/ov-final-ar.json` 落盘。质量组 20/20、CDP ok=true。tgz **41,919,983 B / 2704 files**。
- **本轮（第 131 轮）小结**：batch23「恢复上游原样」试验（105 候选 → 100 条 tsc 错误 → 固定点不收敛 → 回滚，§166）；batch24 prune 1 个真孤儿 `agentHostFileSystemService.ts`（patch 810 下账，438→437）+ 重建 + `ov-final-ar` 20/20 + CDP ok；文档数字同步（AGENTS / docs README / plan 35 → 437）。


## 169. Phase 5 · patch budget 门禁真正启用（棘轮预算）+ 03-补丁台账基线更新（2026-12-26，第 131 轮）

- **缺口（提示词 Phase 5 未完成项）**：`scripts/dsh-upstream-verify.mjs --budget` 早已实现（`manifest.budget` 默认 40 / 0 超限即 exit 1），但① **20 道整树门禁里没有任何一道调用它**（只有 `upstream-sync-selfcheck` 与 `materialize-check`），② manifest 根本没有 `budget` 字段，③ 直接启用 40/0 会让门禁永远红（当前 437/203）。
- **做法（棘轮预算，只降不升）**：`manifest.budget = { mode: 'ratchet', maxPatchedFiles: 437, maxChatPatches: 203, exitTarget: { maxPatchedFiles: 40, maxChatPatches: 0 }, note: '…Current count is the ceiling; any increase fails the upstream-patch-budget gate. Lower the ceiling in the same commit whenever a batch reduces it.' }`。语义：当前数量即上限，**任何增加都让门禁红**；每批减账时在同一提交里下调上限。出口目标 40/0 保留为 `exitTarget` 供展示与追踪，不伪装达标。
- **接入**：`scripts/dsh-opt-gates.mjs` 新增第 21 道 `['upstream-patch-budget', 'node', ['scripts/dsh-upstream-verify.mjs', '--budget'], 'upstream-patch-budget.log']`（在 `materialize-check` 之前）。`verify --budget` 实测 **exit 0**（ok:true，437/203 在棘轮上限内）。
- **生成器/诊断语义同步**：`gen-overlay-registry.mjs` 预算表改为「棘轮上限 + 出口目标」双列（`棘轮 OK / 出口未达`）；`dsh-upstream-doctor.mjs` 输出新增 `exitTarget`、`withinBudget`（棘轮）与 `atExitTarget`（出口，当前 false）。
- **03-补丁台账基线更新**（提示词 Phase 5）：`docs/方案/03-补丁台账.md` 基线表从重写期冻结的 1.148.0 / distro `9dc951d8…` / pnpm 12.16.0 → 现 **1.151.1** / distro `12a6f19e3171a5cc47967c67f3dd07ab0c70523b` / pnpm 12.26.0 / Electron 44.11.5 / Node 24.22.1；并在「基线冻结」下加 2026-12-26 更新注（真源 `dsh/upstream.lock.json` + `dsh/workbench-overlays/**`，逐项登记见 `docs/上游Overlay登记.md`）。（该文件为 CRLF，首版锚点含 LF 不匹配，改为逐行替换。）
- **验证**：`gen-overlay-registry` 重生成后 `--check` OK；`gen-ledgers` 重生成后 `--check` OK；`dsh-upstream-verify --budget` exit 0；**整树门禁 `ov-final-as` 21/21 全绿**（`.build/opt/gates/ov-final-as/`；新道 `upstream-patch-budget` exit 0，47.3 s；其余 20 道同前）。
- **说明**：本轮未改生成树与 tgz（仅 manifest 的 budget 字段 + 两个脚本 + 文档 + 台账），故不触发重建；tgz 保持 41,919,983 B / 2704 files / sha `095b2ba0…`（`ov-final-ar`），长期基线 `scripts/dsh-opt-baseline.recorded.json` 仍为 `ov-final-ar`。


## 170. Phase 2 批次 25（2026-12-26 凌晨，第 132 轮）：2 个机械补丁并入 transforms（patches 437 → 435）

- **补丁 837**（`userDataSyncWorkbenchService.ts`）是一条单行 `InstantiationType.Eager → Lazy` 改写，与既有 `lazy-singleton-registration` transform 同构（该 transform 原吸收 6 个 Delayed→Lazy 补丁）。把这条 Eager→Lazy 规则并入 `lazy-singleton-registration.mjs`（transform 内新增该文件中 `from/to` 条目，注释改「Absorbs 7 patches」），transform targets +1。
- **补丁 834**（`themeConfiguration.ts`）在 `colorThemeSettingSchema` 的 `errorMessage` 之后、闭合 `};` 之前插入两行说明注释（「keep registered for dshThemeSync writes；Do NOT set included:false」）。因该文件行尾为 CRLF，之前直接 diff 显得 393 处差异，规范换行后是确定的 2 行插入。新建 transform `theme-setting-keep-registered.mjs`（1 target，锚点 `errorMessage … \n};\nconst preferredDarkThemeSettingSchema`）。
- **先验证后落盘**：两条规则先以脚本复现当前生成树字节（`834 anchor found in upstream: true | transform yields current: true`、`837` 同）再改 manifest。
- **同提交下调棘轮预算**：manifest.budget.maxPatchedFiles 437 → **435**（maxChatPatches 保持 203）；`dsh-upstream-verify --budget` exit 0。
- **验证（重建前）**：materialize exit 0（patches **435** / transforms **80 targets** / failures 0）；verify **ok:true**（compared 7861 / chat 203）；client tsc **exit 0**；`dsh:quality` **exit 0**（`.build/quality-batch25.log`）。
- **重建**（gulp 3.82 min → stage → build-host → build-plugin 全 exit 0）：新 tgz **41,919,914 B / 2704 files / sha256 `340bb3cd2934ed98…`**（前 41,919,983 B / `095b2ba0…`；同文件数，−69 B 属 minifier 输出漂移）。
- **整树门禁 `ov-final-at` 21/21 全绿**（failed: none；`.build/opt/gates/ov-final-at/`）：含新道 `upstream-patch-budget` exit 0（47.0 s）、typecheck-client 33.5 s、dsh-quality 126.8 s、upstream-sync-selfcheck 35.2 s 等。
- **账**：patches **531 → 435**（−96）；chat 257 → 203；非 chat 274 → **232**；transforms 10 → **11 条 / 80 targets**；prune globs 2102。


## 171. 第 133 轮：入口提示词 / plan 35 状态行对齐 round-132 事实（文档收口）

- **入口提示词页首**（`docs/方案/开工提示词-上游常青与Overlay架构重构.md`）原停留在 12-24 第 128 轮：`patches 531 / transforms 46 / tgz 42,000,735 B / ov-final-an 20/20 / 下次 label ov-final-ao`。更新为当前：标题「第 132 轮核对 git」；状态行 `patches 435 / chat 203 / forks 8 / new-files 550 / transforms 11 条 80 targets`、verify compared 7861、tgz **41,919,914 B / 2704 files / sha `340bb3cd…`**、最近整树门禁 **`ov-final-at` 21/21**（含第 21 道 `upstream-patch-budget` 棘轮）、CDP run `run-2026-12-25T17-51-11-981Z` ok=true、长期基线 `ov-final-at`、desktop profile 已同步 freshness OK、进度真源至记录 §170；**下次门禁 label 用 `ov-final-au`**。
- **入口提示词正文**同步 6 处：§0 必读第 3 条由 §144–§146 → **§147–§170**；`patches/` 目标行「当前 435 / chat 203，未达；棘轮门禁上限即当前值，只降不升」；Phase 2 标题行 `patches 435 / transforms 11 条 80 targets，chatPatches 203`；§0 现有工具 `manifest.json` 435 条（chat 203）/ transforms 11 条；Phase 2 第 4 步「435 条，其中非 chat 232 个」；§3 门禁命令说明「最新 label `ov-final-at` 21/21，下一个用 `ov-final-au`」。
- **plan 35 状态行**：区间 → 第 129–132 轮 / §147–§170；`prune.globs` 2096 → 2102；门禁句「batch24 后」→「batch25 后」。
- **验证**：`gen-ledgers --check` OK（10 类）、`gen-overlay-registry --check` OK（435 / 203 / 11 / 550）；grep 确认入口提示词无残留旧数字 `531 / 257 / transforms 46 / ov-final-an`（历史叙述里的 531→435 除外）。
- **未改代码/未改生成树**：本轮纯文档；tgz 与门禁结果沿用第 132 轮 `ov-final-at`（21/21）、CDP ok、基线 `ov-final-at`。
- **续工**：非 chat 232 个补丁已进入「单行/机械可提取」尾段（剩余 12 个单行补丁多为 IPC 白名单、MCP peel、空值守卫等产品语义）；Phase 2 出口（≤40 / chat 0）与 tgz 预算差异仍需独立专项 / 用户拍板。


## 172. 第 134 轮：Phase 3.5 Rust 实测复核结果回写方案真源（35 §10.3 / 31 §6.3）

**问题**：实测结论（记录 36 §156，2026-12-25）只留在记录里，方案真源两张表仍是 2026-12-22 的旧值（R-C1 warm 17.4–17.9 ms / cold 24–25 ms、R-C2 ~123 ms、R-C4 7.3–8.2 s、R-C5 1.119 µs），与本次实测（17.12 / 16.36 ms、130.48 ms、5122.5 ms、1.114 µs）不一致，且未写「A 级 = 0、不立项」的终局结论。

**回写**（方案 35 §10.3）：
- 标题改为「…（与 31 §6 对齐；2026-12-25 实测复核见下）」；旧表头标注「**2026-12-22 历史快照；最新见下表**」。
- 追加**「2026-12-25 实测复核与最终升降表」**（7 行 R-C1–R-C7，含阈值判定与最终升降）：R-C1 17.12/16.36 ms 维持 B-中；R-C2 130.48 ms 维持 B-中；R-C3 12.55 MB/无剖面 维持 B-低；R-C4 5122.5 ms 维持 B-低；R-C5 **1.114 µs → 降 C**；R-C6/R-C7 未测保持观察。结论行：**A 级 = 0**；Phase 3.5 无非达标项 → 不立项 Rust 施工，不建 NAPI/sidecar，不动 `packages/host/native`，tgz 无增量。
- 备注：`upstream-sync-selfcheck` 在整树门禁 ~35 s（早期 546 s 慢样本不改变 R-C7 观察结论）。
- §10.4 Phase 3.5 条目追加「**（2026-12-25 已完成：逐项实测，A 级 = 0，无立项；升降表见 §10.3 上表与记录 36 §156。）**」。

**回写**（方案 31 §6.3 A 级）：在「升格条件」后追加 2026-12-25 Phase 3.5 复核段（各项数值 + A 级仍 0 + 结论：不建 NAPI/sidecar、不动 native、Rust 不阻塞换轨收口）。

**验证**：`gen-ledgers --check` OK（10 类）、`gen-overlay-registry --check` OK（435 / 203 / 11 / 550）；plan 35 现在旧表（历史快照）+ 新表（最终升降）并存不矛盾；本轮**纯文档**，未动生成树/tgz/门禁结果（沿用 `ov-final-at` 21/21、CDP ok、基线 `ov-final-at`）。


## 173. 第 135 轮：transform 锚点漂移「必须命中」硬化（materialize / verify 严格化 + 探针 + 反向验证，`ov-final-au` 21/21）

- **问题（真实脆弱点）**：Phase 2 的 11 条 transforms（80 targets）是「上游 → 照抄锚点替换」；若上游升级导致某个锚点失配，`apply()` 返回原文 ⇒ **静默 no-op**，生成树悄悄缺了那条改写（例如 Lazy 未生效、注释未插入），`verify --check` 也看不出来（它只对比 materialize 输出自身）。
- **改动（3 文件，纯工具/探针，无产品代码/无补丁变更）**：
  1. `scripts/dsh-upstream-materialize.mjs`：新增 `stats.transformNoop = []`，每个 target 若 `apply()` 后文本不变则记 `{id,target}`；收尾时若 noop 非空 → push `patchFailures[{id:'transform-noop',...}]` ⇒ `materialize` exit 1（可用 `DSH_ALLOW_TRANSFORM_NOOP=1` 显式放宽用于实验）。`stats.transforms` 仍计「实际改写数」（本机 80/80）。
  2. `scripts/dsh-upstream-verify.mjs`：materialize 后若 `stats.transformNoop.length` 非空 → `errors.push('transform noop (anchor drifted): …')` ⇒ verify 亦红。
  3. `scripts/probe-overlay-tooling.test.mjs`：新增「transform targets must all hit」段——对 lock 缓存的每个 transform target 跑 `apply()`，要求输出 ≠ 输入（无缓存时跳过），断言无 noop。
- **反向验证（真实故障注入）**：把 `theme-setting-keep-registered.mjs` 的 `colorThemeError` 改成 `colorThemeErrorXX`（锚点漂移）→ `materialize` **exit 1**，输出 `transformNoop:[{id:'theme-setting-keep-registered', target:'...themeConfiguration.ts'}]`，`transforms: 79`；还原后 `materialize` exit 0、`transformNoop: []`、`transforms: 80`、`verify ok:true`（compared 7861）。
- **验证**：`probe-overlay-tooling` exit 0；`dsh:quality` exit 0（`.build/quality-batch26.log`）；**整树门禁 `ov-final-au` 21/21 全绿**（含 `upstream-patch-budget` 46.7 s 与 `upstream-sync-selfcheck` 35.4 s）。
- **账**：patches 435 / chat 203 / transforms 11 条 80 targets / prune 2102 不变；tgz 与基线沿用 `ov-final-at`（本轮未改生成树）。


## 174. Phase 2 批次 26（2026-12-26 凌晨，第 136 轮）：2 个「别名+品牌」混合补丁并入既有 transforms（patches 435 → 433）

- **发现**：对 435 个补丁重新分类（alias-only / workbench-prefix-only / comments-only / string-literal-only）。`alias-only` 与 `workbench-prefix-only` 均已归零；**115 个含 `chatContracts` 改动的补丁中**，有 2 个可以「先别名 transform、再品牌 transform」完全复现生成树：
  - **patch 258** `src/vs/workbench/browser/actions/developerActions.ts`：`/agentHost/ → /chatContracts/` + 7 处 `VS Code → DSH-IDE`（整文件品牌）。验证：`chatcontracts.apply` 后再 `product-brand-string.apply` 与上游 → **=== 当前生成树字节**。做法：加入 `chatcontracts-agenthost-path`（执行序 0）与 `product-brand-string`（执行序 3）两 transform 的 targets（顺序天然满足别名先于品牌）。
  - **patch 260** `src/vs/workbench/browser/actions/policyDiagnosticsMarkdown.ts`：别名 + **仅 1 行**品牌（`return '# VS Code Policy Diagnostics\n\n' +` → DSH-IDE）；同文件另 2 处 `localize(... "VS Code policies ...")` 须保留上游文案 → 不能整文件 replaceAll。做法：加入 `chatcontracts-agenthost-path`，并在 `product-brand-lines.mjs` 加固定行规则（该文件原不在其 targets）。
- **动作**：`product-brand-lines.mjs` 增 1 条 pinned 规则；manifest 两 transform targets 各 +1（`chatcontracts` 14→16、`product-brand-string` 6→7、`product-brand-lines` 2→3）；**下账 patch 258 / 260**（patches **435 → 433**，chat 203 未动）；棘轮上限同步下调至 **433**；audit `.build/folded-transform-patches/batch26/`。
- **验证（重建前）**：materialize exit 0（patches **433** / transforms **84 targets** / `transformNoop: []` / failures 0）；verify **ok:true**（compared 7861）；`verify --budget` exit 0；client tsc **exit 0**；`dsh:quality` exit 0（`.build/quality-batch26b.log`）；`probe-overlay-tooling` exit 0（含 must-hit 断言，84/84 命中）。
- **重建**（gulp 1.3 min → stage → build-host → build-plugin 全 exit 0）：新 tgz **41,920,027 B / 2704 files / sha256 `4fd40bc8a15ea739…`**（前 41,919,914 B / `340bb3cd…`）。
- **整树门禁 `ov-final-av` 21/21 全绿**（failed: none；`.build/opt/gates/ov-final-av/`）：含 `upstream-patch-budget` 47.0 s、`upstream-sync-selfcheck` 35.3 s 等。
- **账**：patches **531 → 433**（−98）；chat 203；非 chat 274 → **230**；transforms 11 条 / **84 targets**；prune 2102。

## 175. 第 136 轮文档同步收口（433 / 84 targets / tgz 41,920,027 / 基线 ov-final-av）与全局替换纠错

**做了什么**：batch26 折入 2 补丁（435→433）后的文档数字同步：`AGENTS.md`、`docs/README.md`、`docs/方案/README.md`、`docs/方案/35-上游常青与Overlay架构重构方案.md`、`docs/方案/开工提示词-上游常青与Overlay架构重构.md`，并把长期基线 `scripts/dsh-opt-baseline.recorded.json` 更新为 `ov-final-av`（recordedAt `2026-12-25T18:38:35.066Z`）。

**纠错（全局 replaceAll 误伤历史叙述）**：
- AGENTS Round-131 句 `ceiling 433/203` → 恢复历史真值 **437/203**（第 131 轮末 patches 437；438→437）。
- AGENTS Round-132 句恢复为 **435** / `ov-final-at` / tgz 41,919,914 B / sha `340bb3cd…`；追加 Round-133–136 段（433 / 84 targets / rebuild / `ov-final-av` 21/21 / CDP ok / baseline `ov-final-av` / tgz 41,920,027 B / sha `4fd40bc8…`）；进度行改为「Round-129–136 Phase 2 batches 13–26」。
- `docs/README.md` L58 与 `docs/方案/README.md` L25：第 132 轮恢复 435，追加「第 136 轮 433 / 84 targets，ov-final-av 21/21」。
- plan 35 L173 状态块：轮次范围改「第 129–136 轮（记录 36 §147–§174）」、非 chat 改 230、transforms 80→84 的分段写清（batch13–25=80，batch26=+4）；门禁链改为 `ov-final-at`（batch25）→ `ov-final-av`（batch26，tgz 41,920,027 / sha 4fd40bc8 / baseline ov-final-av）。
- 开工提示词：标题与状态行轮次改第 136 轮；CDP run id 改 `run-2026-12-25T18-35-38-315Z`（batch26 构建）；长期基线改 `ov-final-av` / recordedAt `2026-12-25T18:38:35Z`；记录指针改 §174（§147–§170=129–132，§171–§174=133–136）；L30「当前 435 / chat 203」→ 433；门禁 label「最新 ov-final-av 21/21，下一个 ov-final-aw」。

**验证**：`gen-ledgers --check` OK（10 类账本）；`gen-overlay-registry --check` OK（patches 433, chat 203, transforms 11, new-files 550）；残留 `435` 仅存于历史句（Round-132 / 第 132 轮），plan 35 与本提示词已无 435。本轮**纯文档**，未动生成树/tgz/门禁结果（沿用 `ov-final-av` 21/21、CDP ok、基线 `ov-final-av`）。

## 176. Phase 2 批次 27（2026-12-26 凌晨，第 137 轮）：12 个「整行删除」补丁并入新 transform `stock-peel-deletions`（patches 433 → 421，chat 203 → 197）

- **发现**：对 433 个补丁按「增删行形状」重新分类（pureDelete 46 / pureAdd 23 / oneLineReplace 17 / multiReplace 51 / other 296）。**pureDelete 46 个里有 12 个可以逐字节复现**：把补丁删除的行（整行、逐字匹配）从上游文件里删掉，其余文本不动，生成结果与当前 `packages/workbench` 完全一致；且每条被删行在其上游文件中**只出现一次**，与 fork / prune / 其它 transform target 均无冲突。另 2 个（184、427）因删除行重复出现而**未纳入**（保守）。
- **做法**：新增 transform **`stock-peel-deletions`**（`dsh/workbench-overlays/transforms/stock-peel-deletions.mjs`），以「整行集合过滤」实现：`text.split('\n').filter(line => !drop.has(line)).join('\n')`。属 Phase 2 既有的「固定锚点剥离」家族（同 `stock-ai-entry-peel` / `stock-chat-peel-registrations` 的语义），只是这批以固定行删除表达。12 个 target（**非 chat 6 / chat 6**）：
  - **非 chat 6**：113 `build/ripple/vscode.jsonc`（Dev Tunnels web 打包输入 3 行）、249 `extHost.common.services.ts`（4 行）、255 `extHost.node.services.ts`（6 行）（MCP + browser tunnel proxy 的 eager 注册与 import）、785 `terminal.contribution.ts`（TerminalNativeContribution + InstallShellScriptWithCopilot 注册 9 行）、787 `terminalContribExports.ts`（terminal chat/chatAgentTools 再导出 21 行）、789 `terminalProfileConfigurationTelemetry.ts`（chat profile 遥测 4 行）
  - **chat 6**：342 `chatPetAchievements.ts`（2）、428 `chatPlanReview.css`（1）、456 `chatInputNotificationService.ts`（3）、539 `modelSelection.ts`（1）、545 `pluginInstallService.ts`（2）、575 `terminalToolIds.ts`（1）——均为 stock-chat 残留字段 / CSS 行
  - 合计删除 57 行；每条在上游唯一。
- **动作**：新增 transform + manifest targets 12 个（transforms 11 条 → **12 条**，targets 84 → **96**）；**下账 12 个 patch 文件**（归档 `.build/folded-transform-patches/batch27/`）；棘轮上限同步降到 **421/197**。
- **验证（重建前）**：materialize exit 0（patches **421** / transforms **96** / `transformNoop: []` / failures 0）；verify **ok:true**（patchedFiles 421、chatPatches 197、compared 7861）；`verify --budget` exit 0；client tsc **exit 0**；`probe-overlay-tooling` exit 0（含「transform targets must all hit」段）；`dsh:quality` exit 0（`.build/quality-batch27.log`）；`gen-ledgers --check` OK；`gen-overlay-registry --check` OK（421 / 197 / 12 / 550）。
- **重建**（gulp → stage → build-host → build-plugin 全 exit 0）：新 tgz **41,919,881 B / 2704 files / sha256 `df2c6fa36679bc7e36c2b76a295cfeb5582569449676a4db595f14bec5db5b4e`**（batch26 为 41,920,027 B / `4fd40bc8…`）。
- **整树门禁 `ov-final-aw` 21/21 全绿**（failed: none；`.build/opt/gates/ov-final-aw/`）：含 `upstream-patch-budget` 46.6 s、`upstream-sync-selfcheck` 35.4 s 等。
- **profile**：`sync-installed-profile --apply` 复制 15 个变动常规文件，复查 changed 0 / 2704 文件，`probe-installed-plugin-freshness` OK。
- **账**：patches **531 → 421**（−110）；chat **257 → 197**；非 chat 274 → **224**；transforms 12 条 / 96 targets；prune 2102 不变。

## 177. Phase 2 批次 28（2026-12-26 凌晨，第 138 轮）：8 个「品牌 / 措辞 / 路径深度」补丁并入 5 条既有 transform（patches 421 → 413，chat 197 → 196）

- **发现**：batch27 的整行删除家族把 pureDelete 可吸收项清空后，重新扫描 small-residual 候选（对上游应用全部 transform 后与生成树的差），找到 8 个单点补丁，每一个都在上游文本上做纯文本改写即可逐字节复现生成树（逐一 `=== cur` 验证）：
  - **800** `src/vs/workbench/contrib/welcomeWalkthrough/browser/editor/vs_code_editor_walkthrough.ts`：整文件品牌替换 **Visual Studio Code**（2）+ **VS Code**（5）→ DSH-IDE ⇒ 并入 `product-brand-string`（规则扩展为「先长短语后短短语」，既有 7 target 回归全 true）。
  - **743** `src/vs/workbench/contrib/extensions/common/searchExtensionsTool.ts`：固定行 `browsing Visual Studio Code Extensions Marketplace` → `browsing the DSH-IDE Extensions Marketplace`（同文件 `userDescription` 保留上游 `VS Code extensions` 措辞 ⇒ 必须固定行）⇒ 并入 `product-brand-lines`。
  - **424** `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/fusionPhasePillActionViewItem.ts`：`/agentHost/ → /chatContracts/`（1 处）+ 固定行 `"Copilot Fusion phase: {0}"` → `"HydraFusion phase: {0}"` ⇒ 同时加入 `chatcontracts-agenthost-path` 与 `product-brand-lines`（执行序：别名 index 0 → brand-lines index 9，天然满足）。
  - **770** `src/vs/workbench/contrib/preferences/browser/settingsEditorSettingIndicators.ts`：3 条 Agents window 文案 → this window / the current window ⇒ 并入 `product-brand-lines`（另 3 处 `Agents window` 注释级提及不动）。
  - **158** `src/tsconfig.base.json`：`../.build/typings/electron.d.ts`（2 处）→ `../../../.build/typings/electron.d.ts` ⇒ 并入 `build-repo-root-depth` 的 LITERALS 表（仓库根相对路径深度家族）。
  - **738** `src/vs/workbench/contrib/extensions/browser/extensionsViews.ts`（2 处 `&& !/@agentPlugins/i.test(query)` 删除）、**740** `.../common/extensionQuery.ts`（`'agentPlugins', ` 删除）、**751** `.../issue/browser/issueFormService.ts`（` || issueSource === IssueSource.AgentsWindow` 删除）⇒ 并入 `stock-ai-entry-peel`（stock Chat/AI 入口剥离家族，共 +3 条固定替换规则）。
- **动作**：修改 4 个 transform 源文件（`product-brand-string.mjs` 增加长短语替换；`product-brand-lines.mjs` +3 文件 5 条规则；`build-repo-root-depth.mjs` LITERALS +1 文件；`stock-ai-entry-peel.mjs` +3 文件 4 条规则）；manifest：`product-brand-string` targets 7→8、`product-brand-lines` 3→6、`chatcontracts-agenthost-path` 16→17、`build-repo-root-depth` 25→26、`stock-ai-entry-peel` 5→8（**新增 9 个 target 归属**，其中 424 挂两条 transform）；**下账 8 个 patch 文件**（归档 `.build/folded-transform-patches/batch28/`）；棘轮上限降到 **413/196**；transforms 12 条 / targets 96 → **105**。
- **验证（重建前）**：materialize exit 0（patches **413** / transforms **105** / `transformNoop: []` / failures 0）；verify **ok:true**（patchedFiles 413、chatPatches 196、compared 7861）；`verify --budget` exit 0；client tsc **exit 0**；`probe-overlay-tooling` exit 0；`dsh:quality` exit 0（`.build/quality-batch28.log`）；`gen-ledgers --check` OK；`gen-overlay-registry --check` OK（413 / 196 / 12 / 550）。
- **重建**（gulp → stage → build-host → build-plugin 全 exit 0）：新 tgz **41,919,958 B / 2704 files / sha256 `97671b68b7677670497a20507dd55691b9ca0152a658ca2758ba2cbb8b79aa94`**（batch27 为 41,919,881 B / `df2c6fa3…`）。
- **整树门禁 `ov-final-ax` 21/21 全绿**（failed: none；`.build/opt/gates/ov-final-ax/`）：含 `upstream-patch-budget` 45.1 s、`upstream-sync-selfcheck` 33.8 s 等。
- **profile**：`sync-installed-profile --apply` 复制 15 个变动常规文件，复查 changed 0 / 2704 文件，`probe-installed-plugin-freshness` OK。
- **账**：patches 421 → **413**（chat 197 → **196**，非 chat 224 → **217**）；transforms 12 条 / **105 targets**；prune 2102 不变。

## 178. Phase 2 批次 29（2026-12-26 凌晨，第 139 轮）：两对「同目标重复补丁」合并 + verify/probe 增「一目标一条记录」不变量（patches 413 → 411，唯一目标 411）

- **发现（账本真问题）**：`manifest.patches` 413 条记录只覆盖 **411 个唯一目标**——`build/gulpfile.vscode.ts` 同时挂了 **033（大改，17 hunks）与 905（node-pty prebuilds，1 hunk）**；`src/vs/platform/windows/electron-main/windowImpl.ts` 同时挂了 **239（AO-17 P0 background，4 hunks）与 904（AO-17 P1 renderer crash auto-rebuild，1 hunk）**。manifest 顺序里 033 在前、905 在后（先应用 033 再 905），239 在前、904 在后。同目标两条记录会让棘轮（按 `patches.length` 计）虚高，并且 `patchedFiles` 报的是记录数而非唯一文件数。
- **做法（batch29）**：在临时 git 仓里按同一上游基座顺序 `git apply` 两条补丁后 `git diff` 生成合并补丁；验证合并后文件与 `packages/workbench` 逐字节相同（033+905 → 20740 B，239+904 → 4506 B，均 `=== generated tree` true）。
  - **保留 033**（并 905），**保留 904**（并 239）。**为什么保留 904 而不是 239**：`packages/host/scripts/probe-dsh-renderer-recovery.test.mjs` 第 15–16 行固定断言「manifest 有 patch 904 for windowImpl」且 `904.patch` 存在（还有 17–22 行的 windowImpl 内容断言）。第一次按「保留 239」合并后 `dsh:quality` exit 1，日志 `.build/quality-batch29.log` 显示 `probe-dsh-renderer-recovery.test.mjs failed with exit 1`（`AssertionError: manifest has patch 904 for windowImpl`）；已 `git checkout` 回滚并按保留 904 重做（`.build/batch29-merge-duplicates-v2.mjs`），quality exit 0。
  - 合并后两条补丁的 `reason` 拼接保留双方说明；被并掉的 `905.patch` / `239.patch` 归档到 `.build/folded-duplicate-patches/batch29/` 并从 `patches/` 删除（manifest 条目同时移除）。
- **硬化（防再犯）**：`scripts/dsh-upstream-verify.mjs` 在预算段前新增不变量：同一 target 出现 >1 条记录即 `errors.push('duplicate patch target (N records): <t>')`（不依赖 `--budget`）；`scripts/probe-overlay-tooling.test.mjs` 增断言 `manifest patches must have unique targets (no duplicate patch records)`。**反向验证**：临时往 manifest 追加一条 033 的复制记录（id 999）→ verify 报 `duplicate patch target (2 records): build/gulpfile.vscode.ts`（同时 `missing patch file for 999`、`patchFailures 1`）；用 `.build/manifest-backup-b29.json` 还原后 verify `--budget` exit 0。
- **验证**：materialize exit 0（patches **411** / transforms **105** / `transformNoop: []` / failures 0）；verify **ok:true**（patchedFiles 411、chatPatches 196、compared 7861）；`verify --budget` exit 0；client tsc exit 0；`probe-overlay-tooling` exit 0；`probe-dsh-renderer-recovery` exit 0（patch 904 仍在）；`dsh:quality` exit 0（`.build/quality-batch29b.log`）；`gen-ledgers --check`、`gen-overlay-registry --check` OK（411 / 196 / 12 / 550）。
- **重建**（gulp → stage → build-host → build-plugin 全 exit 0）：tgz **41,919,970 B / 2704 files / sha256 `d3a9d31a1ce9881d355c843a908e8fb11c077311b4f7cc58b3f51d7497f2096e`**（batch28 为 41,919,958 B / `97671b68…`）。
- **整树门禁 `ov-final-ay` 21/21 全绿**（failed: none；`.build/opt/gates/ov-final-ay/`）：含 `upstream-patch-budget` 45.4 s、`upstream-sync-selfcheck` 34.5 s 等。
- **profile**：`sync-installed-profile --apply` 复制 15 个变动常规文件，复查 changed 0 / 2704 文件，`probe-installed-plugin-freshness` OK。
- **账**：patches 413 → **411**（chat 196 不变；非 chat 217 → **215**）；**唯一目标 411 = 记录数 411**；transforms 12 条 / 105 targets；forks 8；new-files 550；prune 2102。

## 179. Phase 2 批次 30（2026-12-26，第 140 轮）：补丁 761/762 的 `toNegated()` → `negate()` 残留并入 `inlinechat-import-alias`（patches 411 → 409）

- **发现**：batch29 之后重新对 409 个 small-residual 候选排序，`inlinechat-import-alias` 家族里还剩 **761 `src/vs/workbench/contrib/notebook/browser/controller/chat/cellChatActions.ts`** 与 **762 `src/vs/workbench/contrib/notebook/browser/controller/editActions.ts`**：这两条 patch 的 import 别名改写其实已被该 transform 覆盖（RE 匹配 `inlineChat/common/inlineChat.js` / `inlineChat/browser/inlineChatController.js`），**唯一残差**是 DSH stub 的 `ContextKeyExpr` 没有 `.toNegated()`、只有 `.negate()`：
  - 761：`CTX_INLINE_CHAT_REQUEST_IN_PROGRESS.toNegated()` → `.negate()`（1 处；同文件另一处 `.toNegated()` 是 stock `ContextKeyExpr` 调用，保持不动）
  - 762：`CTX_INLINE_CHAT_FOCUSED.toNegated()` → `.negate()`（1 处；同文件其余 8 处 `.toNegated()` 保持不动）
  - 两处都是"改 1 行、其它同形行保持"⇒ 不能整文件替换，用固定调用点（相当于 pinned line）规则。
- **做法**：`dsh/workbench-overlays/transforms/inlinechat-import-alias.mjs` 增 `PINNED` 表（每个文件 1 条 `CTX_* .toNegated()` → `.negate()`）与 `apply()` 的第二段替换；`inlinechat-import-alias` targets 10 → **12**（新增两文件）；**下账 761、762 两条 patch**（归档 `.build/folded-transform-patches/batch30/`）；棘轮上限降到 **409/196**。
  - 验证扩展后 transform：既有 10 个 target 全部仍 `=== cur`，新增 2 个 `=== cur`（`.build/verify-inlinechat-ext.mjs`，12/12 OK）。
  - 无探针 pin 住这两个补丁号（grep `packages/host/scripts` 与 `scripts` 无 761/762/toNegated 的断言）。
- **验证（重建前）**：materialize exit 0（patches **409** / transforms **107** / `transformNoop: []` / failures 0）；verify **ok:true**（patchedFiles 409、chatPatches 196、compared 7861）；`verify --budget` exit 0；client tsc exit 0；`probe-overlay-tooling` exit 0；`dsh:quality` exit 0（`.build/quality-batch30.log`）；`gen-ledgers --check` OK；`gen-overlay-registry --check` OK（409 / 196 / 12 / 550）。
- **重建**（gulp → stage → build-host → build-plugin 全 exit 0）：tgz **41,920,006 B / 2704 files / sha256 `952d86d7dc6ac852f20643226dda2d8bd0c3e1abbcc606fde0fa396821837fa0`**（batch29 为 41,919,970 B / `d3a9d31a…`）。
- **整树门禁 `ov-final-az` 21/21 全绿**（failed: none；`.build/opt/gates/ov-final-az/`）：含 `upstream-patch-budget` 46.0 s、`upstream-sync-selfcheck` 34.6 s 等。
- **profile**：`sync-installed-profile --apply` 复制 15 个变动常规文件，复查 changed 0 / 2704 文件，`probe-installed-plugin-freshness` OK。
- **账**：patches 411 → **409**（chat 196 不变；非 chat 215 → **213**）；唯一目标 409 = 记录数 409；transforms 12 条 / **107 targets**；forks 8；new-files 550；prune 2102。

## 180. Phase 2 批次 31（2026-12-26，第 141 轮）：4 个 letterpress SVG 整文件替换补丁 268–271 改归 `fork/` + 新增 fork 棘轮（patches 409 → 405，forks 8 → 12，合计 417 不变）

- **发现**：剩余 small-residual 候选里，`src/vs/workbench/browser/parts/editor/media/letterpress-{dark,hcDark,hcLight,light}.svg` 4 条补丁（268–271）的上游文件只有 4 行，与生成树只有 1 行相同——**整个文件被换成 DSH-IDE 的鲸鱼插画**，不是行级缝。方案 35 §4.1 对 `fork/` 的定义正是「极少量完整替换的上游文件（优先用 patch；确需整文件才用）」。4 个目标与 transforms / prune 无冲突、无探针 pin 住这些 patch 号（`packages/host/scripts` 只有 build-plugin 文件清单、`scripts/dsh-stage-slim-app.mjs` 有 letterpress 文件名，均不引用 patch id）。
- **做法**：把 4 个文件从 `packages/workbench` 复制到 `dsh/workbench-overlays/fork/src/vs/workbench/browser/parts/editor/media/`，manifest 增 4 条 fork 记录（`fork-268`…`fork-271`，id 沿用 patch 号便于追溯），删除 4 个 patch 文件（归档 `.build/folded-fork-patches/batch31/`）与 manifest patches 条目；棘轮 `maxPatchedFiles` 409→**405**。
- **如实说明（重要）**：这**不是真正的瘦身**——改动量没少，只是从 `patches` 桶挪到 `fork/` 桶。`patches + forks` 的合计仍是 **417**（409+8 → 405+12）。为防止以后用「挪进 fork」来绕过 patch 棘轮，本轮同时加了 **fork 棘轮**：
  - `manifest.budget.maxForkedFiles = 12`，`note` 补充「patches and forks both」。
  - `scripts/dsh-upstream-verify.mjs`：`--budget` 时若 `(manifest.forks||[]).length > budget.maxForkedFiles` → `errors.push('fork budget exceeded: N > M')` 并 exit 1。
  - `scripts/probe-overlay-tooling.test.mjs`：增断言 `forks within budget.maxForkedFiles`。
  - **反向验证**：临时注入一条 `fork-999` → `verify --budget` **exit 1**，输出含 `fork budget exceeded: 13 > 12`（同时 `missing fork file: src/fake.svg`）；用备份还原后 `--budget` exit 0。
- **验证**：materialize exit 0（patches **405** / forks **12** / transforms **107 targets** / `transformNoop: []` / failures 0）；verify **ok:true**（patchedFiles 405、chatPatches 196、forks 12、compared 7861）；`verify --budget` exit 0；client tsc exit 0；`probe-overlay-tooling` exit 0；`dsh:quality` exit 0（`.build/quality-batch31.log`、`.build/quality-batch31b.log`）；`gen-ledgers --check` OK；`gen-overlay-registry --check` OK（405 / 196 / 12 / 550）。
- **重建**（gulp → stage → build-host → build-plugin 全 exit 0）：tgz **41,919,954 B / 2704 files / sha256 `4e011d453086e9dd41a30d4bfd6995aa066483d404cb2a481fcd9ec41d9c18fd`**（batch30 为 41,920,006 B / `952d86d7…`；树字节未变，差值属打包时间戳噪声）。
- **整树门禁**：先在加 fork 棘轮之前跑 **`ov-final-ba` 21/21**；加上 fork 棘轮与 probe 断言、重跑 quality 后再跑 **`ov-final-bb` 21/21 全绿**（failed: none；`.build/opt/gates/ov-final-bb/`，recordedAt `2026-12-26T01:18:21.184Z`）：含 `upstream-patch-budget` 37.6 s、`upstream-sync-selfcheck` 23.6 s 等。
- **profile**：`sync-installed-profile --apply` 复制 15 个变动常规文件；会话重启后复查 changed 0 / 2704、`probe-installed-plugin-freshness` OK。
- **CDP 七审计**：首跑（`run-2026-12-26T01-24-06-627Z`）与二跑（`run-2026-12-26T01-33-16-599Z`）均 `ok=false errors=["settings editor did not open"]`（`ide.bus` 报 `no ready window can serve ide.bus`；startdoors terminal/browser door FAIL、browser 7、docpreview 8；首跑日志 `.build/ov-cdp-dsh04-fail-b31.log`、二跑 `.build/ov-cdp-dsh04-fail-b31b.log`）。对照上一轮成功 run 的 host trace 与 renderer.log（除 pid 外逐行相同，无新增报错）、无渲染器崩溃或 dmp、无残留进程，判为**启动时序抖动**（窗口 ready 721 ms 后 `ide.bus` 派发早于窗口注册）。**第三跑（`run-2026-12-26T01-45-03-633Z`）7 项审计 exit 全 0、`DONE ok=true errors=[]`**。长期基线刷新为 **`ov-final-bb`**（recordedAt `2026-12-26T01:48:00.390Z`）。
- **账**：patches 409 → **405**；chat 196 不变；非 chat 213 → **209**；forks 8 → **12**（`budget.maxForkedFiles = 12`）；patches+forks 合计 **417**（不变）；transforms 12 条 / 107 targets；new-files 550；prune 2102。

## 181. Phase 2 批次 32（2026-12-26，第 142 轮）：prune 掉零引用孤儿 `mcpGalleryService.ts`（44 KB）+ 下账补丁 213（patches 405 → 404）

- **怎么找到的**：用新写的 `scan-zero-importers` 对 405 个 patch target 做「全树是否还有人 import 这个模块」扫描，命中 3 个：`build/gulpfile.vscode.linux.ts`（平台构建任务入口，经 task 名字引用，**不是孤儿**）、`build/npm/postinstall.ts`（安装脚本，**不是孤儿**）、**`src/vs/platform/mcp/common/mcpGalleryService.ts`**（43,979 B / 1,277 行）。
- **核实（真孤儿）**：全仓 14,491 文件中，模块路径 `mcpGalleryService`（`'…mcpGalleryService'` / `.js` / `.ts` 形式）**0 处**，类名 `McpGalleryService` **0 处**（`IMcpGalleryService` 接口 / decorator 都在别的文件里，不是本类）；仅 manifest 与生成的 `docs/上游Overlay登记.md` 提到它。上游原来 30 个引用者中，`mcpGalleryMarketplaceProvider.ts`、`mcpGalleryService.test.ts` 等**已在早先批次被 prune**，剩下提到该字符串的都是 `IMcpGalleryService` 接口/策略键名（不是对类的引用）。`keep.globs` 未保护它；无探针 pin 213 或该路径。
- **做法**：`prune.globs` 增 `src/vs/platform/mcp/common/mcpGalleryService.ts`（插在 `src/vs/platform/mcp/test/**` 之前，2102 → 2103 行）；**下账 patch 213**（它改的就是这个文件；归档 `.build/folded-prune-patches/batch32/213.patch`）；manifest 棘轮上限 `maxPatchedFiles` 405→**404**。
- **验证**：materialize exit 0（**pruned 14702 (+1)**、patches **404**、**deletedStale 1**（生成树里旧文件被 stale cleanup 正确删除）、transforms 107 targets、`transformNoop: []`）；verify **ok:true**（patchedFiles 404、chatPatches 196、forks 12、**compared 7860**（少 1 个上游文件））；`verify --budget` exit 0；client tsc **exit 0**（删掉 44 KB 源码后类型仍全过）；`probe-overlay-tooling` exit 0；`dsh:quality` exit 0（`.build/quality-batch32.log`）；`gen-ledgers --check` OK；`gen-overlay-registry --check` OK（404 / 196 / 12 / 550）。
- **重建**（gulp → stage → build-host → build-plugin 全 exit 0）：tgz **41,919,975 B / 2704 files / sha256 `861043dbd5e7869d1bb0c05a24ef5e4d44cc930739227dc396f7a2339e9f954f`**。**注**：相对 batch31（41,919,954 B）只差 +21 B —— 该文件原本就没有被 rollup 打进产物的任何 chunk，所以 tgz 几乎不变（这正是「零引用」的又一佐证）。**已实测**：重建后 packages/workbench/out/** 中提及 mcpGalleryService 的文件数为 **0**。
- **整树门禁 `ov-final-bc` 21/21 全绿**（failed: none；`.build/opt/gates/ov-final-bc/`）：含 `upstream-patch-budget` 37.7 s、`upstream-sync-selfcheck` 23.3 s 等。
- **profile**：`sync-installed-profile --apply` 复制 15 个变动常规文件，复查 changed 0 / 2704、`probe-installed-plugin-freshness` OK。
- **CDP 七审计**：首跑即通过 —— `run-2026-12-26T02-12-08-624Z`，7 项审计 exit 全 0、`DONE ok=true errors=[]`（batch31 的三跑抖动未复现）。长期基线刷新为 **`ov-final-bc`**（recordedAt `2026-12-26T02:15:01.689Z`）。
- **账**：patches 405 → **404**（chat 196 不变；非 chat 209 → **208**）；forks 12；prune.globs 2102 → **2103**；transforms 12 条 / 107 targets；new-files 550。

## 182. Phase 2 批次 33（2026-12-26，第 143 轮）：`resources/linux/rpm/code.xpm` 整文件替换补丁 147 改归 `fork/`（patches 404 → 403，forks 12 → 13）

- **发现**：按「改动行数」排序 404 个补丁后，最大的一条是 **147 `resources/linux/rpm/code.xpm`**（add 1087 / del 1012 / 2 hunks / 1,054,033 B）。核对上游与生成树：上游 1,041 行与生成树 1,116 行**没有任何一行相同**（XPM 调色板 `"1024 1024 13 1"` → `"1024 1024 87 1"`，整张图换成 DSH-IDE 图标）——这是 100% 整文件替换，与 batch31 的 letterpress SVG 同类。方案 35 §4.1 的 `fork/` 定义正是「极少量完整替换的上游文件（优先用 patch；确需整文件才用）」。
- **前置核实**：`probe-compliance.test.mjs` 第 135/148 行以 sha256 断言该文件的「旧上游」与「当前 DSH 图标」两个哈希（第 162–163 行还断言长度 64 与 `/* XPM */` 头）；实测当前生成树 sha256 = `21b8f712…`，与第 148 行期待值**完全一致**；该文件不在 transforms / prune / keep.globs 中，`fork/` 为整文件字节复制 ⇒ 改归后字节不变、probe 不会红。
- **做法**：把生成树字节复制到 `dsh/workbench-overlays/fork/resources/linux/rpm/code.xpm`；manifest 增 `fork-147`（reason 写明「1,054,033 B；1,116 行中与上游共享 0 行」）；下账 patch 147（归档 `.build/folded-fork-patches/batch33/147.patch`）；棘轮 `maxPatchedFiles` 404→**403**，**`maxForkedFiles` 12→13**（fork 增加必须显式上调，不得绕过）。
- **如实说明**：与 batch31 相同，这**不是真正减量**——`patches + forks` 合计仍是 **416**（404+12 → 403+13）。真正减量的批次是 batch32（prune 零引用孤儿）。
- **验证**：materialize exit 0（patches **403** / forks **13** / transforms 107 targets / `transformNoop: []`）；verify **ok:true**（patchedFiles 403、chatPatches 196、compared **7860** 不变）；`verify --budget` exit 0；client tsc exit 0；`probe-overlay-tooling` exit 0；**`probe-compliance` exit 0**（xpm 两个 sha256 断言仍通过）；`dsh:quality` exit 0（`.build/quality-batch33.log`）；`gen-ledgers --check` OK；`gen-overlay-registry --check` OK（403 / 196 / 12 / 550）。
- **重建**（gulp → stage → build-host → build-plugin 全 exit 0）：tgz **41,919,781 B / 2704 files / sha256 `2e2cf20617f6c7d84bf3fdfdab329320559b2c60be50c0b95bfe8d774be20bb9`**（batch32 为 41,919,975 B / `861043db…`）。
- **整树门禁 `ov-final-bd` 21/21 全绿**（failed: none；`.build/opt/gates/ov-final-bd/`）：含 `upstream-patch-budget` 37.5 s、`upstream-sync-selfcheck` 23.1 s 等。
- **profile**：`sync-installed-profile --apply` 复制 15 个变动常规文件，复查 changed 0 / 2704、`probe-installed-plugin-freshness` OK。
- **CDP 七审计**：首跑即通过 —— `run-2026-12-26T02-54-16-268Z`，7 项审计 exit 全 0、`DONE ok=true errors=[]`。长期基线刷新为 **`ov-final-bd`**（recordedAt `2026-12-26T02:57:16.648Z`）。
- **账**：patches 404 → **403**（chat 196 不变；非 chat 208 → **207**）；forks 12 → **13**（`maxForkedFiles` 13）；patches+forks **416**（不变）；prune 2103；transforms 12 条 / 107 targets；new-files 550。

## 183. Phase 2 批次 34（2026-12-26，第 144 轮）：7 个单行语义缝补丁并入 3 条新 transform + 扩展 1 条既有 transform（patches 403 → 396，transforms 12 → 15 条 / 114 targets），并 prune 新孤儿 `mcpSync.ts`

- **发现**：按「改动行数」排序后，有 21 个 add+del ≤3 的小补丁；逐条看内容后，**7 个可归入主题明确的规则族**，且都已用「上游 + 固定文本替换」验证与生成树逐字节一致（`.build/verify-b34-rules.mjs` 7/7 OK）：
  - **IPC 通道白名单（167、168）**：上游 `if (!channel?.startsWith('vscode:')) {` 拒绝所有非 `vscode:` 通道；DSH-IDE 需放行自有通道。两文件该守卫在上游各出现 **1 次**，按固定行替换即可。
  - **terminal chat 上下文键剥离（781、783）**：stock terminal-chat 贡献被剥离后 `ChatHasHiddenTerminals` 永不成立；两文件把 `ContextKeyExpr.not(TerminalContribContextKeyStrings.ChatHasHiddenTerminals),` 换成 `ContextKeyExpr.true(),`，并删掉 `TerminalContribContextKeyStrings` 的 import。
  - **stock MCP sync 剥离（235、237）**：`ALL_SYNC_RESOURCES` 去掉 `SyncResource.Mcp`；`userDataSyncService` 去掉 `McpSynchroniser` import，并把 `case SyncResource.Mcp:` 改为 `throw new Error('VS Code MCP sync removed in DSH-IDE')`。
  - **lazy 注册（208）**：`registerSingleton(id, new SyncDescriptor(SharedProcessRemoteServiceStub, [channelName, options], true))` → `false, true` 加注释；与既有 `lazy-singleton-registration`（W2.5 Q51）同族，扩充其 `REWRITES`。
- **做法**：新增 3 条 transform —— `dsh-ipc-channel-whitelist`（2 targets）、`terminal-chat-context-peel`（2 targets）、`stock-mcp-sync-peel`（2 targets）；`lazy-singleton-registration` 增 `src/vs/platform/ipc/electron-browser/services.ts`（targets 7→8，注释改「Absorbs 8 patches: 201, 208, 823, 824, 829, 836, 837, 838」）。**下账 7 个补丁**（167, 168, 208, 235, 237, 781, 783，归档 `.build/folded-transform-patches/batch34/`）。manifest：transforms 12 条 107 targets → **15 条 114 targets**；棘轮 `maxPatchedFiles` 403→**396**（`maxChatPatches` 196 不变；`maxForkedFiles` 13 不变）。
- **顺带 prune**：`userDataSyncResourceProvider.ts`（patch 236）与 237 都移除了 `mcpSync` 的 import ⇒ **`src/vs/platform/userDataSync/common/mcpSync.ts`（2,936 B，58 行）在生成树 0 引用**（全 `packages/**` grep `mcpSync` 0 处；上游引用者 `userDataSyncService.ts` / `userDataSyncResourceProvider.ts` / `mcpSync.test.ts` 均已不再引用它）。加入 `prune.globs`（在 `src/vs/platform/userDataSync/test/**` 之前插入，2104 → **2105** 行）；materialize `pruned` 14702→**14703**、`deletedStale: 1`、verify `compared` 7860→**7859**。
- **探针修复（重要）**：`dsh:quality` 首跑 **exit 1** —— `probe-preload-ipc-whitelist.test.mjs failed with exit 1`（`ENOENT: .../patches/168.patch`）。该探针原本直接读 `patches/168.patch` 与 `patches/169.patch` 的 `validateIPC` 块并断言覆盖 `dshProtocol.ts` 全部 7 个通道。168 已转为 transform，故改探针（overlay `new-files/test/dsh-probes/probe-preload-ipc-whitelist.test.mjs`）：**168 改读 transform 源码 + 生成树 `preload-aux.ts` 的 `validateIPC` 块**（两者都须列全 7 通道），**169 仍读 patch**；built `preload.js` 段保留。重新 materialize 后探针 **exit 0**（`7 dsh-ide channels covered in transform 168 / patch 169 + built preload.js`），`dsh:quality` 重跑 **exit 0**（`.build/quality-batch34b.log`）。
- **验证**：materialize exit 0（patches **396** / transforms **114** targets / `transformNoop: []` / `deletedStale: 1` / failures 0）；verify **ok:true**（patchedFiles 396、chatPatches 196、forks 13、compared **7859**）；`verify --budget` exit 0；client tsc exit 0；`probe-overlay-tooling` exit 0；更新后的 `probe-preload-ipc-whitelist` exit 0；`dsh:quality` exit 0；`gen-ledgers --check` OK；`gen-overlay-registry --check` OK（396 / 196 / 15 / 550）。
- **重建**（gulp → stage → build-host → build-plugin 全 exit 0）：tgz **41,919,819 B / 2704 files / sha256 `59d64a2b3aaf78b77a6508c55d0423889c206a8dac55e573234d221d93aa323c`**（batch33 为 41,919,781 B / `2e2cf206…`）。
- **整树门禁 `ov-final-be` 21/21 全绿**（failed: none；`.build/opt/gates/ov-final-be/`）：含 `upstream-patch-budget` 36.8 s、`upstream-sync-selfcheck` 23.0 s 等。
- **profile**：`sync-installed-profile --apply` 复制 15 个变动常规文件，复查 changed 0 / 2704、`probe-installed-plugin-freshness` OK。
- **CDP 七审计**：首跑即通过 —— `run-2026-12-26T03-56-35-708Z`，7 项审计 exit 全 0、`DONE ok=true errors=[]`。长期基线刷新为 **`ov-final-be`**（recordedAt `2026-12-26T03:59:31.073Z`）。
- **账**：patches 403 → **396**（chat 196 不变；非 chat 207 → **200**）；forks 13；transforms 15 条 / 114 targets；prune.globs 2105；new-files 550；patches+forks **409**（-7，是 batch32 以来第一次真实减量）。

## 184. Phase 2 批次 35（2026-12-26，第 145 轮）：prune 27 个「上游零引用孤儿」（180 KB 源码）——patches 396 不变，prune.globs 2105 → 2132，compared 7859 → 7832

- **怎么找到的**：用新写的扫描（`.build/scan-unimported-generated.mjs` → `.build/filter-orphans-repo-wide.mjs` → `.build/check-orphan-importers-b35.mjs`）对生成树 5,016 个 TS 文件做「谁 import 我」的反向索引，得到 124 个未被 TS import 的候选；再对全仓 14,919 个文本文件按 basename 做全文零提及过滤，剩 52 个；再排除 `keep.globs`、检查上游 importers 是否仍在生成树中，最终得到 **27 个「上游有、当前树零提及、且其上游引用者全部已被 prune」的文件**（共 **184,328 B / 180 KB**）。
- **逐项核实**：27 个文件全部 **无 patch / 无 fork / 无 transform 目标 / 不在 new-files / 不在 keep.globs**（`.build/check-27-patch-status.mjs` 逐个打印）；全仓（packages / dsh / scripts / .github / docs，14,919 文件）零提及；上游对它们的引用全部是静态 import（动态 import 模式 0 处，`.build/check-dynamic-refs-b35.mjs`）；`bootstrap-server.ts` 上游只被 `server-cli.ts`/`server-main.ts`/`eslint.config.js` 提及，而这三者在生成树中都不存在。
- **27 个文件**（按大小）：`chatTerminalCommandMirror.ts`(42 KB)、`agentsConfigurationService.ts`(41 KB)、`qrCode.ts`(17 KB)、`envVarResolution.ts`(10 KB)、`defaultAutoApproveRules.ts`、`agentEditorCommentsOverlayWidget.ts`、`sseParser.ts`、`sedFileWriteParser.ts`、`languageModelToolTelemetry.ts`、`browserTextFileService.ts`、`suggestAutoApproveRules.ts`、`githubCommitResolver.ts`、`sv.darwin.ts`、`arrayEdit.ts`、`chatChangesPill.ts`、`envfile.ts`、`notebookModifiedCellDecorator.ts`、`nativeMcpDiscoveryHelperChannel.ts`、`sandboxHelperIpc.ts`、`strictServiceCollection.ts`、`aiAgentEnv.ts`、`autoApproveRuleKeyForm.ts`、`workspaceUtils.ts`、`cmdDelayedExpansion.ts`、`autoApproveParseSafety.ts`、`browserAgentsModeService.ts`、`bootstrap-server.ts`。按主题：stock chat/agent/mcp 残留 11 个、stock terminal autoApprove 残留 6 个、通用孤儿 10 个（`qrCode`/`sseParser`/`envfile`/`arrayEdit`/`sandboxHelperIpc`/`strictServiceCollection`/`workspaceUtils`/`notebookModifiedCellDecorator`/`sv.darwin`/`bootstrap-server`）。
- **做法**：把这 27 条按字典序插入 `dsh/workbench-overlays/prune.globs`（2105 → **2132** 行，`.build/batch35-prune-orphans.mjs`）；**未动 patches / forks / transforms**。
- **验证**：materialize exit 0（`pruned` 14703 → **14730**、`deletedStale: 27`（stale cleanup 正确删掉旧文件）、patches **396**、transforms 114 targets、`transformNoop: []`）；verify **ok:true**（patchedFiles 396、chatPatches 196、forks 13、**compared 7832**（-27））；`verify --budget` exit 0；client tsc **exit 0**（删 180 KB 后类型仍全过）；`probe-overlay-tooling` exit 0；`dsh:quality` exit 0（`.build/quality-batch35.log`）；`gen-ledgers --check` OK；`gen-overlay-registry --check` OK（396 / 196 / 15 / 550）。
- **重建**（gulp → stage → build-host → build-plugin 全 exit 0）：tgz **41,919,897 B / 2704 files / sha256 `b666f7285d50fcaf13f6fff89de74aad8ccb56d16817f347951cfaa71af604d7`**（batch34 为 41,919,819 B / `59d64a2b…`；+78 B 属打包噪声——这些文件本来就没进产物）。
- **整树门禁 `ov-final-bf` 21/21 全绿**（failed: none；`.build/opt/gates/ov-final-bf/`）：含 `upstream-patch-budget` 36.8 s、`upstream-sync-selfcheck` 22.8 s 等。
- **profile**：`sync-installed-profile --apply` 复制 15 个变动常规文件，复查 changed 0 / 2704、`probe-installed-plugin-freshness` OK。
- **CDP 七审计**：首跑即通过 —— `run-2026-12-26T04-33-31-565Z`，7 项审计 exit 全 0、`DONE ok=true errors=[]`。长期基线刷新为 **`ov-final-bf`**（recordedAt `2026-12-26T04:36:44.482Z`）。
- **账**：**patches 396 不变**（chat 196 / 非 chat 200）；forks 13；transforms 15 条 / 114 targets；**prune.globs 2132**；new-files 550；compared 7832；`pruned` 14730。**注**：本轮是「清死代码 / 缩源树」，不是补丁减量——Phase 2 的补丁出口（≤40）不受本轮影响，如实记。

## 185. Phase 2 批次 36（2026-12-26，第 146 轮）：batch35 的级联孤儿 prune（6 个文件，29,407 B）——prune.globs 2132 → 2138，compared 7832 → 7826

- **怎么找到的**：batch35 prune 27 个零引用孤儿后**重跑同一套扫描**（`.build/scan-unimported-generated.mjs` → `filter-orphans-repo-wide.mjs` → `check-orphan-importers-b35.mjs`），发现新的零提及候选 31 个 → 上游有、且引用者全部已不在生成树中的 **5 个**（`agentsWorkspaceContextService.ts` 17,565 B、`changesStatsWidget.ts` 2,236 B、`gitAutoApproveRules.ts` 2,009 B、`sortAutoApproveRules.ts` 1,250 B、`powershellAutoApproveRules.ts` 1,151 B）。它们都是 batch35 删除的文件的**唯一下游**：`agentsConfigurationService.ts`（batch35 删）→ `agentsWorkspaceContextService.ts`；`changesStatsWidget.ts` 的上游引用者 `chatChangesPill.ts`/`sessionChanges/*` 早已 prune；`defaultAutoApproveRules.ts`（batch35 删）→ 三个 autoApprove 规则文件。
- **追加一轮**：把这 5 个加入 `prune.globs`（2132 → 2137）并 materialize 后**再扫一次**，又出现 1 个级联孤儿 **`animatedCounterWidget.ts`（5,196 B）**——它唯一的引用者正是刚删的 `changesStatsWidget.ts`。把它也加入（2137 → **2138**）后再扫：**新孤儿 0**（级联收敛）。
- **核实**：6 个文件全部上游存在（upstream === generated 字节一致，未被 patch 改过）、**无 patch / 无 fork / 无 transform target / 不在 new-files / 不在 keep.globs**；上游引用者全部已不在生成树；无动态 import 引用；6 个文件的 import 目标在树中**全部存在**（无缺失依赖）。
- **验证**：materialize exit 0（`pruned` 14730 → **14736**（+6：第一批 +5，补 `animatedCounterWidget` 再 +1）、`deletedStale: 5` 然后 `deletedStale: 1`、patches **396**、transforms 114 targets、`transformNoop: []`）；verify **ok:true**（patchedFiles 396、chatPatches 196、forks 13、**compared 7827 → 7826**）；`verify --budget` exit 0；client tsc **exit 0**；`probe-overlay-tooling` exit 0；`dsh:quality` exit 0（`.build/quality-batch36.log`）；`gen-ledgers --check` OK；`gen-overlay-registry --check` OK（396 / 196 / 15 / 550）。
- **重建**（gulp → stage → build-host → build-plugin 全 exit 0）：tgz **41,919,942 B / 2704 files / sha256 `78f0585101d080764ad19a3efc63ba2d559e63411cdcfbfaf2ef79a97d46bdb5`**（batch35 为 41,919,897 B / `b666f728…`）。
- **整树门禁 `ov-final-bg` 21/21 全绿**（failed: none；`.build/opt/gates/ov-final-bg/`）：含 `upstream-patch-budget` 37.2 s、`upstream-sync-selfcheck` 22.9 s 等。
- **profile**：`sync-installed-profile --apply` 复制 15 个变动常规文件，复查 changed 0 / 2704、`probe-installed-plugin-freshness` OK。
- **CDP 七审计**：首跑即通过 —— `run-2026-12-26T05-04-29-028Z`，7 项审计 exit 全 0、`DONE ok=true errors=[]`。长期基线刷新为 **`ov-final-bg`**（recordedAt `2026-12-26T05:07:34.740Z`）。
- **账**：**patches 396 不变**（chat 196 / 非 chat 200）；forks 13；transforms 15 条 / 114 targets；**prune.globs 2138**；compared **7826**；pruned **14736**。同 batch35：本轮是清死代码（级联清理），不是补丁减量。

## 186. Phase 2 批次 37（2026-12-26，第 147 轮）：6 条新 transform 吸收 22 条补丁（patches 396 → 374，transforms 15 → 21 条 / 136 targets）

- **发现**：batch36 后重新按「改动行数」与「主题」排序 396 条补丁，识别出若干**语义明确的固定规则族**，都已用「上游原文件 + 固定文本替换/插入 = 生成树」逐字节验证（无一条依赖上下文行号，且所有 target 与 patches/forks/prune 无冲突、没有探针 pin 住这些补丁号）：
  - **localization-rebrand（178/197/253）**：核心 NLS 格式化器、扩展 NLS 翻译器与扩展宿主本地化服务把消息模板经 `rebrandProductName` 改写，参数（文件名/工作区名/URL）保持不变。
  - **parent-pid-lifecycle（156/204/234/238/731/828/903）**：W2 D1/D3/D4 的父子进程看门狗（bootstrap-fork 1s 轮询；扩展宿主/pty host/utility process/debug adapter 的 parentLifecycleBound；`DSH_PARENT_PID` → `VSCODE_PARENT_PID`；子进程上报）＋ AO-17 P1 model B 无窗口保活。
  - **dsh-argv-flags（192/193/194）**：launcher argv 标志（`--dsh-parent-pid` / `--dsh-open-settings` / `--dsh-background` / `--dsh-restore-windows`）与「DSH 启动永不在 dev 模式剥离文件夹位置参数」。
  - **color-theme-policy（195/199/202/791/821/835）**：DSH Appearance 拥有 chrome 颜色——安装/canInstall 时拒绝主题贡献型扩展、只允许 DSH 白名单进入颜色主题注册表、stock Color Theme 命令/菜单在 `DSH_STOCK_COLOR_THEME_DISABLED` 下剥离。
  - **lazy-instantiation-support（205/207）**：W2.5 Q51 启动优化——`SyncDescriptor` 增加 `supportsLazyInstantiation` 标志并由 `InstantiationService` 贯通（真懒：取消 idle 期实例化、首次使用时实例化）。
  - **locale-setting-gate（902）**：AO-16——IDE 壳内 UI 语言由 DSH `locale.preference` 统一管理，stock VS Code 语言包切换命令被关闭并提示前往 DSH 设置。
- **做法**：新增 6 个 transform 模块（`dsh/workbench-overlays/transforms/{localization-rebrand,parent-pid-lifecycle,dsh-argv-flags,color-theme-policy,lazy-instantiation-support,locale-setting-gate}.mjs`），manifest 增 6 条 transform 记录（共 21 条 / 136 targets）；**下账 22 条补丁**（归档 `.build/folded-transform-patches/batch37/`）：156, 178, 192, 193, 194, 195, 197, 199, 202, 204, 205, 207, 234, 238, 253, 731, 791, 821, 828, 835, 902, 903；棘轮 `maxPatchedFiles` 396→**374**（`maxChatPatches` 196 不变，`maxForkedFiles` 13 不变）。
- **验证**：materialize exit 0（patches **374** / transforms **136 targets** / `transformNoop: []` / `patchFailures: []` / `compared` 7826 不变）；verify **ok:true**（patchedFiles 374、chatPatches 196、forks 13、compared 7826）；`verify --budget` exit 0；client tsc exit 0；`probe-overlay-tooling` OK；`gen-ledgers --check` OK；`gen-overlay-registry --check` OK（374 / 196 / 21 / 550）；`dsh:quality` exit 0（`.build/quality-batch37.log`）。
- **重建**（gulp → stage → build-host → build-plugin 全 exit 0）：tgz **41,919,941 B / 2704 files / sha256 `382a82c2101745e403871bf533e929ed4a25664f2b53ff580657702608e4488a`**（batch36 为 41,919,942 B / 2704 files / `78f05851…`；22 个目标文件内容逐字节不变 ⇒ 差值 1 B 属打包时间戳噪声）。
  - 注：首跑 gulp 一度失败（`spawn signtool.exe ENOENT`），因 Windows SDK 路径猜错；实测 signtool 位于 `C:\Program Files (x86)\Windows Kits\10\bin\10.0.26100.0\x64`，加入 PATH 后重跑 exit 0 —— 非代码问题。
- **整树门禁**：先跑 `ov-final-bh` 得 19/21（`gen-ledgers-check` 与 `dsh-quality` 同因失败：重建后 `build-snapshot` ledger 过期）；重跑 `gen-ledgers` 后 **`ov-final-bi` 21/21 全绿**（failed: none；`.build/opt/gates/ov-final-bi/`，含 `upstream-patch-budget` 34.8 s、`upstream-sync-selfcheck` 21.9 s 等）。
- **profile**：`sync-installed-profile --apply` 复制 15 个变动常规文件，复查 changed 0 / 2704；`probe-installed-plugin-freshness` OK。
- **CDP 七审计**：首跑即通过 —— `run-2026-12-26T06-52-59-539Z`（`DONE ok=true errors=[]`，adaptive/rightbar/startdoors/settings/browser/docpreview/perf-resize 全 exit 0）。长期基线刷新为 **`ov-final-bi`**（`--record`；tgz 41,919,941 B / 2704 files，gates 21/21，CDP ok=true）。
- **账**：patches 396 → **374**（chat 196 不变；非 chat 200 → **178**）；forks 13；transforms 15 条 / 114 targets → **21 条 / 136 targets**；new-files 550；prune.globs 2138 不变；compared 7826 不变。

## 187. DSH client 基线升级 0.4.0-alpha.1 → 0.4.0-alpha.2（2026-12-26，第 148 轮）

- **触发**：DSH Desktop 已装 0.4.0-alpha.2（client build id `fcc1365`），插件 engines 仍钉 alpha.1，WB-Q21 版本门禁会 fail-closed 拒绝加载；同时用户要求把 VS Code 底座换成"最新稳定版源码"而非标签推断。
- **上游差距**：alpha.1 `e018ed8b99…` → alpha.2 `22f5e5ba5fe4990824a6d5101e75d752763d9ac0`（tag `dsh-v0.4.0-alpha.2`）。client 包 82 → **84**（新增 `commands`、`input-trigger`）；上游删除 `ui-commands/contract.ts`、`ui-input-trigger` 多文件、`ui-secret-mask` 3 文件；新增 `ui-primitives/markdown/range-to-markdown.ts`、`ui-workspace/rows/SearchResultItem.tsx`。
- **pin 与缓存**：`dsh/client/SOURCE.md`（commit/tag/验收句）、`dsh/upstream.lock.json`（`dshClient` → alpha.2）、`packages/host/package.json`（`engines.dsh ^0.4.0-alpha.2`，peer `dsh-subprocess`/`dsh-tools` 同步）。`.build/dsh-upstream-alpha1`（82 包）与 `.build/dsh-upstream-alpha2`（84 包）双快照用于三方合并；`seal-client-baseline --seal` 82 包 / 1681 文件。
- **升级分类**：`dsh-client-upgrade --report` → **61 OK / 18 CONFLICT**。
- **src 三方合并**：`materialize-dsh-client --force` → 138 文件；三方合并 **10 干净 / 8 冲突**，全部解决并写回 live（`ui-skill`、`ui-reference`、`ui-deliverables/ReviewTab`、`ui-open-in-app/context-menus`、`ui-chat/apply`、`ui-sidebar-documentpreview`、`ui-sidebar-right/SidebarRight`、`ui-workspace/WorkspaceBrowser`）。全树 0 冲突标记；11 删除 + 2 新增均与上游一致。
- **新包 junction**：`commands`、`input-trigger` 走 junction 借用（沿用 alpha.1 引入 `ui-code-viewer` 的惯例），`link-dsh-client-tsconfig` 重建后 **26 junction + 58 真实包 = 84 包**；`.gitignore` 生成段与静态段同步。
- **非 src 同步**（2264 文件）：same 1967 / upstream-changed 228 / local-only 64 / missing-in-live 5 / live-extra 25。135 个「live==alpha.1 且上游有变」直拷；**58 个 package.json 全部与 alpha.2 逐字段一致**（其中 16 个含真实依赖变更，不只是版本号——首轮只改 version 导致 `pnpm install --frozen-lockfile` 因 `ui-input-trigger` 更名失败）；35 个「上游有变 + 本地也改」三方合并 → 19 干净 + 16 冲突，全部解决（根 `README.md` 保留本地整篇定制；ui-chat/ui-conversation 文档取上游；ui-secret-mask 文档 union；两份测试按 git HEAD 原版重做后精确并入上游新测试，丢弃 3 个依赖已移除 `openRightbar` 契约的上游测试）。
- **合并质量缺陷与修复**：首轮 `build-dsh-client` 报 4 处语法错（`apply.ts:294`、`ReviewTab.tsx:16`、`ui-skill/index.ts:18`、`ui-reference/index.ts:36`）——均为合并时**两条语句被拼成一行**，逐条拆分后通过。**教训：`packages/workbench/src/tsconfig.json` 不含 `dsh/client`，客户端 tsc 绿不代表 dsh/client 可编译；真正的检查是 `build-dsh-client` 内的 client 编译。**
- **取证**：`RELEASE-PROVENANCE.json` sourceBaseline → alpha.2 / `22f5e5ba5f`；新增条目 `{buildId:"fcc1365", version:"0.4.0-alpha.2", channel:"installed-desktop"}`（app.asar 版本 0.4.0-alpha.2 + client-modules lib 内 `commit="fcc1365"`）。探针同步：`probe-package-manifest`（engines alpha.2）、`probe-workbench-packaging-gates`（`fcc1365` + dshVersion alpha.2）。
- **VS Code 底座取证**：官方 `update.code.visualstudio.com/api/releases/stable` 首位 **1.151.1**；`refs/tags/1.151.1` = `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d`；完整克隆 `D:\vscode`（22,589 tracked 文件、工作树干净、`describe --tags --exact-match` = 1.151.1）。**与 `.build/vscode-upstream/1.151.1` 全树逐字节比对：21,950 文件全部一致，0 差异、0 单边文件** ⇒ 底座源码确为 1.151.1 真源码，不存在"标签新、内容旧"。`upstream.lock.json` 的 `workbench.sha` 由空串改为 `5333c1dd…`，并新增 `workbench.source` = `D:/vscode` 记录权威完整树。
- **方法规范机制补齐**（用户本轮给出 Thin-Overlay Pipeline 框架，仓库已有 `docs/上游常青方法规范.md`，核对出 3 个"文档写了、代码没有"的缺口并补齐）：
  - **G7 第四道棘轮** `maxPatchLines` + `maxHotPathPatches`：`dsh-upstream-verify.mjs` 新增 patch 行数统计与高改动区（chat/agentHost/agents）计数；实测 `patchLines` **36351**、`hotPathPatches` **196**，上限钉为当前值（patch 374 / fork 13 不变）。
  - **G8 registry-fresh**：新增 `scripts/gen-upstream-registry.mjs` → `docs/upstream-registry.md`（lock 双源、五桶计数、四轴预算达标表、patch/fork/transform 全清单、DSH client overlay 分类统计），`--check` 比对漂移。
  - **G6 api-baseline**：新增 `scripts/gen-upstream-api-baseline.mjs` + `dsh/ide-overlays/api-baseline.json`（24 包 / **301 导出**），`--check` 在 alpha 升级时报告 removed/changed，可在 manifest `apiChanges[]` 登记豁免。
  - **G10 反向注入自测**：`probe-overlay-tooling` 新增段——就地注入四条超预算（0 上限），断言 verifier 逐条报错（patch / patch line / fork / hot-path），并在 finally 逐字节还原 manifest 校验哈希。**首版用临时目录 fixture 是无效的**（verifier 由模块 URL 推导 repoRoot，不随 cwd），已改为就地注入 + 哈希还原。
  - 门禁总数 **21 → 23 道**（新增 `upstream-api-baseline`、`upstream-registry-check`）。
- **验证**：`materialize` exit 0（patches 374 / transforms 136 targets / `transformNoop: []` / `patchFailures: []`）；`verify` **ok:true**（compared **7826**）；`verify --budget` exit 0；client tsc exit 0；`gen-ledgers` 重生成（**ui-packages 84**、peer-dependencies 59、borrowed-resources 58）；`gen-upstream-registry --check` OK；`gen-upstream-api-baseline --check` OK；`probe-overlay-tooling` OK（含 G10）；`dsh:quality` exit 0；**整树门禁 `ov-alpha2-check` 23/23 全绿**。
- **重建**：gulp `vscode-win32-x64-min` exit 0（3.07 min）→ `dsh-stage-slim-app` exit 0（staged client runtime **24/24 包 / 30.3 MB / baseline dsh-v0.4.0-alpha.2**，slim app 142.8 MB，省 12.5 MB）。
