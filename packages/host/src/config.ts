/**
 * Runtime configuration for the dsh-ide bundle row.
 *
 * Declared here (not only in the README) so the Plugins page can render the
 * row's Configure form and validate profile values before activation.
 *
 * The schemastery peer is resolved through the shared Host-package fallback:
 * the Host imports this module before `apply()` can wire peers, so a bare
 * import would fail on a cold profile.
 */
import { importHostPackage } from './shared/host-package.ts'

const schema = await importHostPackage('@deepseek-ai/schemastery')
const z = schema.default ?? schema

export const Config = z.object({
	appDir: z.string().description(
		'Compiled DSH-IDE app directory (must contain package.json and out/main.js). Omit to use the checkout or bundled app.',
	),
	// AO-17 P2: optional windowless language-service host settings (no defaults so Config({}) stays {}).
	lshIdleMinutes: z.number().min(1).max(240).description('LSH: idle minutes before a windowless language server is reaped (1-240).'),
	lshMaxServers: z.number().min(1).max(16).description('LSH: maximum concurrent windowless language servers (1-16).'),
	lshStartupTimeoutMs: z.number().min(500).max(60000).description('LSH: language-server initialize timeout in ms (500-60000).'),
	// AO-17 P2 batch 29: configurable LSP table (plan 33 §7.2) — JSON text (array of {languageId, extensions, script, args?, protocol?}); relative script paths resolve against the staged app root.
	lshWatchdogMs: z.number().min(100).max(600000).description('LSH: stuck-call watchdog in ms before a busy language server is reaped (100-600000; default 60000).'),
	// AO-17 P2 batch 36: diagnostics budget (plan 33 §6 lsh.diagnosticQuietMs / lsh.diagnosticMaxMs).
	lshDiagnosticQuietMs: z.number().min(1).max(5000).description('LSH: quiet period after the first diagnostics publish in ms (1-5000; default 180).'),
	lshDiagnosticMaxMs: z.number().min(200).max(60000).description('LSH: overall windowless diagnostics wait cap in ms (200-60000; default 2500).'),
	lshLanguages: z.string().description('LSH: configurable LSP table as JSON text: [{languageId, extensions:[".ext"], script, args?, protocol?: "lsp"|"tsserver", rootMarkers?: ["tsconfig.json"]}]. rootMarkers gates the entry on a marker existing under the workspace root. Empty/invalid entries are ignored.'),
	// AO-17 P1 batch 17: optional windowless background core idle window (no default so Config({}) stays {}).
	backgroundIdleMinutes: z.number().min(1).max(240).description('Windowless background core: idle minutes before it reaps itself after the last window closes (1-240; default 30).'),
	backgroundAutoOpenWindow: z.boolean().description('Windowless background core: auto-open the target workspace window (without focus) when a UI action arrives while no window is open. Default true; explicit quit never reopens.'),
})
