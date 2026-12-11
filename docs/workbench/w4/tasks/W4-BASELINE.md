# 任务书 W4-BASELINE — R3：`C-BASELINE` 可在无授权下完成的部分

## 簇现状（主智能体裁决）
`C-BASELINE` 成员：WI-001、006、007、012、013、014、015、021、025。
其中 **只有 2 条可在「无 git 写授权」下根治**：**WI-025**、**WI-006**。其余（001/007/012）阻塞于用户 commit 授权，**021 只能缓解不可根治**（015 是探针临时目录，014 是方法学限制，013 是环境事实）。

## 任务（两件，按序；每件独立验收）

### T1 — WI-025：`probe-import-timing` 自足化
**现状**：`probe-import-timing.test.mjs` 在隔离空 `DSH_HOME` 下失败（`cannot resolve @deepseek-ai/schemastery`），只有指向真实 profile 的 `DSH_PROBE_REAL_HOME` 才过。这使门禁读数分裂为「真实 home 87/87 / 空 home 86/87」。

**要做**：让该探针**在空 `DSH_HOME` 下也能自足**，做法二选一并说明理由：
- **A 案（推荐）**：探针自身在临时目录里**搭一个最小 profile fixture**（含 `node_modules/@deepseek-ai/schemastery` 的可解析入口——可以是指向仓库内或 Desktop 安装的 symlink/junction，也可以是复制最小 `package.json` + `index.js` stub），然后在 fixture 上测 import 计时。**不得**再依赖 `DSH_PROBE_REAL_HOME`。
- **B 案**：若确实无法在无真实包时测量，则把该探针改为**显式 skip 并 exit 0**，输出 `SKIP import timing: no resolvable schemastery in isolated home`，并在回执里说明这是「可判定 skip」而非「静默通过」。

**硬性**：改完后 `DSH_HOME=<全新空临时目录> node scripts/dsh-probe-plugin.mjs` 必须 **exit 0 且失败数 0**（允许 SKIP 行，但要打印出来）。

### T2 — WI-006：产物新鲜度
**现状**：`dsh-ide-plugin/dist/dsh-ide-1.0.0-dev.2.tgz`（106 701 B）是 12:12 之前构建的；`agent/*.mjs` 在 R2 已改 → **产物与源码不同步**。`.gitignore:45 dist` 已覆盖，**不是入树问题**。

**要做**：重跑 `pnpm run dsh:build-plugin`（或 `node dsh-ide-plugin/scripts/build-plugin.mjs`），让 `dist/` 与新源码对齐，并记录新的精确字节数/文件数/sha256。

**验收**：
- `node dsh-ide-plugin/scripts/build-plugin.mjs` → exit 0，输出 `artifact:` / `sha256:` / `files:`
- `node scripts/dsh-size-audit.mjs` → exit 0，`packed … (N B)` 与 build 输出字节数**一致**
- `node -e "console.log(require('fs').statSync('dsh-ide-plugin/dist/'+require('fs').readdirSync('dsh-ide-plugin/dist').find(f=>f.endsWith('.tgz'))).size)"` → 与上面一致

## 允许写入（白名单）
1. `dsh-ide-plugin/scripts/probe-import-timing.test.mjs`
2. `scripts/dsh-probe-plugin.mjs`（**仅当**需要调整 `DSH_PROBE_REAL_HOME` 注入；改动必须向后兼容，且必须说明理由）
3. `dsh-ide-plugin/dist/**`（构建产物，已被 gitignore）
4. `docs/workbench/w4/receipts/W4-BASELINE.md`

## 严禁
- 改 `dsh-ide-plugin/agent/**`、`peer/**`、`launch/**`、`catalog/**`、`shared/**`、`package.json`、`README.md`、`LAYERS.md`
- 改 `dsh/**`、`src/**`、`docs/known-issues.md`
- **任何 git 写操作**（commit/stash/checkout/clean/add/rm）
- 启动 Desktop / IDE / Computer Use

## 回执格式
`docs/workbench/w4/receipts/W4-BASELINE.md`：
```
任务 ID: W4-BASELINE
T1 方案: A / B + 理由
T1 验收: <命令原文> → <exit + 关键输出行>
T2 验收: <三条命令原文> → <exit + 字节数/文件数/sha256>
diff 摘要: <文件 + 增删行数>
回归守卫: <dsh:probe-plugin 在空 DSH_HOME 下的结果> + <dsh:quality>
结论: 通过 / 失败 / 阻塞
对工作台建议变更: <可关闭的 WI 及证据>
需裁决问题:
```

## 禁止项（重申）
- 不许用「skip 掉失败探针」冒充修复（B 案必须打印显式 SKIP 行并说明可判定性）
- 不许把 `DSH_PROBE_REAL_HOME` 依赖从一个探针挪到另一个探针
- 报告里禁止「代码整洁/功能正常」这类语义描述
