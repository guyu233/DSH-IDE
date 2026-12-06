/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Shared type discriminators formerly owned by the AI Customizations editor.
 * Product UI was peeled; harness/API still need these labels.
 */

export type AICustomizationSource = 'local' | 'user' | 'extension' | 'plugin' | 'builtin';

export namespace AICustomizationSources {
	export const local: AICustomizationSource = 'local';
	export const user: AICustomizationSource = 'user';
	export const extension: AICustomizationSource = 'extension';
	export const plugin: AICustomizationSource = 'plugin';
	export const builtin: AICustomizationSource = 'builtin';
	export const all: AICustomizationSource[] = [local, user, extension, plugin, builtin];
}

export const BUILTIN_STORAGE = AICustomizationSources.builtin;

export const AICustomizationManagementSection = {
	Marketplace: 'marketplace',
	Agents: 'agents',
	Skills: 'skills',
	Instructions: 'instructions',
	Prompts: 'prompts',
	Hooks: 'hooks',
	Automations: 'automations',
	McpServers: 'mcpServers',
	Plugins: 'plugins',
	Models: 'models',
	Tools: 'tools',
	HarnessSettings: 'harnessSettings',
} as const;

export type AICustomizationManagementSection = typeof AICustomizationManagementSection[keyof typeof AICustomizationManagementSection];
