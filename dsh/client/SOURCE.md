# Provenance

- Upstream: https://github.com/deepseek-ai/deepseek-harness
- Path: packages/client/<name>
- Commit: 22a53e17f6b4c38096bfa655da76c46f2f9887b3
- Tag: dsh-v0.3.0-rc.4
- Copied: 2026-12-18 (WB-Q7 sync; verified upstream tag via git ls-remote 2026-12-18)
- Method: materialize flow (fetch-dsh-upstream pristine rc.4 + overlay replay + materialize-dsh-client); tag verified: `git ls-remote https://github.com/deepseek-ai/deepseek-harness.git refs/tags/dsh-v0.3.0-rc.4` → `22a53e17f6b4c38096bfa655da76c46f2f9887b3` (lightweight commit; PR #10727 merge, release branch head 8039a8d2a7422394893b1e0ea5c1f1dc6e5a5b8e). master HEAD at same date `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` (258 commits after tag; not used as source baseline).

**版本声明以 commit 为准**：`22a53e17f6b4c38096bfa655da76c46f2f9887b3`。tag 只是这个 commit 的别名；
任何「追平到 rc.4」的验收都按 commit 比对，不按 tag 字符串——tag 可以重新指向，commit 不会。

Do not invent packages from the IDE tree. Re-sync from GitHub when upgrading.

**Local divergence (registered):** the authoritative list is [`docs/前端分叉登记.md`](../../docs/前端分叉登记.md), machine-readable in `dsh/ide-overlays/client-overlays.json` — measured against tag `dsh-v0.3.0-rc.4` / commit `22a53e17…` (14 packages / 54 files after the 2026-12-20 Preview Notice removal; wave 2 was 13 / 47; see registry for exact M/A/D counts). Re-measure with
`node scripts/fetch-dsh-upstream.mjs && node scripts/seal-client-baseline.mjs --diff`. Do not enumerate forks here: the registry is the single truth. **WB-Q3/WB-Q20/WB-Q21** keep the overlay hybrid-borrow route: modified packages stay in-tree, untouched packages borrow Host, and the change detector/baseline stays out of packaging.

**Release build identifiers (WB-Q21 D1, 2026-12-18):** official rc.4 release builds publish a build identifier (not an upstream git commit) in the Host `release.commit` field — for 0.3.0-rc.4 this is `63fc956`. It is NOT resolvable in upstream git history and is NOT the source baseline; the source baseline above is the upstream tag commit. Verified release build identifiers and their evidence (channel, artifact sha512/sha1, source sha256 comparison, verification date) live in [`RELEASE-PROVENANCE.json`](./RELEASE-PROVENANCE.json); the stage script copies the version-matched identifiers into `lib-manifest.json` `baseline.acceptedReleaseBuildIds` for the runtime WB-Q21 gate. The whitelist only prevents official release builds from being misjudged as a version mismatch; it does not prove artifact integrity and adds no signature verification.

Built `lib/`: `node scripts/build-dsh-client.mjs`. See `LIB_SOURCE.md`.

`lib/` is committed for the in-tree modified packages (runtime loads them; unmodified packages borrow Host under the R-19 split), so a src edit must end in a rebuild of the affected packages: `node scripts/build-dsh-client.mjs --only <pkg>` for one package, full build otherwise. `dsh/client/lib-stamp.json` records the `src` digest each lib came from, and `packages/host/scripts/probe-client-lib-freshness.test.mjs` fails when a forked package's lib predates its src. Editing emitted JS by hand breaks that chain: the next rebuild overwrites it, and until then the tree contains code no source produces.

IDE tsconfig project references (tsserver): after `node scripts/ensure-dsh-source.mjs`, run
`node scripts/link-dsh-client-tsconfig.mjs` so root `tsconfig.base*.json`, `vendor/`, and
`dsh/<pkg>` resolve from `.build/dsh-source` without copying a second product tree.
Do **not** put all of `.build` in `files.exclude` — junctions realpath into `.build/dsh-source`,
and tsserver then reports TS6053 “File … not found”.
