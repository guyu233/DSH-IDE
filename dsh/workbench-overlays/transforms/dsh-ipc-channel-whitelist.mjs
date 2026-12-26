/**
 * dsh-ipc-channel-whitelist — Phase 2 transform (35 §6/§4.1).
 *
 * Upstream's Electron IPC guards reject every channel that does not start with
 * `vscode:`. DSH-IDE ships its own channels (boot/launch/endpoint, the product
 * browser guest lease, the capability dispatcher and the buffers snapshot), so the
 * single guard in each file is widened with a fixed channel list. Pure single-line
 * rewrite: the upstream guard text is unique in both files.
 *
 * Absorbs 2 patches: 167 (electron-main ipcMain), 168 (sandbox preload-aux).
 */
const GUARD = "\t\tif (!channel?.startsWith('vscode:')) {"

const REWRITES = {
  'src/vs/base/parts/ipc/electron-main/ipcMain.ts':
    "\t\tif (!channel?.startsWith('vscode:') && channel !== 'dsh-ide:boot' && channel !== 'dsh-ide:launch' && channel !== 'dsh-ide:endpoint' && channel !== 'dsh-ide-browser:acquire' && channel !== 'dsh-ide-browser:release' && channel !== 'dsh-ide:capability-dispatch' && channel !== 'dsh-ide:capability-result' && channel !== 'dsh-ide:capability-worker-ready') {",
  'src/vs/base/parts/sandbox/electron-browser/preload-aux.ts':
    "\t\tif (!channel?.startsWith('vscode:') && channel !== 'dsh-ide:boot' && channel !== 'dsh-ide:launch' && channel !== 'dsh-ide:endpoint' && channel !== 'dsh-ide:capability-dispatch' && channel !== 'dsh-ide:capability-result' && channel !== 'dsh-ide:capability-worker-ready' && channel !== 'dsh-ide:buffers-snapshot') {",
}

export function apply(rel, text) {
  const to = REWRITES[String(rel).replace(/\\/g, '/')]
  if (!to) return text
  return text.split(GUARD).join(to)
}

export default { apply }
