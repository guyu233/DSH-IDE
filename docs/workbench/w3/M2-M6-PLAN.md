# M2–M6 执行计划（主智能体 · 2026-12-11）

**用户指令**：123（版本解耦 / commit / 上游源码裁决）完成后开始 M2–M6。
**1–3 已完成**：commit `5cb1a54a`，208 files；80 probes；quality 绿；packed 97754 B / 57 files。

## 现状（本轮实测，非文档自述）

| M | 文档状态 | 本轮实测 | 阻塞 |
|---|---|
| M2 | 「代码根因已拆 · 验收待关」 | **宽度轴 6/6 全绿**（`dsh-adaptive-audit`：600/720/900/1100/1400/1920 全部 ok）；Settings 轴 12/12 FAIL（`missing`） | Settings 轴需 EditorPeer 在线；当前 DSH 宿主**未加载 dsh-ide 插件**（profile 依赖曾缺失，已恢复但宿主未重启） |
| M3 | 「G17 适配器已落地，余 CU」 | 适配器代码存在（`installIdeMimeDropAdapter`，`catalog/client.js:1196`）；`probe-attach-p1-gaps` 断言绿 | 拖放真机验收需 IDE + EditorPeer |
| M4 | 「待做」 | §2 七项 tool **零注册**（`agent/tools.js` 已删，FIX-3） | 实现需 7 个 inbox capability + IDE 侧 handler；工作量大 |
| M5 | 「待做」 | `AccountsActivityActionViewItem` 仍 `openDesktop`（IDE-DEF-15） | 需改 IDE 侧 + CU |
| M6 | 「远期」 | 未开始 | — |

## 关键环境事实（必读）

1. **DSH 宿主当前未加载 dsh-ide**：`~/.dsh/dsh-ide-endpoint.json` 不存在；`plugin_manager list_plugins` 无 `dsh-ide` 条目。
2. 原因链：profile `package.json` 的 `dependencies` 里 `dsh-ide` 曾被移除（本会话前），只剩 `cordis.patch.yml` 的 row。**主智能体已把 `"dsh-ide": "link:D:/DSH-IDE/dsh-ide-plugin"` 加回**，但运行中的 Host 不会热加载——需要重启 DSH Desktop。
3. 我**不能**重启承载本会话的 DSH 宿主（会杀死当前 agent）。
4. 因此：所有依赖 EditorPeer 的 M2/M3 验收（settings 轴、拖放 CU、rightbar）在**本会话内无法完成**，只能标注「待宿主重启后验收」。

## 本轮可做的事情（不依赖宿主重启）

### A. M2 宽度轴：已完成，落盘
- `dsh-adaptive-audit` 6/6 绿（600–1920）。
- 修了审计工具的两个真实缺陷（**这是 M2 的一部分**）：
  1. `scripts/dsh-cdp-window.mjs` 的 native fallback 用 CSS 像素匹配 Win32 物理像素 → 永远匹配失败；改为「按面积选最大可见窗口 + 直接使用 Win32 坐标（进程已 DPI 虚拟化）」。
  2. `scripts/dsh-launch-debug.mjs` 未传 `lifecycle` → FIX-1 引入的回归；已修。
- 这两个修复需要入库。

### B. M4：§2 七项 tool 实现（可离线完成 + 可离线探针）
- 新建 `agent/tools.js`，用 `defineTool` + `inbox.ask` 实现 7 项；
- 新建 `probe-ide-tools-registration.test.mjs`：断言 7 个名字、`deferLoading: true`、IDE-only 的 presence 门、Shared 的 fallback；
- 更新 `probe-ide-tools-contract`（当前断言「零注册」→ 改为「7 项 + deferLoading」）；
- 更新能力文档 §2 状态「已实现」。
- **风险**：需要知道 `defineTool` 的准确 schema。可从 `dsh-ide-plugin/node_modules/@deepseek-ai/dsh-tools`（asar shim）+ `.build/dsh-source/packages` 读真实类型。

### C. M5：Accounts 手势（IDE 侧，可离线改 + 静态探针）
- `AccountsActivityActionViewItem` 改为：左键打开 Harness 桌面（不是新 IDE 窗口）；右键菜单只留 Settings + AccountsContext；悬浮显示姓名。
- 需要读 `src/vs/workbench/browser/parts/activitybar/activitybarActions.ts` 与 `dshAccount` 相关代码。

### D. M6：不做（远期，文档明确不阻塞 M1–M5）。

## 建议执行顺序（本轮）

1. **先落盘 A**（审计工具修复 + M2 宽度轴证据）——小、确定、可验证。
2. **再做 B（M4）**——离线可验证，是「架构先进性」的最大缺口。
3. **再做 C（M5）**——IDE 侧静态改动 + 探针。
4. **M2 Settings 轴 / M3 CU / rightbar**：写入「待宿主重启后验收」清单，不假装完成。

## 验收标准

| 项 | 命令 | 期望 |
|---|---|---|
| A | `git diff --stat -- scripts/dsh-cdp-window.mjs scripts/dsh-launch-debug.mjs` | 仅这两个文件 |
| A | `node scripts/dsh-adaptive-audit.mjs --port <live>` | 6/6 ok（已实测） |
| B | `node dsh-ide-plugin/scripts/probe-ide-tools-registration.test.mjs` | 7 tools, deferLoading, presence gate |
| B | `pnpm run dsh:probe-plugin` | exit 0（探针数 +1） |
| C | `node dsh-ide-plugin/scripts/probe-accounts-gesture.test.mjs` | 静态断言：无 openDesktop、右键仅 2 项、悬浮姓名 |
| 全部 | `pnpm run dsh:quality` | exit 0 |
