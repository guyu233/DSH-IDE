# DSH-IDE Agents Instructions

This repository is **DSH-IDE**: Host plugin `packages/host/` + Code-OSS shell. It is **not** an upstream VS Code merge target.

## Target morphology

**Container-native integration (Part / ViewPane / EditorPane layout roots), not capability stacking, and not replacing DSH surfaces with Cursor Chat visual/IA.**  
Interweave bar = Cursor IDE **mechanisms** (workspace identity sync, host-box geometry, attach/DnD paths)—not Cursor Chat pixels.  
DSH Host = sole Agent runtime. Existing DSH surfaces (ModuleLoader/slots/CanvasHost: Sessions, Conversation, Settings, tool rightbar) stay on the same mount tree and **must be deeply adapted** for IDE unity (surface continuity ≠ visual freeze). Never parallel-replace with stock/`ChatViewPane`/Cursor Chat.  

**Root-cause refactor:** reduce complexity globally and locally; architecture/layering may be redrawn (update [`docs/architecture/02-目标架构范式.md`](docs/architecture/02-目标架构范式.md) / [`docs/architecture/03-骨架与触点.md`](docs/architecture/03-骨架与触点.md)); each milestone includes project optimization and defect root-fix (constitution §0.1b).  

**External source review required** before/during implementation: study mature, widely adopted related projects on GitHub (and this repo’s workbench)—constitution §0.1c; extract mechanisms, do not copy Cursor Chat chrome.  
**Comparison baseline (2026-12-18):** architecture/design discussions must be checked against the **latest GitHub code** of VS Code and deepseek-harness (default branch) plus the **latest Cursor release** — cite concrete files/commits/versions; never rely only on the pinned local tree or memory.  
**Host compatibility / product baseline (contract §0.0):** DSH-IDE and Desktop share **one** Host Agent backend. After installing `dsh-ide`, all three must keep working: **(B1)** Desktop DSH (even with IDE open), **(B2)** sibling third-party plugins, **(B3)** DSH surfaces inside DSH-IDE. Before changing the Host plugin or IDE↔Host boundary, review DSH official source + docs; keep the plugin additive; isolate lifecycle/state; scrub env; coexistence/isolation probes (`probe-host-isolation` / `probe-plugin-coexistence` / `probe-desktop-ide-coexistence`) must stay green.  
**Install portability (contract §0.0 P1–P4 · WI-042 包内携带):** the plugin must **not** couple to a developer checkout. Ship `dsh-ide-*.tgz` **with** the IDE app inside the package (e.g. bundled `app/` with `out/main.js`). Prefer **borrowing what DeepSeek Harness already ships** whenever safe under §0.0 isolation — **not only Electron** (no duplicate of Harness-provided runtimes/resources in the tgz). **Continuously** shrink tgz and post-install size. **Host/client pin:** `engines.dsh ^0.3.0-rc.4` · in-tree client tag `dsh-v0.3.0-rc.4` ([`dsh/client/SOURCE.md`](dsh/client/SOURCE.md)); Workbench rewrite WB-Q7 first syncs the client fork baseline to `0.3.0-rc.4` before rewrite. **WI-012 closed (2026-12-12):** profile uses packed tgz + empty `appDir` config (no checkout path).  
**True-device acceptance (quality §3.2):** True-device gates are **user manual checks** (same human bar). CUA / WI-049 abandoned (2026-12-12); do not forge results.  
**Language boundary (architecture §7):** TS/JS host + optional native/wasm/binary sidecars only for measured hot paths; **not** a wholesale multi-language rewrite; never abandon Electron or redraw Conversation in IDE. Backing: VS Code ripgrep/tree-sitter-wasm, Cursor NAPI retrieval sidecar, napi-rs Electron guide; Zed full-Rust is a non-migratable counterexample.  
**Product craft (contract §0.0):** harmless to DSH core and sibling plugins; high performance; low resource use; small package; comfortable UX; **small token / context footprint** (short auto-context; on-demand diagnostics; no default full-file / full-Problems dump; IDE-CAP stays out of the shared Host tools registry).  

Program: Workbench module rewrite plan [`docs/方案/20-Workbench模块全量重写方案.md`](docs/方案/20-Workbench模块全量重写方案.md) (**WB-Q1–WB-Q31 confirmed; contract baseline [`docs/方案/21-Workbench契约基线.md`](docs/方案/21-Workbench契约基线.md) v1.0**). Stage 0, wave 0, wave 1, and wave 2 are DONE/all-green; wave 2 fork ledger is 13 packages / 47 files. The wave-3 pre-closeout (WB-Q30/WB-Q31) is DONE/all-green on 2026-12-20 (16/16 gates; connected-state 3-run perf baseline; 5 runtime regression probes in dsh:quality/ledger; C4 inventory in 21 §2.4; state-recovery read-only check; record in 22); baseline commit fe6422ac (2026-12-20), manual real-device acceptance open. Do not enter wave 3 product migration until the user explicitly releases wave 3. The pre-closeout prompt is [`docs/方案/开工提示词-Workbench波3前置收口.md`](docs/方案/开工提示词-Workbench波3前置收口.md). Host module full rewrite (H1–H27) is done at wave level: [`docs/方案/18-Host模块全量重写优化方案.md`](docs/方案/18-Host模块全量重写优化方案.md) / [`docs/方案/19-Host模块全量重写记录.md`](docs/方案/19-Host模块全量重写记录.md) (baseline commit fe6422ac; manual UI acceptance open). Historical pre-rewrite truths are read-only archived under [`docs/archive/workbench-pre-rewrite/`](docs/archive/workbench-pre-rewrite/); completed foundation-phase plans/records/prompts are read-only archived under [`docs/archive/foundation-phase/`](docs/archive/foundation-phase/); superseded historical notes/evaluations are under [`docs/archive/notes-history/`](docs/archive/notes-history/); `docs/方案/` keeps only active docs. Terminology in product docs must be precise and non-metaphorical (N1–N7 in `docs/architecture/02-目标架构范式.md` §7).

## Authority (hub: [`docs/README.md`](docs/README.md))

| Doc | Role |
|---|---|
| [`docs/README.md`](docs/README.md) | Documentation hub & status index |
| [`docs/笔记/重写决策台账.md`](docs/笔记/重写决策台账.md) | Decision source of truth (old Q1–Q58 + Workbench WB-Q1–WB-Q31) |
| [`docs/architecture/01-现状架构.md`](docs/architecture/01-现状架构.md) / [`02-目标架构范式.md`](docs/architecture/02-目标架构范式.md) / [`03-骨架与触点.md`](docs/architecture/03-骨架与触点.md) | Architecture baseline, target paradigm & N1–N7 naming, skeleton/wiring points |
| [`docs/方案/18-Host模块全量重写优化方案.md`](docs/方案/18-Host模块全量重写优化方案.md) / [`19-Host模块全量重写记录.md`](docs/方案/19-Host模块全量重写记录.md) | Host module rewrite plan H1–H27 and wave 0–4 record (executed; baseline commit fe6422ac) |
| [`docs/方案/20-Workbench模块全量重写方案.md`](docs/方案/20-Workbench模块全量重写方案.md) / [`21-Workbench契约基线.md`](docs/方案/21-Workbench契约基线.md) / [`开工提示词-Workbench波3前置收口.md`](docs/方案/开工提示词-Workbench波3前置收口.md) | Workbench rewrite plan (WB-Q1–WB-Q31) + contract baseline v1.0 + detection register (§4) + pre-closeout prompt (stage 0/wave 0/1/2 done; wave 3 waits for explicit user release) |
| [`docs/前端分叉登记.md`](docs/前端分叉登记.md) | DSH client fork ledger (13 packages / 47 files; machine truth `dsh/ide-overlays/client-overlays.json`) |
| [`docs/archive/README.md`](docs/archive/README.md) | Read-only historical archives (foundation-phase completed waves; old Workbench truths reconciled in wave 0 (`.build/wave0/reconcile/reconciliation.md`)) |
| [`docs/方案/03-补丁台账.md`](docs/方案/03-补丁台账.md) | Running ledger of patches applied to the upstream workbench tree |
| [`packages/host/README.md`](packages/host/README.md) / [`packages/host/LAYERS.md`](packages/host/LAYERS.md) | Host plugin overview / disk layer map + layer gates |

Editor conventions: [`.github/copilot-instructions.md`](.github/copilot-instructions.md). Prefer `CancellationToken` internally.

## Product facts

- **DSH** owns sessions, models, tools, approvals, conversation UI — sole Agent runtime. No IDE-side harness.
- **DSH-IDE** owns Explorer, Editor, Terminal, Diff, Browser, chrome, ViewPane hosts, EditorPeer. Attach via C4 `__DSH_IDE__`; human handoffs `dsh.ide.*`. No Rightbar Files/Terminal/preview/changes-review.
- **One window = one folder**. **G13** / **G16 (M1)** closed. Code landed / **真机验收 open（用户手动）**: **M2/G14**, **M3** (G17/G12/G2–G4/G1/G9), **M4** (§2+G6+auto-context), **编辑器 AI 两槽**, **M5/G15**, **G8**. **G17 Chip 质量**：**IDE-DEF-22/23/24**（见耦合 §3.0）。**路径桥**：**IDE-DEF-25**（缺 `__DSH_HOST_PATHS__`：+→文件/OS 落盘/粘贴→误上传塌陷；放大器 **DEF-31**）。**2026-12-11**：**DEF-34** 代码已落（共享 Agent 不再 presence-mount `ide_*`；auto-context 不 await inbox · **余人手**：IDE 开着 Desktop 仍须可用）· **DEF-26** 代码已落（warm/push + `\\`/`/` path · **余人手**）· **未关**：**DEF-27/30** 编辑器 AI 槽/可用性 · **DEF-29** Settings 隐藏宿主 · **DEF-32** Chip 探针缺口 · **DEF-33** `runCommand` 无 ack。Floating theme / Shell CB closed (**IDE-DEF-20/21**); body-portal theme (**DEF-04/06**); Toast/Modal/Menu/theme boot (**DEF-07/08/09** 代码已落 · 余人手). **WI-042/052/012 已落地**；真机 = **用户手动**（WI-049 不修）。
- Runtime uses **hybrid DSH client assets (R-19 / WB-Q3)**: modified packages (currently 13 packages / 47 files) load in-tree `lib` shipped in `app/dsh/client`; unmodified packages borrow the Host's client bundles. Dev-only change detection/baseline stays out of the package (WB-Q20); Host frontend version must match `dsh/client/SOURCE.md` baseline fail-closed (WB-Q21). Product AI target = Workbench-hosted DSH surfaces (WB-Q13/Q5); never a second ChatService. Editor AI surface converges per WB-Q6/Q24 (keep generic inline-completion infrastructure, heavily modify existing implementation; no standalone Inline Edit popover / terminal Cmd+K bar).
- Theme writes only via `__DSH_IDE_THEME__` roots (incl. `getFloatingPortalRoot()`). Credentials stay in the main process.
- **Additive Host plugin / §0.0 底线 + 安装可移植 + 秉持：** 装插件后 Desktop、第三方插件、IDE 内 DSH **同时可用**（同一 Agent Host）；**他人仅装含 IDE app 的 tgz 即可用**（**WI-042 包内携带**；**Harness 借用优先**含 Electron 不限 Electron；**持续**压包体积；不耦合本仓软链 / 开发机 `appDir` · P1–P4）；并对本体/他插件**无伤**、高性能、低占用、体积小、操作舒适、**token/上下文占用小**。**能力通道（台账 §2–§3）：** 取消 Host tool 过滤；双方可用 → HOST-TOOL；需 IDE → IDE-CAP；编排/确认/子 Agent 不收。**HOST-TOOL 须 DSH 写法（§2.1）：** `defineTool`+`tools.register`，禁 VS Code tool 原样注册。Namespace `dsh-ide.*`; patch insert-only; no Host factory mutation; DEF-34 共存。

## Quality

- Offline: `pnpm run dsh:probe-plugin` / `dsh:quality`（含 `probe-host-isolation` / `probe-plugin-coexistence` / `probe-desktop-ide-coexistence`）
- CDP: `dsh:audit-adaptive`, `dsh:audit-settings`
- Milestones: Workbench wave gates + §0.1c source review（含 DSH 官方对照）+ §0.0 兼容门禁与产品秉持 → **用户手动真机验收**（见 `docs/方案/20-Workbench模块全量重写方案.md` §4.3；不得伪造）→ git only when the user asks
