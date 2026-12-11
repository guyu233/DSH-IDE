# W2-VERIFY 回执（主智能体例外执行 · 子智能体中断后改派自跑）

| 字段 | 内容 |
|---|---|
| 任务 ID | W2-VERIFY |
| 产出物 | 本文件；`_raw/W2-VERIFY-*.log` |
| 结论 | **通过** |

## 验收（命令 → exit → 一行）

| ID | 命令 | exit | 判据 |
|---|---|---|---|
| V-01 | `pnpm run dsh:probe-plugin` | 0 | **82 offline probes passed** |
| V-02 | `pnpm run dsh:quality` | 0 | **DSH quality gate passed**（compose-shell resize SKIP：react 未从 workspace 解析；slot contract OK） |
| V-03 | `pnpm run dsh:build-plugin` | 0 | `dsh-ide-0.2.3-alpha.5.tgz` **97887 B** / **58 files**；sha256 `f2716b72…` |
| V-04 | `pnpm run dsh:size` | 0 | packed **0.1 MB** / unpacked **0.3 MB** / **58 files** |
| V-05 | 含于 V-01 `probe-config-schema` / coexistence | 0 | YAML 仅 insert（W1-PATCH 已核）；探针随 82 |
| V-06 | `probe-ide-tools-contract` | 0 | OK ide tools contract: model tools cleared… |
| V-07 | （不重跑） | — | W1-PATCH tear-gate GAP OPEN 已放行 |
| V-08/V-09 | 见 W2-REV | — | 生命周期探针已在 V-01 套件内绿 |
| V-10 | 见 W2-DEAD | — | export/closure/bindings 绿 |
| V-11 | `probe-config-cold-start` | 0 | OK cold-profile config import… |
| V-12 | boundary-closure / agent / catalog | 0 | 三边界 OK |
| V-13 | `probe-g16-workspace-push` + 文档 | 0 | OK G16…；形态/耦合已标关闭 |
| V-18 | `tar -tf` vs `package.json#files` | 0 | **58** entries；路径均落在 files 白名单（`package/{index,config,catalog,launch,peer,agent,shared,docs,…}`） |

## 对工作台建议

- ① V-01..V-06, V-11..V-13, V-18 → **通过**；关闭 **DEV-BASE-01**
- 体积当次真相：**97887 B / 58 files**（替换台账历史指针）

## 需主裁决

- quality 中 compose-shell-resize **SKIP** 是否记偏差：建议 **不适用/可接受**（slot contract 已查；非 fail）
