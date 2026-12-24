/**
 * Shares directory adoption and error handling across the browser, empty state and picker factory. The
 * directory provider owns selection and folder creation.
 * @see [The reusable Workspace picker](../../README.md#the-reusable-workspace-picker)
 */
import type { ReactElement, ReactNode, Ref, RefObject } from 'react';
import type { WorkspaceId, WorkspaceSnapshot, WorkspaceView } from '@deepseek-ai/dsh-api-workspace-controller/client';
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { DirectoryFlowOwnerProps, WorkspacePickerFactoryProps, WorkspacePickerProps } from './contract/slots.ts';
/** Core flow props: the owner supplies popover control and pick semantics. */
export interface WorkspacePickFlowProps {
    /** The standard locale seat, forwarded by whichever slot entry hosts the flow. */
    t: WorkspacePickerProps['t'];
    /** Popover visibility (anchor button toggle state, owner-local). */
    open: boolean;
    /** The anchor button element — the popover's placement anchor. */
    anchorRef?: RefObject<HTMLElement | null> | undefined;
    /** Selector hook over the workspace list (framework standard hook). */
    useWorkspaces: <S>(selector: (state: WorkspaceSnapshot) => S) => S;
    /** Adopt a picked host directory as a real Workspace. */
    createWorkspace: (input: {
        path: string;
    }) => Promise<WorkspaceView>;
    /** Bound occupancy selector hook for this surface's directory-flow hole (empty leaves the surface with no add action). */
    useDirectoryFlow: SnapshotSelectorHook<boolean>;
    /** Render this surface's directory-flow hole with the owner conversation (the entry's narrowed renderSlot). */
    renderDirectoryFlow: (owner: DirectoryFlowOwnerProps) => ReactNode;
    /** A real Workspace was picked or created. */
    onPick: (workspaceId: WorkspaceId) => void;
    /** Close the popover (outside click / Escape / post-pick). */
    onClose: () => void;
    /** Report the picking interaction and adoption occupancy. */
    onBusyChange?: (busy: boolean) => void;
    /** Lets the surface adopt a directory it obtained outside the directory flow. */
    ref?: Ref<WorkspacePickFlowHandle>;
    /** Only offer the add action, hide existing workspaces. */
    addOnly?: boolean;
    /** Menu opening direction relative to the anchor. */
    side?: 'bottom' | 'top' | 'right';
    /** Currently active workspace (trailing check in the picker list). */
    selectedId?: WorkspaceId | undefined;
}
/** What the surface around a flow can ask of it. */
export interface WorkspacePickFlowHandle {
    /**
     * Adopt a directory the surface obtained outside the directory flow, as a picked directory is adopted: the flow
     * is busy until the Host answers, the surface's `onPick` receives the Workspace, and a failure lands in the
     * folder-error dialog without the retry, which could only reopen the directory flow. One interaction adds a
     * workspace at a time: a call while the directory flow is open or a directory is being adopted is refused.
     * @returns true once the Workspace was picked; false after the failure was shown, and for a refused call, which
     *   changes nothing.
     */
    adopt: (path: string) => Promise<boolean>;
}
/**
 * Render the pick menu plus the adoption error dialog.
 * @param props - owner-controlled flow props.
 * @returns menu + dialog elements.
 */
export declare function WorkspacePickFlow({ t, open, anchorRef, useWorkspaces, createWorkspace, useDirectoryFlow, renderDirectoryFlow, onPick, onClose, addOnly, onBusyChange, side, selectedId, ref, }: WorkspacePickFlowProps): import("react").JSX.Element;
/**
 * The conversation empty-state registration: adapts the owner share to the
 * core flow (all state and semantics live in the flow / the owner).
 * @param props - empty-state slot props (owner share + injected creation callback).
 * @returns the flow element.
 */
export declare function WorkspacePicker(props: WorkspacePickerProps): ReactElement<unknown, string | import("react").JSXElementConstructor<any>>;
/**
 * The `workspace.picker` Factory definition: the same flow for another
 * plugin's surface, under the Factory's own directory-flow hole.
 * @param props - caller input, injected creation share, and the locale seat.
 * @returns the flow element.
 */
export declare function WorkspacePickerFactory(props: WorkspacePickerFactoryProps): ReactElement<unknown, string | import("react").JSXElementConstructor<any>>;
//# sourceMappingURL=WorkspacePicker.d.ts.map