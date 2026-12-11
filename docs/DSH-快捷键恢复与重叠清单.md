# DSH-IDE 快捷键系统（根设计）

> **唯一键盘主人**：VS Code 产品层（Cursor 式）。
> **Host shortcuts 核心**：只服务 inject + `invoke`（`dispatch` 永久 pass）。
> **独立宿主 DSH**：快捷键原样不动。
> **ui-shortcuts**：IDE 内不加载。
> 文档索引：[`README.md`](./README.md)。

本文是快捷键 **唯一权威说明**（产品权威总序见 [`README.md`](./README.md) §1；键位域以本文为准）。

## 1. 目标体验

| 场景 | 期望 |
|------|------|
| 编辑 / 两段 chord | `Ctrl/Cmd+R …`（如打开快捷键表 `R`+`S`） |
| 开/关 DSH Chat | `Ctrl/Cmd+K` / `L` / `I` |
| 开/关 DSH 侧栏 | `Ctrl/Cmd+Alt+J`（命令 `dsh.toggleSidebar`） |
| 选区发给 DSH | `Ctrl/Cmd+Shift+L` |
| DSH Settings | `Ctrl/Cmd+Shift+J` 或 Accounts 右键 → DSH Settings（头像手势全表见契约 **§0.4 / G15 · 程序 M5 · 未实施**） |
| 语音 | `Ctrl/Cmd+Shift+Space`（不再占 `I`） |
| Host 插件 `inject: shortcuts` | 能激活 |
| Host 自己的按键表 | IDE 内不响应（不抢 VS Code） |

## 2. 分层

```
按键 ──► keybindingService
          ├─ chord 改写 (Ctrl/Cmd+K… → R…)
          ├─ catalog 移除 (-command)
          ├─ 产品默认 / remap
          └─ 用户 keybindings.json

命令 ──► Host registry.invoke('settings.open')   ← 核心已加载，dispatch=pass
```

| 模块 | 路径 |
|------|------|
| 产品目录（移除+改绑） | `src/vs/workbench/services/keybinding/common/dshKeybindingCatalog.ts` |
| 注入 -command | `src/vs/workbench/services/keybinding/common/dshKeybindingPolicy.ts` |
| chord leader | `src/vs/workbench/services/keybinding/common/keychordLeader.ts` |
| 产品注册 | `src/vs/workbench/contrib/dsh/browser/keybindings/` |
| Host 桥 | `src/vs/workbench/services/dshShell/common/dshShortcutInvoke.ts` |
| 加载围栏 | `src/vs/workbench/services/dshShell/common/dshShortcutServiceFence.ts` |
| boot 剔除 | `src/vs/platform/dsh/common/dshBootManifest.ts`（无核心；有 ui-shortcuts） |

## 3. 被让出的默认键 → 新家

| 原键 | 原命令 | 新键 |
|------|--------|------|
| `Ctrl+R` Win/Linux | Open Recent | `Ctrl+Alt+R` |
| `Ctrl/Cmd+R` 开发 | Reload Window | `Ctrl/Cmd+Alt+Shift+R` |
| `Ctrl/Cmd+R` 浏览器 | Reload | `F5` / `Ctrl+Alt+R` |
| `Ctrl/Cmd+L` | Expand Line / Browser URL / New Chat secondary | `Ctrl+Alt+L` 等；New Chat 仅 `N` |
| `Ctrl/Cmd+I` | Inline Chat / Suggest secondary / Voice / Dictate | 语音→`Ctrl+Shift+Space`；其余命令面板 |
| `Ctrl/Cmd+Shift+L` | Select All Occurrences | `Ctrl+Alt+Shift+L` |
| `Cmd+K` Mac 终端/REPL | Clear | `Cmd+R Cmd+K` |

## 4. Settings

1. `dsh.openSettings` → `ensureBooted`
2. `waitForDshShortcutBridge` → `invoke('settings.open')`
3. 收养 `[data-shortcut-modal="settings"]` 进标签页
4. Surface dispose 时 `clearDshShortcutsRegistry`

## 5. 明确不做

- 恢复 `ui-shortcuts` / Host Ctrl+/ 速查
- 焦点岛、空 stub、Host+VS Code 双分发
- 在 IDE 里让 Host `dispatch` 生效

独立 DSH 桌面/网页不受影响。
