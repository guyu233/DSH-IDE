# Built `lib/` provenance

```bash
node scripts/build-dsh-client.mjs
node scripts/build-dsh-client.mjs --skip-install
```

Pipeline:

1. Ensure `dsh/harness` sparse checkout @ pinned commit (`SOURCE.md`)
2. Overlay `dsh/client/*` → `dsh/harness/packages/client/*`
3. `pnpm install --frozen-lockfile`
4. Typert → host `tsc` → host `tsdown` → desktop bundle
5. client `tsc` → client `tsdown` (lightningcss CSS modules)
6. Copy `packages/client/*/lib` → `dsh/client/*/lib`
7. Build `compose-shell`

Manifest: `dsh/client/lib-manifest.json`.
Editable source: `dsh/client/*/src`.
