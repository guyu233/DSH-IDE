/**
 * inlinechat-import-alias — Phase 2 transform (35 §6/§4.1).
 *
 * Stock inline-chat contribution modules are peeled in the IDE product; their
 * contract types/constants come from the DSH stub
 * `src/vs/workbench/contrib/dsh/browser/stubs/dshInlineChatContract.ts`.
 * Rewriting the relative import specifier (computed from the importing file's
 * directory) is a pure, deterministic, idempotent text transform; it replaces
 * the 10 identical single-line alias patches in manifest.transforms.
 */
import path from 'node:path'
const TARGET = 'src/vs/workbench/contrib/dsh/browser/stubs/dshInlineChatContract.js'
const RE = /(from\s+['"])(\.\.\/[^'"]*inlineChat\/(?:browser\/inlineChatController\.js|browser\/inlineChatSessionService\.js|common\/inlineChat\.js))(['"])/g
export function apply(rel, text) {
  if (!text.includes('inlineChat/')) return text
  return text.replace(RE, (all, pre, spec, post) => {
    let relTarget = path.posix.relative(path.posix.dirname(rel), TARGET)
    if (!relTarget.startsWith('.')) relTarget = './' + relTarget
    return pre + relTarget + post
  })
}
export default { apply }
