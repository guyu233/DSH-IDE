# Built `lib/` provenance

- Method: `scripts/build-dsh-client.mjs`
- DSH source cache: `.build/dsh-source` (or `DSH_SOURCE`) @ commit in `SOURCE.md`
- **Not a product harness.** Runtime is EditorPeer → DSH.
- Pipeline: Typert → host `tsc` → host `tsdown` → desktop bundle → client `tsc` → client `tsdown` → copy `lib/`
- `ui-layout`: built from its own src (R-16); it is the only `root` registrar
- Generated: 2026-12-15T15:50:35.169Z
- Packages: 14

Editable source: `dsh/client/*/src`. Rebuild:

```bash
DSH_SOURCE=<DSH checkout> node scripts/build-dsh-client.mjs
node scripts/build-dsh-client.mjs --skip-install
```
