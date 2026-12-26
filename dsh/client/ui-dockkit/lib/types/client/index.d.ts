/**
 * Separates deterministic layout operations from React gestures. Operations carry their own IDs for
 * replay. Components report one settled intent per gesture and leave tab kinds to the embedder.
 * @see [The two layers](../../README.md#the-two-layers)
 * @module
 */
export type { ApplyResult, DockMode, DockZone, FloatRect, LayoutNode, LayoutOp, LayoutState, NodeId, PaneAttachment, PaneHost, PaneId, PaneNode, SplitAxis, SplitDirection, SplitId, SplitNode, TabId, TabNavigation, TabOpenMode, TabRecord, } from './contract/types.ts';
export { applyOp, replay } from './engine/operations.ts';
export { canStepBack, canStepForward, EMPTY_HISTORY, isFocusOp, record, recordedOps, Sequencer, stepBack, stepForward, } from './engine/sequence.ts';
export type { History, HistoryEntry, HistoryStep } from './engine/sequence.ts';
export { dockPaneIds, findParent, findTabPane, getNode, getPane, getSplit, getTab, topRightPaneId, } from './engine/tree.ts';
export { canSplit, clampSizes, DOCK_EDGE_FRACTION, DOCK_ZONES, dockPaneCount, FLOAT_DEFAULT_SIZE, FLOAT_MIN_SIZE, MAX_DOCK_PANES, MIN_PANE_FRACTION, zoneAt, zoneSplit, } from './engine/constraints.ts';
export { containsPoint, dividerSizes, DRAG_THRESHOLD, floatRectAt, halvesFit, insertionIndex, movedRect, passedThreshold, resizedRect, SPLIT_MINIMUMS, zoneInRect, } from './engine/geometry.ts';
export type { DropTarget, HalvesFit, PaneMeasure, Rect, Size, SplitMinimums } from './engine/geometry.ts';
export { activeDockPaneId, findContentTab, findPaneContentTab, planAddTab, planDropTab, planDuplicateTab, planFloatTab, planOpenContent, planPlaceTab, planResizeSplit, planSetExpanded, planSetMode, planSettle, planSplitPane, planUnfloatPane, } from './engine/planner.ts';
export type { Mint, OpenContentInput, PlannedTab } from './engine/planner.ts';
export { DockController } from './engine/controller.ts';
export type { DockControllerOptions, DockSnapshot } from './engine/controller.ts';
export { createIdMinter, createInitialState } from './engine/initial.ts';
export type { IdMinter, TabFactory } from './engine/initial.ts';
export type { DockIntents, DockLabels, TabMenuExtras, TabRenderer } from './contract/adapter.ts';
export { DockSurface } from './components/DockSurface.tsx';
export type { DockSurfaceProps } from './components/DockSurface.tsx';
export { FloatLayer } from './components/FloatLayer.tsx';
export type { FloatLayerProps } from './components/FloatLayer.tsx';
export { DockLayout } from './components/DockSurface.tsx';
export type { DockLayoutProps } from './components/DockSurface.tsx';
/** Browser plugin body of the `immediately` row, which registers nothing; other bundles require the exports of this module. */
export declare function apply(): void;
//# sourceMappingURL=index.d.ts.map