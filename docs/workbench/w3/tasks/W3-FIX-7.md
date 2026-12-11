# 任务书 W3-FIX-7 · V3-13 解决：Host 包解析加 profile 回退，使普通 Node 可测 import 耗时（写操作 · 第 7 批）

**用户裁决**：「未决风险全部解决」。
**归属表**：① V3-13；③ RC-W3-12（新增）；④ C8。

## 主智能体已查证

- `dsh-ide-plugin/node_modules/@deepseek-ai/schemastery/index.js` 是 shim，`export … from "file:///…/app.asar/…/lib/index.mjs"`；普通 Node 无 asar 补丁 → `ERR_MODULE_NOT_FOUND`。
- **profile 有真实包**：`C:\Users\xiaow\.dsh\profiles\desktop\node_modules\@deepseek-ai\schemastery\lib\index.mjs` 存在，`pathToFileURL` 导入成功（导出 `default`）。
- `shared/host-package.mjs` 的 `installRoots()` 目前只查：`DSH_DESKTOP_DSH_DIR`、`process.resourcesPath` 父目录、`process.execPath` 父目录、`LOCALAPPDATA/Programs/DeepSeek Harness`。**不查 profile**。

## 任务

### 1. `dsh-ide-plugin/shared/host-package.mjs`
在 `installRoots()` 末尾（`LOCALAPPDATA` 之后）追加 profile 回退：

```js
	// Last resort: an installed profile can carry the Host package as a real
	// directory (pnpm hoists peer deps there). This is also the only source a
	// plain Node process can read — the Desktop install keeps the same files
	// inside app.asar, which needs Electron's fs patch.
	const dshHome = env.DSH_HOME ?? (env.USERPROFILE ? join(env.USERPROFILE, '.dsh') : null)
	push(env.DSH_PROFILE_DIR)
	if (dshHome) {
		push(join(dshHome, 'profiles', 'desktop'))
	}
```

（放在 `LOCALAPPDATA` push 之后，保持「裸 import → Desktop → profile」优先级。）

### 2. `dsh-ide-plugin/scripts/probe-config-cold-start.test.mjs`
不动（它用合成 fixture，优先级不受影响）。**新增**一条断言：`importHostPackage` 在 Desktop 不可读时会落到 profile —— 但这需要环境，改为在 `probe-import-bindings` 或新探针里做。**不强制**。

### 3. 新增 `dsh-ide-plugin/scripts/probe-import-timing.test.mjs`
```js
/**
 * Apply-time import cost, measured in plain Node.
 *
 * `index.js` is imported by the Host before `apply()`; a cold import must
 * resolve the schemastery peer without Electron's asar patch. This probe pins
 * both facts: the import completes, and it stays under a generous ceiling so a
 * future eager dependency cannot silently return to the apply path.
 */
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'

const started = performance.now()
const mod = await import('../index.js')
const ms = performance.now() - started

assert.equal(typeof mod.apply, 'function', 'index.js must export apply')
assert.equal(typeof mod.name, 'string', 'index.js must export name')
assert.equal(typeof mod.Config, 'object', 'index.js must re-export Config')
assert.ok(ms < 2000, `cold import must stay under 2000 ms, got ${ms.toFixed(1)} ms`)

console.log(`OK import timing: index.js cold import ${ms.toFixed(1)} ms (ceiling 2000 ms)`)
```
（若该探针在 CI 的裸机很慢，上限 2000 ms 已很宽松；如失败，把实测值写回执并调整到 2× 实测。）

### 4. `dsh-ide-plugin/scripts/probe-config-cold-start.test.mjs`
无需改；但**新增**一行注释说明 profile 回退。

### 5. 探针数
新增 1 → 83 + 1（FIX-6 后再算）。回执里如实写。

### 6. 文档
- `dsh-ide-plugin/README.md` 的 `shared/host-package.mjs` 段落补一句：`Resolution order: bare specifier → Desktop install (asar/unpacked) → installed profile (real directory); the profile step is what makes a plain-Node import measurable.`
- `docs/workbench/w3/01-verification-checklist.md` V3-13 待 FIX-7 回执后由主智能体改判。

## 可执行验收命令及期望输出

```
node dsh-ide-plugin/scripts/probe-import-timing.test.mjs  → OK import timing: index.js cold import <NNN> ms (exit 0)
node dsh-ide-plugin/scripts/probe-config-cold-start.test.mjs → exit 0
pnpm run dsh:probe-plugin                                  → exit 0（探针数 +1）
pnpm run dsh:quality                                       → DSH quality gate passed
```

## 回执格式

见 `05-tasks-receipts.md`；必须附 `git diff --stat`、4 条 exit + 最后一行、实测毫秒数。

## 禁止项

- 禁止把 profile 放在 Desktop 之前（会改变 Host 内解析优先级）
- 禁止写死 `C:\Users\...` 路径
- 禁止改 `dsh/client/**`
- 禁止 `git commit`
