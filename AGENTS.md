# DSH-IDE Agents Instructions

This repository is **DSH-IDE**: Host plugin `packages/host/` + Code-OSS shell. It is **not** an upstream VS Code merge target.

## Target morphology

**Container-native integration (Part / ViewPane / EditorPane layout roots), not capability stacking, and not replacing DSH surfaces with Cursor Chat visual/IA.**  
Interweave bar = Cursor IDE **mechanisms** (workspace identity sync, host-box geometry, attach/DnD paths)—not Cursor Chat pixels.  
DSH Host = sole Agent runtime. Existing DSH surfaces (ModuleLoader/slots/CanvasHost: Sessions, Conversation, Settings, tool rightbar) stay on the same mount tree and **must be deeply adapted** for IDE unity (surface continuity ≠ visual freeze). Never parallel-replace with stock/`ChatViewPane`/Cursor Chat.  

**Root-cause refactor:** reduce complexity globally and locally; architecture/layering may be redrawn (update [`docs/DSH-IDE-架构分层.md`](docs/DSH-IDE-架构分层.md)); each milestone includes project optimization and defect root-fix (constitution §0.1b).  

**External source review required** before/during implementation: study mature, widely adopted related projects on GitHub (and this repo’s workbench)—constitution §0.1c; extract mechanisms, do not copy Cursor Chat chrome.  
**Comparison baseline (2026-12-18):** architecture/design discussions must be checked against the **latest GitHub code** of VS Code and deepseek-harness (default branch) plus the **latest Cursor release** — cite concrete files/commits/versions; never rely only on the pinned local tree or memory.  
**Host compatibility / product baseline (contract §0.0):** DSH-IDE and Desktop share **one** Host Agent backend. After installing `dsh-ide`, all three must keep working: **(B1)** Desktop DSH (even with IDE open), **(B2)** sibling third-party plugins, **(B3)** DSH surfaces inside DSH-IDE. Before changing the Host plugin or IDE↔Host boundary, review DSH official source + docs; keep the plugin additive; isolate lifecycle/state; scrub env; coexistence/isolation probes (`probe-host-isolation` / `probe-plugin-coexistence` / `probe-desktop-ide-coexistence`) must stay green.  
**Install portability (contract §0.0 P1–P4 · WI-042 包内携带):** the plugin must **not** couple to a developer checkout. Ship `dsh-ide-*.tgz` **with** the IDE app inside the package (e.g. bundled `app/` with `out/main.js`). Prefer **borrowing what DeepSeek Harness already ships** whenever safe under §0.0 isolation — **not only Electron** (no duplicate of Harness-provided runtimes/resources in the tgz). **Continuously** shrink tgz and post-install size. **Host/client pin:** `engines.dsh ^0.3.0-alpha.1` · in-tree client tag `dsh-v0.3.0-alpha.1` ([`dsh/client/SOURCE.md`](dsh/client/SOURCE.md)). **WI-012 closed (2026-12-12):** profile uses packed tgz + empty `appDir` config (no checkout path).  
**True-device acceptance (quality §3.2):** True-device gates are **user manual checks** (same human bar). CUA / WI-049 abandoned (2026-12-12); do not forge results.  
**Language boundary (architecture §7):** TS/JS host + optional native/wasm/binary sidecars only for measured hot paths; **not** a wholesale multi-language rewrite; never abandon Electron or redraw Conversation in IDE. Backing: VS Code ripgrep/tree-sitter-wasm, Cursor NAPI retrieval sidecar, napi-rs Electron guide; Zed full-Rust is a non-migratable counterexample.  
**Product craft (contract §0.0):** harmless to DSH core and sibling plugins; high performance; low resource use; small package; comfortable UX; **small token / context footprint** (short auto-context; on-demand diagnostics; no default full-file / full-Problems dump; IDE-CAP stays out of the shared Host tools registry).  

Program: [`docs/DSH-IDE-形态重构-Cursor对齐.md`](docs/DSH-IDE-形态重构-Cursor对齐.md) (**M0–M1 done · M2–M5 partial · M6 pending**). Interweave claim requires **M1 ∧ M2 ∧ M3**. Terminology in product docs must be precise and non-metaphorical. Runtime/shell defect roots: [`docs/DSH-IDE-缺陷根因清单.md`](docs/DSH-IDE-缺陷根因清单.md) (`IDE-DEF-*`). Editor AI model slots: [`docs/DSH-IDE-编辑器耦合.md`](docs/DSH-IDE-编辑器耦合.md) §4（代码已落 · CU 未关）.

## Authority (hub: [`docs/README.md`](docs/README.md))

| Doc | Role |
|---|---|
| [`docs/DSH-IDE-控制面契约.md`](docs/DSH-IDE-控制面契约.md) | Hard constraints |
| [`docs/DSH-IDE-形态重构-Cursor对齐.md`](docs/DSH-IDE-形态重构-Cursor对齐.md) | Refactor program M0–M6 |
| [`docs/DSH-IDE-给DSH补充能力.md`](docs/DSH-IDE-给DSH补充能力.md) | Capability SSOT · **HOST-TOOL / IDE-CAP / DROP**（§2–§3 · R8） |
| [`docs/DSH-IDE-编辑器耦合.md`](docs/DSH-IDE-编辑器耦合.md) | Bridge · 写后诊断 §4.3 · **only G table** §8 |
| [`docs/DSH-IDE-架构分层.md`](docs/DSH-IDE-架构分层.md) | Disk rooms + CanvasHost + **语言边界 §7** |
| [`docs/DSH-IDE-质量纲领.md`](docs/DSH-IDE-质量纲领.md) | Quality · 真机验收（用户手动） |
| [`docs/DSH-IDE-缺陷根因清单.md`](docs/DSH-IDE-缺陷根因清单.md) | Runtime/shell defect roots (`IDE-DEF-*`) |
| [`docs/known-issues.md`](docs/known-issues.md) | **WI** 问题状态唯一权威 |
| [`docs/DSH-快捷键恢复与重叠清单.md`](docs/DSH-快捷键恢复与重叠清单.md) | Keybindings |
| [`docs/DSH-IDE-stock补丁清单.md`](docs/DSH-IDE-stock补丁清单.md) | Rebase HOOK/ROOM/PEEL |
| [`docs/DSH-IDE-重构台账.md`](docs/DSH-IDE-重构台账.md) | Plugin engineering only |
| [`docs/workbench/`](docs/workbench/README.md) | Wave board (**not** product SSOT) |
| [`packages/host/README.md`](packages/host/README.md) / [`LAYERS.md`](packages/host/LAYERS.md) | Plugin layers |

Editor conventions: [`.github/copilot-instructions.md`](.github/copilot-instructions.md). Prefer `CancellationToken` internally.

## Product facts

- **DSH** owns sessions, models, tools, approvals, conversation UI — sole Agent runtime. No IDE-side harness.
- **DSH-IDE** owns Explorer, Editor, Terminal, Diff, Browser, chrome, ViewPane hosts, EditorPeer. Attach via `__DSH_IDE__`; human handoffs `dsh.ide.*`. No Rightbar Files/Terminal/preview/changes-review.
- **One window = one folder**. **G13** / **G16 (M1)** closed. Code landed / **真机验收 open（用户手动）**: **M2/G14**, **M3** (G17/G12/G2–G4/G1/G9), **M4** (§2+G6+auto-context), **编辑器 AI 两槽**, **M5/G15**, **G8**. **G17 Chip 质量**：**IDE-DEF-22/23/24**（见耦合 §3.0）。**路径桥**：**IDE-DEF-25**（缺 `__DSH_HOST_PATHS__`：+→文件/OS 落盘/粘贴→误上传塌陷；放大器 **DEF-31**）。**2026-12-11**：**DEF-34** 代码已落（共享 Agent 不再 presence-mount `ide_*`；auto-context 不 await inbox · **余人手**：IDE 开着 Desktop 仍须可用）· **DEF-26** 代码已落（warm/push + `\\`/`/` path · **余人手**）· **未关**：**DEF-27/30** 编辑器 AI 槽/可用性 · **DEF-29** Settings 隐藏宿主 · **DEF-32** Chip 探针缺口 · **DEF-33** `runCommand` 无 ack。Floating theme / Shell CB closed (**IDE-DEF-20/21**); body-portal theme (**DEF-04/06**); Toast/Modal/Menu/theme boot (**DEF-07/08/09** 代码已落 · 余人手). **WI-042/052/012 已落地**；真机 = **用户手动**（WI-049 不修）。
- Runtime loads `dsh/client/*/lib` (rebuild after `src`). Product AI = CanvasHost portals — never a second ChatService. Editor AI `complete` uses DSH-IDE settings slots (`tab`/`inlineEdit`), not session `modelSelection`.
- Theme writes only via `__DSH_IDE_THEME__` roots (incl. `getFloatingPortalRoot()`). Credentials stay in the main process.
- **Additive Host plugin / §0.0 底线 + 安装可移植 + 秉持：** 装插件后 Desktop、第三方插件、IDE 内 DSH **同时可用**（同一 Agent Host）；**他人仅装含 IDE app 的 tgz 即可用**（**WI-042 包内携带**；**Harness 借用优先**含 Electron 不限 Electron；**持续**压包体积；不耦合本仓软链 / 开发机 `appDir` · P1–P4）；并对本体/他插件**无伤**、高性能、低占用、体积小、操作舒适、**token/上下文占用小**。**能力通道（台账 §2–§3）：** 取消 Host tool 过滤；双方可用 → HOST-TOOL；需 IDE → IDE-CAP；编排/确认/子 Agent 不收。**HOST-TOOL 须 DSH 写法（§2.1）：** `defineTool`+`tools.register`，禁 VS Code tool 原样注册。Namespace `dsh-ide.*`; patch insert-only; no Host factory mutation; DEF-34 共存。

## Quality

- Offline: `pnpm run dsh:probe-plugin` / `dsh:quality`（含 `probe-host-isolation` / `probe-plugin-coexistence` / `probe-desktop-ide-coexistence`）
- CDP: `dsh:audit-adaptive`, `dsh:audit-settings`
- Milestones: M-waves + §0.1c source review（含 DSH 官方对照）+ §0.0 兼容门禁与产品秉持 → **用户手动真机验收**（质量纲领 §3.2）→ git only when the user asks
