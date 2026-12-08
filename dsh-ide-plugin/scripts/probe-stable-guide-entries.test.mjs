/**
 * Offline: Desktop Conversation chrome must NOT ship IdeTools or a header
 * utility icon. Sole entry is context-menu 「编辑器」 (sessionHeader More).
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const client = readFileSync(join(root, 'catalog/client.js'), 'utf8')

assert.doesNotMatch(client, /createIdeToolsEntry|createStableGuideEntriesSource|data-dsh-ide-tools/)
assert.doesNotMatch(client, /createEditorEntry|data-dsh-ide-entry|conversation\.session\.header\.utilities/)
assert.doesNotMatch(client, /revealRightbarDock|toolsToggle|toolsMore|toolsEmpty/)
assert.match(client, /\['session',\s*'sessionHeader'\]/)
assert.match(client, /id:\s*['"]dsh-ide\.editor['"]/)
assert.match(client, /isEmbeddedInDshIde/)
assert.match(client, /__DSH_IDE_CANVAS__|__DSH_IDE_THEME__/)

console.log('probe-no-header-editor-icon: ok')
