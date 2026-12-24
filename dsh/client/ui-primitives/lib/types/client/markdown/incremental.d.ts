/**
 * Reparse only the unstable tail of an append-only Markdown stream. Cut at the last frozen block's end to
 * preserve whitespace. Only split parser-confirmed fences. References spanning the cut can render
 * literally until the final full parse.
 * @see [Streaming markdown](../../../README.md#streaming-markdown)
 */
import type { Root, RootContent } from 'mdast';
/** A top-level mdast block plus a render key that is stable across chunks. */
export interface PositionedBlock {
    /** The parsed block. Positions inside it are relative to its parse slice. */
    readonly node: RootContent;
    /**
     * The block's start offset in the full source text. Stable from the frame
     * a block first appears through freezing, so React reconciles rather than
     * remounts when a block crosses the freeze boundary.
     */
    readonly key: number;
}
/** One {@link IncrementalMarkdownParser.update} result. */
export interface IncrementalBlocks {
    /** Blocks that can no longer change; grows monotonically per generation. */
    readonly frozen: readonly PositionedBlock[];
    /** The re-parsed unstable tail (at most {@link UNSTABLE_TAIL_BLOCKS} blocks plus growth). */
    readonly tail: readonly PositionedBlock[];
    /** Bumped whenever non-append input discards the frozen prefix; callers drop caches keyed on it. */
    readonly generation: number;
}
/**
 * Append-only incremental parser over a caller-supplied grammar. One instance
 * accumulates one streaming document; non-append input resets it.
 */
export declare class IncrementalMarkdownParser {
    private readonly parse;
    private prevText;
    private tailStart;
    private frozen;
    private generation;
    private cached;
    private openFence;
    /** @param parse - Grammar shared with whatever renders the blocks, so boundaries agree. */
    constructor(parse: (text: string) => Root);
    /** Parse one unclosed-fence content slice through the caller's grammar. */
    private fenceValue;
    /** Recognize the parsed tail's final unclosed fence and prepare its incremental content frontier. */
    private openFenceState;
    /** Extend a recognized unclosed fence without parsing its completed content prefix again. */
    private updateOpenFence;
    /**
     * Fold the current accumulated text and return the frozen/tail split.
     * Idempotent for identical input (the previous result is returned as-is),
     * so callers may invoke it from render paths that re-execute.
     * @param text - The full accumulated markdown source.
     * @returns Frozen and tail blocks with stream-stable render keys.
     */
    update(text: string): IncrementalBlocks;
}
//# sourceMappingURL=incremental.d.ts.map