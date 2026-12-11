# 任务书 W3-FIX-5 · 版本解耦 + C4 `autoLaunch` 彻底删除（写操作 · 第 5 批）

**用户裁决（2026-12-11）**：选项 A —— 插件版本改为与 DSH 解耦的独立序列；「未决风险」全部解决。
**归属表**：④ C4 / W3-C1 / W3-C2；② DEV-W3-09（新增）；③ RC-W3-11（新增）。
**上游证据**（主智能体已查）：`gh api repos/deepseek-ai/deepseek-harness/tags` 最高 `dsh-v0.2.3-alpha.4`；插件 `version` 与 DSH 版本是两条轴。当前工作树 `0.2.3-alpha.5` **从未进过任何 commit**（`git log --all -S'0.2.3-alpha.5'` 为空）。profile 中仅 `autoLaunch: false` 一处（默认值，删除安全）。

## 任务 A：插件版本独立

`dsh-ide-plugin/package.json`：
- `"version": "1.0.0-dev.1"`（独立序列；`engines.dsh` 保持 `^0.2.3-alpha.4` 不变）。
- 在 `README.md` 「Configuration」前新增一节：
```md
## Versioning

`dsh-ide` uses its own version line (`1.0.0-dev.N`), independent of the DSH runtime
(`0.2.3-alpha.4`). The compatible DSH range is declared only in `engines.dsh` and
`peerDependencies`; a plugin version never implies a DSH release.
```
- 搜索并替换文档中把 `0.2.3-alpha.5` 当插件版本引用的地方（`docs/workbench/**` 历史回执除外，不改历史）。

## 任务 B：删除 C4 `autoLaunch`（行配置字段）

用户已授权；删除条件全部满足：插件 major 提升到 1；profile 仅 `autoLaunch: false`（默认值）；迁移逻辑已无实际用户。

精确改动：
1. `dsh-ide-plugin/config.mjs`：删除 `autoLaunch` 字段与 `Legacy...` 描述，只留 `appDir`。
2. `dsh-ide-plugin/index.js`：`createLaunchController({ pluginRoot: here, appDir: settings.appDir })`，删除 `autoLaunch: settings.autoLaunch === true`。
3. `dsh-ide-plugin/launch/controller.mjs`：
   - 删除 `autoLaunch` 参数与 `migrateLegacyAutoLaunch` import/调用；
   - `resolveStartupLaunch({ ...stored })`（两处）不再传 `autoLaunch`。
4. `dsh-ide-plugin/launch/startup-window.mjs`：
   - 删除 `migrateLegacyAutoLaunch` 整个函数与导出；
   - `resolveStartupLaunch` 删除 `autoLaunch` 入参、`input.autoLaunch === true` 分支及 JSDoc。
5. `dsh-ide-plugin/peer/session.mjs`：**保留** `autoLaunch: launchIde` 的 wire 别名（那是 hello 协议的 IDE 兼容字段，与行配置无关）；只删注释里对「row flag」的引用（若有）。
6. 探针同步：
   - `probe-config-schema.test.mjs`：删除 autoLaunch 两条断言；改为断言 `Config` 只有 `appDir` 且无 `z.any()/z.unknown()`。
   - `probe-config-exec.test.mjs`：用例改为 `Config({})` → `{}`；`Config({appDir:'D:/app'})` → `{appDir:'D:/app'}`；`Config({appDir:123})` throws；**新增**：`Config({autoLaunch:true})` 必须不含该键（schemastery 会剥离未知键——若实测 throw，则改为断言 throw 并在回执记录）。
   - `probe-startup-window.test.mjs`：删除「legacy autoLaunch decides」「legacy migration」两段及其断言；保留 target=ide/desktop/last、lastSurface、restore 用例。
   - `probe-hello-startup.test.mjs`：删除「leftover row flag must not leak」用例对 row flag 的构造（保留 `hello.autoLaunch === launchIde` 别名断言与 startup block 断言）；若该文件断言 `session` 源码含 `autoLaunch,`（第 25-26 行），改为断言 `getStartup()` 即可。
   - 其它探针 `git grep autoLaunch -- dsh-ide-plugin/scripts` 全部清干净（除 hello 协议别名）。
7. profile 清理：`C:\Users\xiaow\.dsh\profiles\desktop\cordis.patch.yml` 中 `dsh-ide` 行的 `autoLaunch: false` 删除（仅该行；其余不动）。
8. 文档：`dsh-ide-plugin/README.md` 配置表删除 `autoLaunch` 行；`LAYERS.md` 的 `config.mjs validated row Config (appDir / autoLaunch)` → `(appDir)`；`docs/DSH-IDE-重构台账.md` C4 行改为「**已删（Wave-3）**」；`docs/workbench/w3/04-patch-ledger.md` C4 行同步。

## 可执行验收命令及期望输出

```
node dsh-ide-plugin/scripts/probe-config-schema.test.mjs   → exit 0
node dsh-ide-plugin/scripts/probe-config-exec.test.mjs    → exit 0
node dsh-ide-plugin/scripts/probe-startup-window.test.mjs → exit 0
node dsh-ide-plugin/scripts/probe-hello-startup.test.mjs   → exit 0
git grep -n "autoLaunch" -- dsh-ide-plugin/launch dsh-ide-plugin/config.mjs dsh-ide-plugin/index.js → 0 行
node -e "const p=require('./dsh-ide-plugin/package.json');console.log(p.version,p.engines.dsh)" → 1.0.0-dev.1 ^0.2.3-alpha.4
pnpm run dsh:probe-plugin                                  → 83 offline probes passed (exit 0)
pnpm run dsh:quality                                       → DSH quality gate passed (exit 0)
pnpm run dsh:build-plugin                                  → exit 0；artifact 名为 dsh-ide-1.0.0-dev.1.tgz
```

## 回执格式

见 `05-tasks-receipts.md`；必须附 `git diff --stat -- <改动文件>`、上述 9 条 exit + 最后一行、`Config({autoLaunch:true})` 的实测行为。

## 禁止项

- 禁止改 `peer/session.mjs` 的 wire `autoLaunch` 别名（IDE 协议）
- 禁止改 `dsh/client/**`
- 禁止删除 `probe-config-exec` 的 appDir 用例
- 禁止 `git commit`
