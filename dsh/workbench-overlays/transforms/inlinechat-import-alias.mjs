/**
 * inlinechat-import-alias — Phase 2 transform (35 §6/§4.1).
 *
 * Stock inline-chat contribution modules are peeled in the IDE product; their
 * contract types/constants come from the DSH stub
 * `src/vs/workbench/contrib/dsh/browser/stubs/dshInlineChatContract.ts`.
 * Rewriting the relative import specifier (computed from the importing file's
 * directory) is a pure, deterministic, idempotent text transform; it replaces
 * the 10 identical single-line alias patches in manifest.transforms.
 *
 * Batch30: the stub exports `ContextKeyExpr` constants (`CTX_INLINE_CHAT_*`), which
 * expose `.negate()` but not the upstream `.toNegated()`. Two notebook files pin the
 * exact one call site each that reads the stub constant (all other `.toNegated()`
 * calls in those files stay upstream). Absorbs patches 761, 762.
 */
import path from 'node:path'
const TARGET = 'src/vs/workbench/contrib/dsh/browser/stubs/dshInlineChatContract.js'
const RE = /(from\s+['"])(\.\.\/[^'"]*inlineChat\/(?:browser\/inlineChatController\.js|browser\/inlineChatSessionService\.js|common\/inlineChat\.js))(['"])/g

// pinned call-site fixes for the stub's ContextKeyExpr constants
const PINNED = {
  'src/vs/workbench/contrib/notebook/browser/controller/chat/cellChatActions.ts': [
    ['CTX_INLINE_CHAT_REQUEST_IN_PROGRESS.toNegated()', 'CTX_INLINE_CHAT_REQUEST_IN_PROGRESS.negate()'],
  ],
  'src/vs/workbench/contrib/notebook/browser/controller/editActions.ts': [
    ['CTX_INLINE_CHAT_FOCUSED.toNegated()', 'CTX_INLINE_CHAT_FOCUSED.negate()'],
  ],
}

export function apply(rel, text) {
  const key = String(rel).replace(/\\/g, '/')
  let out = text
  if (out.includes('inlineChat/')) {
    out = out.replace(RE, (all, pre, spec, post) => {
      let relTarget = path.posix.relative(path.posix.dirname(rel), TARGET)
      if (!relTarget.startsWith('.')) relTarget = './' + relTarget
      return pre + relTarget + post
    })
  }
  for (const [from, to] of (PINNED[key] || [])) out = out.split(from).join(to)
  return out
}
export default { apply }
