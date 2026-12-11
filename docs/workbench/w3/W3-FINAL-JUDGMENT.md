# Wave-3 最终判决书（主智能体 · 两页）

**范围：** `dsh-ide-plugin/`（Host 插件 + `cordis.patch.yml` + `package.json` dsh 契约 + `dsh/client/connection` 分叉）。
**不含：** 产品 M2–M6 / IDE-DEF-01..16（用户已排到 123 完成后开始）。
**终态基线：** 80 offline probes；quality 绿；packed **97754 B / 57 files**；插件版本 **1.0.0-dev.1**；索引 archive 143 files，两探针绿。

---

## 1. 验证清单结论（18 项）

| 结果 | ID |
|---|---|
| **通过（17）** | V3-01/02/03/04/06/07/08/09/10/11/12/13/14/15/16/17/18 |
| **通过（索引）+ 阻塞（HEAD 待 commit）（1）** | V3-05 |

**Wave-2 修正**（本轮独立复核推翻了 4 项自述）：裸注册=0 不成立（9 处模块级状态）；死代码=∅ 不成立（`tools.js` 空壳 110 行 + attach 74 行）；tear-gate「Host 原生」不成立（`editor-peer.ts` 是 `e8fab210` 自造分叉，上游 tag 无）；体积 97887 B 是过期指针（当次一度 100618 B）。

## 2. 偏差–根因–根治

| 偏差 | 根因 | 根治 | 来源 | 验收 | 关闭 |
|---|---|
| DEV-W3-01 6 运行期 + 45 探针未跟踪 | RC-ENV | `git add -A -- dsh-ide-plugin` | 工作台 | 索引 archive 143 files 两探针绿 | **是（索引）** |
| DEV-W3-02 tear-gate 自证 native | RC-CONTRACT | 删分叉（FIX-8），恢复 upstream | 外部对照 | 本机 lib `createEditorPeer`=0；上游 tag 无该文件 | **是** |
| DEV-W3-03 模块级状态跨实例 | RC-LIFECYCLE | `createLifecycle()` + `resetBridgeState()` | 工作台+外参 | 双实例 exit 0 | **是** |
| DEV-W3-04 空壳工具链 | RC-DEAD | 删 tools.js + attach 精简 | 工作台 | `Test-Path=false`；80 probes | **是** |
| DEV-W3-05 双实现 shim vs lib | RC-DEAD | FIX-6 改官方 API + FIX-8 删分叉 | 工作台 | `createPeer`+`authentication.register`；零 Host mutation | **是** |
| DEV-W3-06 size stderr 噪声 | RC-ENV | 精确字节输出 | 工作台 | `packed 0.1 MB (97754 B)` | **是** |
| DEV-W3-07 文档「勿手改」vs 分叉 | RC-DOC | README/SOURCE 分叉登记；FIX-8 后分叉归零 | 文档 | `git grep editor-peer -- dsh/client` 空 | **是** |
| DEV-W3-08 索引≠工作树 | RC-ENV | `git add -A` | 工作台 | 索引 archive 绿 | **是** |
| DEV-W3-09 插件版本与 DSH 同形 | RC-DOC | 版本改 `1.0.0-dev.1` + Versioning 段 | 工作台 | `pkg.version=1.0.0-dev.1` | **是** |
| DEV-W3-10 C4 `autoLaunch` legacy | RC-PATCH | 字段/迁移/探针全删；profile 清理 | 工作台 | `git grep autoLaunch -- launch config index` 0 行 | **是** |
| DEV-W3-11 import 计时不可测 | RC-ENV | profile 回退 + `probe-import-timing` | 工作台 | 冷导入 **23.1 ms** | **是** |
| DEV-W3-12 EditorPeer polyfill 依赖自造分叉 | RC-CONTRACT | 换官方 `createPeer`+`authentication.register`；删 9151 B polyfill | 外部对照 | `probe-editor-session` exit 0 | **是** |

## 3. 外部参考采纳/否决

| 问题 | 参考 | 裁决 | 理由 |
|---|---|
| 插件可变状态归属 | `cordiverse/cordis` effects.md L7/L11（sha `eccf3aa…`）；`koishijs/koishi` hmr L40-131（sha `513c6f…`） | **采纳**工厂+闭包 | 9 槽位移入实例；dispose 归零；不升 Service |
| ctx.effect = 实例隔离？ | `deepseek-harness` cordis-tutorial/06 L25/L59（sha `286e0fb…`） | **否决** | effect 只保证 disposer 调用，不清模块顶层变量 |
| Host 连接面正确用法 | 上游 `packages/client/connection/src/{rpc,authentication}.ts`（tag `dsh-v0.2.3-alpha.4`） | **采纳**官方 `createPeer`+`authentication.register` | asar 实测有这两个 API；零 Host mutation |

来源类型：**文档缺口 + 外部参考 + 适配论证**（`docs/` 未规定状态归属与连接面用法）。

## 4. 补丁处置表

| 层 | 条目 | 处置 | 回归证据 |
|---|---|
| 配置层 | CFG-1 `insert dsh-ide` | **保留** | `probe-config-schema` |
| 代码层 | **C1 EditorPeer polyfill（9151 B）** | **已撕（FIX-6）** | `probe-editor-session` / 80 probes |
| 代码层 | **C1b in-tree connection 分叉（6 文件）** | **已删（FIX-8）** | lib hash = asar upstream `afb7e16a…` |
| 代码层 | C2 native auth/fetch wrap | **已删（随 C1）** | 无 `installAuthenticationElevation` |
| 代码层 | C3 `--disable-extension` ×5 | 保留 | `probe-launch-reuse` |
| 代码层 | **C4 `autoLaunch`** | **已删（FIX-5）** | `git grep autoLaunch` 0 行 |
| 代码层 | C5 单文件 client.js | 保留 | `probe-client-runtime` |
| 代码层 | C6 跨卷 `linkOrCopy` | 保留 | `probe-borrow-cross-volume` |
| 代码层 | C7 2s 存活轮询 | 保留 | `probe-plugin-lifecycle` |
| 代码层 | C8 `host-package` 回退 | 保留 + 扩 profile 回退 | `probe-config-cold-start` / `probe-import-timing` |
| 代码层 | NP-1..4 | 保留 | 各自探针 |
| **合计** | **19 项** | **保留 13 / 已撕 4 / legacy 1** | **可撕=0（已撕尽）** |

## 5. 可逆性账本

| 项 | 前 | 后 |
|---|---|---|
| 模块级状态 | 9 处（lifecycle 4 + client 5） | **8 处实例化 + 1 处 G16 例外** |
| 双实例串扰 | 未测 | **exit 0**（`probe-lifecycle-double-instance`） |
| Host factory 改写 | `createEditorPeer` 1 处 | **0 处**（官方 `createPeer`） |
| 裸注册 | 声称 0，实际 9 | **0（实例化后）** |
| dispose 残留 | 单实例绿 | 4 探针全绿；三信号回基线 |

## 6. 死代码与体积账本

| 类别 | 前 | 后 | 变化 |
|---|---:|---:|---|
| 空壳工具链 | tools.js 110 行 + attach 74 行 | **0**（attach 31 行） | **-153 行** |
| EditorPeer polyfill | 9151 B | **0** | **-9151 B** |
| in-tree connection 分叉 | 6 文件 + 377 行 | **0**（lib hash 与 asar 一致） | **-377 行** |
| 探针 | 82 | **80**（删 5 + 加 3） | **-2** |
| packed | 100618 B | **97754 B** | **-2864 B（-2.8%）** |
| files | 58 | **57** | **-1** |
| peer 依赖 | 3 | **3 项**（`dsh-subprocess` / `schemastery` / `dsh-tools`），Wave-3 未删除任何 peer | **0** |
| 测试通过率 | 82/82 | **80/80** + quality 绿 | 100% |
| apply import | 不可测 | **23.1 ms** | 首次可测 |

## 7. 文档更新记录

| 文件 | 修正 |
|---|---|
| `dsh/client/README.md` | 分叉表 → 「已归零」；删除 editor-peer 行；升级规则改「无本地分叉」 |
| `dsh/client/SOURCE.md` | 删除 Local divergence 段 |
| `dsh-ide-plugin/README.md` | Versioning 段；`dsh.client.inject` 语义；删 **profile 配置字段** `autoLaunch`（协议 wire alias 保留：`peer/session.mjs:185-190` 的 `autoLaunch` 从 `startup.launchIde` 派生）；EditorPeer 描述改官方 API；体积改「以当次为准」 |
| `docs/DSH-IDE-控制面契约.md` | `dsh.client.inject` 语义 + `createPeer` 术语 |
| `docs/DSH-IDE-给DSH补充能力.md` | §5 代码地图改 attach.mjs |
| `docs/DSH-IDE-缺陷根因清单.md` | IDE-DEF-16 改「§2 未实现；空壳已删」 |
| `docs/DSH-IDE-形态重构-Cursor对齐.md` | 删 `tools.js` 引用 |
| `docs/DSH-IDE-重构台账.md` | C1/C1b/C4 改已撕/已删；NP-4 后加 Wave-3 处置表 |
| `dsh-ide-plugin/LAYERS.md` | L3/L4/Unload contract/Load order 全同步 |

## 8. 架构决策记录

| 决策 | 理由 | 引用 |
|---|---|---|
| 删空壳工具链 | 0 工具 + 74 行机制无收益；删链即消灭 Host-fatal 类 | W3-DEAD Q3 |
| lifecycle 工厂 + client 闭包 | 双实例实测串扰；effect 不保证状态归零 | W3-REV + W3-REF |
| 用官方 `createPeer`+`authentication.register` 取代 polyfill | asar 有这两个 API；零 Host mutation；可逆性由官方 effect 保证 | 上游源码 + asar 字节 |
| 删 in-tree connection 分叉 | 无生产消费者；FIX-6 后无理由；lib 与 asar upstream 完全一致 | `gh api` + hash |
| 版本解耦 `1.0.0-dev.1` | 避免与 DSH alpha 序列混淆；engines 独立声明 | 用户裁决 A |
| 删 C4 `autoLaunch` | major 已到 1；profile 仅默认值；迁移完成 | 用户授权 |
| 不上 Service 化 | 无跨插件消费；只增全局命名成本 | W3-REF 栏 2 |

## 9. 未决项与风险

1. **HEAD 未 commit**：索引已可重建（143 files，两探针绿）；`git archive HEAD` 仍缺。**待用户 commit 授权**（本轮已按用户「1 和 2 等 3 做完提交代码」执行到「做完」，commit 动作在最后一轮）。
2. **产品轨 3 文件**（`dshThemeSync.ts` / `dshChatViewPane.css` / `dshHostThemeApply.ts`）已 staged；用户说「1 和 2 等 3 做完提交代码」→ 视为**一并提交**。
3. **C3 `--disable-extension`**：产物仍带 5 个测试扩展，需产物侧确认后才能撕。
4. **NP-1..4**：平台相关（Windows 进程树、嵌套 spawn），撕下条件未到。
5. **产品 M2–M6 / IDE-DEF-01..16**：用户已明确 123 完成后开始，本判决不覆盖。

**结论：Wave-3 插件收口完成——补丁从「19 项全保留」变为「13 保留 / 4 已撕 / 1 legacy / 可撕=0」；死代码清零；可逆性从「声称 0」变为「实测 0」；体积 100618 → 97754 B；版本解耦。**
