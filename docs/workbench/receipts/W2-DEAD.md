# W2-DEAD 回执（主智能体例外执行）

| 字段 | 内容 |
|---|---|
| 任务 ID | W2-DEAD |
| 产出物 | 本文件；承接 W1-DEAD reachability |
| 结论 | **通过**；**建议删除 = 空集** |

## 验收

| 探针 | exit | 一行 |
|---|---|---|
| `probe-export-surface` | 0 | 46 runtime modules, **no unreferenced exports** |
| `probe-package-closure` | 0 | 45 loadable modules all covered by `files[]` |
| `probe-import-bindings` | 0 | 233 named imports / 160 modules all resolve |
| `probe-boundary-closure` | 0 | 38 modules, no install-only borrow machinery |

## 分级

| 类 | 条数 | 说明 |
|---|---|---|
| 未使用依赖 | 0 | peer 三依赖均有运行期/探针引用 |
| 未使用导出 | 0 | export-surface |
| 孤儿 runtime 文件 | 0 | unreachableRuntime=0（W1-DEAD json） |
| barrel 阻断 | 0 风险 | `index.js` 仅 re-export config；可接受 |

## Top 5（均可达 · 不删）

1. `catalog/client.js` — C5 单文件契约  
2. `agent/auto-context.mjs` — 能力路径  
3. `launch/controller.mjs` — C7  
4. `agent/tools.js` — §2 空实现保留（非死）  
5. `shared/host-package.mjs` — **C8 磁盘存在但 git `??` Untracked** → 工程入库，非删除

## 建议

- ① V-10 → **通过**  
- **禁止本波删除**任何 runtime 文件  
- 主裁决：是否 `git add` C8（不自动 commit）
