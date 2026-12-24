/**
 * Separates deterministic layout operations from React gestures. Operations carry their own IDs for
 * replay. Components report one settled intent per gesture and leave tab kinds to the embedder.
 * @see [The two layers](../../README.md#the-two-layers)
 * @module
 */
export { applyOp, replay } from "./engine/operations.js";
export { canStepBack, canStepForward, EMPTY_HISTORY, isFocusOp, record, recordedOps, Sequencer, stepBack, stepForward, } from "./engine/sequence.js";
export { dockPaneIds, findParent, findTabPane, getNode, getPane, getSplit, getTab, topRightPaneId, } from "./engine/tree.js";
// Interaction limits and geometry.
export { canSplit, clampSizes, DOCK_EDGE_FRACTION, DOCK_ZONES, dockPaneCount, FLOAT_DEFAULT_SIZE, FLOAT_MIN_SIZE, MAX_DOCK_PANES, MIN_PANE_FRACTION, zoneAt, zoneSplit, } from "./engine/constraints.js";
export { containsPoint, dividerSizes, DRAG_THRESHOLD, floatRectAt, halvesFit, insertionIndex, movedRect, passedThreshold, resizedRect, SPLIT_MINIMUMS, zoneInRect, } from "./engine/geometry.js";
// Intent planning: the shared decisions, as pure functions.
export { activeDockPaneId, findContentTab, findPaneContentTab, planAddTab, planDropTab, planDuplicateTab, planFloatTab, planOpenContent, planPlaceTab, planResizeSplit, planSetExpanded, planSetMode, planSettle, planSplitPane, planUnfloatPane, } from "./engine/planner.js";
// The intent layer's stateful embedding, and its seeds.
export { DockController } from "./engine/controller.js";
export { createIdMinter, createInitialState } from "./engine/initial.js";
// React surface.
export { DockSurface } from "./components/DockSurface.js";
export { FloatLayer } from "./components/FloatLayer.js";
export { DockLayout } from "./components/DockSurface.js";
/** Browser plugin body of the `immediately` row, which registers nothing; other bundles require the exports of this module. */
export function apply() { }
//# sourceMappingURL=index.js.map