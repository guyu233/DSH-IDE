/**
 * Forward file and folder mention candidates in original text, without Facts or discovery.
 * The node components decide whether a candidate names an existing path.
 */
import type { UserTextRule } from '@deepseek-ai/dsh-client-ui-conversation/client';
interface PathReferenceData {
    readonly path: string;
    readonly label: string;
}
declare module '@deepseek-ai/dsh-client-ui-conversation/client' {
    interface UserTextDataMap {
        file: PathReferenceData;
        folder: PathReferenceData;
    }
}
/**
 * Decode the path a complete `@path` or `@"quoted path"` mention names.
 * Strips Markdown-compatible `#L12` / `#L12-L18` fragments (IDE selection attach).
 * @param mention - mention spelling starting with `@`, without trailing sentence punctuation.
 * @returns the path that file and folder nodes carry.
 */
export declare function mentionPath(mention: string): string;
/**
 * Parse `#L12` / `#L12-L18` from an `@mention` (IDE Chip open-back).
 * @param mention - full mention including optional fragment.
 * @returns line range, or undefined when absent / invalid.
 */
export declare function lineRangeFromMention(mention: string): {
    line: number;
    endLine?: number;
} | undefined;
/**
 * Chip labels from IDE selection attach look like `foo.ts (12)` or `foo.ts (12-18)`.
 * @returns line range for openIdeFile, or undefined when the label has no range.
 */
export declare function lineRangeFromChipLabel(label: string | undefined): {
    line: number;
    endLine?: number;
} | undefined;
/** Return the nearest complete file reference using original whitespace boundaries. */
export declare const fileReferenceRule: UserTextRule<'file'>;
/** Return the nearest trailing-slash directory using the file-reference grammar. */
export declare const folderReferenceRule: UserTextRule<'folder'>;
export {};
//# sourceMappingURL=user-text-rules.d.ts.map