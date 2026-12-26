import type { PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { WorkspaceBrowserProps } from '../contract/slots.ts';
import { type SearchResultNode } from '../tree.ts';
import { type RowTranslate } from './Rows.tsx';
/**
 * One flat search result: the title plus either a content excerpt with its
 * matches marked or, for a title, Workspace, or id match, the Workspace label.
 * Search navigation opens the session only; it does not address an
 * event inside the conversation. Archived rows carry a hover unarchive
 * button, because search is where the filter surfaces them for recovery.
 * @param props.result - merged local/content search row.
 * @param props.query - current search text; its terms are marked in the title and the Workspace label.
 * @param props.currentId - selected session id.
 * @param props.onOpen - open the selected session.
 * @param props.onUnarchive - unarchive an archived result row.
 * @param props.useSessionAccess - the browser root's Session access Hook; the restore control
 * appears only while the snapshot allows `workspace/unarchiveSession` for that Session.
 * @param props.now - clock for the hover card's relative time.
 * @param props.renderSlot - renders the hover card's Session section, as on list rows.
 * @param props.home - Host account home; POSIX home-rooted hover paths display as `~`.
 * @param props.t - Workspace-browser translation seat.
 * @returns the result row with the same hover card as its list row.
 */
export declare function SearchResultItem({ result, query, currentId, onOpen, onUnarchive, useSessionAccess, now, renderSlot, home, t, }: {
    result: SearchResultNode;
    /** Current search text; its terms are marked in the title and the Workspace label. */
    query: string;
    currentId: string | undefined;
    onOpen: (id: SearchResultNode['id']) => void;
    onUnarchive: (id: SearchResultNode['id']) => void;
    now: number;
    /** Host account home; POSIX home-rooted hover paths display as `~`. */
    home?: string | undefined;
    t: RowTranslate;
} & Pick<WorkspaceBrowserProps, 'useSessionAccess'> & PropsRenderSlots<'sidebar.session.row.hover'>): import("react").JSX.Element;
//# sourceMappingURL=SearchResultItem.d.ts.map