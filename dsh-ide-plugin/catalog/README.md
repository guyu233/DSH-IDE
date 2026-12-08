# L1 Catalog

DSH page half only: menus, `__DSH_IDE__`, locale.

| Allowed | Forbidden |
|---|---|
| Session / **sessionHeader More** / workspace menus → 「编辑器」（仅 Desktop；IDE 内 `isEmbeddedInDshIde` 隐藏） | Hold credential / endpoint |
| `POST /dsh-ide/launch` with `credentials: 'same-origin'` | Import `launch/` `peer/` `agent/` |
| Compose / focus / workspace / `runCommand` bridge | `tools.register` / borrow / spawn |
| | IdeTools / header.utilities icon / guide chrome on Desktop |
| Composer：唯一选择器 `[data-composer-input][contenteditable="true"]` | 多选择器兜底梯子 |

Request chain: **L1 → EditorPeer control `POST /dsh-ide/launch` → Peer → L2 start** (not a module import into Launch).

Truth for strings: `locale/*.json` → sync into `client.js` DICT (`scripts/sync-client-locale.mjs`).
Boundary probes: `probe-locale-sync.test.mjs`, `probe-catalog-boundary.test.mjs`.
Online apps list (`probe-apps`) is **L3 EditorPeer**, not L1.
