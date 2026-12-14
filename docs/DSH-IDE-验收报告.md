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
| S2 | R-19 干净包标记 | 已落实 | `d19f7f15`；tgz **51 482 458 → 46 202 137 B（−5 280 321 B / −10.26%）**，文件 3 782 → 2 800（实测） |
| S3 | R-20 浏览器三目录 | 已落实 | `01b5282d`（169 文件 / −44 629 行）；playscript-core 退役；闸 3 产物符号全 0 |
| S3 | R-21 simple-browser | **部分落实** | BLOCK-07R 裁决 A；webview 未退役（落点命令随 R-20 消失） |
| S3 | R-22 chat 骨架 | **部分落实** | BLOCK-08R 裁决 B；删 inlineChat + 终端 chat 面；**保留 inlineCompletions**；chat 全删闭包 1 853 文件 |
| S3 | R-23 chatAgentTools | 已落实 | `b55daddd`（122 文件，含 114 删除） |
| S4 | R-24 九类台账 | 已落实 | `59603f19`；JSON 真相 + MD 渲染，接入门禁 |
| S4 | R-25 stock 门禁 | 已落实 | `547a7f68`；137=137；反证测试通过 |
| S4 | R-26 同步脚本 | 已落实 | `38f7e435`；名单由 lib-manifest 生成，Ref 对齐 v0.3.0-alpha.1 |
| S4 | R-27 探针归组 | 已落实 | `67255b98`；四组接入 dsh:quality |
| S4 | R-28 文档收口 | 已落实 | `7584980a`；三份文档路径对齐，R-05 结论撤回 |

**AL 台账**：49 条 → **已落实 45 / 部分落实 4 / 未开工 0**。

## 3. 六份交付物

| # | 交付物 | 状态 |
|---|---|---|
| 1 | 逐路径对账表（R-14） | `.build/r14-plan/逐路径对账表.md`（737 行平账） |
| 2 | 前端分叉登记（R-04） | `docs/前端分叉登记.md`（§1 清单 + §4 改动性质 48/48） |
| 3 | 九类台账（R-24） | `docs/DSH-IDE-台账.md`（机器生成，377+ 行） |
| 4 | stock 补丁清单 | `docs/DSH-IDE-stock补丁清单.md`（137 文件全登记） |
| 5 | 死代码与冗余依赖清理表 | `docs/死代码与冗余依赖清理表.md`（新增；只读核验 10 PASS / 3 FAIL→已修正） |
| 6 | 验收报告（本文件） | `docs/DSH-IDE-验收报告.md` |

## 4. 未关闭项（必须由业主手动关闭，代理不得代关）

### 4.1 真机烟测（三项）

| # | 项 | 为什么代理不能关 |
|---|---|---|
| 1 | **approval slots** | 需要真实 DSH Host + 人工点击审批按钮，确认 slot 挂载与回执 |
| 2 | **sidebar-right `StartLauncherButton`** | 需要目视确认按钮位置、尺寸与点击行为 |
| 3 | **theme portal** | 需要目视确认浮动层主题根与 body token 隔离 |

### 4.2 阻断类未关闭项（各有 BLOCK 记录，非「部分落实」可掩盖）

| ID | 内容 | 待谁 |
|---|---|---|
| BLOCK-07R | R-21 自带 webview 未退役（DSH 侧无 openBrowserTab 命令；ui-sidebar-browser 是 junction） | 业主决定是否补 DSH 侧命令通道 |
| BLOCK-08R | R-22 的 `contrib/chat` 整体未删（闭包 1 853 文件，触及 tasks/terminal/debug/notebook 主干） | 业主决定是否接受 narrow 为终态 |
| AL-009 | R-12 脚本已就绪，仓外动作（打包/安装）待业主执行 | 业主 |
| AL-040 | `ChatUpdateRequiredView` 一处判不本地化（已裁决不搬迁） | 已裁决，记录即可 |

### 4.3 体积未证实项

`tgz` 在本轮 S3 删除后**未重新打包**（D-12：本机无 electron 类型，`gulp compile` 不可用）。
R-20 / R-22 / R-23 的体积收益一律记「未证实」，不以源码行数或依赖目录体积折算。
R-19 的 `−5 280 321 B` 是**真实重打实测**，不受此限。

## 5. 结论

**机械门禁全绿，S2 与 S4 全部条目已落实；S3 的 R-20/R-23 已落实，R-21/R-22 因条款内在冲突降级为部分落实并留有 BLOCK 记录。**

按完成判据逐条比对：

| 判据 | 状态 |
|---|---|
| AL 台账无「未开工」 | ✅ 0 条 |
| 无停留超过一轮的「部分落实」 | ⚠️ 4 条，均对应已记录的阻断或业主动作 |
| S2/S3/S4 全部条目有归宿且各带证据 | ✅ |
| 九类台账与实物双向可核 | ✅ `--check` 通过 |
| 六份交付物齐全 | ✅ |
| `dsh:quality` 全绿 | ✅ |
| 两笔提交落地且 A 笔可机械识别为纯追平 | ✅ `--ref d6691fcd` |
| 真机项由业主手动关闭 | ⏳ **未关** |

**因此本报告不能宣告「已完成」**：真机 3 项与 2 个 BLOCK 仍需业主裁决/手动关闭。
