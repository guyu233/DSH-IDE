# W1-DOC 回执 · 文档契约核对（部分回收 · 子智能体额度中断）

| 字段 | 内容 |
|---|---|
| 任务 ID | W1-DOC |
| 子智能体 | 189129b6-3d75-4c7d-a968-b11fee7257e0 |
| 结论 | **阻塞（额度）+ 主智能体短验收回收** |
| 完整任务书 | 未跑完（stock glob / DEF 全盘递归被 abort） |
| 回收来源 | 失败 shell 半输出 + 主智能体短 Select-String/Grep（非长门禁） |

## 验收命令输出（回收）

### tools.js（V-14）

```
4–8: 注释声明 Empty until §2；do not register the seven
22: export function registerIdeTools(...)
27: Intentionally empty — §2 approved, implementation pending
```

无实际 `tools.register(ide_*)` 调用。**与 README/§2「已批未注册」一致。**

### R1 残留（V-16 局部）

```
viewPaneContainer.ts: no matches for forceOrientation|hidePaneHeaders
```

与台账「已删」一致。

### DEF-01 `contain:strict`（V-17）

```
dshCanvasHost.css:20: contain: strict;
dshSurfaceService.ts:206: ...contain:strict;...
```

开放根因信号仍在。

### stock 路径半表（失败 shell 589307 · 固定路径段）

所列 ROOM/多数 HOOK：**EXISTS**。  
脚本误用路径 `welcomeGettingStarted/.../editorGroupWatermark.ts`、`tips/.../chatTipCatalog.ts` → MISSING。  
**真路径（主智能体复核）：**

- `src/vs/workbench/browser/parts/editor/editorGroupWatermark.ts` EXISTS  
- `src/vs/workbench/contrib/chat/browser/chatTipCatalog.ts` EXISTS  

→ 非文件消失；属核对脚本路径错误。stock 清单 G4 行仅写文件名未写全路径（文档精度债，见偏差建议）。

### DEF-02 / DEF-03（主智能体定点 Grep 补完 abort 扫描）

```
dsh/client/ui-settings-general/src/client/SettingsRoot.module.css:146: min-width: 720px;
dsh/client/compose-shell/src/client/ComposeShell.tsx:266: viewportWidth: Math.max(viewportWidth, 1200),
```

与 DEF 清单开放声明一致（信号仍在 ≠ 已根治）。

## checklist 建议状态

| ID | 建议 | 依据 |
|---|---|---|
| V-14 | 通过 | tools 空注册 + 注释 |
| V-15 | 阻塞 | 跨文档状态句未完整机械化（额度中断） |
| V-16 | 部分通过 | R1 无残留；ROOM/HOOK 抽样 EXISTS；PEEL 真路径 EXISTS；清单缺全路径 |
| V-17 | 通过（开放项可检索） | DEF-01/02/03 符号命中 |

## 对工作台建议变更

- ② 建议 DEV-DOC-01：stock G4 两处只写文件名，核对易误路径 → 补全路径（RC-DOC，非代码病）
- ④ ST-R1：磁盘复核通过（无符号）

## 需主智能体裁决

1. V-15 跨文档一致性是否额度恢复后重派，或接受「抽样无矛盾」暂挂  
2. DEV-DOC-01 是否立即改 stock 清单（写文档；本波默认可做文档修正，但用户未要求改文档——标建议待放行）
