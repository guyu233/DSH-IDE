任务 ID: W3-DEAD

产出物路径:
- 回执: docs/workbench/w3/receipts/W3-DEAD.md
- 完整表: docs/workbench/w3/_raw/W3-DEAD.md
- 扫描脚本: docs/workbench/w3/_probe/w3-reach.mjs, docs/workbench/w3/_probe/w3-dup.mjs
- 机器输出: docs/workbench/w3/_probe/w3-reach-output.json, w3-dup-{a,b}-normalized.txt, w3-dup-diff.txt

验收命令原文:
node docs/workbench/w3/_probe/w3-reach.mjs
node docs/workbench/w3/_probe/w3-dup.mjs
git ls-files --others --exclude-standard dsh-ide-plugin
Get-Content dsh-ide-plugin/agent/tools.js
rg -n "tools\.register|registerIdeTools|subscribePresence" dsh-ide-plugin --glob '!node_modules' --glob '!scripts/**'
node -e "const p=require('./dsh-ide-plugin/package.json');console.log(JSON.stringify({deps:p.dependencies,peer:p.peerDependencies,dev:p.devDependencies},null,2))"
Get-ChildItem dsh-ide-plugin -Recurse -File | Where-Object { $_.FullName -notmatch 'node_modules|dist' } | Sort-Object Length -Descending | Select-Object -First 15 FullName, Length

验收输出（关键行）:
Q1 未引用文件=3: catalog/locale/en.json, catalog/locale/zh.json, package.json（均非死代码: locale 服务消费/插件清单）
Q2 仅 scripts 引用导出=21（launch/borrow/fs.mjs 2, host-peers.mjs 9, launch.mjs 2, peer/body.mjs 1, peer/credential.mjs 1, peer/endpoint.mjs 4, peer/open-routes.mjs 1, peer/paths.mjs 1）
Q3 registerIdeTools 工具数=0；attach.mjs tools 专属机制=74 行（inject 12 + effect/lifecycle 66，含 lazy import 24 + presence 10）；tools.js=29 行；空壳成立
Q4 createEditorPeer 归一化差异行数=23（相同 25；插件 38 行 vs lib 35 行；-13/+10）；非完全同构
Q5 未跟踪运行期文件=6，全部有生产 importer（manifest/ready-stamp/startup-window/json-body/startup-routes/dsh-home）
Q6 体积 Top5: catalog/client.js 60848, README.md 21359, probe-attach-depth.test.mjs 16972, probe-plugin-lifecycle.test.mjs 16091, icon.svg 14284
Q7 peers 3 个全部运行期引用（dsh-tools→index.js, dsh-subprocess→launch/scrub-env.mjs, schemastery→config.mjs/host-peers.mjs/host-package.mjs）；deps/dev 为空

结论: 通过

对工作台建议变更:
- V3-12: 结果已产出（未引用 3 / 仅测试导出 21），两项均非"可直接删除"；建议标为"已核验-无死代码删除项"，需主智能体确认 21 个测试接口是否保留。
- DEV-W3-04: 成立（空壳工具链 74 行 + tools.js 29 行服务 0 工具）；建议状态 "确认"，但删除动作待裁决。
- DEV-W3-05: 部分成立（重复实现差异 23 行 ≠ 0，非完全同构；属兼容 shim 且安全语义有差，不能直接判死）；建议表述改为"结构同构、语义差异，需版本覆盖确认"。
- DEV-W3-01: 未跟踪 6 个运行期文件均非孤儿，建议补 git add 而非删除。

需主智能体裁决:
1. 空壳机制（attach.mjs 74 行 + tools.js 29 行）删还是保留？删除需同步改 probe-ide-tools-contract/probe-l4-inject-crash/probe-layers-wire/probe-agent-boundary 等测试，并放弃 §2 未来落点；保留则记录为已知技术债。
2. 21 个"仅测试引用"导出是否按契约保留？若删，须同步清理对应 probe 脚本。
3. peer/install-editor-peer-contract.mjs 的 createEditorPeer shim：在确认目标 Desktop lib 版本已覆盖前，是否保留兼容实现？
4. 6 个未跟踪运行期文件是否由主智能体统一 git add（子智能体只读，未做修改）。
