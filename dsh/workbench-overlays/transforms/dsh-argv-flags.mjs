/**
 * dsh-argv-flags — Phase 2 transform (35 §6/§4.1).
 *
 * The DSH launcher speaks its own argv flags (`--dsh-parent-pid`, `--dsh-open-settings`,
 * `--dsh-background`, `--dsh-restore-windows`) and never strips a folder positional in
 * dev mode (the borrowed Electron runtime has no `.` app path). Fixed insert/rewrite at
 * the unique anchors in the shared argv types, the CLI option table and the argv helper.
 *
 * Absorbs 3 patches: 192 (common argv), 193 (node argv OPTIONS), 194 (argvHelper).
 */
const RULES = {
  "src/vs/platform/environment/common/argv.ts": [
    ["\t'user-data-dir'?: string;\n", "\t'user-data-dir'?: string;\n\t/** DeepSeek Harness host pid; IDE exits when this process disappears. */\n\t'dsh-parent-pid'?: string;\n\t/** Open the DSH Settings editor tab once the workbench restores (Cursor-style settings handoff). */\n\t'dsh-open-settings'?: boolean;\n\t/** AO-17 P0: open the window without stealing focus (background launch). */\n\t'dsh-background'?: boolean;\n\t/**\n\t * DSH startup intent for `window.restoreWindows` (`preserve|all|folders|one|none`).\n\t * The launcher speaks the intent; the window layer decides. An explicit user\n\t * setting always wins over this value.\n\t */\n\t'dsh-restore-windows'?: string;\n"],
  ],
  "src/vs/platform/environment/node/argv.ts": [
    ["\t'user-data-dir': { type: 'string', cat: 'o', args: 'dir', description: localize('userDataDir', \"Specifies the directory that user data is kept in. Can be used to open multiple distinct instances of Code.\") },\n", "\t'user-data-dir': { type: 'string', cat: 'o', args: 'dir', description: localize('userDataDir', \"Specifies the directory that user data is kept in. Can be used to open multiple distinct instances of Code.\") },\n\t'dsh-parent-pid': { type: 'string', args: 'pid', description: localize('dshParentPid', \"Process id of the DeepSeek Harness host. When that process exits, this IDE instance quits and releases locks.\") },\n\t'dsh-open-settings': { type: 'boolean', description: localize('dshOpenSettings', \"Open the DSH Settings editor tab once the workbench restores.\") },\n\t'dsh-background': { type: 'boolean', description: localize('dshBackground', \"Open the window in the background without stealing focus.\") },\n\t'dsh-restore-windows': { type: 'string', args: 'mode', description: localize('dshRestoreWindows', \"DeepSeek Harness startup intent for window restoration (preserve, all, folders, one, none). An explicit user setting always wins.\") },\n"],
  ],
  "src/vs/platform/environment/node/argvHelper.ts": [
    ["\t// If dev, remove the first non-option argument: it's the app location\n\tif (process.env['VSCODE_DEV']) {\n\t\targs = stripAppPath(args) || [];\n\t}\n\n\t// If called from CLI, don't report warnings as they are already reported.", "\t// If dev, remove the first non-option argument: it's the app location\n\t//\n\t// DSH-IDE launches the borrowed Desktop Electron runtime, which carries no\n\t// app-path positional (the app is the runtime's own `resources/app`). Stock\n\t// dev mode assumes `Electron . --flags`, so stripping \"the first non-option\n\t// argument\" here silently dropped the user's folder: `dsh-ide <folder>` and\n\t// every Host folder open fell back to an empty window. A DSH-IDE launch is\n\t// identified by its parent-pid handshake, and never strips.\n\tconst dshIdeLaunch = process.env['DSH_PARENT_PID'] !== undefined\n\t\t|| args.some(arg => arg === '--dsh-parent-pid' || arg.startsWith('--dsh-parent-pid='));\n\tif (process.env['VSCODE_DEV'] && !dshIdeLaunch) {\n\t\targs = stripAppPath(args) || [];\n\t}\n\n\t// If called from CLI, don't report warnings as they are already reported."],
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
