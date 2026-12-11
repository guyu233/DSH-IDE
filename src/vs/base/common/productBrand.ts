/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * The single product name shown in the UI. Keep this in sync with
 * `nameShort`/`nameLong` in `product.json`.
 */
export const PRODUCT_NAME = 'DSHIDE';

/**
 * Rebrands product references in a piece of already-resolved UI copy.
 *
 * This is deliberately applied at display time (after the NLS lookup) instead of
 * changing the English source messages: language packs are keyed by the stable
 * NLS message id, so changing only the rendered value keeps existing translations
 * working and avoids falling back to English (which is what produces a mixed
 * language UI).
 *
 * Only explicit product names are replaced. Generic uses of the word "code"
 * (code actions, code lens, source code, `Code with extensions`) are left alone.
 */
const BRAND_REPLACEMENTS: readonly [RegExp, string][] = [
	// Most specific names first so that the shorter patterns do not leave a suffix behind.
	// Dashes are written as \u escapes: the workbench startup bundle must stay
	// within Latin-1 (see assertOneByteStartupBundle), and a literal en/em dash
	// would widen and rehash the decoded startup script.
	[/\bVisual Studio Code\s*[-\u2013\u2014]\s*Insiders\b/gi, PRODUCT_NAME],
	[/\bVisual Studio Code\s*[-\u2013\u2014]\s*OSS\b/gi, PRODUCT_NAME],
	[/\bVisual Studio Code\b/gi, PRODUCT_NAME],
	[/\bVS Code\s*[-\u2013\u2014]\s*Insiders\b/gi, PRODUCT_NAME],
	[/\bVS Code\s*[-\u2013\u2014]\s*OSS\b/gi, PRODUCT_NAME],
	[/\bVS Code\b/gi, PRODUCT_NAME],
	[/\bVSCode\b/gi, PRODUCT_NAME],
	[/\bCode\s*[-\u2013\u2014]?\s*OSS\b/gi, PRODUCT_NAME],
	[/\bCode\s*[-\u2013\u2014]?\s*Insiders\b/gi, PRODUCT_NAME],
	// Product references that name the application directly ("Code is ...").
	[/\bCode\b(?=\s+(?:is|was|will|has|had|can|could|does|should|must|needs?|requires?|supports?|provides?|uses?|includes?|comes?|runs?|starts?|stops?|restarts?|updates?|opens?|closes?|quits?|launches?)\b)/g, PRODUCT_NAME],
	[/\b(Restart|Quit|Close|Open|Launch|Start|Update|Reload)\s+Code\b/g, `$1 ${PRODUCT_NAME}`],
	// Chinese/Japanese/Korean style product references ("Code" followed by CJK).
	// Feature terms are translated (CJK code-action words), so a Latin "Code"
	// immediately followed by CJK text is the product name, not the common noun.
	[/\bCode\b(?=\s*(?:\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Hangul}))/gu, PRODUCT_NAME],
];

export function rebrandProductName(text: string): string {
	if (!text || !text.includes('Code')) {
		return text;
	}

	let result = text;
	for (const [pattern, replacement] of BRAND_REPLACEMENTS) {
		result = result.replace(pattern, replacement);
	}
	return result;
}
