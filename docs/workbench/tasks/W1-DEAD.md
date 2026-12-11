# 任务书 W1-DEAD · 死代码与冗余依赖

| 字段 | 内容 |
|---|---|
| 任务 | 扫描未使用依赖/导出/孤儿文件/barrel 阻断；Top N 摘要；**不删除** |
| 归属 | ① V-10；体积账本种子 |
| 输入 | `dsh-ide-plugin/`；`probe-export-surface`；`package.json` files/exports |
| 禁止 | 删文件；改依赖；扫整个 VS Code `src/`（除非插件 import 指向）；无证据标死 |

## 命令级步骤

1. 跑 `node dsh-ide-plugin/scripts/probe-export-surface.test.mjs`。
2. 从 `index.js` / `catalog/client.js` / shipped CLI 做静态可达性：列出 `dsh-ide-plugin` 下运行期 `.mjs/.js` 不在 `files` 或不可达候选。
3. `package.json` peerDependencies / 无 dependencies：确认无幽灵自有 deps；peer 是否在代码 `import`。
4. 找 barrel（`index.mjs` 再导出）与动态 import 盲区，分级：P0 确信死 / P1 可疑 / P2 需动态确认。
5. Top N（最多 15）摘要：路径 · 类别 · 估字节 · 建议动作（暂不删）。

## 验收命令

```powershell
cd D:\DSH-IDE
node dsh-ide-plugin/scripts/probe-export-surface.test.mjs
node dsh-ide-plugin/scripts/probe-package-closure.test.mjs
node dsh-ide-plugin/scripts/probe-import-bindings.test.mjs
# 运行期文件计数（对照）
(Get-ChildItem dsh-ide-plugin -Recurse -Include *.mjs,*.js -File |
  Where-Object { $_.FullName -notmatch 'node_modules|dist|scripts\\' }).Count
```

## 回执格式

产出物：`docs/workbench/receipts/W1-DEAD.md`  
探针 exit；Top N 表；对 ① V-10 建议状态；**明确：本波无删除**。
