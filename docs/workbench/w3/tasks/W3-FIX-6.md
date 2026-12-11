# 任务书 W3-FIX-6 · 消灭 EditorPeer polyfill：改用官方 `createPeer` + `authentication.register`（写操作 · 第 6 批）

**用户裁决（2026-12-11）**：「3 你自己去看看 github 上 deepseekharness 的源码来做判断全部解决掉」。

## 主智能体已查证的上游事实（可直接引用）

1. `dsh-v0.2.3-alpha.4` 的 `packages/client/connection/src/rpc.ts`：
   - `HostConnectionHandle` **只有** `createPeer(options: { principal, interactions? }): PeerScope`；
   - **无** `createEditorPeer`（`gh api` 解码后 `createEditorPeer: False`）。
2. `src/authentication.ts`：`ConnectionAuthentication.register(provider): () => Promise<void>`，是 **Service 的 effect 注册**，卸载自动撤回。
3. `src/rpc-host.ts`：`createSharedFetchHandler('/api')` 对 exact route 的判据是 `peer.principal.kind !== 'owner' → 403`；非 exact 走 interceptor。
4. **本机 asar（0.2.3-alpha.4 实际字节）**：`createPeer` 存在（1 处），`authentication.register` 存在（5 处），`createEditorPeer` **0 处**。

## 结论（本任务的核心判断）

`peer/install-editor-peer-contract.mjs` 的 9151 B + 两个分支（installed / native）+ `presentAsOwnerSurface` + `authentication` 抬升 + `createSharedFetchHandler` wrap，**全都只为一件事**：让 `connection.createEditorPeer` 存在。而 `bridge.js` 是唯一调用点。

既然 asar 有 `createPeer` + `authentication.register`，可以**完全不做 Host mutation**：
- `connection.createPeer({ principal: { kind: 'editor' }, interactions: 'answer' })` 创建 peer；
- `connection.authentication.register({ authenticate })` 用自己的 credential 校验并返回 `presentAsOwnerSurface(peer)`（满足 exact route 的 owner 门）；
- 返回 `{ id, peer, credential, signal, dispose }`。

净效果与 installed 分支**行为等价**，但：
- 不再改写 `connection.createEditorPeer`（Host mutation 从 1 降到 **0**）；
- 不再有 native/installed 分支、不再有 stale-contract 识别、不再有 `__dshIdeInstalled` 标记；
- `authentication.register` 是官方 effect API，返回 disposer，卸载即撤回；
- tear-gate 的存在理由消失（没有可撕的 polyfill）→ 删除。

## 精确改动

### 1. 新增 `dsh-ide-plugin/peer/editor-session.mjs`

```js
/**
 * EditorPeer session on the stock Host connection.
 *
 * Uses only the official, effect-scoped `connection` APIs — `createPeer` and
 * `authentication.register` — so the plugin mutates no Host factory and unload
 * needs no restore path beyond the registration disposer.
 *
 * Exact `/api` routes are owner-gated (`peer.principal.kind !== 'owner' → 403`);
 * an editor Peer is therefore presented as the owner Remote surface at admit
 * time. The credential never leaves the main process.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto'

const EDITOR_AUTH_SCHEME = 'DshEditor'
const SCHEME_PREFIX = `${EDITOR_AUTH_SCHEME} `

function headerValue(request, name) {
	const raw = request?.headers?.[name]
	if (Array.isArray(raw)) return raw[0]
	return typeof raw === 'string' ? raw : undefined
}

export function presentedEditorCredential(request) {
	const authorization = headerValue(request, 'authorization')
	if (typeof authorization !== 'string' || !authorization.startsWith(SCHEME_PREFIX)) return undefined
	const credential = authorization.slice(SCHEME_PREFIX.length).trim()
	return credential.length > 0 ? credential : undefined
}

export function editorAuthorization(credential) {
	return `${SCHEME_PREFIX}${credential}`
}

export function credentialsEqual(a, b) {
	if (typeof a !== 'string' || typeof b !== 'string') return false
	const left = Buffer.from(a, 'utf8')
	const right = Buffer.from(b, 'utf8')
	return left.length === right.length && timingSafeEqual(left, right)
}

const OWNER_PRINCIPAL = Object.freeze({ kind: 'owner' })

/**
 * Present an editor Peer as the owner Remote surface for the Host `/api` gate.
 * Identity for logging stays the underlying Peer object.
 */
export function presentAsOwnerSurface(peer) {
	if (peer === undefined || peer === null) return peer
	if (peer.principal?.kind !== 'editor') return peer
	if (peer.__dshIdeOwnerSurface === true) return peer
	return new Proxy(peer, {
		get(target, property, receiver) {
			if (property === 'principal') return OWNER_PRINCIPAL
			if (property === '__dshIdeOwnerSurface') return true
			const value = Reflect.get(target, property, receiver)
			return typeof value === 'function' ? value.bind(target) : value
		},
	})
}

/**
 * Mount one EditorPeer session.
 * @param {object} connection Host `ctx.connection` (HostConnectionService)
 * @param {(line: string) => void} trace
 */
export function mountEditorSession(connection, trace) {
	if (typeof connection?.createPeer !== 'function' || typeof connection?.authentication?.register !== 'function') {
		throw new Error('dsh-ide peer: connection.createPeer / authentication.register missing')
	}
	const credential = randomBytes(24).toString('hex')
	const peer = connection.createPeer({
		principal: { kind: 'editor' },
		interactions: 'answer',
	})
	let withdrawn = false
	const disposeAdmit = connection.authentication.register({
		authenticate(request) {
			if (!credentialsEqual(presentedEditorCredential(request), credential)) return undefined
			if (peer.signal?.aborted) return undefined
			return presentAsOwnerSurface(peer)
		},
	})
	const dispose = async () => {
		if (withdrawn) return
		withdrawn = true
		try {
			await disposeAdmit()
		} catch {
			/* connection already disposed */
		}
		await peer.dispose()
	}
	peer.signal?.addEventListener?.('abort', () => {
		if (withdrawn) return
		withdrawn = true
		void Promise.resolve(disposeAdmit()).catch(() => undefined)
	}, { once: true })
	trace(`editor session mounted id=${peer.id}`)
	return { id: peer.id, peer, credential, signal: peer.signal, dispose }
}
```

### 2. `dsh-ide-plugin/peer/bridge.js`
- 删除 `import { installEditorPeerContract }`；
- 改为 `import { mountEditorSession, credentialsEqual } from './editor-session.mjs'`（`credentialsEqual` 从 `credential.mjs` 保留亦可，任选一处，不要双份）；
- `ensureMounted(connection)`：
  ```js
  if (handle && handle.signal?.aborted !== true) return handle
  if (handle) { const previous = handle; handle = null; void previous.dispose().catch(() => undefined) }
  handle = mountEditorSession(connection, trace)
  return handle
  ```
- 删除 `releaseContract`/`restoreContract`/`installed.status` 逻辑；`dispose()` 只 `handle.dispose()`。

### 3. 删除文件
- `dsh-ide-plugin/peer/install-editor-peer-contract.mjs`
- `dsh-ide-plugin/scripts/probe-contract-tear-gate.test.mjs`
- `dsh-ide-plugin/scripts/probe-contract-minimal-mutation.test.mjs`
- `dsh-ide-plugin/scripts/probe-contract-reversibility.test.mjs`
- `dsh-ide-plugin/scripts/probe-shared-fetch-editor.test.mjs`
- `dsh-ide-plugin/scripts/probe-editor-peer-lib.test.mjs`

### 4. 新增 `dsh-ide-plugin/scripts/probe-editor-session.test.mjs`
覆盖：
1. `mountEditorSession` 对 fake connection：`createPeer` 被调用一次且 `principal.kind === 'editor'`、`interactions === 'answer'`；
2. **未**改写 `connection.createEditorPeer`（fake 上原本没有，挂载后仍 `undefined`）；
3. 正确 credential → `authenticate()` 返回的 `principal.kind === 'owner'`，`id` 等于 peer.id；
4. 错误 credential / 空 header → `undefined`；
5. `dispose()` 后 provider 被撤回（fake 的 register 返回 disposer 计数）、`peer.dispose` 被调用；
6. 二次 `dispose()` 幂等；
7. 两个 `mountEditorSession` 实例互不干扰（各自 credential 只认自己的 peer）。

输出 `OK editor session: official createPeer + authentication.register only; reversible; isolated`。

### 5. 探针同步
- `probe-plugin-lifecycle.test.mjs` / `probe-lifecycle-regressions.test.mjs` / `probe-peer-inject-scope.test.mjs` / `probe-catalog-boundary.test.mjs` / `probe-no-door-shell.test.mjs`：`git grep -n "installEditorPeerContract\|createEditorPeer\|install-editor-peer" -- dsh-ide-plugin/scripts` 逐条清理（改为 `mountEditorSession` 或删除对已删机制的断言，**不得放宽其它断言**）。
- `probe-layers-wire.test.mjs` / `probe-agent-boundary.test.mjs`：若含 `createEditorPeer` forbidden 列表，保留 forbidden（新代码也不应出现该字符串）。

### 6. 文档/台账
- `dsh-ide-plugin/LAYERS.md`：L3 描述改「`connection.createPeer` + `authentication.register`（官方 effect API）；零 Host 工厂改写」；删除 tear-gate 提及。
- `dsh-ide-plugin/README.md`：删除「installs the identical contract on the live service」段，改为「mounts an editor Peer through the official `createPeer` + `authentication.register`; no Host factory is mutated」；路由表如提 `createEditorPeer` 改 `createPeer`。
- `docs/workbench/w3/04-patch-ledger.md`：C1/C2 改为「**已撕（Wave-3 FIX-6：无 Host mutation，polyfill 删除）**」；C1b 标注「in-tree 分叉已无消费者，待 FIX-8 删除」。
- `docs/DSH-IDE-重构台账.md` C1/C2 行同步。
- `docs/DSH-IDE-控制面契约.md`：把 `Host createEditorPeer` 表述改为 `Host createPeer + authentication.register`（仅该术语，不改契约语义）。

## 可执行验收命令及期望输出

```
node dsh-ide-plugin/scripts/probe-editor-session.test.mjs        → OK editor session: ... (exit 0)
git grep -n "installEditorPeerContract\|install-editor-peer\|__dshIdeInstalled" -- dsh-ide-plugin → 0 行
git grep -n "connection.createEditorPeer" -- dsh-ide-plugin       → 0 行（只允许 probe 的 forbidden 列表出现字符串 createEditorPeer）
node dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs       → exit 0
node dsh-ide-plugin/scripts/probe-lifecycle-regressions.test.mjs  → exit 0
node dsh-ide-plugin/scripts/probe-peer-inject-scope.test.mjs      → exit 0
pnpm run dsh:probe-plugin                                         → exit 0（探针数 = 83 - 5 删除 + 1 新增 = 79）
pnpm run dsh:quality                                              → DSH quality gate passed
pnpm run dsh:build-plugin                                         → exit 0
```

## 回执格式

见 `05-tasks-receipts.md`；必须附 `git diff --stat`、上述 9 条 exit + 最后一行、探针数变化说明、`git grep createEditorPeer` 的完整命中列表（证明只剩 forbidden 列表）。

## 禁止项

- 禁止保留任何形态的 `createEditorPeer` 安装/探测分支
- 禁止改 `dsh/client/**`（FIX-8 负责）
- 禁止改 `agent/auto-context.mjs` / `agent/inbox.mjs`
- 禁止放宽 `probe-no-door-shell` 的 borrow-owner 断言
- 禁止 `git commit`
