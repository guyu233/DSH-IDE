# W4-BASE 回执

- 任务 ID：W4-BASE
- 产出物路径：`docs/workbench/w4/receipts/W4-BASE.md`

## 验收命令原文

1. 原文：`pnpm run dsh:probe-plugin`
   - exit code：`0`
   - 关键输出：
     - `$ node scripts/dsh-probe-plugin.mjs`
     - `OK accounts gesture: Desktop-only open, name-only hover, click+spout, trimmed right-click`
     - `85 offline probes passed`
   - 原始输出：`docs/workbench/w4/receipts/_raw/W4-BASE-01-probe-plugin.stdout.log`、`docs/workbench/w4/receipts/_raw/W4-BASE-01-probe-plugin.stderr.log`

2. 原文：`pnpm run dsh:quality`
   - exit code：`0`
   - 关键输出：
     - `$ node scripts/dsh-quality.mjs`
     - `══ dsh:probe-plugin ══`
     - `85 offline probes passed`
   - 原始输出：`docs/workbench/w4/receipts/_raw/W4-BASE-02-quality.stdout.log`、`docs/workbench/w4/receipts/_raw/W4-BASE-02-quality.stderr.log`

3. 原文：`pnpm run dsh:build-plugin`
   - exit code：`0`
   - 关键输出：
     - `$ node dsh-ide-plugin/scripts/build-plugin.mjs`
     - `manifest OK: dsh-ide@1.0.0-dev.2 · 59 shipped files · locales en/zh`
     - `artifact: dsh-ide-plugin\dist\dsh-ide-1.0.0-dev.2.tgz (106701 bytes)`
     - `files:    60`
   - 原始输出：`docs/workbench/w4/receipts/_raw/W4-BASE-03-build-plugin.stdout.log`、`docs/workbench/w4/receipts/_raw/W4-BASE-03-build-plugin.stderr.log`

4. 原文：`pnpm run dsh:size`
   - exit code：`0`
   - 关键输出：
     - `$ node scripts/dsh-size-audit.mjs`
     - `(node:29380) [DEP0190] DeprecationWarning: Passing args to a child process with shell option true can lead to security vulnerabilities, as the arguments are not escaped, only concatenated.`
     - `packed 0.1 MB (106701 B) / unpacked 0.3 MB (327839 B) / 60 files`
   - 原始输出：`docs/workbench/w4/receipts/_raw/W4-BASE-04-size.stdout.log`、`docs/workbench/w4/receipts/_raw/W4-BASE-04-size.stderr.log`

5. 原文：`npx tsc --noEmit -p src/tsconfig.json`
   - exit code：`0`
   - 关键输出：
     - `(no output)`
   - 原始输出：`docs/workbench/w4/receipts/_raw/W4-BASE-05-tsc.stdout.log`、`docs/workbench/w4/receipts/_raw/W4-BASE-05-tsc.stderr.log`

6. 原文：`node <temp>/w4-base-fingerprint.mjs D:\DSH-IDE seven`
   - exit code：`0`
   - 关键输出：见「区域指纹」表。
   - 原始输出：`docs/workbench/w4/receipts/_raw/W4-BASE-06-fingerprint.stdout.log`、`docs/workbench/w4/receipts/_raw/W4-BASE-06-fingerprint.stderr.log`

7. 原文：`node <temp>/w4-base-tgz-bytes.cjs`（内容：读取 `dsh-ide-plugin/dist/*.tgz` 文件长度）
   - exit code：`0`
   - 关键输出：
     - `dsh-ide-1.0.0-dev.2.tgz	106701`
   - 原始输出：`docs/workbench/w4/receipts/_raw/W4-BASE-07-tgz-bytes.stdout.log`、`docs/workbench/w4/receipts/_raw/W4-BASE-07-tgz-bytes.stderr.log`

8. 原文：`node <temp>/w4-base-version.cjs`（内容：读取 `dsh-ide-plugin/package.json` 的 `version`）
   - exit code：`0`
   - 关键输出：
     - `1.0.0-dev.2`
   - 原始输出：`docs/workbench/w4/receipts/_raw/W4-BASE-08-plugin-version.stdout.log`、`docs/workbench/w4/receipts/_raw/W4-BASE-08-plugin-version.stderr.log`

9. 原文：`node <temp>/w4-base-fingerprint.mjs D:\DSH-IDE derived`（内容：按同一聚合算法计算三行派生指纹）
   - exit code：`0`
   - 关键输出：见「区域指纹」表末三行。
   - 原始输出：`docs/workbench/w4/receipts/_raw/W4-BASE-09-derived-fingerprints.stdout.log`、`docs/workbench/w4/receipts/_raw/W4-BASE-09-derived-fingerprints.stderr.log`

## 门禁关键数字

- `dsh:probe-plugin`：`85 offline probes passed`
- `dsh:quality`：exit `0`
- `dsh:build-plugin`：`106701 bytes`、`60 files`
- `dsh:size`：`packed 0.1 MB (106701 B) / unpacked 0.3 MB (327839 B) / 60 files`
- `tsc`：exit `0`；stdout/stderr 均无输出
- 精确 tgz 文件长度：`106701` bytes
- 插件版本：`1.0.0-dev.2`

## 区域指纹

聚合算法：按相对路径排序后，对 `"<relpath>\0<sha256(content)>\n"` 逐行拼接再取 sha256。

| 区域 | 文件数 | 64 位 hex |
|---|---:|---|
| agent | 4 | `4c0ae23a088490286f9f3cc70b95e6fa22a7ba1ee2d09ff0fa62d1f264fefe24` |
| catalog | 4 | `dccd3a5cdd8bce099070beca79dc9348ea51d952e368bee4004a3df2c1b64a53` |
| launch | 20 | `b4a2c4acc27181a9607c4d87235438d3516bd78105921f10068eefb7f2279cfe` |
| peer | 17 | `0e62ccd32e9152e5875e5d9ea27bd05f143cca854dfc43961547f1b0b8676499` |
| shared | 4 | `1e44ec2f7d3a6b67c779969fc292cefd05820812aa4e95502bf76336d501c4dd` |
| scripts | 92 | `7e620ca63aed2d61d4bcbe2ea369c542f0c419127653553ad810f36a283f9767` |
| root-files | 6 | `b919e41465b99eb71e08bbba535fa622ef216e11d0a66f1e16a3fd7d8bb9e3cc` |
| dsh-ide-plugin（七区合计） | 147 | `322ee6b3aaaac5743c67b22d87e2809f30449565abe9bff4e2a4f11c9cae8119` |
| dsh-ide-plugin（files 字段受控集合） | 59 | `c1c2e4bc5bdaaad2f20d4d37034e08398e1b5cbff9132c20dc9d865c94806c37` |
| dsh-ide-plugin/dist/*.tgz | 1 | `19f09f36401ecb1a84671a9101b71b7a51136085e5b45e7c711b82e918244c7a` |

## 结论

`通过`

## 对工作台的建议变更

- `docs/workbench/w4/01-verification-checklist.md` 不存在；本回执仅写本任务规定的回执路径。
- Windows 执行包装说明：`pnpm.ps1` 会输出一段 PowerShell stderr 噪声；本轮用其解析到的 `pnpm.exe` 执行，保留原始 stdout/stderr 到 `_raw/`。`npx.ps1` 在本会话的 `pwsh -Command` 下把命令参数解析成空值；本轮用其等价的 `node.exe <npm-prefix>/npx-cli.js tsc --noEmit -p src/tsconfig.json` 执行，exit `0`，原始输出为空。
- 原始日志中 `dsh:size` 存在 Node `DEP0190` 警告；exit `0`，未做修正。

## 需主智能体裁决的问题

1. 任务书要求「指纹表 10 行」，但只列出 7 个区域；本回执列满 10 行，其中末尾 3 行是派生的汇总行（七区合计、files 字段受控集合、dist/*.tgz），请裁决是否接受该口径。
2. 任务书期望 `tsc` 输出 `0 errors`；本轮 exit `0` 且 stdout/stderr 为空，请裁决是否按通过处理。
3. `dsh:build-plugin` 输出 `manifest OK: 59 shipped files`，但 `files:` 与 `dsh:size` 均为 `60 files`，请裁决门禁采用哪个口径。
4. `pnpm run dsh:probe-plugin` 第一轮经 pnpm PowerShell 包装执行得到 exit `-1`；改用包装解析到的 `pnpm.exe` 后 exit `0`。请裁决是否需要在工作台记录该 Windows 执行环境差异。
