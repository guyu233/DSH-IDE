import type { DshClientModuleManifest } from '@deepseek-ai/dsh-package-manifest';
/**
 * Supply the shell-linked identities and package-generated manifests through one protocol: Cordis, Zod, and the
 * `staticLinked` client-store. Every other `PLATFORM_MODULES` entry is answered by a Client row of the composition,
 * and the shell imports no React.
 * @returns Initial module registrations; JavaScript and metadata factories are not evaluated here.
 */
export declare function getStaticModules(): readonly DshClientModuleManifest[];
//# sourceMappingURL=seed.d.ts.map