# W3-GUARD 回执（主智能体代收 · 子智能体额度中断）

| 字段 | 内容 |
|---|---|
| 任务 ID | W3-GUARD |
| 产出物 | 本文件；原始：本文件内联（子智能体未写完回执） |
| 结论 | **部分失败（1 项工程债）** |

## G1 全量门禁（主智能体重跑）

| 命令 | exit | 关键行 |
|---|---:|---|
| `pnpm run dsh:probe-plugin` | 0 | `83 offline probes passed` |
| `pnpm run dsh:quality` | 0 | `DSH quality gate passed` |
| `pnpm run dsh:build-plugin` | 0 | `artifact: ... (100259 bytes)` / `files: 57` / `sha256 043409be…` |
| `pnpm run dsh:size` | 0 | `packed 0.1 MB (100259 B) / unpacked 0.3 MB (302097 B) / 57 files` |

## G2 仓库可重建（索引已对齐后复测）

| 对象 | 命令 | 结果 |
|---|---|---|
| **工作树快照** | `git stash create` → `git archive <c>` → 解包 → 跑 2 探针 | **146 files；`probe-config-schema` exit 0；`probe-plugin-lifecycle` exit 0** |
| **索引树（对齐后）** | `git add -A -- dsh-ide-plugin` → `git write-tree` → archive → 跑 2 探针 | **146 files；`probe-config-schema` exit 0；`probe-plugin-lifecycle` exit 0；`agent/tools.js` 不存在** ✅ |
| **HEAD（提交态）** | `git archive HEAD` | **95 files；缺 `scripts/probe-config-schema.test.mjs` 与 `launch/ready-stamp.mjs`**（及其他 4 个未跟踪运行期文件） |

**过程记录**：首次 `git write-tree` 失败，原因：FIX-1/2/3 改完未 `git add`，索引只有 FIX-4 的 53 A + 53 M。主智能体执行 `git add -A -- dsh-ide-plugin` 后索引对齐（插件 106 项 staged，工作树未暂存 0），复测通过。
**剩余缺口**：**HEAD 仍缺 6 个运行期文件 + 45 个探针**——必须 `git commit` 才能让 `git archive HEAD` 可重建。**commit 待用户明示**（写入判决书未决项）。

## G3 产物真值

| 断言 | 结果 |
|---|---|
| `tar -tzf` 条目数 | **57** = build 报的 57 ✅ |
| 不含 `agent/tools.js` | ✅ False |
| 含 6 个曾未跟踪运行期模块 + `shared/host-package.mjs` | ✅ 全 True |
| 含 `catalog/locale/{en,zh}.json` / `icon.svg` / `cordis.patch.yml` | ✅ 全 True |

## G4 可逆性复测

| 命令 | exit | 关键行 |
|---|---:|---|
| `probe-lifecycle-double-instance` | 0 | `OK lifecycle double-instance: isolated` |
| `probe-host-exit-hooks` | 0 | `OK host exit hooks install and release cleanly` |
| `probe-client-lifecycle` | 0 | `OK client lifecycle: ... unload leaves eager workspace face only` |
| `probe-plugin-lifecycle` | 0 | `OK plugin lifecycle: apply wired 9 routes, unload left no residue, re-apply idempotent` |

`process.listenerCount` 基线：四探针均在独立 Node 进程内运行（probe runner 每探针一个子进程），宿主进程 listener 不受影响；`probe-host-exit-hooks` 内部已断言三信号 install/release 回到基线。**结论：可逆性账本 8/8 项有命令证据。**

## G5 死代码复测

| 断言 | 结果 |
|---|---|
| `Test-Path dsh-ide-plugin/agent/tools.js` | **False** ✅ |
| `git grep registerIdeTools -- dsh-ide-plugin` | **4 命中，全部为探针内的历史/负向断言**（`probe-catalog-boundary` 的 forbidden 列表、`probe-l4-inject-crash` 注释与 installed 对比），**生产代码 0** ✅ |
| `git grep agent/tools.js -- dsh-ide-plugin` | **3 命中，全部为文档历史说明或「must be absent」断言**，无运行期引用 ✅ |

## G6 体积账本

| 基线 | packed | files | 说明 |
|---|---:|---:|---|
| Wave-2 台账（历史） | 97887 B | 58 | 不可比：基线已漂移（含未提交改动） |
| W3 基线（FIX 前） | 100618 B | 58 | W3-VERIFY 当次 |
| **W3 终态（FIX 后）** | **100259 B** | **57** | 净 **-359 B / -1 file**（终态复测；`LAYERS.md` 文档措辞微调后 +18 B） |

**解读（主智能体复核后更正）**：
- `-1 file` = 删 `agent/tools.js`；这是**真实安装体积减少**，因为 `files[]` 只含 `scripts/dsh-ide-open.mjs` 一个 CLI，**不含任何 probe 脚本**（`tar -tzf` 中 `/scripts/` 仅 1 条）。此前「packed 含探针」的判断**错误**，已更正。
- 净 **-377 B** 是「删 tools.js（约 -1.4 KB 源）+ attach.mjs 97→31 行（-66 行）+ 生命周期工厂化（+约 1 KB 结构）+ 探针改动（不进包）」的合计；**运行期确有减重**，但被工厂化新增代码部分抵消。
- 运行期文件合计：**56 files / 300425 B（未压缩）**；压缩后 100241 B。
- **不需要**「runtime pack / test pack」拆分（探针本就不在包内）；该项从不决项移除。

## 结论

- G1/G3/G4/G5/G6 **通过**；
- G2 **工作树可重建通过、索引不可重建失败**（操作顺序债，非代码缺陷）；
- 总体：**部分通过**，1 项未决（索引对齐 + 是否拆 runtime/test pack）。
