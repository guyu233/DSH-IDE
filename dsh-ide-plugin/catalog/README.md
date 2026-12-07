# L1 Catalog

DSH page half only: menus, `__DSH_IDE__`, locale, IdeTools entry.

| Allowed | Forbidden |
|---|---|
| Session / header / workspace menus | Hold credential / endpoint |
| `POST /dsh-ide/launch` with `credentials: 'same-origin'` | Import `launch/` `peer/` `agent/` |
| Compose / focus / workspace / `runCommand` bridge | `tools.register` / borrow / spawn |
| IdeTools（需 `react-dom` portal）+ `dsh-ide:reveal-rightbar` / `dsh-ide:workspace` | |
| Composer：唯一选择器 `[data-composer-input][contenteditable="true"]` | 多选择器兜底梯子 |

Request chain: **L1 → EditorPeer control `POST /dsh-ide/launch` → Peer → L2 start** (not a module import into Launch).

Truth for strings: `locale/*.json` → sync into `client.js` DICT (`scripts/sync-client-locale.mjs`).
Boundary probes: `probe-locale-sync.test.mjs`, `probe-catalog-boundary.test.mjs`.
Online apps list (`probe-apps`) is **L3 EditorPeer**, not L1.
