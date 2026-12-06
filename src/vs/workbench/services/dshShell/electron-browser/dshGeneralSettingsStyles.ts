/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

const settingsModule = '@deepseek-ai/dsh-client-ui-settings-general';
const generalSectionStylesheet = 'src/client/GeneralSection.module.css';
const outlet = '>[data-slot="settings.general.group"]>[data-slot-item]>[data-slot]>';
const separator = '.5px solid var(--dsw-alias-border-l2)';
const last = ':where(:not(:has(~[data-slot-error],~[data-slot-item]>*)))';
const divider = '--dsh-ide-settings-item-divider';

interface IStylesheet {
	text(context: { asset(reference: string): string }): string;
}

interface IModuleMeta {
	readonly stylesheets?: Readonly<Record<string, IStylesheet>>;
}

const wrappedMetadata = new WeakSet<() => IModuleMeta>();

/** Move the sibling test off the descendant-matching selector in the known Host stylesheet. */
function rewriteDivider(css: string): string {
	const firstItem = css.indexOf(`${outlet}[data-slot-item]>:last-child`);
	if (firstItem < 0) {
		return css;
	}
	const start = css.lastIndexOf('}', firstItem) + 1;
	const card = css.slice(start, firstItem);
	if (!/^\.[\w-]+_card$/.test(card)) {
		return css;
	}
	const item = `${card}${outlet}[data-slot-item]`;
	const error = `${card}${outlet}[data-slot-error]`;
	const original = `${item}>:last-child,${error}{border-bottom:${separator}}`
		+ `${item}${last}>:last-child,${error}${last}{border-bottom:none}`;
	if (!css.startsWith(original, start)) {
		return css;
	}

	// Reset on every wrapper, including nested cards; the fallback is resolved on the row,
	// where the theme token was resolved before. Both border selectors keep their specificity.
	const replacement = `${item}{${divider}:initial}${item}${last}{${divider}:none}`
		+ `${item}>:last-child{border-bottom:var(${divider},${separator})}`
		+ `${error}{border-bottom:${separator}}${error}${last}{border-bottom:none}`;
	return css.slice(0, start) + replacement + css.slice(start + original.length);
}

/** Rewrite only the General Settings style producer, before the renderer installs it. */
export function wrapDshGeneralSettingsRegistration(registration: unknown): unknown {
	if (!registration || typeof registration !== 'object') {
		return registration;
	}
	const candidate = registration as { id?: unknown; meta?: () => IModuleMeta };
	const originalMeta = candidate.meta;
	if (candidate.id !== settingsModule || typeof originalMeta !== 'function' || wrappedMetadata.has(originalMeta)) {
		return registration;
	}
	const meta = function (this: object): IModuleMeta {
		const result = originalMeta.call(this);
		const sheet = result.stylesheets?.[generalSectionStylesheet];
		if (!sheet || typeof sheet.text !== 'function') {
			return result;
		}
		return {
			...result,
			stylesheets: {
				...result.stylesheets,
				[generalSectionStylesheet]: {
					...sheet,
					text: context => rewriteDivider(sheet.text(context)),
				},
			},
		};
	};
	wrappedMetadata.add(meta);
	return { ...candidate, meta };
}
