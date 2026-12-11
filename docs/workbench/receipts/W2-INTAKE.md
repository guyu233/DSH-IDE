# Wave-2 Intake（主智能体 · 不可下放）

**日期：** 2026-12-10  
**授权：** 用户明示「全部都做完」→ 解除 Wave-1「禁门禁 / 禁写」额度墙等待；主智能体派发 VERIFY/REV/DEAD 收口，仍不亲自跑长输出。

## 1. 补丁分布框架

| 层 | 结论（承接 W1-PATCH 放行） | 可撕？ |
|---|---|---|
| 配置 `cordis.patch.yml` | 仅 `insert dsh-ide`；无 remove/disable/重复 | **永不撕**（产品挂载） |
| 代码 C1–C8 / NP-1..4 | 全部 **保留**；C4=legacy（0.3 可删）；C8 须入库非可撕 | **可撕=0**（asar 无 `createEditorPeer`；Host 未原生） |
| stock R1 | 已删；磁盘无符号 | 关闭 |
| 产品 IDE-DEF / G / M | 不在本 Wave 撕补丁范围；DEF-01/02/03 信号开放属已知债 | 另轨 M2+ |

## 2. 裸注册初判

- 文档目标：裸注册=0；证据依赖 `probe-plugin-lifecycle` / `probe-client-lifecycle` / `probe-lifecycle-regressions`。  
- **DEV-REV-01 未证**（W1-REV 额度中断）→ Wave-2 必须出命令输出后才能裁决包裹修复。  
- 禁止：未跑生命周期探针即改 `ctx.effect` / disposer。

## 3. 测试基线初判

| 门 | Wave-1 | Wave-2 动作 |
|---|---|---|
| `dsh:probe-plugin` | 未当次跑（DEV-BASE-01） | W2-VERIFY |
| `dsh:quality` | 未跑 | W2-VERIFY |
| `dsh:build-plugin` / `dsh:size` | 未跑 | W2-VERIFY |
| tear-gate | GAP OPEN exit0 | 已放行，不重跑除非 VERIFY 全红 |
| export-surface | exit0 | W2-DEAD 补 closure/bindings |

## 4. 体积热点初判

- 台账历史指针 ~97KB / 58 files（**非当次真相**）。  
- Wave-2：以 `dsh:size` + DEAD Top-N 刷新；**无 characterization / 探针绿前禁删死代码**。

## 5. 外部调研方向（暂不派）

当前：**无**「文档缺口导致契约不可行」且需生态模式选择的条目。补丁保留已有 tear-gate 证据。外部调研 **本轮不派**；若 VERIFY 暴露契约与 Host 版本冲突再开。

## 6. 诚实边界（防目标漂移）

「全部做完」在本插件 Wave 内定义为：

1. 门禁当次绿或偏差入表并根因分类；  
2. 补丁台账撕下条件写清且可撕=0 有证据；  
3. 可逆性账本有探针数字；  
4. 死代码分级清单 + 禁删理由或已删+回归；  
5. 两页判决书。  

**不包含：** 关闭全部产品 M2–M5 / IDE-DEF-01..16（属形态程序，非插件补丁撕除）。

## 7. 第一轮并行派发（Wave-2）

| 任务 | 子智能体 | 归属 |
|---|---|---|
| W2-VERIFY | 验证执行 | ① V-01..V-13, V-18；关 DEV-BASE-01 |
| W2-REV | 可逆性审计 | ① V-08/V-09；关 DEV-REV-01 |
| W2-DEAD | 死代码收口 | ① V-10；补 closure/bindings；Top-N |

串行约束：三任务 **只读/命令**；写代码须等主裁决 + 回归守卫。
