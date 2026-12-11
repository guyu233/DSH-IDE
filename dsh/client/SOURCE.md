# Provenance

- Upstream: https://github.com/deepseek-ai/deepseek-harness
- Path: packages/client/<name>
- Commit: da0d9842537f4ce472691d53ad9467eaa5a0b0a8
- Tag: dsh-v0.2.3-alpha.4
- Copied: 2026-12-06T10:48:21.2338634+08:00
- Method: scripts/sync-dsh-client.ps1 -LocalRoot D:\deepseek-harness

Do not invent packages from the IDE tree. Re-sync from GitHub when upgrading.

**Local divergence (registered):** `connection/src/client/index.ts` keeps only `DSH_IDE_CONNECTION_PUBLISH` (`__DSH_CONNECTION__` publish) from `e8fab210`; see README §已登记分叉. The former in-tree connection EditorPeer fork was removed in Wave-3 FIX-8.

Built `lib/`: `node scripts/build-dsh-client.mjs`. See `LIB_SOURCE.md`.

IDE tsconfig project references (tsserver): after `node scripts/ensure-dsh-source.mjs`, run
`node scripts/link-dsh-client-tsconfig.mjs` so root `tsconfig.base*.json`, `vendor/`, and
`dsh/<pkg>` resolve from `.build/dsh-source` without copying a second product tree.
Do **not** put all of `.build` in `files.exclude` — junctions realpath into `.build/dsh-source`,
and tsserver then reports TS6053 “File … not found”.
