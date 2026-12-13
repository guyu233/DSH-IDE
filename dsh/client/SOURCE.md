# Provenance

- Upstream: https://github.com/deepseek-ai/deepseek-harness
- Path: packages/client/<name>
- Commit: 741a7ae1a55f760398cf93ae3fd9dbd97cb07e90
- Tag: dsh-v0.3.0-alpha.1
- Copied: 2026-12-12T10:51:01.5948052+08:00
- Method: scripts/sync-dsh-client.ps1 (git sparse-checkout)

**版本声明以 commit 为准**：`741a7ae1a55f760398cf93ae3fd9dbd97cb07e90`。tag 只是这个 commit 的别名；
任何「追平到 alpha.1」的验收都按 commit 比对，不按 tag 字符串——tag 可以重新指向，commit 不会。

Do not invent packages from the IDE tree. Re-sync from GitHub when upgrading.

**Local divergence (registered):** the authoritative list is [`docs/前端分叉登记.md`](../../docs/前端分叉登记.md), machine-readable in `dsh/ide-overlays/client-overlays.json` — measured **13 packages / 45 src files** against tag `dsh-v0.3.0-alpha.1`. Re-measure with
`node scripts/fetch-dsh-upstream.mjs && node scripts/seal-client-baseline.mjs --diff`. Do not enumerate forks here: this paragraph drifted (it omitted `ui-conversation`, `ui-theme`, `ui-sidebar-right`, `ui-renderer`, `ui-plugin-manager`), and a second list is a second truth.

Built `lib/`: `node scripts/build-dsh-client.mjs`. See `LIB_SOURCE.md`.

`lib/` is committed on purpose (runtime loads it), so a src edit must end in a
rebuild of the affected packages: `node scripts/build-dsh-client.mjs --only <pkg>`
for one package, full build otherwise. `dsh/client/lib-stamp.json` records the
`src` digest each lib came from, and `packages/host/scripts/probe-client-lib-freshness.test.mjs`
fails when a forked package's lib predates its src. Editing emitted JS by hand
breaks that chain: the next rebuild overwrites it, and until then the tree
contains code no source produces.

IDE tsconfig project references (tsserver): after `node scripts/ensure-dsh-source.mjs`, run
`node scripts/link-dsh-client-tsconfig.mjs` so root `tsconfig.base*.json`, `vendor/`, and
`dsh/<pkg>` resolve from `.build/dsh-source` without copying a second product tree.
Do **not** put all of `.build` in `files.exclude` — junctions realpath into `.build/dsh-source`,
and tsserver then reports TS6053 “File … not found”.
