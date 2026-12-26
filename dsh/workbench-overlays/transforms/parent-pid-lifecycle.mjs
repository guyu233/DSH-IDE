/**
 * parent-pid-lifecycle — Phase 2 transform (35 §6/§4.1).
 *
 * Every child process DSH-IDE spawns stays bound to the main process through the
 * upstream parent-PID watchdog (W2 D1/D3/D4), and the main process stays alive
 * windowless while the background core is enabled (AO-17 P1 model B). Fixed
 * insert/rewrite rules at unique anchors.
 *
 * Absorbs 7 patches: 156 (bootstrap-fork), 204 (extensionHostStarter),
 * 234 (electronPtyHostStarter), 238 (utilityProcess), 731 (debugAdapter),
 * 828 (localProcessExtensionHost), 903 (lifecycleMainService).
 */
const RULES = {
  "src/bootstrap-fork.ts": [
    ["\t\t}, 5000);", "\t\t}, 1000); // DSH-IDE W2 D4: 1s poll, same parent-PID semantics as dshParentLifecycle (was 5000ms)."],
  ],
  "src/vs/platform/terminal/electron-main/electronPtyHostStarter.ts": [
    ["\t\t\tenv: this._createPtyHostConfiguration()\n", "\t\t\tenv: this._createPtyHostConfiguration(),\n\t\t\t// DSH-IDE W2 D4: pty host bound to the main process (parent-PID watchdog).\n\t\t\tparentLifecycleBound: process.pid\n"],
  ],
  "src/vs/workbench/services/extensions/electron-browser/localProcessExtensionHost.ts": [
    ["\t\t\tparentPid: 0,", "\t\t\t// DSH-IDE W2 D4: arm the extension-host parent-PID watchdog. This was\n\t\t\t// hard-wired to 0, so `extensionHostProcess.ts` never watched its parent.\n\t\t\tparentPid: this._environmentService.mainPid,"],
  ],
  "src/vs/platform/extensions/electron-main/extensionHostStarter.ts": [
    ["import { IConfigurationService } from '../../configuration/common/configuration.js';\n", "import { IConfigurationService } from '../../configuration/common/configuration.js';\nimport { applyDshBorrowedToolPaths } from '../../dsh/node/dshBorrowPaths.js';\n"],
    ["\t\textHost.start({\n", "\t\t// Shell env can overwrite PATH; re-apply Desktop-borrowed Node/Python so\n\t\t// language servers spawned from the Extension Host resolve DSH toolchains.\n\t\tif (opts.env) {\n\t\t\tconst applied = applyDshBorrowedToolPaths(opts.env);\n\t\t\tif (applied.length) {\n\t\t\t\tthis._logService.info(`[DSH borrow] extension host PATH tools: ${applied.map(a => `${a.id}=${a.path}`).join(', ')}`);\n\t\t\t}\n\t\t}\n\t\textHost.start({\n"],
    ["\t\t\twindowLifecycleGraceTime: extensionHostGraceTimeMs,\n", "\t\t\twindowLifecycleGraceTime: extensionHostGraceTimeMs,\n\t\t\t// DSH-IDE W2 D4: bound the extension host to the main process with the\n\t\t\t// same parent-PID watchdog semantics as every other utility process.\n\t\t\tparentLifecycleBound: process.pid,\n"],
  ],
  "src/vs/platform/utilityProcess/electron-main/utilityProcess.ts": [
    ["import { isUNCAccessRestrictionsDisabled, getUNCHostAllowlist } from '../../../base/node/unc.js';\n", "import { isUNCAccessRestrictionsDisabled, getUNCHostAllowlist } from '../../../base/node/unc.js';\nimport { reportDshProcessSpawn, reportDshProcessExit } from '../../dsh/electron-main/dshProcessReport.js';\n"],
    ["\t\tif (typeof configuration.parentLifecycleBound === 'number') {\n\t\t\tenv['VSCODE_PARENT_PID'] = String(configuration.parentLifecycleBound);\n\t\t}\n", "\t\tif (typeof configuration.parentLifecycleBound === 'number') {\n\t\t\tenv['VSCODE_PARENT_PID'] = String(configuration.parentLifecycleBound);\n\t\t} else if (typeof env['DSH_PARENT_PID'] === 'string' && env['DSH_PARENT_PID'].length > 0) {\n\t\t\t// DSH-IDE W2 D3: the launcher writes only DSH_PARENT_PID; the upstream\n\t\t\t// watchdog (bootstrap-fork.ts) reads VSCODE_PARENT_PID. Map the one\n\t\t\t// name here — do not teach bootstrap-fork a second env name.\n\t\t\tenv['VSCODE_PARENT_PID'] = env['DSH_PARENT_PID'];\n\t\t}\n"],
    ["\t\t\t\tUtilityProcess.all.set(process.pid, { pid: process.pid, name: isWindowUtilityProcessConfiguration(configuration) ? `${configuration.name} [${configuration.responseWindowId}]` : configuration.name });\n", "\t\t\t\tUtilityProcess.all.set(process.pid, { pid: process.pid, name: isWindowUtilityProcessConfiguration(configuration) ? `${configuration.name} [${configuration.responseWindowId}]` : configuration.name });\n\t\t\t\t// DSH-IDE W2 D1: report every utility-process child to the host fiber registry.\n\t\t\t\treportDshProcessSpawn(`utility:${configuration.type}`, process.pid, configuration.name);\n"],
    ["\t\t\tthis.log(`received exit event with code ${code}`, Severity.Info);\n", "\t\t\tthis.log(`received exit event with code ${code}`, Severity.Info);\n\t\t\treportDshProcessExit(this.processPid);\n"],
  ],
  "src/vs/workbench/contrib/debug/node/debugAdapter.ts": [
    ["import { killTree } from '../../../../base/node/processes.js';\n", "import { killTree } from '../../../../base/node/processes.js';\nimport { reportDshProcessSpawn, reportDshProcessExit } from '../../../../platform/dsh/electron-main/dshProcessReport.js';\n"],
    ["\t\t\tif (options.env && Object.keys(options.env).length > 0) {\n\t\t\t\tenv = objects.mixin(objects.deepClone(process.env), options.env);\n\t\t\t}\n", "\t\t\tif (options.env && Object.keys(options.env).length > 0) {\n\t\t\t\tenv = objects.mixin(objects.deepClone(process.env), options.env);\n\t\t\t}\n\t\t\t// DSH-IDE W2 D4: hand the debug adapter the same parent-PID channel.\n\t\t\tif (!env['DSH_PARENT_PID'] && process.env['DSH_PARENT_PID']) {\n\t\t\t\tenv = objects.mixin(objects.deepClone(env), { DSH_PARENT_PID: process.env['DSH_PARENT_PID'] });\n\t\t\t}\n"],
    ["\t\t\tthis.serverProcess.on('exit', (code, signal) => {\n\t\t\t\tthis._onExit.fire(code);\n\t\t\t});\n", "\t\t\tthis.serverProcess.on('exit', (code, signal) => {\n\t\t\t\treportDshProcessExit(this.serverProcess?.pid);\n\t\t\t\tthis._onExit.fire(code);\n\t\t\t});\n\t\t\t// DSH-IDE W2 D1: report the debug-adapter child to the host fiber registry.\n\t\t\tif (this.serverProcess.pid) {\n\t\t\t\treportDshProcessSpawn('debug-adapter', this.serverProcess.pid, this.debugType);\n\t\t\t}\n"],
  ],
  "src/vs/platform/lifecycle/electron-main/lifecycleMainService.ts": [
    ["\t\t\tthis.trace('Lifecycle#app.on(window-all-closed)');\n", "\t\t\tthis.trace('Lifecycle#app.on(window-all-closed)');\n\n\t\t\t// AO-17 P1 (model B): the IDE main stays alive windowless while its background core is\n\t\t\t// enabled (dshBackgroundLifecycle sets the flag). An explicit quit clears it first, so\n\t\t\t// the normal quit path below still runs.\n\t\t\tif (!this._quitRequested && (globalThis as { __DSH_IDE_KEEP_BACKGROUND__?: boolean }).__DSH_IDE_KEEP_BACKGROUND__ === true) {\n\t\t\t\tthis.trace('Lifecycle#app.on(window-all-closed) kept alive for the windowless DSH-IDE background core');\n\t\t\t\treturn;\n\t\t\t}\n"],
  ],
}

export function apply(rel, text) {
  const rules = RULES[String(rel).replace(/\\/g, '/')]
  if (!rules) return text
  let out = text
  for (const [from, to] of rules) {
    if (out.includes(from)) out = out.split(from).join(to)
  }
  return out
}

export default { apply }
