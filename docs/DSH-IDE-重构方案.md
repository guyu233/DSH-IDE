# DSH-IDE 重构方案

> 配套文档：[`architecture/DSH-IDE-架构文档.md`](architecture/DSH-IDE-架构文档.md)（架构唯一权威源）。本文只列重构任务、波次、依赖、门禁与验收口径；**本方案不施工**，任务落地顺序与改动范围以本文为准。
> 基线：`HEAD=3a5daa59`（2026-12-12）；本轮：2026-12-13。
> 验收原则：真机验收由用户手动关闭，禁止代理伪造；每完成一项实测四组体积数字（tgz / app / 主 chunk / 原生件）。
> **落地状态（2026-12-14）**：S0～S4 与 S1.5（R-29 / R-31 已落实，R-30 主体 P2-c 已落实、P2-d 收尾中）均已推进；台账同步。

---

## 1. 目标与范围

### 1.1 目标

1. 把单 bundle 插件 + Code-OSS 壳，重构为 **Host 模块 / IDE 模块** 两进程边界（架构 §2、§3）。
2. 建立 **改动层** 机制，把对 vendored 上游的改动收敛到独立目录，消除“同步即丢改动”（架构 §9.5）。
3. 接管壳：删除自维护的 `compose-shell`，用改动层改造 `AppFrame`（架构 §9.4）。
4. 拔掉三组上游双实现中冗余的 VS Code 侧：浏览器、聊天骨架、chat agent 工具（架构 §10）。
5. 上游台账与门禁收口，使后续上游升级可定位、可合并、可回归（架构 §9.7、§12）。

### 1.2 不在本次范围

- 终端借用 DSH pty（已否决，架构 §10.4）。
- 新功能、新界面、新命令面；只做结构、裁剪与收口。
- 协议兼容窗口、双插件形态、第三类共享资产区（见 §5 否决记录）。

---

## 2. 不变量（任何波次不得违反）

| # | 不变量 | 出处 |
|---|---|---|
| I1 | 两侧代码不得互相 import；边界由原生 lint 兜底 | 架构 §2.2 |
| I2 | 不共享运行时对象、单例、内存缓存、事件总线；共享物只有磁盘文件与 HTTP | 架构 §2.2 |
| I3 | 一切交互落在协议 8 齿内；新增交互先加齿 | 架构 §5 |
| I4 | Host 故障只作废本插件 fiber，不拖垮 Desktop Host | 架构 §7.4、§8 |
| I5 | 共存基线 B1/B2/B3：Desktop DSH、兄弟插件、IDE 内 DSH 界面三者可用 | 架构 §8 |
| I6 | 故障态不改写 profile 配置；不自动重启；保留最近 3 次故障记录 | 架构 §7.3 |
| I7 | 借用只在 apply 期物化；运行期只验戳；清单是唯一真相源，env 是唯一跨进程通道 | 架构 §6.1、§6.3 |
| I8 | 接管渲染，不接管服务：`ctx.layout` 等官方服务面不得重写 | 架构 §9.4 |
| I9 | 真机验收项由用户手动关闭 | 架构 §1.2 |

---

## 3. 波次总览

```
S0 只读清点 ──► S1 结构边界 ──► S1.5 模块物理成型 ──► S2 壳接管与改动层
                    │                  │                     │
                    └──────────► S3 上游裁剪 ◄───────────────┘
                                       │
                                       ▼
                                  S4 台账收口
```

| 波次 | 主题 | 前置 | 主要产物 | 门禁 |
|---|---|---|---|---|
| S0 | 只读清点，不动代码 | 无 | import 图、迁移清单、探针归组、分叉登记、通路结论 | 无代码改动；产出可审阅 |
| S1 | 两模块结构边界 | S0 | `packages/host`、`packages/ide` 薄壳、边界 T1 探针、协议生成、borrow 单入口、catalog 拆分 | boundary-lint T1 绿；host-offline 探针全绿 |
| S1.5 | 模块物理成型（P2） | S1 | 边界 T2 原生 lint、引擎源迁入 `packages/ide/`、路径基准与 workspace 同步 | T1 + T2 双绿；构建链可解析；5 项解析设施留根已取证 |
| S2 | 壳接管与改动层 | S1 | overlay 三件套、改动包迁入（逐文件 sha256 实测 13 包 / 45 文件，见 R-14）、AppFrame fork、拆 compose-shell、壳回归探针 | overlay-verify 全绿；ide-build 全绿 |
| S3 | 上游裁剪 | S0（R-01/02/05） | 浏览器 / chat / chatAgentTools 移除；simple-browser 改造 | joint-live 全绿；体积四组数字入账 |
| S4 | 台账收口 | S2、S3 | 台账生成器、stock 门禁、同步脚本修复、探针归组落地 | 全部门禁组全绿；台账与实物双向可核 |

S2 与 S3 互不依赖，可并行；S4 必须在两者之后。

---

## 4. 任务清单

### S0 · 只读清点（不写代码）

| 编号 | 任务 | 文件级目标 | 产出 | 依赖 |
|---|---|---|---|---|
| R-01 | 上游聊天 / 浏览器 / 终端 import 图 | 遍历 `contrib/chat`、`platform/chat`、`inlineChat`、`inlineCompletions`、`contrib/browserView`、`platform/browserView`、`services/browserView`、`terminalContrib/chatAgentTools` 的反向 import；列出仍可达入口、空转桩、被 DSH 侧引用的服务 | import 图 + 可达入口表 | 无 |
| R-02 | chat 本地改动文件迁移清单 | 核对架构 §10.5 所述约 15 个含真本地标记的 chat 文件，逐个标注：随上游删除 / 迁移到 `contrib/dsh` / 重写 | 迁移清单表 | R-01 |
| R-03 | 100 个探针归组 | 逐项归入 host-offline / ide-build / joint-live（架构 §12）；标出缺失的边界、台账、壳探针。计数口径（工作树实测）：`dsh-ide-plugin/scripts/` 下 `probe-*.test.mjs` 共 **100** 个；`scripts/dsh-probe-plugin.mjs` skip 表 5 项；离线门禁实跑 **97**。归组结果见 `docs/探针归组表.md` | 探针归组表 | 无 |
| R-04 | 现有前端分叉登记 | 登记改动包的文件、标记、基线 commit、改动性质；口径为逐文件 sha256 对 pristine 上游（2026-12-13 实测 13 包 / 45 文件，原「11 包 35 文件」为 grep 口径，见台账 D-04） | 分叉登记表（`docs/前端分叉登记.md`） | 无 |
| R-05 | DSH 浏览器外部导航通路验证 | 核实 `ui-sidebar-browser` 是否接受“打开指定 URL 并导航”的外部指令；不通则给出替代方案 | 通路结论（架构 §10.2 前提） | 无 |

**S0 验收**：所有产出为只读分析；不改任何源码；R-01/02/05 结论作为 S3 的开工依据。

### S1 · 结构边界

| 编号 | 任务 | 文件级目标 | 门禁 / 验收 | 依赖 |
|---|---|---|---|---|
| R-06 | 插件整体迁入 `packages/host` | 现 `dsh-ide-plugin/` 全量迁入；保持 `index.js`、`config.mjs`、`catalog/ launch/ peer/ agent/ shared/`、`cordis.patch.yml`、`package.json`、`scripts/` | 【已落实】包解析与注入路径不断；probe-boundary-closure / probe-config-cold-start 绿 | R-03 |
| R-07 | `packages/ide` 薄壳 | 建 `packages/ide/package.json` + 构建入口；引擎暂留根 `src/`，以相对路径引用（P1） | 【已落实·薄壳】构建链可解析；P2 物理搬迁见 R-30 | R-06 |
| R-08 | 边界原生 lint | 加 `no-restricted-imports`：`packages/ide` 不得引用 `packages/host`，反之亦然；排除协议生成产物 | 【部分落实】T1 静态探针已绿；T2 原生 lint 由 R-29 落地（`b91f012b`） | R-06、R-07 |
| R-09 | 协议真源生成 | 以 `dshProtocol.ts` 为唯一真源，生成插件侧 `peer/paths.mjs`；删除手工镜像；生成步骤进构建链 | 两侧类型/常量一致；协议探针绿 | R-06 |
| R-10 | borrow 服务单入口 | `DshBorrowService` 只在主进程维护一份；启动读一次、校验一次，env 快照投影到界面进程；移除界面侧重复读取（架构 §6.3） | audit-borrow 区分 `borrowed` / `shipped`；无直读 `DSH_IDE_BORROWED_*` | R-06 |
| R-11 | `catalog/client.js` 拆分 | 七簇拆分（BLOCK-02 裁决 D，接缝经实测落到声明边界）：`00-prelude` 1–53 / `10-i18n` 54–134 / `20-workspace-launch` 135–328 / `30-catalog-ui` 329–858 / `40-composer` 859–1365 / `50-face-dnd` 1366–1763 / `60-bridge-apply` 1764–2207。分片落在 `catalog/src/`，`catalog/client.js` 变生成物；节名与顺序**只写在** `scripts/build-catalog-client.mjs` 的映射表里，分片内不加任何标题注释。**约束**：拼接符单个 `\n`；分片按整行切、行尾不带换行；验收 `git diff --no-index` 0 差异 + 同源码二次构建 sha 相同。**D 类更正**：原「菜单注册 / 组件行与开关 / 健康码展示 / __DSH_IDE__ 桥」四份职责为假前提——`health` 在 `packages/host/catalog` 命中 **0** 处，该职责在本仓不存在；菜单是文案散布（DICT 的 label、组件行 title、installBridge 注册点），非可切分职责块 | L1 边界探针绿；菜单与组件行行为不变 | R-06 |
| R-12 | 修 pnpm 盲区 | 把 `dsh-ide` 写进 profile `dependencies`，插件落点纳入包管理器管辖（架构 §6.9#3） | 一次 `pnpm install` 后插件不被清掉 | R-06 |

**S1 验收**：host-offline 探针全绿；`packages/host` 与 `packages/ide` 在包与引用权限上成立；无跨模块 import。

### S1.5 · 模块物理成型（P2）

> 前置 S1。把「薄壳 + 根目录引擎」变成两个对等包，并把边界兜底从 T1 探针升到 T2 原生 lint。对应架构 §3.1 归属分类、§3.2 P2 子步骤。**本波已基本完成**，状态见各行。

| 编号 | 任务 | 文件级目标 | 门禁 / 验收 | 依赖 |
|---|---|---|---|---|
| R-29 | 边界 T2 原生 lint | `eslint.config.js` 加 `no-restricted-imports`，`packages/ide` ↔ `packages/host` 双向禁 import，规则同时覆盖相对路径与 bare specifier；排除协议生成产物 `packages/host/peer/paths.mjs`；补反证探针 | 【已落实 `b91f012b`】`probe-boundary-lint.test.mjs` 实测 4/4 跨模块 import 为 lint error；`eslint.config.js` +90 行 | R-06、R-07 |
| R-31 | 路径基准与配置同步 | 普查 tsconfig / eslint / oxlint / gulp / `build/` 脚本 / `.vscode/tasks.json` / 根 `package.json` 74 个脚本 / `.eslint-allowed-*` / `pnpm-workspace.yaml` glob；`packages/ide` 入 workspace | 【已落实 AL-051 `2d9bb9a7`】`docs/S1.5-P2a-路径基准普查表.md` 539 行；build 侧配置同步 | R-29 |
| R-30 | P2 物理搬迁 | 按架构 §3.1 分类把引擎源迁入 `packages/ide/`；逐目录 `git mv` 保历史 | 【P2-c 已落实 `e2e7e9b8`：11,231 文件 / 11,117 rename】P2-d 收尾另记；**5 项资产经实测留根不迁**（`dsh/` `vendor/` `native/` `client.js` `preload-app.cjs`，见台账 D-13 / D-14） | R-29、R-31 |

**S1.5 验收**：引擎源在 `packages/ide/`；跨模块 import 由原生 lint 拦截且反证通过；构建链在新布局下可构建；5 项构建期解析设施留根并以台账记录理由。

### S2 · 壳接管与改动层

| 编号 | 任务 | 文件级目标 | 门禁 / 验收 | 依赖 |
|---|---|---|---|---|
| R-13 | 改动层目录骨架 | 建 `dsh/vendor/client/`（只读上游）、`dsh/ide-overlays/`、`dsh/client/`（生成物）；`client-overlays.json` 记录包、文件、基线 commit、指纹、分级 | 四步流程可跑：sync → overlay → build → verify | R-07 |
| R-14 | 13 个改动包迁入 overlay | 按 `docs/前端分叉登记.md` 实测（逐文件 sha256 对 pristine 上游，13 包 45 文件：39 改 + 6 增）把改动文件移到 `ide-overlays/`，清单见 `dsh/ide-overlays/client-overlays.json`；`client/` 可重建。原「11 个包」是 grep 标记串的产物，且漏 2 包、误判 6 包（台账 D-04） | 生成物与现状逐文件一致；`verify-client-overlays` 标记齐全；`probe-client-lib-freshness` 绿 | R-13、R-04 |
| R-15 | 编译后字节补丁上移 | 三个 `_patch-*-libs.mjs` 的改动上移到源码级；`patch-client-env-defines.mjs` 的 `{}.DSH_CLIENT_*` 问题从构建配置根修；删除产物层补丁（架构 §9.5 清理项）。**已落实**：四个脚本经核验本就只读（0 处 `writeFileSync`），合并为 `scripts/verify-client-overlays.mjs`；唯一仍在写产物的 `_tmp-patch-nav-lib.mjs` 删除（其修复已在 `ui-workspace/src/client/navigation.ts:647/658/574`） | 全仓无 `_patch-*` / `patch-client-env-defines` / `_tmp-patch-nav-lib` 引用；`verify-client-overlays` 全绿且断言 0 处字节补丁 | R-14 |
| R-16 | AppFrame fork 接管 | `ui-layout/AppFrame.tsx` 整文件改为 portal 渲染器（`fork`）；`index.ts` 保留官方注册只改渲染出口（`patch`）；css 只留填充/滚动（`patch`）；`ui-layout` 恢复产出 `lib/` 并进 `lib-manifest`；保留 `ctx.layout` 服务面 | 六个槽位齐全；`ctx.layout` 正常报告；壳回归探针绿 | R-14 |
| R-17 | 拆除 compose-shell | 删 `dsh/client/compose-shell/`；删 `build-compose-shell.mjs`；移除 `build-dsh-client.mjs`、`dsh-quality.mjs`、`dsh-stage-client-runtime.mjs`、`dsh-stage-slim-app.mjs`、`overlay-dsh-client-into-source.mjs` 中的特例与清单条目；重写 `CLOSURE.md` / `README.md` 相关段落（架构 §9.4 拆除清单） | 无 compose-shell 残留引用；ide-build 绿 | R-16 |
| R-18 | 壳回归探针 | 新增探针：三列宽度、portal 挂载点、六槽位齐全、`ctx.layout` 报告、`shell.overlay` 的 `SessionDrop` 链路 | overlay-verify 组全绿 | R-16 |
| R-19 | 干净包来源标记 | `lib-manifest` 加 `source: 'host' | 'in-tree'`；约 40 个未改动包标 `host`，运行时从宿主读取通路打通；改动包标 `in-tree` | host 包不进包；宿主读取失败有明确降级码；体积估算复核 | R-16 |

**S2 验收**：overlay-verify 全绿；`dsh/client` 为生成物不可手改；壳行为与现状一致；`ui-layout` 自带产物。

### S3 · 上游裁剪

| 编号 | 任务 | 文件级目标 | 门禁 / 验收 | 依赖 |
|---|---|---|---|---|
| R-20 | 浏览器三目录移除 | 删 `contrib/browserView`、`platform/browserView`、`services/browserView`；拆 `workbench.desktop.main.ts:177`；退役根依赖 `playwright-core`（12.1 MB / 109 文件） | 无 playwright import；browserView 散文件清除；joint-live 绿 | R-01 |
| R-21 | simple-browser 改造 | `externalUriOpener` 落点从自带 webview 改为打开 DSH 浏览器 tab；保留 `simpleBrowser.show` 命令 id；自带 webview 退役；按 R-05 通路结论落地 | 外链仍不回落系统浏览器；命令 id 与快捷键绑定不断 | R-05、R-20 |
| R-22 | chat 骨架移除 | 删 `contrib/chat`、`contrib/inlineChat`、`contrib/inlineCompletions`；拆 `workbench.desktop.main.ts:193`；清 `contrib/dsh/browser/dsh.contribution.ts:28-37` 的 DI 桩；按 R-02 清单迁移本地改动文件 | 无 `IChatService` / `ILanguageModelToolsService` 残留引用；`DshChatViewPane` 接管 `ChatViewId` | R-02、R-01 |
| R-23 | chatAgentTools 连带清理 | 删 `terminalContrib/chatAgentTools`；清 `terminalContribExports.ts:44-86` 相关枚举与 `terminalChatAgentToolsConfiguration` 节点；清 `browserTools.contribution.ts` 引用（架构 §10.3） | 终端设置项无悬空引用；终端基础功能不受影响 | R-22、R-20 |

**S3 验收**：joint-live 探针全绿；四组体积数字入账；删除目录无本地改动被误删（对照 R-02）。

### S4 · 台账收口

| 编号 | 任务 | 文件级目标 | 门禁 / 验收 | 依赖 |
|---|---|---|---|---|
| R-24 | 台账生成器 | 脚本扫 `dsh/client`、`package.json` inject、peer 依赖、借用清单、`.build/dsh-source`、协议文件、`src/vs` stock 改动、运行时挂载，生成九类 JSON；MD 从 JSON 渲染（架构 §9.7） | 台账 ↔ 实物双向可核；fork/patch 必填原因与基线 | R-14、R-22 |
| R-25 | stock 登记门禁 | stock 目录出现 DSH 版权头但台账未登记 → 报红；门禁入 `stock-registry` 组 | 新增未登记 stock 改动被拦截 | R-24 |
| R-26 | 同步脚本修复 | 修 `sync-dsh-client.ps1` 默认 Ref 过时；包名单由清单生成取代硬编码 51 项（架构 §9.7 两处缺陷） | 不带参数同步不退回旧版本；名单与 82 子项一致 | R-24 |
| R-27 | 探针归组落地 | 按 R-03 归组落地；固化 `audit-borrow`、`audit-stock-ai` | 三门禁组 + 三个新增组全绿 | R-03、R-23 |
| R-28 | 文档收口 | 更新验收报告头部 SSOT 表述（架构文档为架构真源，验收报告只管验证）；清理 `AGENTS.md` 指向已归档路径的链接 | 文档间无矛盾；归档链接不指向现行文件 | R-24 |

**S4 验收**：全部门禁组全绿；台账九类齐全；上游升级可凭台账定位分叉点与基线。

---

## 5. 否决记录（不做，避免重复讨论）

| 方向 | 否决理由 | 出处 |
|---|---|---|
| 双 Cordis 插件（`dsh-ide` + `dsh-ide-runtime`） | 收益只是可单独停用 IDE 运行时，无使用场景；不引入第二插件 | 架构 §2 |
| 单包目录纪律替代进程边界 | 隔离靠自觉，不成立；必须进程边界 + 原生 lint | 架构 §2.2 |
| 故障自动重启 / 退避重启 | 现状单实例锁 + Host 退出钩子按“退出即清理”写；手动重试即可 | 架构 §7.3 |
| 协议 N/N-1 兼容窗口 | 单一消费方，不维护无人测试的兼容矩阵 | 架构 §4 |
| `dsh/client` 归 Host 插件 | 会复制一份 Desktop 已有前端，违反“能借不重复打” | 架构 §6.5 |
| 第三类“共享资产区” | 两模块制不变三模块 | 架构 §2 |
| 终端借用 DSH pty | 2.5 MB（5%）承担 shell integration / 延迟 / 归属 / 寿命四项代价，不划算 | 架构 §10.4 |
| chatAgentTools 拆出保留终端命令解析 | 相关设置无消费者；DSH agent 走自有 `terminalController` | 架构 §10.3 |
| 协议两份手工镜像 | 易漂移；改为单真源生成 | 架构 §5 |

---

## 6. 风险与缓解

| 风险 | 缓解 |
|---|---|
| `AppFrame.tsx` fork 后与上游长期分叉，合并成本高 | 基线 commit + 文件指纹；上游 diff 摘要；壳回归探针（R-16/R-18） |
| 裁剪删的是 chunk 内代码，静态体积算不准 | 每项重构建后对比主 chunk 前后差值，不按源码行数折算（架构 §10.5） |
| 干净包宿主读取带来 UI 被动漂移 | 严格锁步 + 协议不匹配拒启；`source: host` 标记可回退 `in-tree` |
| 拆包 / 迁移打断既有引用 | boundary-lint 静态拦截；探针归组全覆盖；S1 先于 S2/S3 |
| 借用件在 asar 布局下从未生效（现状缺陷 §6.9#2） | R-10 清单双向核对；audit-borrow 区分 `borrowed` / `shipped` |
| 上游升级时改动被覆盖 | 改动层目录隔离；`client/` 为生成物；台账登记基线 |

---

## 7. 任务-决策对照

| 架构决策 | 对应任务 |
|---|---|
| 两模块进程边界（§2、§3） | R-06、R-07、R-08 |
| 模块物理成型 P2 与归属分类（§3.1、§3.2） | R-30、R-31 |
| 边界 T2 原生 lint + bare specifier 覆盖（§2.2） | R-29 |
| 协议单真源生成（§5） | R-09 |
| borrow 主进程单入口（§6.3） | R-10 |
| 修 pnpm 盲区（§6.9#3） | R-12 |
| catalog 拆分（§9.8） | R-11 |
| 改动层三件套（§9.5） | R-13、R-14、R-15 |
| 壳接管 / 删 compose-shell（§9.4） | R-16、R-17、R-18 |
| 干净包宿主读取（§9.6） | R-19 |
| 浏览器移除 + playwright 退役（§10.2） | R-20、R-21 |
| chat 骨架 + chatAgentTools 移除（§10.3） | R-22、R-23 |
| 台账九类与 stock 纪律（§9.7） | R-24、R-25、R-26 |
| 门禁分组（§12） | R-03、R-27、R-25 |
| 文档 SSOT（§12#7） | R-28 |

---

**方案结束。** 波次开工前先完成 S0 只读清点；任一任务违反 §2 不变量即停止，回到架构文档核对。
