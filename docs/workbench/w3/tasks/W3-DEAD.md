# 任务书 W3-DEAD · 死代码与冗余依赖独立扫描

**任务**：不依赖 `probe-export-surface` 单一结论，独立做生产闭包可达性 + 空壳机制 + 重复实现 + 未跟踪孤儿分级，给出 Top-N 字节与删除前置条件。**只读，不改代码。**

**归属表与行号**：① V3-12；② DEV-W3-04, DEV-W3-05；④ W3-P1..P4

**输入**：`dsh-ide-plugin/`（排除 `node_modules`、`dist`、`scripts/**` 计为「非生产」）。

**命令级步骤**：

1. 生产入口闭包：从 `index.js` 与 `catalog/client.js` 出发，递归解析相对 import，输出「被生产闭包引用」与「未被引用」的文件集（写脚本到 `docs/workbench/w3/_probe/w3-reach.mjs`）。
2. 对每个导出符号，统计 `import` / 解构引用（排除 `scripts/**`），输出「仅测试引用」清单。
3. 空壳机制核验：
   - `Get-Content dsh-ide-plugin/agent/tools.js`（确认 `registerIdeTools` 返回空 disposer）
   - `rg -n "tools\.register|registerIdeTools|subscribePresence" dsh-ide-plugin --glob '!node_modules' --glob '!scripts/**'`
   - 结论：`attach.mjs` 的 inject+懒加载+presence 链是否只为 0 个工具服务。
4. 重复实现核验：
   - 对比 `dsh-ide-plugin/peer/install-editor-peer-contract.mjs` 的 `createEditorPeer` 函数体与 `dsh/client/connection/lib/index.js` 的同名方法（提取两段，做归一化后 diff）。
   - 输出相同/不同的行数与关键差异。
5. 未跟踪运行期文件：`git ls-files --others --exclude-standard dsh-ide-plugin`，过滤 `scripts/**`，对每个文件给出「被谁 import」。
6. 体积 Top-N：`Get-ChildItem dsh-ide-plugin -Recurse -File | Where-Object { $_.FullName -notmatch 'node_modules|dist' } | Sort-Object Length -Descending | Select-Object -First 15 FullName, Length`。
7. 依赖树：`node -e "const p=require('./dsh-ide-plugin/package.json');console.log(JSON.stringify({deps:p.dependencies,peer:p.peerDependencies,dev:p.devDependencies},null,2))"`；核对每个 peer 是否在运行期被 import。

**可执行验收命令及期望输出**：

| ID | 命令 | 期望 |
|---|---|---|
| V3-12 | 步骤 1、2 | 「生产闭包未引用文件」列表；「仅测试引用导出」列表；两项都需给出数量 |
| DEV-W3-04 | 步骤 3 | 明确 `registerIdeTools` 是否注册工具（0/7），以及空壳链行数 |
| DEV-W3-05 | 步骤 4 | 重复实现行数差异（0 = 完全同构） |
| DEV-W3-01 | 步骤 5 | 未跟踪运行期文件数（应为 6）与逐文件 importer |

**回执格式**：见 `05-tasks-receipts.md`；完整表写 `_raw/W3-DEAD.md`，只回统计与 Top 5。

**禁止项**：
- 禁止删除/移动任何文件
- 禁止把 `scripts/**` 当生产代码
- 禁止用 knip/ts-prune（本项目为动态 Cordis 插件，误报高；允许自写 AST/正则脚本）
