# ① 验证 checklist · Wave-4

**基线：** `HEAD=92b3a991` + 工作树（指纹见 §2）；插件版本 `1.0.0-dev.2`。
**规则：** 每项必须有**可执行命令**与**实际输出**；语义描述（「代码整洁」「功能正常」）不计通过。

## 1. 本轮验证项

| ID | 验证项 | 命令 | 期望 | 实际 | 结果 | 证据 |
|---|---|---|---|---|---|---|
| V4-01 | 离线探针全绿 | `pnpm run dsh:probe-plugin` | exit 0 + `N offline probes passed` | **R1 基线时点：exit 0 · `85`**；**R2 后：exit 0 · `87`**（+`probe-spill-removed`、`probe-inbox-backpressure`；`probe-spill` 删） | **通过**（数字随时点变，**以当次输出为准**） | `_raw/W4-BASE-01-probe-plugin.stdout.log`；R2 复跑见 `R2-SUMMARY.md` §2 |
| V4-02 | 质量门 | `pnpm run dsh:quality` | exit 0 + `DSH quality gate passed` | **R2 后：exit 0 · `87 offline probes passed` + `DSH quality gate passed`** | **通过** | `_raw/W4-BASE-02-quality.stdout.log`；R2 见 `receipts/W4-FIX-INBOX.md` §回归守卫 |
| V4-03 | 插件构建 | `pnpm run dsh:build-plugin` | exit 0 + `artifact:` + `bytes` + `files:` | **exit 0 · `artifact: … (106701 bytes)` · `files: 60`**（`manifest OK … 59 shipped files` 见裁决 A3） | **通过** | `_raw/W4-BASE-03-build-plugin.stdout.log` |
| V4-04 | 体积精确值 | `pnpm run dsh:size` + node 直读 tgz 长度 | 两个数字一致 | **`packed 0.1 MB (106701 B) / unpacked 0.3 MB (327839 B) / 60 files`**；直读 `106701` → 一致 | **通过** | `_raw/W4-BASE-04-size.stdout.log`、`_raw/W4-BASE-07-tgz-bytes.stdout.log` |
| V4-05 | TS 全仓 | `npx tsc --noEmit -p src/tsconfig.json` | exit 0 + 无 error 输出 | **exit 0 · stdout/stderr 空**（裁决 A2：无 error 时不打印） | **通过** | `_raw/W4-BASE-05-tsc.stdout.log` |
| V4-06 | 区域指纹 | 见 §2 | 全部区域有 64-hex 指纹 | **7 区域 + 3 派生汇总，10/10 齐全** | **通过** | `receipts/W4-BASE.md` §区域指纹 |
| V4-07 | 契约核对：layer 边界 | `git grep -n "from '\.\./launch\|\.\./peer\|\.\./agent" -- dsh-ide-plugin/catalog` | 0 命中 | 待 W4-CONTRACT | — | — |
| V4-08 | 契约核对：能力台账 vs 实际挂载 | 见 W4-CONTRACT 第 2 条 | 一致 | 待 W4-CONTRACT | — | — |
| V4-09 | 契约核对：`files[]` 覆盖运行期模块 | `node dsh-ide-plugin/scripts/probe-package-closure.test.mjs` | exit 0 | 待 W4-CONTRACT | — | — |
| V4-10 | 契约核对：`exports` 目标存在 | 见 W4-CONTRACT 第 4 条 | 全部存在（含 glob 语义裁决） | 待 W4-CONTRACT | — | — |
| V4-11 | 契约核对：peerDeps/engines vs Host | 见 W4-CONTRACT 第 5 条 | 可解析且一致 | 待 W4-CONTRACT | — | — |
| V4-12 | 契约核对：patch 层 insert-only + profile 层无冲突 | 读插件内 + `~/.dsh/cordis.patch.yml` | insert-only、无重复覆盖 | 待 W4-CONTRACT | — | — |
| V4-13 | 契约核对：README 示例实跑 | 逐条 | 每条 exit 0 | 待 W4-CONTRACT | — | — |
| V4-14 | 可逆性：无主 timer | `node docs/workbench/w4/_probe/<probe>.mjs` | 进程自然退出，无残留 | 待 W4-REV | — | — |
| V4-15 | 可逆性：load→dispose 循环 ×2 | 同上 | `snapshot()` 三计数归零 | 待 W4-REV | — | — |
| V4-16 | 可逆性：presence 订阅不泄漏 | 同上 | dispose 后旧 listener 不触发 | 待 W4-REV | — | — |
| V4-17 | 可逆性：双实例不串扰 | 同上 | A 的 job 不被 B 取走 | 待 W4-REV | — | — |
| V4-18 | 可逆性：快速连续 dispose | 同上 | 无 unhandledRejection | 待 W4-REV | — | — |
| V4-19 | 可逆性：模块级可变状态清单 | `node docs/workbench/w4/_probe/w4-rev-module-scope.mjs` | 每项标注工厂/闭包/未复位 | **仅 2 项（均为 `Object.freeze`/`new Set` 常量）**：`auto-context.mjs` `MUTATING_TOOLS`、`editor-session.mjs` `OWNER_PRINCIPAL` | **通过** | `receipts/W4-REV.md` |
| V4-20 | DEF-34 C1　pre-execute 阻塞 | `node docs/workbench/w4/_probe/w4-def34-c1.mjs` | 符合契约 §0.0（≤ 短阈值） | **T0 = 20 015.06 ms（违反）→ T1 = 0.16 ms**；R2 复测 **0.12 ms** | **通过（T1/R2）** | `receipts/W4-DEF34.md`、`receipts/W4-INSPECT-R2.md` |
| V4-21 | DEF-34 C2　串行叠加最坏耗时 | `w4-def34-c2.mjs` | 给出上界并符合契约 | **T0：pre 24 032.28 ms / write 22 031.35 ms**；静态上界 3×20+20+15+20 = **115 s**；**T1/R2：pre(3)=0.19 ms / write=0.33 ms** | **通过（T1/R2）** | 同上 |
| V4-22 | DEF-34 C3　IDE-only 无快失败 | `w4-def34-c3.mjs` | ≤ 短阈值 | T0 direct 30 009.53 ms；**T1/R2 共享注册表 `registeredCount=0`（不可从 Desktop 触发）** | **通过** | 同上 |
| V4-23 | DEF-34 C4　Shared 降级失效 | `w4-def34-c4.mjs`；R2 后 `probe-inbox-backpressure` | presence 真不响应时应即降级 | T0 direct 30 009.55 ms 才降级；**R2：`isLive()===false` 时 0.036 ms / 0.008 ms 且 `askCalls=0`** | **通过（R2）** | `receipts/W4-FIX-INBOX.md` |
| V4-24 | DEF-34 C5　无 IDE 挂载数 | `w4-def34-c5.mjs` | Shared 仍挂 / IDE-only 不挂 | presence 真/假均 `registeredCount=0`（共享注册表零 `ide_*`，共存优先） | **通过（设计变更：均不挂 + HOST-EXTEND）** | `receipts/W4-DEF34.md` |
| V4-25 | DEF-34 C6　队列背压 | `w4-def34-c6.mjs`；`probe-inbox-backpressure.test.mjs` | 有上限或可判定的背压行为 | **R2：300 ask → peak 256 / ≥44 `queue-full`；dispose 归零；`unhandledRejection=0`** | **通过（R2）** | `receipts/W4-FIX-INBOX.md` |

## 2. 区域指纹（W4-T0）

`区域 = sha256( 按相对路径排序的 "<rel>\0<sha256(content)>\n" 拼接 )`

| 区域 | 文件数 | 指纹 | 状态 |
|---|---|---:|---|
| `agent` | 4 | `4c0ae23a088490286f9f3cc70b95e6fa22a7ba1ee2d09ff0fa62d1f264fefe24` | 基线 W4-T0 |
| `catalog` | 4 | `dccd3a5cdd8bce099070beca79dc9348ea51d952e368bee4004a3df2c1b64a53` | 基线 W4-T0 |
| `launch` | 20 | `b4a2c4acc27181a9607c4d87235438d3516bd78105921f10068eefb7f2279cfe` | 基线 W4-T0 |
| `peer` | 17 | `0e62ccd32e9152e5875e5d9ea27bd05f143cca854dfc43961547f1b0b8676499` | 基线 W4-T0 |
| `shared` | 4 | `1e44ec2f7d3a6b67c779969fc292cefd05820812aa4e95502bf76336d501c4dd` | 基线 W4-T0 |
| `scripts` | 92 | `7e620ca63aed2d61d4bcbe2ea369c542f0c419127653553ad810f36a283f9767` | 基线 W4-T0 |
| `root-files`（`index.js`/`config.mjs`/`package.json`/`cordis.patch.yml`/`README.md`/`LAYERS.md`） | 6 | `b919e41465b99eb71e08bbba535fa622ef216e11d0a66f1e16a3fd7d8bb9e3cc` | 基线 W4-T0 |
| **派生**：七区合计 | 147 | `322ee6b3aaaac5743c67b22d87e2809f30449565abe9bff4e2a4f11c9cae8119` | 总指纹（判「是否有任何变化」） |
| **派生**：`files[]` 受控集合 | 59 | `c1c2e4bc5bdaaad2f20d4d37034e08398e1b5cbff9132c20dc9d865c94806c37` | 产物指纹 |
| **派生**：`dist/*.tgz` | 1 | `19f09f36401ecb1a84671a9101b71b7a51136085e5b45e7c711b82e918244c7a` | 产物指纹（**应当不入树 → WI-006**） |

### 2.1 后续时点指纹（滚动，用于「未变区跳过」判定）

| 时点 | `agent` | `scripts` | `root-files` | 说明 |
|---|---|---|---|---|
| **W4-T0**（W4-BASE） | `4c0ae23a`（4） | `7e620ca6`（92） | `b919e414`（6） | 会话起始基线 |
| **W4-T1**（巡检 B） | `c4f5ab2c`（4） | `766b5ae6`（93） | `1d650008`（7） | 并行写入者改了 `agent/attach.mjs`、`auto-context.mjs` 与 `LAYERS.md`/`README.md`（→ WI-021） |
| **W4-R2** | `ccd0800e`（4） | `850c976f`（94） | `1d650008`（7，**未变**） | R2 改 3 个 agent 文件、增删 4 个脚本 |

**判据**：`catalog` / `launch` / `peer` / `shared` 自 W4-T0 以来**指纹未变**（W4-BASE 值），故 R2 巡检按纪律**不重扫**，只做邻区接口契约验证（`w4-r2-neighbor-contract.mjs` 6/6）。

## 3. 未变区域（本轮跳过重复扫描的依据）

首轮无历史指纹，**全部区域均需扫描**（已扫）。自 W4-R2 起，未变区域（指纹 = 上表）且与改动点无调用/配置引用/事件传播/依赖关系的邻区跳过重复扫描。

## 4. 门禁口径（裁决 A3 定案，后续轮次统一使用）

- **文件数一律用 `60`**（= `files[]` 展开 59 + `package.json`；`build-plugin.mjs:95` 显式排除 `package.json`，`:98` 补入 `dsh-ide-open.mjs`，`:182` 来自 `npm pack --json`）。
- **体积一律用精确字节数**（`106701 B`），不用取整 MB。
- **exit code 真值只认 `pnpm.exe` / `node <npx-cli.js>`**；`pnpm.ps1` / `npx.ps1` 的 exit 不可作门禁真值（`WI-013`）。
