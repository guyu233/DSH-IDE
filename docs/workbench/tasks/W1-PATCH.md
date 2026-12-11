# 任务书 W1-PATCH · 补丁溯源

| 字段 | 内容 |
|---|---|
| 任务 | 配置层与代码层分开：回溯意图、关联 commit、判断原生修复、写撕下条件与回归探针名 |
| 归属 | ④ CFG-1, C1–C8, NP-1..NP-4 |
| 输入 | `docs/workbench/04-patch-ledger.md`；`docs/DSH-IDE-重构台账.md`；对应源文件；`git log`/`blame`（只读） |
| 禁止 | 撕补丁；改代码；臆造 commit；把「可能」写成已原生修复 |

## 命令级步骤

1. 确认 CFG-1：`cordis.patch.yml` 无 remove/disable/重复 id。
2. 对 C1–C8、NP-1..4：打开声明路径，摘 3–10 行意图注释或关键分支；`git log -n 5 -- <path>`；`git log --grep`/`blame` 找关联。
3. 对 C1：读 `probe-contract-tear-gate` 断言语义，记录当前期望（GAP OPEN vs 应撕）。
4. 每条输出：原意图 / 是否仍必要 / 撕下条件（可判定布尔） / 回归探针文件名 / 建议处置（保留|可撕待测|已可删|legacy）。
5. 已撕摘要抽检 1–2 项确认探针仍在且源码无复活。

## 验收命令

```powershell
cd D:\DSH-IDE
Get-Content dsh-ide-plugin\cordis.patch.yml
# C1 tear-gate 探针存在且可执行（exit 记入回执）
node dsh-ide-plugin/scripts/probe-contract-tear-gate.test.mjs
# 每条补丁文件存在性
@(
  'dsh-ide-plugin/peer/install-editor-peer-contract.mjs',
  'dsh-ide-plugin/launch/launch.mjs',
  'dsh-ide-plugin/config.mjs',
  'dsh-ide-plugin/catalog/client.js',
  'dsh-ide-plugin/launch/host-peers.mjs',
  'dsh-ide-plugin/launch/controller.mjs',
  'dsh-ide-plugin/shared/host-package.mjs',
  'dsh-ide-plugin/launch/spawn-windows.mjs',
  'dsh-ide-plugin/launch/lifecycle.mjs',
  'dsh-ide-plugin/launch/scrub-env.mjs',
  'dsh-ide-plugin/agent/inbox.mjs'
) | ForEach-Object { "$_ : $(Test-Path $_)" }
```

## 回执格式

产出物：`docs/workbench/receipts/W1-PATCH.md`  
一表更新建议（按补丁 ID）；tear-gate 命令输出关键行；需裁决：任何「可撕」候选必须列证据。
