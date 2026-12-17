/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { existsSync } from 'fs';

/**
 * Members of the main pnpm workspace (`pnpm-workspace.yaml` at the repository root), in a fixed
 * order. `''` is the repository root. They share the root `pnpm-lock.yaml` and are installed by a
 * single `pnpm install` at the root. They include the built-in extensions, which the product build
 * bundles. Their native modules build for Electron, with the `nativeBuild`
 * field of the root `package.json`.
 */
export const workspaceMembers = [
	'',
	'packages/workbench',
	'.eslint-plugin-local',
	'.vscode/extensions/vscode-selfhost-import-aid',
	'.vscode/extensions/vscode-selfhost-test-provider',
	'.vscode/extensions/vscode-pr-pinger',
	'packages/workbench/extensions',
	'packages/workbench/extensions/configuration-editing',
	'packages/workbench/extensions/css-language-features',
	'packages/workbench/extensions/css-language-features/server',
	'packages/workbench/extensions/debug-auto-launch',
	'packages/workbench/extensions/debug-server-ready',
	'packages/workbench/extensions/emmet',
	'packages/workbench/extensions/extension-editing',
	'packages/workbench/extensions/git',
	'packages/workbench/extensions/git-base',
	'packages/workbench/extensions/github',
	'packages/workbench/extensions/github-authentication',
	'packages/workbench/extensions/grunt',
	'packages/workbench/extensions/gulp',
	'packages/workbench/extensions/html-language-features',
	'packages/workbench/extensions/html-language-features/server',
	'packages/workbench/extensions/ipynb',
	'packages/workbench/extensions/jake',
	'packages/workbench/extensions/json-language-features',
	'packages/workbench/extensions/json-language-features/server',
	'packages/workbench/extensions/markdown-language-features',
	'packages/workbench/extensions/markdown-language-features/test-workspace/checkbox-count-extension',
	'packages/workbench/extensions/markdown-math',
	'packages/workbench/extensions/merge-conflict',
	'packages/workbench/extensions/microsoft-authentication',
	'packages/workbench/extensions/notebook-renderers',
	'packages/workbench/extensions/npm',
	'packages/workbench/extensions/php-language-features',
	'packages/workbench/extensions/references-view',
	'packages/workbench/extensions/search-result',
	'packages/workbench/extensions/simple-browser',
	'packages/workbench/extensions/terminal-suggest',
	'packages/workbench/extensions/tunnel-forwarding',
	'packages/workbench/extensions/typescript-language-features',
	'scripts',
	'packages/workbench/test/componentFixtures/playwright',
	'packages/workbench/test/monaco',
	'packages/workbench/test/scenario',
	'packages/workbench/test/unit',
];

/**
 * Folders of the main workspace whose projects get the `node_modules` layout of a separate install
 * of the folder in the product: the build lays out their production dependencies the way pnpm's
 * hoisted linker would install the workspace members in the folder, without the rest of the
 * workspace (see `build/lib/dependencies.ts`). A member belongs to the deepest one that contains it;
 * the others belong to the repository root. So the product's `packages/workbench/extensions/node_modules` (the
 * dependencies that the built-in extensions share) and root `node_modules` don't depend on each
 * other's dependencies.
 */
export const layoutRoots = [
	'packages/workbench/extensions',
];

/**
 * Separate pnpm install roots (each with its own `pnpm-workspace.yaml` and `pnpm-lock.yaml`) that
 * the root postinstall installs after the workspace, in this order. They build native modules for a
 * different runtime than the workspace (see the `nativeBuild` field of their `package.json`, and
 * their `.pnpmfile.mjs`): `build` for the Node.js that runs the build scripts.
 */
export const separateRoots = [
	'packages/workbench/build',
];

/**
 * Members of the workspaces of separate roots, by root: they share the root's `pnpm-lock.yaml` and
 * are installed by its `pnpm install`. pnpm uses the nearest `pnpm-workspace.yaml` above a folder,
 * so folders inside a separate root can't be members of the main workspace.
 */
export const separateRootMembers: Readonly<Record<string, readonly string[]>> = {
	'packages/workbench/build': ['packages/workbench/build/rspack', 'packages/workbench/build/vite'],
};

/**
 * Distro folders, present only when the distro is checked out in `.build/distro`. Each one is a
 * separate pnpm install root, never a workspace member.
 */
export const distroRoots = existsSync(`${import.meta.dirname}/../../../../.build/distro/npm`) ? [
	'.build/distro/npm',
] : [];

/**
 * Complete list of directories whose dependencies are installed by `pnpm install` at the root:
 * the workspace members, then the separate roots, each followed by its members, then the distro
 * roots.
 */
export const dirs = [
	...workspaceMembers,
	...separateRoots.flatMap(folder => [folder, ...separateRootMembers[folder] ?? []]),
	...distroRoots,
];
