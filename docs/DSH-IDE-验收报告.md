# DSH-IDE 收尾验收报告（S2–S4 + V）

> 生成：2026-12-14 · HEAD `bfd68bea`
> 口径：本报告只记录**当次命令实际读出**的证据。真机项一律标注「待业主手动关闭」，代理不代关。

## 1. 机械门禁（全部 exit 0）

| # | 门禁 | 命令 | 结果 |
|---|---|
| 1 | 产品质量全量 | `pnpm run dsh:quality` | **pass** — 102 offline probes；含 gen-ledgers + probe-groups 两步 |
| 2 | 九类台账一致 | `node scripts/gen-ledgers.mjs --check` | OK 9 ledgers match the tree |
| 3 | 探针分组 | `node scripts/probe-groups.mjs --check` | OK all four groups populated（84/1/3/20，共 108） |
| 4 | stock 登记 | `node scripts/check-stock-registration.mjs` | 137 个 DSH 头部文件全部登记 |
| 5 | 覆盖层注册表 | `node scripts/gen-client-overlays.mjs --check` | OK 14 packages / 48 files |
| 6 | 覆盖层落地 | `node scripts/materialize-dsh-client.mjs --check` | up to date (14 packages) |
| 7 | 借用/自产分包 | `node scripts/audit-borrow.mjs` | OK；host packages absent from app: yes |
| 8 | 同步脚本名单 | `node scripts/gen-sync-package-list.mjs --check` | OK 52 packages in sync |
| 9 | **A 笔纯追平** | `node scripts/check-client-pristine.mjs --ref d6691fcd` | **OK pristine — 1172 src files equal upstream, 0 fork markers** |
| 10 | 闸 1 错误集差分 | `node scripts/tsc-error-set.mjs --diff` | before 178 → after 121，removed 57，**NEW 0** |
| 11 | 闸 2 转译 | `node build/next/index.ts transpile` | exit 0 |
| 12 | 结构悬空 | `node scripts/audit-imports-diff.mjs` | baseline 7 / current 7，**0 新增** |

## 2. S2 / S3 / S4 条目归宿

| 波 | 条目 | 状态 | 证据 |
|---|---|
| S2 | R-15 字节补丁上移 | 已落实 | `7de53b0c`；4 脚本本就只读，合并为 `verify-client-overlays.mjs`，删 7 个产物层脚本 |
| S2 | R-16 AppFrame fork | 已落实 | `12212263`；六槽位 portal 渲染器；`ctx.layout` 服务面保持上游实现未自实现 |
| S2 | R-17 拆 compose-shell | 已落实 | `12212263`；目录与 8 个脚本特例清除 |
| S2 | R-18 壳回归探针 | 已落实 | 5/5 静态检查（三挂载点/六槽位/panelInfo/SessionDrop） |
| S2 | R-19 干净包标记 | 已落实 | `d19f7f15`；**该阶段** tgz 51 482 458 → 46 202 137 B（−5 280 321 B / −10.26%），文件 3 782 → 2 800（实测） |
| S3 | R-20 浏览器三目录 | 已落实 | `01b5282d`（169 文件 / −44 629 行）；playwright-core 退役；**BLOCK-10R 重建后真 chunk 符号全 0，主 chunk −750 886 B** |
| S3 | R-21 simple-browser | **部分落实 + DEFER** | BLOCK-07R / BLOCK-07S；webview 未退役；转 S5 候选；红线「外链不回落系统浏览器」未破 |
| S3 | R-22 chat 骨架 | **部分落实（降级）** | BLOCK-08R / BLOCK-08S；删 inlineChat + 终端 chat 面；**保留 inlineCompletions**；`contrib/chat` 骨架仍在（995 文件），降级为「接口级剥离待办」+ S5 候选 |
| S3 | R-23 chatAgentTools | 已落实 | `b55daddd`（122 文件，含 114 删除）；**重建后真 chunk `ChatAgentTools` = 0** |
| S4 | R-24 九类台账 | 已落实 | `59603f19`；JSON 真相 + MD 渲染，接入门禁 |
| S4 | R-25 stock 门禁 | 已落实 | `547a7f68`；137=137；反证测试通过 |
| S4 | R-26 同步脚本 | 已落实 | `38f7e435`；名单由 lib-manifest 生成，Ref 对齐 v0.3.0-alpha.1 |
| S4 | R-27 探针归组 | 已落实 | `67255b98`；四组接入 dsh:quality |
| S4 | R-28 文档收口 | 已落实 | `7584980a`；三份文档路径对齐，R-05 结论撤回 |

| **汇总** | **S3 后重打（当前值）** | — | tgz **41 242 960 B / 2 399 文件**；主 chunk **17 226 586 B**（取数见 §3A） |

**AL 台账**：49 条 → **已落实 45 / 部分落实 4 / 未开工 0**。

## 3. 交付物判定（BLOCK-09R 裁决 A）

**不再使用「六份交付物」这一无权威定义、不可机械判定的数量表述。** 判定规则改为：

> AL 台账中以「交付物 /」为前缀的条目全部存在且状态为已落实；任务书另列的
> 「死代码与冗余依赖清理表」按 AL-015 同一交付物处理，不重复计数。

| AL | 交付物 | 状态 | 实物 |
|---|---|
| AL-014 | 可逆性审计表 | 已落实 | `probe-reversibility-audit.test.mjs`（22 注册 / 17 wrapped / 5 allowed / BARE 0） |
| AL-015 | 死代码与冗余依赖表 | 已落实 | `docs/死代码与冗余依赖清理表.md`（65 行；只读核验后修正三处数字） |
| AL-016 | 落实决策记录 | 已落实 | `docs/落实决策记录.md` + `docs/adr/ADR-002/003` |
| AL-017 | 文档更新记录 | 已落实 | `docs/落实决策记录.md` + 本表 |

另附：`docs/DSH-IDE-验收报告.md`（本文件）与 `docs/DSH-IDE-台账.md`（九类台账，机器生成）。

## 3A. 交付物重建（BLOCK-10R，2026-12-14）

**此前 Gate 3 测错文件**：`out/vs/workbench/workbench.desktop.main.js` 只有 9 176 B，是 loader；
真正的交付 chunk 是 `packages/host/app/out/vs/workbench/workbench.desktop.main.js`
（原 17 977 472 B / mtime 12-12），其中 `ChatAgentTools` = 3。业主指出后重做。

**重建命令**（esbuild 路径，不经 tsc，不受 D-12 阻挡）：

```powershell
node build/next/index.ts bundle --out out-vscode-min --target desktop --minify --nls
npx gulp vscode-win32-x64-min-ci
node scripts/dsh-stage-slim-app.mjs
pnpm run dsh:build-plugin
```

**真 chunk 实测**：

| 符号 | 重建前 | 重建后 |
|---|---:|---:|
| `ChatAgentTools` | 3 | **0** |
| `BrowserViewMainService` | 0 | **0** |
| `ICanvasService` | 0 | **0** |
| `browserTabs` | — | **0** |
| `TerminalChatWidget` | — | **0** |
| `IChatService` | 1 | 1（BLOCK-08R narrow：chat 骨架保留） |
| `inlineChat` | 21 | **30**（均为字符串/常量名：`"inlineChat.start"`、`inlineChatWidget.secondary`、`inlineChatFocused` 等；无实现代码） |

**体积**（`(Get-Item <path>).Length`）：

| 项 | 重建前 | 重建后 | 差 |
|---|---:|---:|---:|
| 主 chunk | 17 977 472 B | 17 226 586 B | **−750 886 B** |
| tgz | 46 202 137 B | 41 242 960 B | **−4 959 177 B（−10.73%）** |

**过程中修掉 4 处 R-17/R-20 遗留缺陷**（提交 `20f8df20` / `da6cbc63`）：
`build/next/standalone.ts:18` 的已删 preload 条目、`dsh-stage-slim-app.mjs:463` 与
`:218` 的 minifier 脆弱匹配与已删变量引用、`probe-packaged-boot-assets.test.mjs` 的四处同类断言。

## 4. 人工环节与已裁决项（真机项须业主手动关闭）

### 4.1 真机烟测（三项）

| # | 项 | 为什么代理不能关 |
|---|---|---|
| 1 | **approval slots** | 需要真实 DSH Host + 人工点击审批按钮，确认 slot 挂载与回执 |
| 2 | **sidebar-right `StartLauncherButton`** | 需要目视确认按钮位置、尺寸与点击行为 |
| 3 | **theme portal** | 需要目视确认浮动层主题根与 body token 隔离 |

### 4.2 已裁决项（不是「未关闭」，是已定性）

| ID | 处置 | 归属 |
|---|---|---|
| BLOCK-07R → **BLOCK-07S** | R-21 转 **DEFER / S5 候选**（不新增协议条目） | 已由业主 2026-12-14 裁决 |
| BLOCK-08R → **BLOCK-08S** | `contrib/chat` 降级为**接口级剥离待办 / S5 候选**（三条件已落地） | 已由业主 2026-12-14 裁决 |
| BLOCK-09 / BLOCK-09R | 「六份交付物」改判为 AL `交付物 /` 前缀全落实 | 已裁决 |
| AL-040 | `ChatUpdateRequiredView` 判**不搬迁** | 已裁决 |

### 4.2a 仍需业主动作（唯一真正未关闭的）

| ID | 内容 |
|---|---|
| AL-009 | R-12 脚本已就绪，`node packages/host/scripts/write-profile-dependency.mjs --apply` 由业主执行一次 |

### 4.3 体积（已实测，不再是「未证实」）

BLOCK-10R 已完成重建，S3 的体积收益已入账：**主 chunk −750 886 B；tgz −4 959 177 B（−10.73%）**。
取数命令见 §3A。此前「未证实」的表述作废。

### 4.4 S5 候选的启动条件

| S5 项 | 启动前提 |
|---|---|
| R-21 自带 webview 退役 | DSH 侧把 `openTabFromTarget` 暴露成 controller 或 route |
| `contrib/chat` 骨架整体剥离 | 解决 **43 个 `chat/common` 模块 / 205 个符号**的编译期依赖（须重写 tasks/terminal/debug/notebook 的 chat 耦合） |

## 5. 结论

**机械门禁全绿（11 项全部 exit 0）。S2 与 S4 全部条目已落实；S3 的 R-20/R-23 已落实，R-21/R-22 因条款内在冲突降级为部分落实并留有 BLOCK 记录。**

AL 台账：**49 条 = 已落实 45 / 部分落实 4 / 未开工 0**。4 条部分落实各带明确归属
（AL-009 → 业主一条命令；AL-032 → BLOCK-07S DEFER；AL-033 → BLOCK-08S 接口级剥离待办；AL-040 → 已裁决不搬迁）。

按完成判据逐条比对：

| 判据 | 状态 |
|---|---|
| AL 台账无「未开工」 | ✅ 0 条 |
| 无停留超过一轮的「部分落实」 | ⚠️ 4 条，**均对应已记录的阻断/裁决/业主动作**：AL-009（R-12 仓外动作）、AL-032（DEFER）、AL-033（接口级剥离待办）、AL-040（已裁决不搬迁） |
| S2/S3/S4 全部条目有归宿且各带证据 | ✅ |
| 九类台账与实物双向可核 | ✅ `--check` 通过 |
| 交付物（AL-014..017 全已落实，BLOCK-09R 口径） | ✅ |
| `dsh:quality` 全绿 | ✅ （102 probes） |
| S3 体积实测入账 | ✅ 主 chunk −750 886 B；tgz −4 959 177 B（−10.73%） |
| 两笔提交落地且 A 笔可机械识别为纯追平 | ✅ `--ref d6691fcd` |
| 真机项由业主手动关闭 | ⏳ **未关** |

### 5.1 业主答复（2026-12-14）

| 项 | 答复 |
|---|---|
| 真机 3 项 | **「我还没验，稍后告诉你」** —— 保持待验，代理不代关 |
| AL-009 | **「暂不执行」** —— 保持现状，命令已写在台账 |
| 4 条部分落实的定性 | **「接受当前定性」** —— 即认可 AL-009/032/033/040 为「已裁决到终点」，不算未完成 |

### 5.2 结论

**按业主答复，「完成判据」中除「真机项由业主手动关闭」外，其余 7 条全部满足。**

| 判据 | 状态 |
|---|---|
| AL 台账无「未开工」 | ✅ 0 条 |
| 无停留超过一轮的「部分落实」 | ✅ 业主已接受 4 条定性（见 5.1） |
| S2/S3/S4 全部条目有归宿且各带证据 | ✅ |
| 九类台账与实物双向可核 | ✅ `--check` 通过 |
| 交付物（AL-014..017，BLOCK-09R 口径） | ✅ |
| `dsh:quality` 全绿 | ✅ 102 probes |
| 两笔提交落地且 A 笔可机械识别为纯追平 | ✅ `--ref d6691fcd` |
| **真机项由业主手动关闭** | ⏳ **业主明确表示稍后验** |

**结论：机械与文档层面已全部收口；V 阶段的最终关闭仅差真机 3 项。**
业主已确认「稍后告知」，故本报告保持 **未关闭** 状态，等待真机结果。
