# 任务书 W4-CONTRACT — 文档契约核对（声明 vs 实际）

## 任务
把「文档/配置声明」与「代码实际行为」逐条对照，输出偏差表行。**不改代码。**

## 归属表与行号
- ② 偏差表 → `docs/workbench/w4/02-deviation-log.md`（本任务只追加自己行）

## 输入（只读）
- `dsh-ide-plugin/README.md`（含能力表、Versioning、Mount 语义）
- `dsh-ide-plugin/LAYERS.md`（L1–L4 边界、Unload contract、Load order）
- `dsh-ide-plugin/catalog/README.md`
- `dsh-ide-plugin/package.json`（`files[]` / `exports` / `engines` / `peerDependencies` / `dsh.*`）
- `dsh-ide-plugin/cordis.patch.yml`
- `docs/DSH-IDE-给DSH补充能力.md` §2（tool 清单与 Shared/IDE-only 语义）
- `docs/DSH-IDE-控制面契约.md` §0.0 / §0.3（additive、隔离、宿主盒）
- 代码：`index.js`、`config.mjs`、`agent/attach.mjs`、`agent/tools.js`、`agent/auto-context.mjs`、`agent/inbox.mjs`、`peer/*.mjs`

## 必须逐条核对的断言（至少覆盖，可增补）
1. README/LAYERS 声称的 **layer 边界**（L1 不得 import `launch/`/`peer/`/`agent/`；L4 不得 import `peer/`/`launch/`）→ 用 `git grep` 实测 import 方向。
2. 能力台账 §2 的 **Shared vs IDE-only** 挂载语义 vs `agent/attach.mjs` 的 presence 分支 vs `agent/tools.js` 的 `SHARED_TOOLS` / `available:false` 分支。
3. `package.json` `files[]` 是否覆盖全部运行期模块（含 `peer/editor-ai-*.mjs`、`scripts/dsh-ide-open.mjs`）。
4. `exports` 每个键的目标是否真实存在（含 `./locale/*.json` 通配语义）。
5. `engines.dsh` / `peerDependencies` 版本与运行中的 Host（`0.2.3-alpha.4`）是否一致；`@deepseek-ai/*` 是否真实可解析。
6. `cordis.patch.yml` 是否 insert-only、id 是否只 `dsh-ide`、是否有重复覆盖或失效挂载。
7. README 里**可执行示例**（命令、路径、字段名）是否真的能跑；逐条列出「示例 → 实跑结果」。
8. `M2-M6-PROGRESS.md` 第 71 行声称 `ide.searchView` 读 `[data-dsh-search-view]` DOM —— 用 `git grep` 实测该选择器是否仍存在。

## 可执行验收命令及期望输出
- 每条核对给出**可重复的最小命令**（`git grep -n`、`node -e`、`Get-Content`）
- 偏差行必须含：`文件:行` 证据、期望 vs 实际、最小复现命令
- 结论只能写「通过 / 偏差（附 ID）/ 无法判定（附原因）」

## 回执格式
`docs/workbench/w4/receipts/W4-CONTRACT.md`：`任务 ID` / `产出物路径` / `验收命令原文+输出` / `结论` / `对工作台建议变更（每条拟登记问题须含登记册全部字段）` / `需裁决问题`。

## 禁止项
- 不改任何源码/文档正文（只写回执）
- 不派外部参考、不引第三方观点帖
- 不把「看起来」当结论；每条必须有命令输出支撑
