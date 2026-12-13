# Built `lib/` provenance

- Method: `scripts/build-dsh-client.mjs`
- DSH source cache: `.build/dsh-source` (or `DSH_SOURCE`) @ commit in `SOURCE.md`
- **Not a product harness.** Runtime is EditorPeer → DSH.
- Pipeline: Typert → host `tsc` → host `tsdown` → desktop bundle → client `tsc` → client `tsdown` → copy `lib/` → compose-shell
- `ui-layout`: src only; runtime id is compose-shell
- Generated: 2026-12-13T16:32:57.365Z
- Packages: 52

Editable source: `dsh/client/*/src`. Rebuild:

```bash
DSH_SOURCE=<DSH checkout> node scripts/build-dsh-client.mjs
node scripts/build-dsh-client.mjs --skip-install
```
