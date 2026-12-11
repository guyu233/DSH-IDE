# 任务书 W3-FIX-3 · 删除空壳工具链（写操作 · 第 3 批）

**前置裁决**：`ADJUDICATION-1.md` A4（已放行：删除）。
**归属表**：③ RC-W3-05；② DEV-W3-04；① V3-12；④ W3-P1。

## 任务

删除「0 个工具 + 74 行机制」的空壳：删 `agent/tools.js`，`agent/attach.mjs` 只保留 auto-context；同步更新 5 个探针与 3 处文档；`package.json` 的 `dsh-tools` peer 若不再被生产代码 import，则一并移除（**先验证再删**）。

## 精确改动

### 1. 删除 `dsh-ide-plugin/agent/tools.js`
`git rm` 或直接删除文件。

### 2. `dsh-ide-plugin/agent/attach.mjs`
- 整段删除 `ctx.inject(['tools'], ...)`（约 34–105 行，即 `inject` → `injected.effect` → `return () => {...}` 全部）。
- 保留 `ctx.effect(() => installIdeAutoContext(ctx, inbox, trace), 'dsh-ide: auto context')`。
- 文件头注释改为：

```
/**
 * L4 Agent attach: automatic editor context only.
 *
 * Model-facing `ide_*` tools are **not implemented** (capability §2). When §2
 * lands, add a tools module and its inject here — do not resurrect an empty
 * mount path: a registration surface that registers nothing is not a contract,
 * it is a failure mode (probe-l4-inject-crash documented the Host-fatal variant).
 *
 * Inbox ownership: assembly (`index.js`) creates the inbox; Peer transports
 * take/complete; this layer only asks. Does not spawn windows, hold credentials,
 * or call Launch (L4 ↛ L2).
 */
```

- 删除不再使用的 `reportPluginFault` import（若 auto-context 路径仍需则保留；`installIdeAutoContext` 自带 host-safe，attach 本身不再用 → 删除）。
- 保留 `trace` import（auto-context 第 3 参）。

### 3. `dsh-ide-plugin/package.json`
- 若 `git grep "@deepseek-ai/dsh-tools" -- dsh-ide-plugin` 在**生产代码**（排除 README/probe/package.json 本身）已无命中：
  - 从 `peerDependencies` 删除 `@deepseek-ai/dsh-tools`；
  - 从 `files` 无需改（agent/** 保留，attach/auto-context/inbox 仍在）。
- 同步删除 `dsh-ide-plugin/node_modules/@deepseek-ai/dsh-tools/`（本地 stub 目录；不入 git）。
- **若仍有生产命中**：保留 peer，回执说明。

### 4. 探针更新（5 个）

| 文件 | 改动 |
|---|---|
| `scripts/probe-ide-tools-contract.test.mjs` | 删除对 `tools.js` 的读取与 `registerIdeTools` 断言；改为断言 `agent/` 下**不存在** `tools.js`，且 `attach.mjs` 不含 `tools.register` / `inject(['tools']`；保留 auto-context 断言；日志改为 `OK ide tools contract: model tools absent; auto-context/capability hooks present` |
| `scripts/probe-l4-inject-crash.test.mjs` | 保留 broken/fixed 两个**抽象**用例（它们演示的是 Cordis inject 语义，不依赖 attach）；删除末尾对 `source` 的 `registerIdeTools` 断言，改为断言 `attach.mjs` 不含 `inject(['tools']`；`installedNote` 逻辑保留 |
| `scripts/probe-layers-wire.test.mjs` | 删除 `assert.match(agentAttach, /registerIdeTools/)`；保留 `installIdeAutoContext` 与 `doesNotMatch(createInbox)` |
| `scripts/probe-agent-boundary.test.mjs` | 删除 `tools.js required`、`registerIdeTools`、`const tools = ...` 整段；保留 auto-context 与 inbox 断言 |
| `scripts/probe-host-peers.test.mjs` | 删除 `tools.js must load lazily` / `no static tools.js` / `const tools = injected.tools` / `scope.dispose` 四条 attach 断言；保留 `ensureHostPeers`、`dsh-tools must stay a peerDependency` **仅当第 3 步保留了 peer**，否则改为断言 `!pkg.peerDependencies['@deepseek-ai/dsh-tools']` |

### 5. 文档（3 处）
- `dsh-ide-plugin/LAYERS.md`：删「L4 注册 zero model tools ... lazy tool extension point is pinned by probes」句；改为「L4 只装 auto-context；§2 未落地前不保留任何 tool 挂载路径」。
- `dsh-ide-plugin/README.md`：删/改 `agent/tools.js loads only after that wiring` 句与 §2 相关「空实现保留」措辞。
- `docs/DSH-IDE-给DSH补充能力.md` §5 代码地图：`agent/tools.js`（现应空）→ `agent/attach.mjs`（auto-context；§2 落地前无 tool 模块）。

## 可执行验收命令及期望输出

```
node dsh-ide-plugin/scripts/probe-ide-tools-contract.test.mjs   → OK ide tools contract: model tools absent; ... (exit 0)
node dsh-ide-plugin/scripts/probe-l4-inject-crash.test.mjs      → OK L4 inject crash repro: ... (exit 0)
node dsh-ide-plugin/scripts/probe-layers-wire.test.mjs          → OK L1↔L2↔L3↔L4 assembly wire ... (exit 0)
node dsh-ide-plugin/scripts/probe-agent-boundary.test.mjs       → OK L4 agent boundary ... (exit 0)
node dsh-ide-plugin/scripts/probe-host-peers.test.mjs           → OK host peers ... (exit 0)
Test-Path dsh-ide-plugin/agent/tools.js                          → False
pnpm run dsh:probe-plugin                                        → 83 offline probes passed (exit 0)
pnpm run dsh:quality                                             → DSH quality gate passed (exit 0)
```

## 回执格式

见 `05-tasks-receipts.md`；必须附：
- `git diff --stat` 一行（含删除文件）
- `git grep "@deepseek-ai/dsh-tools" -- dsh-ide-plugin` 结果（决定 peer 去留的证据）
- 上述 8 条命令 exit + 最后一行

## 禁止项

- 禁止保留「空 registerIdeTools」兼容层
- 禁止改 `auto-context.mjs` 的逻辑（只改 attach 与探针）
- 禁止改 `inbox.mjs`
- 禁止为通过探针而弱化断言（只允许删除对已删机制的断言，不允许放宽其它断言）
