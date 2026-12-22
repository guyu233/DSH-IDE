#!/usr/bin/env node
/**
 * Guard for the persisted chat layout keys (AL-040 / AL-041).
 *
 * `DSH_CHAT_VIEW_ID` and `DSH_CHAT_VIEW_CONTAINER_ID` are NOT ordinary constants:
 *
 *   - the container id is the `storageId` root a user's panel layout is stored
 *     under (`dshViews.contribution.ts:36` → `${container}.singlePane`), and
 *   - the view id is the key the layout service persists view state against, and
 *   - the CSS icon rules select on the derived CSS class
 *     (`dshIcons.css:6-9` → `[class*="activity-workbench-panel-chat"]`).
 *
 * Renaming either value silently orphans every existing user layout while every
 * existing test stays green — that gap is why this file exists.
 *
 * The probe asserts the two values against a frozen expectation, and checks the
 * CSS selector that depends on the same string still matches it. It reads the
 * TS source (not the build output) so it fails before a rebuild can hide it.
 *
 * Usage: node packages/host/scripts/probe-persisted-view-ids.test.mjs
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const { repoRoot } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)

const IDS_FILE = join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'workbench', 'contrib', 'dsh', 'browser', 'hosts', 'dshViewIds.ts')
const CSS_FILE = join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'workbench', 'contrib', 'dsh', 'browser', 'media', 'dshIcons.css')

/** Frozen expectations. Changing these values is a data-migration event. */
const EXPECTED_PROVIDER = 'copilot'
const EXPECTED_CONTAINER = 'workbench.panel.chat'
const EXPECTED_VIEW = `workbench.panel.chat.view.${EXPECTED_PROVIDER}`

const ids = readFileSync(IDS_FILE, 'utf8')

const provider = /DSH_CHAT_PROVIDER_ID\s*=\s*'([^']+)'/.exec(ids)
const container = /DSH_CHAT_VIEW_CONTAINER_ID\s*=\s*'([^']+)'/.exec(ids)
const view = /DSH_CHAT_VIEW_ID\s*=\s*`([^`]+)`/.exec(ids)

assert.ok(provider, 'dshViewIds.ts must declare DSH_CHAT_PROVIDER_ID as a string literal')
assert.ok(container, 'dshViewIds.ts must declare DSH_CHAT_VIEW_CONTAINER_ID as a string literal')
assert.ok(view, 'dshViewIds.ts must declare DSH_CHAT_VIEW_ID as a template literal')

assert.equal(
	provider[1],
	EXPECTED_PROVIDER,
	`DSH_CHAT_PROVIDER_ID changed to '${provider[1]}' — this is a persisted id, not a rename`,
)
assert.equal(
	container[1],
	EXPECTED_CONTAINER,
	`DSH_CHAT_VIEW_CONTAINER_ID changed to '${container[1]}' — this is the storageId root of every user's panel layout`,
)

// The view id is built from the provider; reconstruct it the same way and compare.
const reconstructed = view[1].replace('${DSH_CHAT_PROVIDER_ID}', EXPECTED_PROVIDER)
assert.equal(
	reconstructed,
	EXPECTED_VIEW,
	`DSH_CHAT_VIEW_ID now expands to '${reconstructed}', expected '${EXPECTED_VIEW}'`,
)

// The CSS icon rules match a class derived from the view id; keep them in step.
const css = readFileSync(CSS_FILE, 'utf8')
const selector = `activity-workbench-panel-chat`
assert.ok(
	css.includes(selector),
	`dshIcons.css must keep selecting '${selector}' — it is derived from '${EXPECTED_VIEW}'`,
)

// The upstream constants this was downstreamed from must still agree, otherwise
// the two layers now disagree about the same persisted key.
const upstream = readFileSync(
	join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'workbench', 'contrib', 'chat', 'browser', 'chat.ts'),
	'utf8',
)
const upstreamContainer = /ChatViewContainerId = '([^']+)'/.exec(upstream)
assert.ok(upstreamContainer, 'upstream chat.ts must still declare ChatViewContainerId')
assert.equal(
	upstreamContainer[1],
	EXPECTED_CONTAINER,
	`upstream ChatViewContainerId drifted to '${upstreamContainer[1]}' — the DSH copy must follow or the layers split`,
)

console.log(
	`OK persisted view ids: provider '${EXPECTED_PROVIDER}', container '${EXPECTED_CONTAINER}', view '${EXPECTED_VIEW}', css selector + upstream agree`,
)
