/**
 * AO-17 P2 (LSH) — language server pool policy (pure): bounded servers, LRU eviction, idle reaping.
 *
 * The pool keeps at most `maxServers` language-server sessions keyed by (language, workspace).
 * Callers own creation; this module only tracks the bookkeeping so offline probes can drive it.
 */

export interface DshLshPoolOptions {
	/** Maximum concurrent language servers (plan 33: lsh.maxServers = 2). */
	readonly maxServers: number;
	/** Idle window before a server is reaped (plan 33: lsh.idleMinutes = 10). */
	readonly idleMs: number;
	/** Clock for tests. */
	readonly now?: () => number;
}

export interface DshLshPoolEntry<T> {
	readonly key: string;
	readonly createdAt: number;
	lastUsedAt: number;
	readonly value: T;
}

export interface DshLshPool<T> {
	/** Look up an entry and mark it recently used. */
	get(key: string): T | undefined;
	/** Insert a new entry; evicts the least-recently-used entries above maxServers. Returns evicted. */
	put(key: string, value: T): DshLshPoolEntry<T>[];
	/** Remove an entry; returns true when present. */
	delete(key: string): boolean;
	/** Entries whose last use is older than idleMs at `now`. */
	reap(nowMs: number): DshLshPoolEntry<T>[];
	keys(): string[];
	size(): number;
}

export function createDshLshPool<T>(options: DshLshPoolOptions): DshLshPool<T> {
	const maxServers = options.maxServers > 0 ? Math.floor(options.maxServers) : 2;
	const idleMs = options.idleMs >= 0 ? options.idleMs : 10 * 60 * 1000;
	const now = options.now ?? (() => Date.now());
	const entries = new Map<string, DshLshPoolEntry<T>>();
	const drop = (key: string): void => { entries.delete(key); };
	return {
		get(key: string): T | undefined {
			const entry = entries.get(key);
			if (entry === undefined) return undefined;
			entry.lastUsedAt = now();
			return entry.value;
		},
		put(key: string, value: T): DshLshPoolEntry<T>[] {
			const evicted: DshLshPoolEntry<T>[] = [];
			entries.delete(key);
			entries.set(key, { key, createdAt: now(), lastUsedAt: now(), value });
			while (entries.size > maxServers) {
				let oldestKey: string | undefined; let oldest = Infinity;
				for (const [k, e] of entries) { if (e.lastUsedAt < oldest) { oldest = e.lastUsedAt; oldestKey = k; } }
				if (oldestKey === undefined) break;
				evicted.push(entries.get(oldestKey)!); drop(oldestKey);
			}
			return evicted;
		},
		delete(key: string): boolean { return entries.delete(key); },
		reap(nowMs: number): DshLshPoolEntry<T>[] {
			const out: DshLshPoolEntry<T>[] = [];
			for (const [k, e] of [...entries]) { if (nowMs - e.lastUsedAt >= idleMs) { out.push(e); drop(k); } }
			return out;
		},
		keys(): string[] { return [...entries.keys()]; },
		size(): number { return entries.size; },
	};
}

/** Failure backoff for a language server that failed to start/crashed: 1s, 2s, 4s ... capped at 30s. */
export function lshRestartBackoffMs(attempt: number): number {
	if (!Number.isFinite(attempt) || attempt <= 0) return 0;
	return Math.min(30_000, 1000 * 2 ** (Math.floor(attempt) - 1));
}
