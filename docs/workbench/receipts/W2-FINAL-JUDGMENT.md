# Wave-2 最终判决书（主智能体 · ≤两页）

**范围：** `dsh-ide-plugin/` 重构收口 Wave（验证→根因→补丁/死代码/可逆性）。  
**不含：** 产品 M2–M5 / IDE-DEF-01..16 根治（另轨形态程序）。

---

## 1. 验证清单结论

| 结果 | ID |
|---|---|
| **全部通过** | V-01..V-18 |
| 当次基线 | **82** probes；quality 绿；pack **97887 B / 58 files**（sha256 `f2716b72…`） |

## 2. 偏差–根因–根治

| 偏差 | 根因 | 根治 | 关闭？ |
|---|---|---|---|
| DEV-BASE-01 门禁未跑 | RC-ENV 额度 | W2 重跑 | **是** |
| DEV-REV-01 可逆未证 | RC-ENV | lifecycle 输出绿；裸泄漏=0 | **是** |
| DEV-DOC-01 路径精度 | RC-DOC | stock 全路径 | **是** |
| DEV-C8-01 Untracked | 工程未跟踪 | 已 `git add` staged；**commit 待用户** | **部分** |
| IDE-DEF-01/02/03 | RC-ARCH | 不在本 Wave | 产品开放 |

## 3. 外部参考

**本轮：无派发、无采纳、无否决。**（无契约缺口需生态模式选择；tear-gate 已证可撕=0。）

## 4. 补丁处置

| 层 | 处置 | 回归证据 |
|---|---|---|
| 配置 insert `dsh-ide` | **保留** | coexistence / schema |
| C1–C8 / NP-1..4 | **全部保留**；可撕=**0** | tear-gate GAP OPEN；各 `probe-*`；cold-start 绿 |
| C4 | legacy（≥0.3 可删） | startup-window |
| C8 | 保留 + **须入库** | cold-start；`??` |
| stock R1 | 已撕 | 无符号 |

## 5. 可逆性账本

| 项 | 值 |
|---|---|
| 裸注册（探针证明泄漏） | **0** |
| dispose 残留 | **无**（plugin lifecycle） |
| client unload 后 | eager workspace face only（设计） |
| regressions | flap/串行/event-driven **绿** |

## 6. 死代码与体积

| 项 | 值 |
|---|---|
| 未引用导出 / 孤儿 runtime | **0 / 0** |
| 建议删除 | **空集** |
| packed | **97887 B** · **58 files**（较台账历史 97349 同量级） |
| 测试通过率 | 离线探针 **82/82** |

## 7. 文档更新记录

- 产品枢纽 / DEF / stock G4 路径 / workbench 非产品 SSOT（先轮）  
- 本 Wave：五表刷新；`W2-INTAKE` / 三回执 / 本判决书  

## 8. 架构决策

| 决策 | 理由 | 引用 |
|---|---|---|
| 不撕任何插件补丁 | asar 无原生 EditorPeer；探针绿 | W1-PATCH；V-07 |
| 不删 runtime | closure/export/bindings 全绿 | W2-DEAD |
| 不做外部调研 | 无文档缺口型架构选择题 | Intake §5 |
| 产品 DEF 不进本 Wave 写操作 | RC-ARCH 属 M2+ | 缺陷清单 |

## 9. 未决与风险

1. **DEV-C8-01**：已 `git add` staged；**是否 commit 待你一句话授权**。  
2. 产品 **IDE-DEF-01/02/03/G14** 等仍开放 → 不影响插件 pack 绿，但影响 IDE 内 UX（下一轨）。  
3. quality **resize SKIP** → 环境缺 react 解析；slot 契约已覆盖；风险低。  

**Wave-2 插件收口：门禁/可逆/死代码达成；C8 已进暂存区，缺 commit。**
