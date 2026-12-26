# Provenance

- Upstream: https://github.com/deepseek-ai/deepseek-harness
- Path: packages/client/<name>
- Commit: 22f5e5ba5fe4990824a6d5101e75d752763d9ac0
- Tag: dsh-v0.4.0-alpha.2
- Copied: 2026-12-26 (DSH 0.4.0-alpha.2 upgrade from alpha.1; delivered with Desktop 0.4.0-alpha.2)
- Method: materialize flow (fetch-dsh-upstream pristine 0.4.0-alpha.2 + overlay replay + materialize-dsh-client); tag verified locally against D:\deepseek-harness tag `dsh-v0.4.0-alpha.2` → `22f5e5ba5fe4990824a6d5101e75d752763d9ac0` (Merge PR #11215 worktree-release-vendor-0.4.0-alpha.2).

**版本声明以 commit 为准**：`22f5e5ba5fe4990824a6d5101e75d752763d9ac0`。tag 只是这个 commit 的别名；
任何「追平到 0.4.0-alpha.2」的验收都按 commit 比对，不按 tag 字符串——tag 可以重新指向，commit 不会。

Do not invent packages from the IDE tree. Re-sync from GitHub when upgrading.

**Local divergence (registered):** the authoritative list is [`docs/前端分叉登记.md`](../../docs/前端分叉登记.md), machine-readable in `dsh/ide-overlays/client-overlays.json` — measured against tag `dsh-v0.4.0-alpha.2` / commit `22f5e5ba…` (24 packages / 79 files after the 2026-12-22 overlay registration; see registry for exact M/A/D counts). Re-measure with
`node scripts/fetch-dsh-upstream.mjs && node scripts/seal-client-baseline.mjs --diff`. Do not enumerate forks here: the registry is the single truth. **WB-Q3/WB-Q20/WB-Q21** keep the overlay hybrid-borrow route: modified packages stay in-tree, untouched packages borrow Host, and the change detector/baseline stays out of packaging.

**Release build identifiers (WB-Q21 D1, 2026-12-18):** official rc.4 release builds publish a build identifier (not an upstream git commit) in the Host `release.commit` field — for 0.3.0-rc.4 this is `63fc956`. It is NOT resolvable in upstream git history and is NOT the source baseline; the source baseline above is the upstream tag commit. Verified release build identifiers and their evidence (channel, artifact sha512/sha1, source sha256 comparison, verification date) live in [`RELEASE-PROVENANCE.json`](./RELEASE-PROVENANCE.json); the stage script copies the version-matched identifiers into `lib-manifest.json` `baseline.acceptedReleaseBuildIds` for the runtime WB-Q21 gate. The whitelist only prevents official release builds from being misjudged as a version mismatch; it does not prove artifact integrity and adds no signature verification.

Built `lib/`: `node scripts/build-dsh-client.mjs`. See `LIB_SOURCE.md`.

`lib/` is committed for the in-tree modified packages (runtime loads them; unmodified packages borrow Host under the R-19 split), so a src edit must end in a rebuild of the affected packages: `node scripts/build-dsh-client.mjs --only <pkg>` for one package, full build otherwise. `dsh/client/lib-stamp.json` records the `src` digest each lib came from, and `packages/host/scripts/probe-client-lib-freshness.test.mjs` fails when a forked package's lib predates its src. Editing emitted JS by hand breaks that chain: the next rebuild overwrites it, and until then the tree contains code no source produces.

IDE tsconfig project references (tsserver): after `node scripts/ensure-dsh-source.mjs`, run
`node scripts/link-dsh-client-tsconfig.mjs` so root `tsconfig.base*.json`, `vendor/`, and
`dsh/<pkg>` resolve from `.build/dsh-source` without copying a second product tree.
Do **not** put all of `.build` in `files.exclude` — junctions realpath into `.build/dsh-source`,
and tsserver then reports TS6053 “File … not found”.
