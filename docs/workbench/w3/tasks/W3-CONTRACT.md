# 任务书 W3-CONTRACT · 文档契约核对

**任务**：按 checklist 逐条机械化核对「文档声明 vs 代码/配置实际」，标出缺失/矛盾/过期。**只读。**

**归属表与行号**：① V3-01, V3-02, V3-03, V3-06, V3-15, V3-16；④ 4.2 全表

**输入**：`docs/DSH-IDE-控制面契约.md`、`docs/DSH-IDE-架构分层.md`、`docs/DSH-IDE-给DSH补充能力.md`、`dsh-ide-plugin/README.md`、`dsh-ide-plugin/LAYERS.md`、`dsh-ide-plugin/package.json`、`dsh-ide-plugin/cordis.patch.yml`、`dsh/client/README.md`、`dsh/client/SOURCE.md`。

**命令级步骤**：

1. 读取官方 `DshClientManifest` / `DshBundleManifest` 类型（`dsh/util/package-manifest/lib/types/types.d.ts`），列出字段语义（`inject`=informational 包名依赖；`external`=module-table 请求；`immediately`=boot 屏障）。
2. 对照插件 `package.json#dsh.client.inject` 10 项：逐项判断是「client 包名」还是「Cordis service 名」；列出错配项。
3. 核对 `exports` vs `dsh.client` 所需：`./client`、`./locale/*.json`、`./icon`、`./cordis.patch.yml` 是否齐。
4. 核对 `files[]` vs 磁盘生产文件：对 `index.js/config.mjs/catalog/**/launch/**/peer/**/agent/**/shared/**/docs/**/cordis.patch.yml/scripts/dsh-ide-open.mjs/README.md/LAYERS.md/icon.svg` 逐项 `Test-Path`。
5. 文档矛盾扫描：
   - `dsh/client/README.md`「抄自 GitHub、勿手改」 vs `git show --name-status e8fab210 -- dsh/client/connection`（15 文件）
   - `dsh/client/SOURCE.md` commit `da0d9842` vs 本仓 `editor-peer.ts` 新增
   - `docs/DSH-IDE-架构分层.md` 与 `dsh-ide-plugin/LAYERS.md` 的分层表是否一致（4 层名/职责）
6. workaround 全扫描：`rg -n "TODO|HACK|FIXME|legacy|compat|workaround|临时|兜底|fallback" dsh-ide-plugin --glob '!node_modules' --glob '!scripts/**'`，逐条判定「补丁 / 注释 / 非补丁」。
7. 输出「文档更新记录」候选：过期修正、契约缺口补写，各 ≤10 条。

**可执行验收命令及期望输出**：

| ID | 命令 | 期望 |
|---|---|---|
| V3-01 | 步骤 2/3 | 列出 `inject` 每项归类表；给出错配数 |
| V3-02 | 步骤 1/2 | 明确 `inject` 官方语义；插件用法是否合法 |
| V3-03 | 步骤 3 | exports 4 类齐全 = true/false |
| V3-06 | 步骤 4 | files 覆盖缺项数（应为 0） |
| V3-15 | 步骤 5 | 矛盾条数 + 每条的文档行号 vs git 证据 |
| V3-16 | 步骤 6 | 命中总数 + 归类计数（补丁/注释/非补丁） |

**回执格式**：见 `05-tasks-receipts.md`；完整核对表写 `_raw/W3-CONTRACT.md`，只回统计与关键矛盾。

**禁止项**：
- 禁止修改文档（本轮只读；文档修正由主智能体裁决后统一写）
- 禁止把「文档没写」直接判为偏差——先判「是否属于契约缺口」
- 禁止引用过期 Wave-1/Wave-2 结论作为证据
