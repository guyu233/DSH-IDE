# 任务书 W1-VERIFY · 验证执行

| 字段 | 内容 |
|---|---|
| 任务 | 跑构建/探针/体积门禁；回填 checklist V-01..V-13, V-18 |
| 归属 | ① V-01..V-13, V-18；失败则建议 ② 偏差行 |
| 输入 | 仓库根；`docs/workbench/01-verification-checklist.md` |
| 禁止 | 改产品代码；修失败（只记录）；并行互访；把「大体通过」当结论 |

## 命令级步骤（串行）

1. `pnpm run dsh:probe-plugin`（完整；记录 passed/failed 列表摘要）
2. `pnpm run dsh:quality`
3. `pnpm run dsh:build-plugin`
4. `pnpm run dsh:size`
5. 核对 `cordis.patch.yml` 仅 insert（可 `Get-Content`）
6. 从 probe 汇总中抽取 V-06..V-13 相关探针结果（若 runner 有 per-file 输出则抄录；否则用针对性 `node dsh-ide-plugin/scripts/probe-*.test.mjs` 对失败项补跑）
7. V-18：列出 tgz 内文件数 vs `package.json` `files`（可用 `tar`/`node` 列包）

## 验收命令与期望

```powershell
cd D:\DSH-IDE
pnpm run dsh:probe-plugin
pnpm run dsh:quality
pnpm run dsh:build-plugin
pnpm run dsh:size
Get-Content D:\DSH-IDE\dsh-ide-plugin\cordis.patch.yml
```

期望：各命令 exit code；probe 汇总行；size 字节/文件数；patch YAML 原文。历史「80 passed / 97349 B」仅作对照，不以之为硬锁。

## 回执格式

产出物：`docs/workbench/receipts/W1-VERIFY.md`  
表格式回填每条 V-ID：状态 + 一行证据（exit/关键计数）。失败项给建议 DEV 偏差行。原始日志可落 `docs/workbench/receipts/_raw/` 但主回执只摘要。
