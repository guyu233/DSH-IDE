# 任务书 W4-BASE — 验证执行 + 区域指纹

## 任务
对 `dsh-ide-plugin/` 当前**工作树**跑全部离线门禁，并产出「区域指纹 + 版本」表，作为 Wave-4 基线。

## 归属表与行号
- ① 验证 checklist → `docs/workbench/w4/01-verification-checklist.md`（新建，本任务只写自己行）
- 门禁脚本：`scripts/dsh-probe-plugin.mjs`、`scripts/dsh-quality.mjs`、`dsh-ide-plugin/scripts/build-plugin.mjs`、`scripts/dsh-size-audit.mjs`

## 输入
- 工作树 `D:\DSH-IDE`，`HEAD=92b3a991`，`git status --porcelain` 863 项（已知，非本轮判定对象）
- 插件包 `dsh-ide-plugin/package.json` version = `1.0.0-dev.2`

## 命令级步骤（顺序执行，逐条记录 exit code）
1. `pnpm run dsh:probe-plugin`
2. `pnpm run dsh:quality`
3. `pnpm run dsh:build-plugin`
4. `pnpm run dsh:size`
5. `npx tsc --noEmit -p src/tsconfig.json`
6. 区域指纹：对下列每个目录，输出「文件数 + 全文件内容 sha256 聚合值」：
   `dsh-ide-plugin/agent`、`dsh-ide-plugin/catalog`、`dsh-ide-plugin/launch`、`dsh-ide-plugin/peer`、`dsh-ide-plugin/shared`、`dsh-ide-plugin/scripts`、`dsh-ide-plugin/{index.js,config.mjs,package.json,cordis.patch.yml,README.md,LAYERS.md}`
   聚合算法：按相对路径排序后，对 `"<relpath>\0<sha256(content)>\n"` 逐行拼接再取 sha256。

## 可执行验收命令及期望输出
- 每条命令 exit 0
- `dsh:probe-plugin` 输出形如 `<N> offline probes passed`，**记录实际 N**
- `dsh:build-plugin` 输出含 `artifact:` 与 `bytes`、`files:`，**记录实际字节数与文件数**
- `dsh:size` 输出 `packed X MB / unpacked Y MB / Z files`，**另用 node 读 tgz 精确字节数**
- `tsc` 输出 `0 errors`
- 指纹表 10 行齐全，每行 64 位 hex

## 回执格式
`docs/workbench/w4/receipts/W4-BASE.md`，字段：
`任务 ID` / `产出物路径` / `验收命令原文`（逐条原文 + exit code + 关键输出行 ≤3 行）/ `结论（通过/失败/阻塞）` / `对工作台的建议变更` / `需主智能体裁决的问题`
原始输出写 `docs/workbench/w4/receipts/_raw/W4-BASE-*.log`，**不得把长日志贴进回执**。

## 禁止项
- 不得修改 `dsh-ide-plugin/**`、`dsh/**`、`src/**`、`package.json`、任何 probe 脚本
- 不得 commit / stash / checkout / clean
- 不得删除任何文件
- 不得把「代码整洁」「功能正常」这类语义描述写进结论
