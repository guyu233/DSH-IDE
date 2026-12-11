# W1-DEAD 回执 · 死代码扫描（部分回收 · 子智能体额度中断）

| 字段 | 内容 |
|---|---|
| 任务 ID | W1-DEAD |
| 子智能体 | 69ba08c6-ace7-4fe1-9e83-fb6e7c3b3a33 |
| 结论 | **阻塞（额度）+ 半成品回收**；**本波无删除** |
| 半成品 | `_raw/w1-dead-reachability.json` + 主智能体补跑 `probe-export-surface` |

## 验收命令

```
node dsh-ide-plugin/scripts/probe-export-surface.test.mjs
→ OK export surface: 46 runtime modules, no unreferenced exports
→ exit 0
```

`probe-package-closure` / `probe-import-bindings`：**未在额度中断前完成**（回执不臆造绿）。

## 可达性摘要（`_raw/w1-dead-reachability.json`）

| 指标 | 值 |
|---|---|
| runtime 模块 | 46 |
| fromIndex / fromClient / fromCli / fromAll | 45 / 1 / 14 / 47 |
| unreachableRuntime | **0** |
| runtimeNotInFiles / inFilesUnreachable | [] / [] |
| peer 三依赖 | 均有运行期或探针引用命中 |
| barrels | `index.js` 仅 re-export `./config.mjs` |

## Top N（按 runtime 体积 · 均 reachable · 暂不删）

| # | 路径 | 类别 | 估字节 | 建议 |
|---|---|---|---|---|
| 1 | `catalog/client.js` | 可达大文件 | ~52KB | 保留；ModuleLoader 单文件（C5） |
| 2 | `agent/auto-context.mjs` | 可达 | ~12.5KB | 保留 |
| 3 | `launch/controller.mjs` | 可达 | ~12.4KB | 保留 |
| … | 其余 runtime | 可达 | — | 无 P0 死文件 |

`agent/tools.js`：空实现但**契约保留**（§2 未落地）→ **非死代码**。

## checklist

| ID | 建议 |
|---|---|
| V-10 | **部分通过**（export-surface 绿 + 静态不可达=0）；闭包/bindings 探针未齐 → 不全额勾「通过」 |

## 需裁决

额度恢复后补跑 `probe-package-closure` + `probe-import-bindings` 再关 V-10；**禁止**本波删除。
