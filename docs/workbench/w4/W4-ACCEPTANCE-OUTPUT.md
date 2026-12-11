# Wave-4 验收命令与当次输出（附录）

> 本文件是 [`W4-FINAL-JUDGMENT.md`](./W4-FINAL-JUDGMENT.md) 的附录，承载「附全部验收命令输出」要求。
> 采集时间：2026-12-11 18:15:53（Asia/Shanghai） · HEAD = b17eeac2
> 全部命令在隔离 `DSH_HOME` 下执行；exit code 为当次实测值。

## 1 离线门禁（全量）

```powershell
node scripts/dsh-probe-plugin.mjs
```

输出（尾部 6 行）：

```text
OK version sync package=product=1.148.0

── probe-when-port.test.mjs ──
OK whenWebServerPort live/trap/listening/unwrap

90 offline probes passed
```

**exit code：`0`**

## 2 生命周期可逆（apply→unload→apply→unload）

```powershell
node dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs
```

输出（尾部 6 行）：

```text
OK plugin lifecycle: apply wired 10 routes, unload left no residue, re-apply idempotent
```

**exit code：`0`**

## 3 inject 域重入对称性

```powershell
node dsh-ide-plugin/scripts/probe-inject-flap.test.mjs
```

输出（尾部 6 行）：

```text
A ok: 3 flaps -> registered stays 1 (disposer symmetry holds)
B ok: dispose-before-load leaves 0 registrations
C ok: load failure stays contained (no unhandledRejection)
OK inject flap: registration symmetric across re-inject; pending load never registers; failures contained
```

**exit code：`0`**

## 4 Desktop⊥IDE 共存（R8 后）

```powershell
node dsh-ide-plugin/scripts/probe-desktop-ide-coexistence.test.mjs
```

输出（尾部 6 行）：

```text
OK desktop⊥ide coexistence: no shared ide_* mount; tool hooks non-blocking
```

**exit code：`0`**

## 5 HOST-TOOL 注册面

```powershell
node dsh-ide-plugin/scripts/probe-ide-tools-registration.test.mjs
```

输出（尾部 6 行）：

```text
OK ide tools registration: 1 HOST-TOOL, deferLoading, host git, reversible
```

**exit code：`0`**

## 6 scm_status XY 分类 + cwd 校验

```powershell
node dsh-ide-plugin/scripts/probe-scm-status.test.mjs
```

输出（尾部 6 行）：

```text
OK scm status: XY classification 26/26; missing cwd 0.1ms without spawn; 5 wrong-typed paths closed
```

**exit code：`0`**

## 7 context 预算上限

```powershell
node dsh-ide-plugin/scripts/probe-auto-context-budget.test.mjs
```

输出（尾部 6 行）：

```text
OK auto-context budget: 1600 -> 1600 chars (truncated), 8 open editors, 4 folders, junk slots preserved
```

**exit code：`0`**

## 8 inbox 背压 + timeout 闸

```powershell
node dsh-ide-plugin/scripts/probe-inbox-backpressure.test.mjs
```

输出（尾部 6 行）：

```text
OK inbox backpressure: 300 asks -> 256 pending / >=44 queue-full; dispose reset; timeout gate
```

**exit code：`0`**

## 9 spill 路径已移除（反向断言）

```powershell
node dsh-ide-plugin/scripts/probe-spill-removed.test.mjs
```

输出（尾部 6 行）：

```text
OK spill removed: no diagnostics spill/notice path; accepted write returns next-layer decision unchanged
```

**exit code：`0`**

## 10 宿主隔离

```powershell
node dsh-ide-plugin/scripts/probe-host-isolation.test.mjs
```

输出（尾部 6 行）：

```text
OK host isolation: 47 runtime files scanned; L3/L4 report PLUGIN FAULT; no microtask-throw
```

**exit code：`0`**

## 11 插件共存（insert-only patch）

```powershell
node dsh-ide-plugin/scripts/probe-plugin-coexistence.test.mjs
```

输出（尾部 6 行）：

```text
OK plugin coexistence: insert-only patch; no sibling mutation; namespaced client surface
```

**exit code：`0`**

## 12 借用层（fixture 隔离）

```powershell
node dsh-ide-plugin/scripts/probe-borrow.test.mjs
```

输出（尾部 6 行）：

```text
OK borrow materialize (synthetic fixture) root=C:\Users\xiaow\AppData\Local\Temp\dsh-ide-borrow-probe-a5Cka4\install electron=44.11.5 linked=5 pruned=0 fixture=C:\Users\xiaow\AppData\Local\Temp\dsh-ide-borrow-probe-a5Cka4
OK borrow probe wrote only inside its own temp fixture
```

**exit code：`0`**

## 13 死代码导出面

```powershell
node dsh-ide-plugin/scripts/probe-export-surface.test.mjs
```

输出（尾部 6 行）：

```text
OK export surface: 48 runtime modules, no unreferenced exports
```

**exit code：`0`**

## 14 包清单闭合

```powershell
node dsh-ide-plugin/scripts/probe-package-closure.test.mjs
```

输出（尾部 6 行）：

```text
OK package closure: 47 loadable modules all covered by files[]
```

**exit code：`0`**

## 15 XY oracle（121 组合）

```powershell
node docs/workbench/w4/_probe/w4-r7-xy-matrix.mjs
```

输出（尾部 6 行）：

```text
numeric input (12345) → [{"label":"Other","count":1}] (no throw; falls to Other via String(12345))
object input ({}) → [{"label":"Other","count":1}] (no throw)
XY matrix: fed 121 combos (11x11); mismatches 0
required 24 combos all matched; ignored(!!)→Other confirmed
OK xy classification: 121/121 combos match the task-book oracle
```

**exit code：`0`**

## 16 context 预算穷举

```powershell
node docs/workbench/w4/_probe/w4-r7-context-budget.mjs
```

输出（尾部 6 行）：

```text
folders-notarray	len=16	lines=1	trunc=false
empty-arrays	len=16	lines=1	trunc=false
empty-strings	len=16	lines=1	trunc=false
editedPath-5000	len=217	lines=2	trunc=false
worst-realistic	len=1600	lines=6	trunc=true
OK auto-context budget: single<=200, item<=120, editors<=8, folders<=4, total<=2000
```

**exit code：`0`**

## 17 体积审计

```powershell
node scripts/dsh-size-audit.mjs
```

输出（尾部 6 行）：

```text
      0.0 MB  bootstrap-cli.js
      0.0 MB  main.js
      0.0 MB  bootstrap-server.js
    112.6 MB  TOTAL

wrote scripts\dsh-size-report.json
```

**exit code：`0`**


