# Built `lib/` provenance

- Method: `scripts/build-dsh-client.mjs`
- DSH source cache: `.build/dsh-source` or `DSH_SOURCE` (see `SOURCE.md` pin)
- **Not a product harness.** Runtime is EditorPeer → DSH.
- `ui-layout`: **src only** — runtime id is `compose-shell`
- Packages: see `lib-manifest.json`

```bash
DSH_SOURCE=<DSH checkout> node scripts/build-dsh-client.mjs
```
