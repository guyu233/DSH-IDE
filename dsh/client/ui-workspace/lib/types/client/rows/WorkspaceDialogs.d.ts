import type { WorkspaceView } from '@deepseek-ai/dsh-api-workspace-controller/client';
import type { WorkspaceActionRequest, WorkspaceBrowserProps } from '../contract/slots.ts';
type Props = Pick<WorkspaceBrowserProps, 'deleteWorkspace' | 'settleWorkspaceAction' | 't'> & {
    request: WorkspaceActionRequest;
    workspaces: readonly WorkspaceView[];
};
/** @param props - captured request, current Workspace list, and the deletion. @returns the confirmation dialog. */
export declare function WorkspaceDialogs({ request, workspaces, deleteWorkspace, settleWorkspaceAction, t }: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=WorkspaceDialogs.d.ts.map