# 任务书 W3-VERIFY · 验证执行

**任务**：当次重跑插件四门 + 构建产物核验 + 仓库可重建性实测；回执只回 checklist 行与命令输出。

**归属表与行号**：① V3-01, V3-02, V3-03, V3-04, V3-05, V3-06, V3-07, V3-13, V3-14；② DEV-W3-01（证据补充）

**输入**：`D:\DSH-IDE`；插件根 `dsh-ide-plugin/`；已存在 `docs/workbench/w3/01-verification-checklist.md`。

**命令级步骤**（全部在 `D:\DSH-IDE` 执行）：

1. `node -e "const p=require('./dsh-ide-plugin/package.json');console.log(JSON.stringify({bundle:p.dsh.bundle,client:p.dsh.client,manifestVersion:p.dsh.manifestVersion,engines:p.engines,peer:p.peerDependencies},null,2))"`
2. `node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('dsh-ide-plugin/package.json'));for(const [k,v] of Object.entries(p.exports)){const t=typeof v==='string'?v:(v.default||v.import);const ok=fs.existsSync('dsh-ide-plugin/'+t.replace(/^\.\//,''));console.log(k,ok?'OK':'MISSING',t)}"`
3. `node dsh-ide-plugin/scripts/probe-package-manifest.test.mjs`
4. `node dsh-ide-plugin/scripts/probe-package-closure.test.mjs`
5. `node dsh-ide-plugin/scripts/probe-config-schema.test.mjs`
6. `node dsh-ide-plugin/scripts/probe-config-cold-start.test.mjs`
7. `node dsh-ide-plugin/scripts/probe-locale-sync.test.mjs`
8. `pnpm run dsh:probe-plugin`（记录 exit code 与最后一行 `N offline probes passed`）
9. `pnpm run dsh:quality`（记录 exit code 与最后一行）
10. `pnpm run dsh:build-plugin`（记录 tgz 字节数与文件数、sha 前 8 位）
11. `pnpm run dsh:size`（记录 packed/unpacked/files；**注意 stderr 噪声不算失败，以 exit code 为准**）
12. 仓库可重建性：
    - `$tmp = Join-Path $env:TEMP ("w3-archive-"+[guid]::NewGuid().ToString('N').Substring(0,8)); New-Item -ItemType Directory $tmp | Out-Null; git archive HEAD dsh-ide-plugin | tar -x -C $tmp; Get-ChildItem $tmp/dsh-ide-plugin -Recurse -File | Measure-Object`
    - `node "$tmp/dsh-ide-plugin/scripts/probe-config-schema.test.mjs"`（记录 exit code；若报缺模块，列出缺哪些）
    - 另跑 `node "$tmp/dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs"`（同样记录）
13. 计时：`node -e "const t=process.hrtime.bigint();import('./dsh-ide-plugin/index.js').then(()=>{const ms=Number(process.hrtime.bigint()-t)/1e6;console.log('import ms',ms.toFixed(1))})"`（记录 import 耗时；apply 需 ctx，不测）

**可执行验收命令及期望输出**：

| ID | 命令 | 期望 |
|---|---|---|
| V3-01 | 步骤 1 | bundle.patch=`./cordis.patch.yml`；client.platform=`web`；manifestVersion=`1` |
| V3-03 | 步骤 2 | 每个 exports 键都是 `OK` |
| V3-04 | 步骤 4 + `git ls-files --others --exclude-standard dsh-ide-plugin` | closure exit 0；untracked 运行期文件数（非 scripts）记录为数字 |
| V3-05 | 步骤 12 | archive 后的 probe-config-schema exit 0；若失败，列出缺失模块名（这就是 DEV-W3-01 的判决证据） |
| V3-06 | 步骤 3、7 | 双 exit 0 |
| V3-07 | 步骤 5、6 | 双 exit 0 |
| V3-13 | 步骤 10、11、13 | 三处 packed 字节一致 ±0；import ms 数值 |
| V3-14 | 步骤 8、9、10、11 | 4×exit 0；probe 行数 |

**回执格式**：见 `05-tasks-receipts.md`。**只回产物路径/验收输出/阻塞项/对工作台的变更建议**。

**禁止项**：
- 禁止修改任何文件（只读）
- 禁止把 `dsh:size` 的 stderr 噪声写成失败
- 禁止删除 `dist/` 或改写 tgz
- 禁止跑 `probe-bridge` / `probe-launch-focus` / `probe-apps` / `probe-ide-cdp-blank`（在线探针）
- 禁止贴超过 20 行的原始输出（写 `_raw/W3-VERIFY-*.log` 并只回路径）
