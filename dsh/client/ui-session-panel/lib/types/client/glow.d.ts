/**
 * Border glow motion for the Session panel toggle: builds a clockwise
 * rounded-rectangle transform track at a constant pixel speed and drives a
 * single compositor-eligible Web Animation whose distance remaps smoothly when
 * the toggle resizes.
 */
/** Target linear speed of the glow center along the border, in CSS pixels per second. */
export declare const GLOW_SPEED_PX_PER_SECOND = 72;
/** Shortest lap duration in milliseconds, keeping compact squares from spinning too quickly. */
export declare const GLOW_MIN_DURATION_MS = 2400;
/** Longest lap duration in milliseconds, keeping wide multi-source pills responsive. */
export declare const GLOW_MAX_DURATION_MS = 4500;
/** Precomputed rounded-rectangle perimeter track for one toggle box. */
export interface GlowTrack {
    /** Measured border-box width in CSS pixels. */
    readonly width: number;
    /** Measured border-box height in CSS pixels. */
    readonly height: number;
    /** Effective corner radius clamped to half the shorter side. */
    readonly radius: number;
    /** Length of each horizontal straight edge. */
    readonly top: number;
    /** Length of each vertical straight edge. */
    readonly side: number;
    /** Arc length of one quarter-circle corner. */
    readonly arc: number;
    /** Total clockwise perimeter length in CSS pixels. */
    readonly perimeter: number;
    /** Duration of one full lap in milliseconds, clamped between {@link GLOW_MIN_DURATION_MS} and {@link GLOW_MAX_DURATION_MS}. */
    readonly duration: number;
    /** Linearly spaced transform keyframes from offset 0 to 1 around the border. */
    readonly keyframes: Keyframe[];
}
/** Lifecycle controller for one toggle's border glow element pair. */
export interface BorderGlowController {
    /**
     * Update whether the glow should run. When turned off without `immediate`,
     * the animation pauses in place while the glow fades out and cancels once the
     * fade completes; when turned back on mid-fade it resumes without resetting.
     * @param active - whether work is ongoing and motion is allowed.
     * @param immediate - cancel immediately without waiting for the opacity fade (e.g. reduced motion).
     */
    setActive(active: boolean, immediate: boolean): void;
    /** Cancel any animation, observer, listener, and timer on unmount. */
    dispose(): void;
}
/**
 * Build the clockwise rounded-rectangle border track and Web Animations
 * keyframes for a box of the given size and corner radius.
 * @param width - border-box width in CSS pixels.
 * @param height - border-box height in CSS pixels.
 * @param radius - computed corner radius in CSS pixels.
 * @returns the track and keyframes, or null when the box has no area.
 */
export declare function buildGlowTrack(width: number, height: number, radius: number): GlowTrack | null;
/**
 * Map a clockwise perimeter distance from a previous box onto a resized box
 * without backward jumps or speed surges. Horizontal edges preserve screen X
 * using the clamped left-edge shift, while vertical edges and corner arcs keep
 * their relative progress along the edge or arc they ride.
 * @param previous - track the animation was running on.
 * @param distance - current clockwise distance along `previous` (any real number, wrapped modulo perimeter).
 * @param next - track for the resized box.
 * @param deltaLeft - `nextRect.left - previousRect.left` in CSS pixels.
 * @returns the corresponding clockwise distance along `next`, in `[0, next.perimeter)`.
 */
export declare function remapGlowDistance(previous: GlowTrack, distance: number, next: GlowTrack, deltaLeft: number): number;
/**
 * Create a border-glow controller for one toggle's glow overlay and moving disc.
 * When active, it observes box resizes and maintains one infinite linear
 * `transform` Web Animation on `disc` at {@link GLOW_SPEED_PX_PER_SECOND}.
 * When inactive, it holds no animation, observer, listener, or timer.
 * @param glow - the masked border overlay element whose box defines the track.
 * @param disc - the radial-gradient disc child animated around `glow`'s border.
 * @returns the controller.
 */
export declare function createBorderGlowController(glow: HTMLElement, disc: HTMLElement): BorderGlowController;
//# sourceMappingURL=glow.d.ts.map