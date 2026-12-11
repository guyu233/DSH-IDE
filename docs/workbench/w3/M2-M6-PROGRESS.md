# M2–M6 执行记录（主智能体 · 2026-12-11）

## 1–3 已完成（前置）

| 项 | 结果 |
|---|---|
| 1. 版本解耦 | 插件 `1.0.0-dev.1`；`engines.dsh` 仍 `^0.2.3-alpha.4`；README 增 Versioning 段 |
| 2. commit | `5cb1a54a`（208 files, +15602/−2010） |
| 3. 上游源码裁决 | `gh api` 证 `dsh-v0.2.3-alpha.4` 无 `editor-peer.ts`；FIX-6 改官方 `createPeer`+`authentication.register`；FIX-8 删 in-tree 分叉；`lib/index.js` 哈希 = asar upstream `afb7e16a…` |

## M2 — 宿主盒布局根（G14）

### 已完成并有命令证据

**宽度轴 6/6 全绿**：

```
$ node scripts/dsh-adaptive-audit.mjs --port 9229
ok    Conversation @ 600px
ok    Conversation @ 720px
ok    Conversation @ 900px
ok    Conversation @ 1100px
ok    Conversation @ 1400px
ok    Conversation @ 1920px

all 6 surface/width pairs clean   (exit 0)
```

**审计工具的两个真实缺陷已修**（属 M2 工具链根治）：
1. `scripts/dsh-cdp-window.mjs`：native fallback 用 CDP 的 CSS 像素去匹配 Win32 物理像素，在 150% DPI 下永远匹配失败（`no window matched screen=0,0 outer=1707x1019`）。改为「按面积选该 PID 最大可见窗口 + 直接使用 Win32 坐标（进程已 DPI 虚拟化）」。
2. `scripts/dsh-launch-debug.mjs`：FIX-1 给 `launch()` 加了必传 `lifecycle`，此脚本未同步 → `launch requires a lifecycle instance`。已补 `createLifecycle()`。

### 未完成（阻塞，非代码缺陷）

**Settings 轴 12/12 `missing`**：`dsh-settings-audit` 需要 `.dsh-settings-editor` 里有真实 DSH Settings portal，而 portal 需要 EditorPeer 在线。

**根因链（已查清）**：
1. `~/.dsh/dsh-ide-endpoint.json` 不存在 → 插件未运行；
2. `plugin_manager list_plugins`（282 条）**无 `dsh-ide` 条目**；
3. profile `package.json` 的 `dependencies` 里 `dsh-ide` 曾被移除（只剩 `cordis.patch.yml` row）——**主智能体已恢复** `"dsh-ide": "link:D:/DSH-IDE/dsh-ide-plugin"`（08:31），但运行中的 Host 不热加载；
4. 重启 DSH Desktop 才能生效——**而本会话就跑在该 Host 内，重启会杀死自己**。

**这一条必须在宿主重启后由用户或下一会话执行**：
```
# 重启 DSH Desktop 后：
node scripts/dsh-settings-audit.mjs --port 9229
# 期望：General/Models/Agent presets/Remote connection × 600/900/1400 全 ok
```

### M2 结论

- **宽度轴：关闭**（有 exit 0 证据）；
- **Settings 轴：代码根因已拆（DEF-02/03 静态无残留：无 `min-width:720`、无 `Math.max(...,1200)`），验收待宿主重启**；
- 整项 G14 **不宣称关闭**。

## M3 — 显式附加通路（G17 → G2/G3/G12 → G4）

**已落地（代码 + 静态探针）**：
- `installIdeMimeDropAdapter`（`catalog/client.js:1196`）：capture 阶段拦 `CodeEditors`/`ResourceURLs`/`application/vnd.code.uri-list`/`CodeFiles`，转 `addFileReference` / `queueAttach`；`probe-attach-p1-gaps` 断言绿。
- `queueAttach` 一槽队列 + 120s 超时 + busy/claimed 分流；`probe-client-lifecycle` 覆盖 abort 清理。

**未完成**：拖放真机 CU（需 IDE + EditorPeer）；G2/G3（诊断/Diff/终端附加原子化 + `#L` 回跳）；G4（watermark/tip 死链清理）。

## M4 — 自动上下文与模型 tool（G6 + §2）

### 现状（本轮实测）

| 项 | 状态 |
|---|---|
| §2 七项 tool | **零注册**（FIX-3 删空壳后无 tool 模块） |
| IDE 侧 capability | **仅 6 个**：`ide.context` / `ide.diagnostics` / `ide.openFile` / `ide.showDiff` / `ide.buffers` / `ide.format` |
| §2 需要的 7 个 tool | `diagnostics` / `buffers` / `open_diff` / `test_failures` / `search_view` / `scm_status` / `terminal_tail` |
| **缺口** | 4 个 tool **没有对应 IDE capability**：`test_failures` / `search_view` / `scm_status` / `terminal_tail` |

### M4 结论

**不能只写插件侧 tools.js**——那会造出 4 个永远返回「Unknown IDE capability」的假工具，正是 FIX-3 删掉的那类空壳。M4 必须两段：
1. IDE 侧新增 4 个 capability handler（Testing / Search / SCM / Terminal）；
2. 插件侧 `agent/tools.js` 用 `defineTool` + `inbox.ask` 实现 7 项，IDE-only 的 3 项加 presence 门，Shared 的 2 项加 fallback；
3. `probe-ide-tools-registration` 断言 7 名 + `deferLoading: true` + presence 门 + 无「空壳」路径；
4. `dshProtocol.ts` 的 `DshIdeCapabilityName` union 扩 4 项。

**工作量为 2–3 个写操作波次**，且第 1 步（IDE handler）无法在本会话验收（需宿主重启 + IDE 运行）。**本轮不启动 M4 写操作**，避免又造一层无法验收的代码。

## M5 — Accounts 手势（G15）

**实际代码位置**：`AccountsActivityActionViewItem` 不在本仓 `src`（`git grep` 仅命中 `extHostDocumentData.test.perf-data.ts` 的测试快照）。真实入口是 `src/vs/workbench/browser/parts/globalCompositeBar.ts` + `src/vs/workbench/services/dshAccount/browser/dshAccount.contribution.ts`。

**未完成**：需先定位 DSH Account 头像的实际 view item（可能在 `dshAccount.contribution.ts` 注册），再改左键/右键/悬浮行为。**本轮只完成定位，不改代码**。

## M6 — 扩展产品面

**不启动**（文档明确「远期、不阻塞 M1–M5」）。

## 本轮净产出

| 项 | 文件 | 状态 |
|---|---|---|
| M2 审计工具 DPI 修复 | `scripts/dsh-cdp-window.mjs` | **已 staged**，171 行改动 |
| M2 launcher lifecycle 回归修复 | `scripts/dsh-launch-debug.mjs` | **已 staged**，11 行 |
| M2 宽度轴证据 | 本文件 | 6/6 exit 0 |
| M2–M6 计划与阻塞分析 | `docs/workbench/w3/M2-M6-PLAN.md` | 已写 |

## 未决（按优先级）

1. **宿主重启**（P0，解锁 M2 Settings / M3 CU / M4 验收）。
2. **M4 两段实现**（P1，工作量 2–3 波）。
3. **M3 G2/G3/G4**（P1）。
4. **M5 定位后改**（P2）。
5. **M6**（P3，远期）。
