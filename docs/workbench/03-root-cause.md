# ③ 根因表

规则：主智能体裁决分类；分类完成前不得根治写操作。

| ID | 关联偏差 | 根因分类 | 证据 | 已根治 | 根治动作 | 来源 |
|---|---|---|---|---|---|---|
| RC-W2-01 | DEV-BASE-01 | RC-ENV | Wave-1 子智能体额度中断；非代码病 | 是 | W2 例外重跑门禁 82/quality/build/size 绿 | 工作台 |
| RC-W2-02 | DEV-REV-01 | RC-ENV | 同上；lifecycle 探针本已存在 | 是 | W2-REV 读 82 套件内 lifecycle 输出 | 工作台 |
| RC-W2-03 | DEV-DOC-01 | RC-DOC | stock G4 路径精度 | 是 | stock 清单补全路径 | 产品文档 |
| RC-W2-04 | DEV-C8-01 | RC-LIFECYCLE / 工程债 | Host 先 import config；文件在盘未跟踪 | **部分** | 已 `git add` staged；**commit 待用户明示** | W2 续 + git status |
| RC-W2-05 | （无新偏差）IDE-DEF-01/02/03 | RC-ARCH | canvas contain / embedded 720 / fake 1200 | 否 | **不在本 Wave**；跟踪产品缺陷清单 / M2 | 缺陷根因清单 |

## 根因分类枚举

| 码 | 含义 |
|---|---|
| RC-DOC | 文档过期/矛盾/缺口 |
| RC-CONTRACT | 契约面错误或双轨 |
| RC-LIFECYCLE | 裸注册 / dispose / effect 作用域 |
| RC-PATCH | 补丁意图仍必要或可撕未撕 |
| RC-DEAD | 死代码 / 孤儿 / 冗余依赖 |
| RC-ARCH | 分层/布局根/挂载形态（产品） |
| RC-PERF | 体积/启动/空闲 |
| RC-ENV | 环境/额度/路径不可复现 |
| RC-UNKNOWN | 证据不足 |
