# ① 验证 checklist · Wave-3 独立复核（终态）

状态枚举：`未验证` | `通过` | `失败` | `阻塞` | `部分通过` | `不适用`
判据必须是命令输出；不接受「语义正确」。

| ID | 文档声明 / 期望 | 验证方式（可执行） | 期望判据 | 状态 | 证据 |
|---|---|
| V3-01 | `dsh.bundle.patch` / `dsh.client.platform` / `manifestVersion` 正确 | `node -e "..."` + `Get-Content cordis.patch.yml` | `./cordis.patch.yml` / `web` / `1`；仅 1 insert | **通过** | W3-VERIFY；W3-CONTRACT |
| V3-02 | `dsh.client.inject` 语义与官方 `DshClientManifest` 一致 | 读 `types.d.ts:85`；10 项逐项归类 | 10/10 为包名，错配 0 | **通过** | W3-CONTRACT；补写 README:55 / 控制面契约:348 |
| V3-03 | `exports` 四类齐全 | 逐键 Test-Path（按 glob 语义展开） | 4/4 目标存在 | **通过**（改判：`./locale/*.json` 按通配语义） | W3-VERIFY V3-03 + W3-CONTRACT |
| V3-04 | `files[]` 覆盖全部运行期模块；未跟踪运行期文件=0 | `probe-package-closure` + `git ls-files --others` | closure 绿；untracked 运行期=0 | **通过**（终态：0） | W3-FIX-4 A 段；G2 |
| V3-05 | 仓库可重建：索引树 archive → import → 探针绿 | `git write-tree` → `git archive` → 跑 2 探针 | 143 files；两探针 exit 0 | **通过（索引）** / **阻塞（HEAD 需 commit）** | W3-GUARD G2；HEAD 仍 95 files |
| V3-06 | locale `meta.title/description/detail` 与 exports/files 一致 | `probe-locale-sync` + `probe-package-manifest` | 双 exit 0 | **通过** | W3-VERIFY |
| V3-07 | 配置 schema 可被 Host 投影（appDir；autoLaunch 已删） | `probe-config-schema` + `probe-config-cold-start` | 双 exit 0 | **通过** | W3-VERIFY |
| V3-08 | tear-gate 的「in-tree native」是上游原生，不是本仓分叉 | `gh api` 上游 tag + `git log --diff-filter=A` + `git grep createEditorPeer -- dsh/client` | 上游有 `editor-peer.ts` | **通过（FIX-8 已删分叉，恢复 upstream）** | `git grep createEditorPeer -- dsh/client` 0 行；lib hash `afb7e16a…` = asar upstream |
| V3-09 | 插件不依赖 `dsh/client/**` 本仓分叉 | `git grep "dsh/client" -- dsh-ide-plugin` | 运行期 0 处 import | **通过** | 仅探针读取 `probe-editor-peer-lib` / `probe-contract-tear-gate` 检查源码 |
| V3-10 | 裸注册=0 且实例隔离（双实例不串扰） | 双实例 + 单实例 3 探针 | 双实例 exit 0 + 3 探针 exit 0 | **通过**（FIX-1 后） | `probe-lifecycle-double-instance` exit 0 |
| V3-11 | client unload 后模块级状态不残留 | `probe-client-lifecycle` remount 断言 + 静态 | 第二次 apply 可新建 controller；4 状态复位 | **通过**（FIX-1/2 后） | `probe-client-lifecycle` exit 0 |
| V3-12 | 生产闭包无死代码/空壳/重复实现 | 独立 reachability + 空壳核验 | 未引用=3（非死）；空壳已删；重复实现已登记 | **通过**（FIX-3 删空壳） | W3-DEAD Q1–Q5；`Test-Path tools.js=false` |
| V3-13 | 体积与耗时：packed 字节/文件数/apply 耗时 | `dsh:build-plugin` + `dsh:size` + `probe-import-timing` | 三处一致；import ms 数值 | **通过**：97754 B/57 files 一致；import **23.1 ms** | `probe-import-timing` exit 0；W3-FIX-7 |
| V3-14 | 门禁当次绿：probe/quality/build/size | 四命令 | 4×exit 0 | **通过** | G1：80 passed / quality passed / build OK / size OK |
| V3-15 | 文档无过期/矛盾 | 机械比对 SOURCE.md commit 与 git log | 无矛盾或已登记 | **通过**（已登记分叉 + 补写「本地偏离」） | FIX-4 C/D；`dsh/client/README.md` / `SOURCE.md` |
| V3-16 | 补丁台账覆盖全部代码层 workaround | `rg TODO/HACK/...` 33 命中归类 | 每条归入台账或标非补丁 | **通过** | W3-CONTRACT：3 补丁 + 24 注释 + 6 非补丁；3 补丁入 ④ 台账 |
| V3-17 | 可逆性账本 8 项有命令证据 | G4 四探针 | 全 exit 0 | **通过** | W3-GUARD G4 |
| V3-18 | 安装体积确有下降或结构改善 | packed 对比 | 下降或结构改善 | **通过**：100618→97754 B（-2864 B）、58→57 files、删空壳 153 行 + polyfill 9151 B + 分叉 377 行 | W3-GUARD G6 |

## 状态汇总

- 通过：**17**（V3-01/02/03/04/06/07/08/09/10/11/12/13/14/15/16/17/18）
- 通过（索引）+ 阻塞（HEAD 待 commit）：**1**（V3-05）


- 共 18 行
