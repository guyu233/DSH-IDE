# ② 偏差表

| ID | 偏差摘要 | 复现命令 | 期望 | 实际 | 影响 | 状态 | 关联 |
|---|---|---|---|---|---|---|---|
| DEV-DOC-01 | stock G4 仅文件名 | W1-DOC | 全路径可 Test-Path | 曾歧义 | 核对误报 | **关闭** | V-16 |
| DEV-BASE-01 | 门禁未当次跑 | dsh:probe/quality/build/size | 有当次 exit | Wave-1 额度 | 全部门禁 | **关闭** | V-01..V-04；W2-VERIFY |
| DEV-REV-01 | 裸注册未证 | lifecycle 探针 | 有 exit 输出 | Wave-1 额度 | 可逆性 | **关闭** | V-08/09；W2-REV |
| DEV-C8-01 | `shared/host-package.mjs` git Untracked | `git status` | 应入库跟踪 | 已 `git add`（staged） | 冷启动依赖 C8 | **已根治待回归**（commit 待用户明示） | C8；W2 续 |
| DEV-Q-SKIP-01 | compose-shell-resize SKIP | dsh:quality | 可选跑通 | SKIP react 未解析 | 非 fail | **关闭（不适用）** | V-02 |

## 非偏差

| 项 | 说明 |
|---|---|
| DEF-01/02/03 符号仍在 | 已知开放产品债，非本 Wave 插件偏差 |
| PATCH 全保留 | tear-gate GAP OPEN；可撕=0 |
| §2 tools 空注册 | 与契约一致 |
| client lifecycle 留 eager face | G16 设计，非泄漏 |

## 状态枚举

`开放` | `已链根因` | `已根治待回归` | `关闭` | `误报撤销` | `不适用`
