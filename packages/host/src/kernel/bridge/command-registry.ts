/**
 * W4.1 M5 — host 已知 outbound capability 描述表（不是 workbench 命令白名单）。
 * Q43/Q57 全透传：method = workbench 命令 id，权威表是 CommandsRegistry。
 */
export const IDE_CAPABILITY_REGISTRY = [
	{ capability: 'ide.bus', timeoutMs: 15_000, owner: 'bridge' },
	{ capability: 'ide.context', timeoutMs: 20_000, owner: 'auto-context' },
	{ capability: 'ide.format', timeoutMs: 20_000, owner: 'auto-context' },
	{ capability: 'ide.diagnostics', timeoutMs: 20_000, owner: 'auto-context' },
] as const
