# ① 验证 checklist

状态：`未验证` | `通过` | `失败` | `阻塞` | `不适用` | `部分通过`  
验收以命令输出为准。

| ID | 文档声明 / 期望 | 验证方式 | 期望判据 | 状态 | 证据指针 |
|---|---|---|---|---|---|
| V-01 | 离线探针全绿 | `pnpm run dsh:probe-plugin` | exit 0；passed 汇总 | **通过** | W2-VERIFY：82 passed |
| V-02 | 质量门 | `pnpm run dsh:quality` | exit 0 | **通过** | W2-VERIFY；resize SKIP 可接受 |
| V-03 | 可安装产物 + SHA | `pnpm run dsh:build-plugin` | tgz + SHA256SUMS | **通过** | 97887 B / 58 files / f2716b72… |
| V-04 | 体积可度量 | `pnpm run dsh:size` | packed/unpacked/files | **通过** | 0.1/0.3 MB / 58 |
| V-05 | cordis.patch 仅 insert | YAML + 共存探针 | 仅 insert | **通过** | W1-PATCH + V-01 |
| V-06 | ide_* 零注册 | `probe-ide-tools-contract` | 未注册 | **通过** | W2-VERIFY |
| V-07 | EditorPeer tear-gate | `probe-contract-tear-gate` | GAP OPEN | **通过** | W1-PATCH |
| V-08 | 卸载干净 | lifecycle 三探针 | 无残留 | **通过** | W2-REV |
| V-09 | flap/串行/无裸 timer | `probe-lifecycle-regressions` | 绿 | **通过** | W2-REV |
| V-10 | 未引用导出=0 | export-surface + closure + bindings | 绿 | **通过** | W2-DEAD |
| V-11 | 冷 profile 导入 | `probe-config-cold-start` | 绿 | **通过** | W2-VERIFY |
| V-12 | 分层边界 | boundary 三探针 | 绿 | **通过** | W2-VERIFY |
| V-13 | G16/M1 文档+探针 | `probe-g16-workspace-push` | 绿+文档一致 | **通过** | W2-VERIFY |
| V-14 | §2 已批未注册 | tools.js | 空注册 | **通过** | W1-DOC |
| V-15 | 跨文档状态无矛盾 | 文档核对 | 无矛盾或已登记 | **通过** | 主索引收口 + W2 |
| V-16 | stock 清单与磁盘 | 机械核对 | 路径可定位 | **通过** | DEV-DOC-01 已关 |
| V-17 | IDE-DEF P0 符号可检索 | Grep | 命中 | **通过** | W1-DOC |
| V-18 | tgz ⊆ files 白名单 | tar -tf vs files | 无越权 | **通过** | W2-VERIFY 58 entries |
