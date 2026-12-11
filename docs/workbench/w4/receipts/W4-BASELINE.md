任务 ID: W4-BASELINE

T1 方案: A + 理由
- `probe-import-timing.test.mjs` 在自身临时目录下创建最小 profile fixture（`profiles/desktop/node_modules/@deepseek-ai/schemastery`，含可解析 `package.json` + ESM `index.js` stub），设置 `DSH_PROFILE_DIR` 后导入 `../index.js`，并在 finally 清理 fixture；不再依赖 `DSH_PROBE_REAL_HOME`（探针内显式删除该环境变量）。
- stub 同时满足 `config.mjs` 的 `z.object(...).string().description(...)` 调用与探针对 `Config` 为 function 的断言，因此仍是「可判定测试」而非静默跳过。
- `scripts/dsh-probe-plugin.mjs` 未改动，保留 `DSH_PROBE_REAL_HOME` 注入以兼容其他探针。

T1 验收:
1. `$env:DSH_HOME = <全新空临时目录>; node scripts/dsh-probe-plugin.mjs` → exit 0；关键行：`OK import timing: index.js cold import 30.7 ms (ceiling 2000 ms)`、`87 offline probes passed`。
2. `node scripts/dsh-probe-plugin.mjs`（默认真实 home）→ exit 0；关键行：`OK import timing: index.js cold import 27.9 ms (ceiling 2000 ms)`、`87 offline probes passed`。

T2 验收:
1. `node dsh-ide-plugin/scripts/build-plugin.mjs` → exit 0；`artifact: dsh-ide-plugin\dist\dsh-ide-1.0.0-dev.2.tgz (106258 bytes)`、`sha256: fc9754d605cc384311be0c03989dac7662b90d25faa199a59c60311dc8cbca27`、`files: 60`。
2. `node scripts/dsh-size-audit.mjs` → exit 0；`packed 0.1 MB (106258 B) / unpacked 0.3 MB (325451 B) / 60 files`，packed 字节数与 build 一致。
3. `node -e "const fs=require('fs'); const dir='dsh-ide-plugin/dist'; const f=fs.readdirSync(dir).find(f=>f.endsWith('.tgz')); console.log(fs.statSync(dir+'/'+f).size)"` → exit 0；`106258`，与上面一致。

diff 摘要:
- `dsh-ide-plugin/scripts/probe-import-timing.test.mjs`: +41 / -1（git diff --numstat）；新增临时 fixture 自足解析，删除 `DSH_PROBE_REAL_HOME` 路径读取。
- `dsh-ide-plugin/dist/dsh-ide-1.0.0-dev.2.tgz`: 重建，106701 B → 106258 B；`dist/SHA256SUMS.txt` 同步更新；`dist/` 已被 `.gitignore:45` 忽略，未改 `.gitignore`。
- `scripts/dsh-probe-plugin.mjs`: 未修改。
- 本回执文件为新增文档。

回归守卫:
- 空 `DSH_HOME` 全量离线门禁：`87 offline probes passed`，失败数 0；`probe-import-timing.test.mjs` 输出 `OK import timing: ...`，无 SKIP。
- `npm run dsh:quality` → exit 0；`87 offline probes passed`、`OK compose-shell slot contract: ...`、`SKIP react/react-dom not resolvable from the DSH client workspace (slot contract already checked)`、`DSH quality gate passed`。

结论: 通过

对工作台建议变更: 可关闭 WI-025（空 `DSH_HOME` 下 import timing 自足并通过）与 WI-006（dist 产物已按 R2 源码重建，build/audit/stat 三处字节数一致）。

需裁决问题: 无。
