/**
 * Runtime configuration for the dsh-ide bundle row.
 *
 * Declared here (not only in the README) so the Plugins page can render the
 * row's Configure form and validate profile values before activation.
 */
import z from '@deepseek-ai/schemastery'

export const Config = z.object({
	appDir: z.string().description(
		'Compiled DSH-IDE app directory (must contain package.json and out/main.js). Omit to use the checkout or bundled app.',
	),
	autoLaunch: z.boolean().default(false).description(
		'Open DSH-IDE when the EditorPeer session becomes ready.',
	),
})
