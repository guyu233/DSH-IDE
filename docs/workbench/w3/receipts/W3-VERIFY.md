任务 ID: W3-VERIFY
产出物路径: `docs/workbench/w3/receipts/W3-VERIFY.md`；原始日志：`docs/workbench/w3/receipts/_raw/W3-VERIFY-*.log`
验收命令原文:
- `node -e "const p=require('./dsh-ide-plugin/package.json');console.log(JSON.stringify({bundle:p.dsh.bundle,client:p.dsh.client,manifestVersion:p.dsh.manifestVersion,engines:p.engines,peer:p.peerDependencies},null,2))"` — exit 0；`bundle.patch=./cordis.patch.yml`、`client.platform=web`、`manifestVersion=1`（`_raw/W3-VERIFY-V3-01.log`）
- `Get-Content dsh-ide-plugin/cordis.patch.yml` / `node -e "const fs=require('fs');const p=require('./dsh-ide-plugin/package.json');console.log(JSON.stringify(p.dsh.client.inject))"` — exit 0；YAML 仅 1 条 insert；`types.d.ts:85-86` 定义 inject 为 informational package-name deps（非 Cordis service）（`_raw/W3-VERIFY-V3-02.log`、`_raw/W3-VERIFY-V3-01.log`）
- `node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('dsh-ide-plugin/package.json'));for(const [k,v] of Object.entries(p.exports)){const t=typeof v==='string'?v:(v.default||v.import);const ok=fs.existsSync('dsh-ide-plugin/'+t.replace(/^\.\//,''));console.log(k,ok?'OK':'MISSING',t)}"` — exit 0；6 键中 5 个 OK，`./locale/*.json` 的字面 glob 路径不存在，但目标目录含 `en.json`/`zh.json`（`_raw/W3-VERIFY-V3-03.log`）
- `node dsh-ide-plugin/scripts/probe-package-closure.test.mjs` — exit 0；`OK package closure: 45 loadable modules all covered by files[]`；`git ls-files --others --exclude-standard dsh-ide-plugin` 共 51 项（5 个运行期文件，46 个 scripts）（`_raw/W3-VERIFY-V3-04.log`）
- `$tmp=...; git archive HEAD dsh-ide-plugin | tar -x -C $tmp; node "$tmp/dsh-ide-plugin/scripts/probe-config-schema.test.mjs"; node "$tmp/dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs"` — archive/tar exit 0，95 files；两个 probe 均 exit 1；缺失模块就是两个 probe 文件自身（`scripts/probe-config-schema.test.mjs`、`scripts/probe-plugin-lifecycle.test.mjs`），二者为 untracked，HEAD 中不存在；`config.mjs`/`package.json` 也有未提交修改（`_raw/W3-VERIFY-V3-05.log`）
- `node dsh-ide-plugin/scripts/probe-package-manifest.test.mjs` — exit 0；`OK bundle manifest (exports, files, locale, detail, icon, patch)`（`_raw/W3-VERIFY-V3-06A.log`）
- `node dsh-ide-plugin/scripts/probe-locale-sync.test.mjs` — exit 0；`OK locale sync (27 keys × en/zh) + L1 launch constants`（`_raw/W3-VERIFY-V3-06B.log`）
- `node dsh-ide-plugin/scripts/probe-config-schema.test.mjs` — exit 0；`OK config schema + insert-only patch contract`（`_raw/W3-VERIFY-V3-07A.log`）
- `node dsh-ide-plugin/scripts/probe-config-cold-start.test.mjs` — exit 0；`OK cold-profile config import: Desktop package fallback resolves schemastery before apply`（`_raw/W3-VERIFY-V3-07B.log`）
- `pnpm run dsh:probe-plugin` — exit 0；`82 offline probes passed`（`_raw/W3-VERIFY-V3-14A.log`）
- `pnpm run dsh:quality` — exit 0；`DSH quality gate passed`（`_raw/W3-VERIFY-V3-14B.log`）
- `pnpm run dsh:build-plugin` — exit 0；`artifact: dsh-ide-plugin\dist\dsh-ide-0.2.3-alpha.5.tgz (100618 bytes)`；`sha256: e0f596de...`；`files: 58`；`build OK`（`_raw/W3-VERIFY-V3-13A.log`）
- `pnpm run dsh:size` — exit 0；`packed 0.1 MB / unpacked 0.3 MB / 58 files`；stderr 仅 DeprecationWarning，按约定不算失败（`_raw/W3-VERIFY-V3-13B.log`）
- `node -e "const t=process.hrtime.bigint();import('./dsh-ide-plugin/index.js').then(()=>{const ms=Number(process.hrtime.bigint()-t)/1e6;console.log('import ms',ms.toFixed(1))})"` — exit 1；`ERR_MODULE_NOT_FOUND`: `dsh-ide-plugin/node_modules/@deepseek-ai/schemastery/index.js` 指向 asar 内不存在的 `lib/index.mjs`；未得到 import ms（`_raw/W3-VERIFY-V3-13C.log`）
验收输出:
- V3-01：通过（三值与期望一致）。
- V3-02：通过（类型定义与 10 个 workspace client 包路径一致）。
- V3-03：部分通过（5/6 exports 键 OK；通配键目标字面路径不存在，但 locale 文件存在；需主智能体裁决是否按 glob 语义判通过）。
- V3-04：失败/证据冲突（closure exit 0，但 untracked 运行期文件为 5，非 checklist 期望的 0）。
- V3-05：失败（HEAD archive 中两个指定 probe 脚本缺失，DEV-W3-01 得到肯定判决：工作树验证依赖未提交文件）。
- V3-06：通过（两 probe exit 0）。
- V3-07：通过（两 probe exit 0；schema/cold-start 均绿）。
- V3-13：失败（build/size 文件数 58 一致，但 pack 为 100618 B；size 以 rounded `0.1 MB` 输出，无法证明 ±0；import 计时因 schemastery shim exit 1，无 import ms）。
- V3-14：通过（probe/quality/build/size 四门 exit 0；probe 82 行）。
结论: 阻塞
对工作台建议变更:
- V3-01、V3-02、V3-06、V3-07、V3-14：建议标记通过。
- V3-03：建议标记部分通过或由主智能体按 glob 语义裁决；机械 `existsSync` 对 `./locale/*.json` 为 MISSING。
- V3-04、V3-05、V3-13：建议标记失败；V3-05 同时把 DEV-W3-01 记为已证实。
需主智能体裁决:
- V3-03：`exports['./locale/*.json']` 的字面路径测试失败但通配目标存在，是否按“目标存在”判通过？
- V3-13：是否接受 `dsh:size` 的 rounded MB 作为 packed 一致性证据，还是要求增加精确字节输出；以及 schemastery shim 导致 `index.js` 无法从当前工作树直接 import，是否需要修复/改判。
- V3-04：5 个 untracked 运行期文件（launch 3、peer 2）是否必须入 HEAD，还是由 `files[]` 覆盖后允许为 0 之外的状态。
