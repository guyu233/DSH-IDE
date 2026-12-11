# 任务书 W3-FIX-4 · 入库 + 体积精确化 + 文档/台账（写操作 · 第 4 批）

**前置裁决**：`ADJUDICATION-1.md` A2/A5/A6。
**归属表**：② DEV-W3-01/02/06/07；① V3-04/V3-05/V3-13/V3-15；③ RC-W3-01/02/03/06/07；④ C1b。

## 任务（四件事，全部可判读）

### A. 工作树入库（解决 DEV-W3-01）
把以下 **运行期** 文件 `git add`（不 commit）：
```
dsh-ide-plugin/launch/borrow/manifest.mjs
dsh-ide-plugin/launch/ready-stamp.mjs
dsh-ide-plugin/launch/startup-window.mjs
dsh-ide-plugin/peer/json-body.mjs
dsh-ide-plugin/peer/startup-routes.mjs
dsh-ide-plugin/shared/dsh-home.mjs
```
并把 `dsh-ide-plugin/scripts/` 下全部 `probe-*.mjs` 与 `probe-*.test.mjs`（含新增 `probe-lifecycle-double-instance.test.mjs`）`git add`。
**不要** `git add` 仓库根 `src/**` 的其它改动（属于产品轨，保持现状）。

**验收**：`git ls-files --others --exclude-standard dsh-ide-plugin | Where-Object { $_ -notmatch '/scripts/' }` 输出 **0 行**；`git ls-files --others --exclude-standard dsh-ide-plugin/scripts` 输出 **0 行**。

### B. 体积精确化（解决 DEV-W3-06 / A2）
`scripts/dsh-size-audit.mjs`：
1. `mb()` 保留 1 位小数，但**同一行追加精确字节**：
   `packed 0.1 MB (100618 B) / unpacked 0.3 MB (312345 B) / 58 files`
   实现：`console.log(\`packed ${mb(parsed.size)} (${parsed.size} B) / unpacked ${mb(parsed.unpackedSize)} (${parsed.unpackedSize} B) / ${parsed.entryCount} files\`)`
2. `package.json` 的 `dsh:size` 脚本改为 `node scripts/dsh-size-audit.mjs`（已是）；在脚本开头加一行 stderr 抑制说明：
   `// PowerShell wraps npm stderr as NativeCommandError; only exit code + packed line are authoritative.`
3. `dsh-ide-plugin/README.md` 与 `docs/DSH-IDE-重构台账.md`：把任何写死的历史字节数改为「以 `pnpm run dsh:size` 当次输出为准」并给出当次值占位（不写死具体数字，除台账「2026-12-10 Wave-2」历史行保留并标注 `superseded by Wave-3`）。

**验收**：`pnpm run dsh:size` 输出含 `(NNNN B)` 精确字节；`Select-String -Path scripts/dsh-size-audit.mjs -Pattern '\(\\$\\{parsed\\.size\\} B\\)'` 命中。

### C. 分叉登记 + tear-gate 叙事修正（解决 DEV-W3-02/07 / A6）
1. `dsh/client/README.md` 末尾新增小节：
```md
## 已登记分叉（有意偏离上游）

| 路径 | 引入 commit | 原因 | 上游状态（tag `dsh-v0.2.3-alpha.4`） |
|---|---|
| `connection/src/editor-peer.ts` | `e8fab210` | IDE 侧 `connection.createEditorPeer` 契约（EditorPeer Scheme D） | 上游无此文件 |
| `connection/src/{rpc,rpc-host,index,client/index}.ts` | `e8fab210` | 同上（类型 + 工厂 + 客户端装配） | 上游为旧形状 |

**升级规则**：`scripts/sync-dsh-client.ps1` 会整体覆盖 `dsh/client/*`；升级后必须重放本表所列改动，或等上游发布等价 `editor-peer` 后删除本表。`probe-contract-tear-gate` 断言「上游 tag 无此文件」以防遗忘。
```
2. `dsh/client/SOURCE.md` 在 `Do not invent packages...` 后追加：
```
**Local divergence (registered):** `connection/editor-peer.ts` + 5 files from `e8fab210` are not upstream. See README §已登记分叉.
```
3. `dsh-ide-plugin/scripts/probe-contract-tear-gate.test.mjs`：
   - 把 `assert.match(connectionLib, /createEditorPeer\s*\(/, 'in-tree connection must ship createEditorPeer')` 的 message 改为 `'in-tree connection FORK must ship createEditorPeer (upstream tag lacks editor-peer.ts)'`；
   - 在文件头注释加一句：`The in-tree lib is a registered fork, not upstream: the tear decision is made ONLY from the Desktop asar bytes.`
   - **不改** GAP OPEN/CLOSED 判据（仍以 asar 为准）。

**验收**：
```
node dsh-ide-plugin/scripts/probe-contract-tear-gate.test.mjs   → OK contract tear-gate: GAP OPEN ... (exit 0)
Select-String -Path dsh/client/README.md -Pattern '已登记分叉'    → 命中
Select-String -Path dsh/client/SOURCE.md -Pattern 'Local divergence' → 命中
```

### D. 文档补写（解决 A5 + V3-15）
1. `dsh-ide-plugin/README.md` 契约段追加：
```md
### `dsh.client.inject` semantics

`dsh.client.inject` is **informational package-name dependency metadata**（官方 `DshClientManifest`：*Informational package-name dependencies, not Cordis service injection*），不是 Cordis service 注入。列出的 10 项均为 `@deepseek-ai/dsh-*` 源码包名；它们不需要出现在 profile 的 `pnpm-lock.yaml`/`node_modules`——IDE 侧的 `dsh/client/*/lib` 是 in-tree 构建产物。
```
2. `docs/DSH-IDE-控制面契约.md`：若已有 `dsh.client.inject` 段落，补同一句；若无，在「插件契约」节追加。
3. `dsh-ide-plugin/README.md` 第 113 行附近分层表：`agent/ L4 ide.* tools + auto-context` → `agent/ L4 auto-context（§2 落地前无 tool 模块）`（与 FIX-3 一致；若 FIX-3 已改则跳过）。

**验收**：
```
Select-String -Path dsh-ide-plugin/README.md -Pattern 'Informational package-name dependencies' → 命中
Select-String -Path docs/DSH-IDE-控制面契约.md -Pattern 'Informational package-name dependencies' → 命中
```

## 回执格式

见 `05-tasks-receipts.md`；必须附：
- A/B/C/D 四段各自的验收命令 exit + 关键行
- `git status --short dsh-ide-plugin | Measure-Object` 前后计数
- 结论（通过/失败/阻塞）

## 禁止项

- 禁止 `git commit`
- 禁止 `git add` 仓库根 `src/**`（产品轨）
- 禁止改 tear-gate 的 GAP OPEN/CLOSED 判据（只改 message 与注释）
- 禁止在台账写死新的具体字节数（除「当次」引用）
