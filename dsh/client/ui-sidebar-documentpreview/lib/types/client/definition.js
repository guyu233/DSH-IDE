import { parseFileAddress } from '@deepseek-ai/dsh-util-workspace-path';
/** The tab kind this package owns. */
export const TEXTPREVIEW_KIND = 'text';
/** This implementation's identity in the tab system: the key its body registers under. */
export const TEXTPREVIEW_ID = '@deepseek-ai/dsh-client-ui-sidebar-documentpreview';
/**
 * The full address identifies the tab. Only the decoded filename determines its title and icon.
 * @param address - File resource address or an unrecognized address for best-effort display.
 * @returns The final path segment, or the address itself when the segment is empty.
 */
export function basenameOf(address) {
    const parsed = parseFileAddress(address);
    if (parsed !== undefined) {
        const path = parsed.path.replaceAll('\\', '/');
        return path.slice(path.lastIndexOf('/') + 1) || address;
    }
    const name = address.slice(address.lastIndexOf('/') + 1);
    if (name === '')
        return address;
    try {
        return decodeURIComponent(name);
    }
    catch {
        // A malformed percent sequence is still a name; showing it raw beats refusing the address.
        return name;
    }
}
/**
 * The text type's registry definition.
 * @returns the definition to register.
 */
export function textDefinition() {
    return {
        id: TEXTPREVIEW_ID,
        kind: TEXTPREVIEW_KIND,
        // A character-class repetition includes literal dot segments that globstar excludes.
        patterns: ['dsh-resource://file/[\\s\\S]+'],
        priority: 'fallback',
        canOpen: address => parseFileAddress(address)?.scope === 'session',
        title: basenameOf,
    };
}
//# sourceMappingURL=definition.js.map